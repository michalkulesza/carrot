import Foundation

enum LinkOnlyHosts {
  // The server reads these through their own API, so their page is never sent. Must stay in sync with
  // _SOCIAL_SUFFIXES in services/api/src/api/services/extraction_v2/production.py.
  private static let suffixes = ["instagram.com", "tiktok.com", "youtube.com", "youtu.be"]

  static func matches(_ url: URL) -> Bool {
    HostSuffix.matches(url, suffixes)
  }
}
