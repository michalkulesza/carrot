import Foundation

enum UnsupportedHosts {
  // Must stay in sync with UNSUPPORTED_HOST_SUFFIXES in packages/shared/src/utils/importSource.ts
  // and _UNSUPPORTED_SOCIAL_SUFFIXES in services/api/src/api/services/extraction_v2/production.py. music.youtube.com is still blocked.
  private static let suffixes = [
    "facebook.com",
    "fb.watch",
    "music.youtube.com",
    "pinterest.com",
    "x.com",
    "twitter.com",
    "snapchat.com",
  ]

  static func matches(_ url: URL) -> Bool {
    guard var host = url.host?.lowercased() else { return false }
    if host.hasSuffix(".") { host.removeLast() }

    return suffixes.contains { host == $0 || host.hasSuffix(".\($0)") }
  }
}
