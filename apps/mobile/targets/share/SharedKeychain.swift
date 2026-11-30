import Foundation
import Security

enum SharedKeychain {
  // Mirrors expo-secure-store's iOS item layout: generic password, service "app:no-auth", account and generic = UTF-8 key.
  static func readToken() -> String? {
    let encodedKey = Data(ShareConfig.sharedTokenKey.utf8)

    var query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: ShareConfig.keychainService,
      kSecAttrGeneric as String: encodedKey,
      kSecAttrAccount as String: encodedKey,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne,
    ]

    let accessGroup = ShareConfig.keychainAccessGroup
    if !accessGroup.isEmpty {
      query[kSecAttrAccessGroup as String] = accessGroup
    }

    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
          let data = item as? Data,
          let token = String(data: data, encoding: .utf8),
          !token.isEmpty
    else { return nil }

    return token
  }
}
