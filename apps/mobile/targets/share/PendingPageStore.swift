import Foundation

// Shared pages waiting in the queue. They can be large, so they live in files next to it.
enum PendingPageStore {
  private static let directory = SharedDirectory(name: ShareConfig.pendingPagesDirectory)
  private static let maxPages = 5
  private static let maxAge: TimeInterval = 7 * 24 * 60 * 60

  // A queue item whose page is gone still has its link, so dropping old pages never loses a share.
  static func write(_ page: SharedPage, idempotencyKey: String) -> String? {
    let fileName = "\(idempotencyKey).html"
    guard directory.write(Data(page.html.utf8), fileName: fileName) != nil else { return nil }

    directory.prune(maxFiles: maxPages, maxAge: maxAge)

    return fileName
  }

  static func remove(_ fileName: String) {
    directory.remove(fileName)
  }
}
