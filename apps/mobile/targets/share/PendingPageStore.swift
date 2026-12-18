import Foundation

// Shared pages waiting for the offline queue. They can be large, so they live in files next to the queue.
enum PendingPageStore {
  private static let maxPages = 5
  private static let maxAge: TimeInterval = 7 * 24 * 60 * 60

  static func write(_ page: SharedPage, idempotencyKey: String) -> String? {
    guard let directory else { return nil }

    let fileName = "\(idempotencyKey).html"

    do {
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
      try Data(page.html.utf8).write(
        to: directory.appendingPathComponent(fileName),
        options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]
      )
    } catch {
      return nil
    }

    prune(in: directory)

    return fileName
  }

  // A queue item whose page is gone still has its link, so dropping old pages never loses a share.
  private static func prune(in directory: URL) {
    let manager = FileManager.default
    guard let files = try? manager.contentsOfDirectory(
      at: directory,
      includingPropertiesForKeys: [.contentModificationDateKey]
    ) else { return }

    let newestFirst = files
      .map { (file: $0, savedAt: modificationDate(of: $0)) }
      .sorted { $0.savedAt > $1.savedAt }
    let oldestAllowed = Date().addingTimeInterval(-maxAge)

    for (index, entry) in newestFirst.enumerated() where index >= maxPages || entry.savedAt < oldestAllowed {
      try? manager.removeItem(at: entry.file)
    }
  }

  private static func modificationDate(of file: URL) -> Date {
    (try? file.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast
  }

  private static var directory: URL? {
    FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: ShareConfig.appGroupId)?
      .appendingPathComponent(ShareConfig.pendingPagesDirectory, isDirectory: true)
  }
}
