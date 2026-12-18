import Foundation

struct PendingShareImport: Codable, Equatable {
  var kind: String?
  var url: String?
  var text: String?
  var imageFile: String?
  var pageFile: String?
  var idempotencyKey: String
  var createdAt: String
}

enum PendingShareQueue {
  // Stored as JSON Data so the main app's ExtensionStorage get/set round-trips the same value.
  static func append(content: SharedContent, idempotencyKey: String) -> Bool {
    guard let defaults = UserDefaults(suiteName: ShareConfig.appGroupId) else { return false }

    var items = read(from: defaults)
    guard !items.contains(where: { $0.idempotencyKey == idempotencyKey }) else { return true }

    let createdAt = ISO8601DateFormatter().string(from: Date())
    var item = PendingShareImport(kind: "url", idempotencyKey: idempotencyKey, createdAt: createdAt)

    switch content {
    case .url(let url):
      item.url = url.absoluteString
    case .page(let page):
      item.url = page.url.absoluteString
      item.pageFile = PendingPageStore.write(page, idempotencyKey: idempotencyKey)
    case .text(let text):
      item.kind = "text"
      item.text = text
    case .image(let data):
      guard let fileName = writeImage(data, idempotencyKey: idempotencyKey) else { return false }
      item.kind = "image"
      item.imageFile = fileName
    }

    items.append(item)

    guard let data = try? JSONEncoder().encode(items) else { return false }
    defaults.set(data, forKey: ShareConfig.pendingImportsKey)

    return true
  }

  private static func writeImage(_ data: Data, idempotencyKey: String) -> String? {
    guard let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: ShareConfig.appGroupId)
    else { return nil }

    let directory = container.appendingPathComponent(ShareConfig.pendingImagesDirectory, isDirectory: true)
    let fileName = "\(idempotencyKey).jpg"

    do {
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
      try data.write(to: directory.appendingPathComponent(fileName), options: .atomic)
      return fileName
    } catch {
      return nil
    }
  }

  private static func read(from defaults: UserDefaults) -> [PendingShareImport] {
    guard let data = defaults.data(forKey: ShareConfig.pendingImportsKey) else { return [] }
    return (try? JSONDecoder().decode([PendingShareImport].self, from: data)) ?? []
  }
}
