import Foundation
import Security

enum SharedKeychain {
  // Mirrors expo-secure-store's iOS item layout: generic password, service "app:no-auth", account and generic = UTF-8 key.
  static func readToken() -> String? {
    let encodedKey = Data(ShareConfig.sharedTokenKey.utf8)

    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: ShareConfig.keychainService,
      kSecAttrGeneric as String: encodedKey,
      kSecAttrAccount as String: encodedKey,
      kSecReturnData as String: true,
      kSecAttrAccessGroup as String: ShareConfig.keychainAccessGroup,
      kSecMatchLimit as String: kSecMatchLimitOne,
    ]

    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
          let data = item as? Data,
          let token = String(data: data, encoding: .utf8),
          !token.isEmpty
    else { return nil }

    return token
  }
}
