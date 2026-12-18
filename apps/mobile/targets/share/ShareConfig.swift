import Foundation

enum ShareConfig {
  private static let teamId = "Q8L6CUF7BC"
  private static let productionBundleId = "com.kulesza.carrot"

  // The extension's bundle ID is the host app's plus a suffix, so dropping it gives the host (prod or dev).
  private static var hostBundleId: String {
    guard let id = Bundle.main.bundleIdentifier else { return productionBundleId }
    return Bundle.main.bundleURL.pathExtension == "appex" ? id.split(separator: ".").dropLast().joined(separator: ".") : id
  }

  static let appGroupId = "group.\(hostBundleId)"
  static let keychainAccessGroup = "\(teamId).\(hostBundleId).shared"
  static let pendingImportsKey = "pendingShareImports"
  static let sharedTokenKey = "pk_shared_auth_token"
  static let keychainService = "app:no-auth"
  // How long the sheet waits for the server before it stops blocking the user.
  static let answerGracePeriod: TimeInterval = 1.2
  // After this the share is left to the queue, which the app sends when it opens.
  static let uploadLifetime: TimeInterval = 60 * 60
  static let pendingImagesDirectory = "PendingShareImages"
  static let pendingPagesDirectory = "PendingSharePages"
  static let pendingUploadsDirectory = "PendingShareUploads"
  // Below the API's 3 MB limit. assets/SafariPage.js trims pages to the same size.
  static let maxPageBytes = 2 * 1024 * 1024
  static let entryPoint = "share_extension"

  static var apiBaseURL: URL? {
    let raw = infoString("CarrotApiUrl")
    let trimmed = raw.hasSuffix("/") ? String(raw.dropLast()) : raw
    return trimmed.isEmpty ? nil : URL(string: trimmed)
  }

  static var appURL: URL? {
    URL(string: "\(infoString("CarrotAppScheme"))://")
  }

  private static func infoString(_ key: String) -> String {
    (Bundle.main.object(forInfoDictionaryKey: key) as? String) ?? ""
  }
}
