import Foundation

enum HostSuffix {
  static func matches(_ url: URL, _ suffixes: [String]) -> Bool {
    guard var host = url.host?.lowercased() else { return false }
    if host.hasSuffix(".") { host.removeLast() }

    return suffixes.contains { host == $0 || host.hasSuffix(".\($0)") }
  }
}
