import Foundation

enum ShareConfig {
  static let appGroupId = "group.com.kulesza.carrot"
  static let pendingImportsKey = "pendingShareImports"
  static let sharedTokenKey = "pk_shared_auth_token"
  static let keychainService = "app:no-auth"
  static let requestTimeout: TimeInterval = 8
  static let imageRequestTimeout: TimeInterval = 20
  static let pendingImagesDirectory = "PendingShareImages"
  static let entryPoint = "share_extension"

  static var apiBaseURL: URL? {
    let raw = infoString("CarrotApiUrl")
    let trimmed = raw.hasSuffix("/") ? String(raw.dropLast()) : raw
    return trimmed.isEmpty ? nil : URL(string: trimmed)
  }

  static var appURL: URL? {
    URL(string: "\(infoString("CarrotAppScheme"))://")
  }

  static var keychainAccessGroup: String {
    infoString("CarrotKeychainAccessGroup")
  }

  private static func infoString(_ key: String) -> String {
    (Bundle.main.object(forInfoDictionaryKey: key) as? String) ?? ""
  }
}
