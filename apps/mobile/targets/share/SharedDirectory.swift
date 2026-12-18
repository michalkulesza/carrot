import Foundation

// A folder in the App Group container, for shared files too large for UserDefaults.
struct SharedDirectory {
  let name: String

  func write(_ data: Data, fileName: String) -> URL? {
    guard let url else { return nil }

    let file = url.appendingPathComponent(fileName)

    do {
      try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
      try data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      return file
    } catch {
      return nil
    }
  }

  func remove(_ fileName: String) {
    guard let url else { return }
    try? FileManager.default.removeItem(at: url.appendingPathComponent(fileName))
  }

  func prune(maxFiles: Int = .max, maxAge: TimeInterval) {
    guard let url, let files = try? FileManager.default.contentsOfDirectory(
      at: url,
      includingPropertiesForKeys: [.contentModificationDateKey]
    ) else { return }

    let newestFirst = files
      .map { (file: $0, savedAt: Self.modificationDate(of: $0)) }
      .sorted { $0.savedAt > $1.savedAt }
    let oldestAllowed = Date().addingTimeInterval(-maxAge)

    for (index, entry) in newestFirst.enumerated() where index >= maxFiles || entry.savedAt < oldestAllowed {
      try? FileManager.default.removeItem(at: entry.file)
    }
  }

  private static func modificationDate(of file: URL) -> Date {
    (try? file.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast
  }

  private var url: URL? {
    FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: ShareConfig.appGroupId)?
      .appendingPathComponent(name, isDirectory: true)
  }
}
