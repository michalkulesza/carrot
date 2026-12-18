import Foundation
import UniformTypeIdentifiers

enum SharedContentExtractor {
  static func extract(from inputItems: [Any]) async -> SharedContent? {
    let providers = inputItems
      .compactMap { $0 as? NSExtensionItem }
      .flatMap { $0.attachments ?? [] }

    for provider in providers where provider.hasItemConformingToTypeIdentifier(UTType.propertyList.identifier) {
      if let content = await loadSafariPage(from: provider) { return content }
    }

    for provider in providers where provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
      if let url = await loadURL(from: provider) { return .url(url) }
    }

    var texts: [String] = []
    for provider in providers where provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
      if let text = await loadText(from: provider) { texts.append(text) }
    }

    for text in texts {
      if let url = firstLink(in: text) { return .url(url) }
    }

    for provider in providers where provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
      if let data = await loadJPEG(from: provider) { return .image(data) }
    }

    return texts.first.map { .text($0) }
  }

  // Safari's answer from assets/SafariPage.js. Without usable HTML the share stays a plain link.
  private static func loadSafariPage(from provider: NSItemProvider) async -> SharedContent? {
    guard let item = try? await provider.loadItem(forTypeIdentifier: UTType.propertyList.identifier),
          let results = (item as? [String: Any])?[NSExtensionJavaScriptPreprocessingResultsKey] as? [String: Any],
          let url = (results["url"] as? String).flatMap({ URL(string: $0) }).flatMap(httpURL)
    else { return nil }

    guard let html = results["html"] as? String,
          !html.isEmpty,
          html.utf8.count <= ShareConfig.maxPageBytes,
          !LinkOnlyHosts.matches(url)
    else { return .url(url) }

    return .page(SharedPage(url: url, html: html))
  }

  private static func loadURL(from provider: NSItemProvider) async -> URL? {
    guard let item = try? await provider.loadItem(forTypeIdentifier: UTType.url.identifier) else { return nil }

    let url = (item as? URL) ?? (item as? String).flatMap { URL(string: $0) }
    return url.flatMap(httpURL)
  }

  private static func loadText(from provider: NSItemProvider) async -> String? {
    guard let item = try? await provider.loadItem(forTypeIdentifier: UTType.plainText.identifier),
          let text = (item as? String)?.trimmingCharacters(in: .whitespacesAndNewlines),
          !text.isEmpty
    else { return nil }

    return text
  }

  // The provider's temporary file only lives for the duration of the callback, so the downscale happens inside it.
  private static func loadJPEG(from provider: NSItemProvider) async -> Data? {
    await withCheckedContinuation { continuation in
      provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, _ in
        continuation.resume(returning: url.flatMap(SharedImageDownscaler.jpegData(from:)))
      }
    }
  }

  private static func firstLink(in text: String) -> URL? {
    guard let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) else { return nil }

    let range = NSRange(text.startIndex..., in: text)
    return detector.matches(in: text, options: [], range: range)
      .compactMap { $0.url }
      .compactMap(httpURL)
      .first
  }

  private static func httpURL(_ url: URL) -> URL? {
    guard let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https", url.host != nil else {
      return nil
    }

    return url
  }
}
