import Foundation

// Request bodies of running uploads: a background upload can only send a file.
enum PendingUploadStore {
  private static let directory = SharedDirectory(name: ShareConfig.pendingUploadsDirectory)

  static func write(_ body: Data, idempotencyKey: String) -> URL? {
    // Left behind by uploads that ended after the extension was closed.
    directory.prune(maxAge: ShareConfig.uploadLifetime * 2)

    return directory.write(body, fileName: fileName(for: idempotencyKey))
  }

  static func remove(idempotencyKey: String) {
    directory.remove(fileName(for: idempotencyKey))
  }

  // The app deletes these by the same name. Must stay in sync with src/utils/pendingShareImports.ts.
  private static func fileName(for idempotencyKey: String) -> String {
    "\(idempotencyKey).json"
  }
}
