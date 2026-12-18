import Foundation

struct PendingShareImport: Codable, Equatable {
  var kind: String?
  var url: String?
  var text: String?
  var imageFile: String?
  var pageFile: String?
  var idempotencyKey: String
  var createdAt: String
}

enum PendingShareQueue {
  private static let images = SharedDirectory(name: ShareConfig.pendingImagesDirectory)
  // An upload can end, and remove its share, while another share is being added.
  private static let lock = NSLock()

  // Stored as JSON Data so the main app's ExtensionStorage get/set round-trips the same value.
  static func append(content: SharedContent, idempotencyKey: String) -> Bool {
    lock.lock()
    defer { lock.unlock() }

    guard let defaults = UserDefaults(suiteName: ShareConfig.appGroupId) else { return false }

    var items = read(from: defaults)
    guard !items.contains(where: { $0.idempotencyKey == idempotencyKey }) else { return true }

    let createdAt = ISO8601DateFormatter().string(from: Date())
    var item = PendingShareImport(kind: "url", idempotencyKey: idempotencyKey, createdAt: createdAt)

    switch content {
    case .url(let url):
      item.url = url.absoluteString
    case .page(let page):
      item.url = page.url.absoluteString
      item.pageFile = PendingPageStore.write(page, idempotencyKey: idempotencyKey)
    case .text(let text):
      item.kind = "text"
      item.text = text
    case .image(let data):
      let fileName = "\(idempotencyKey).jpg"
      guard images.write(data, fileName: fileName) != nil else { return false }
      item.kind = "image"
      item.imageFile = fileName
    }

    items.append(item)

    return save(items, to: defaults)
  }

  static func remove(idempotencyKey: String) {
    lock.lock()
    defer { lock.unlock() }

    guard let defaults = UserDefaults(suiteName: ShareConfig.appGroupId) else { return }

    var items = read(from: defaults)
    guard let index = items.firstIndex(where: { $0.idempotencyKey == idempotencyKey }) else { return }

    let item = items.remove(at: index)
    guard save(items, to: defaults) else { return }

    if let imageFile = item.imageFile { images.remove(imageFile) }
    if let pageFile = item.pageFile { PendingPageStore.remove(pageFile) }
  }

  private static func save(_ items: [PendingShareImport], to defaults: UserDefaults) -> Bool {
    guard let data = try? JSONEncoder().encode(items) else { return false }
    defaults.set(data, forKey: ShareConfig.pendingImportsKey)

    return true
  }

  private static func read(from defaults: UserDefaults) -> [PendingShareImport] {
    guard let data = defaults.data(forKey: ShareConfig.pendingImportsKey) else { return [] }
    return (try? JSONDecoder().decode([PendingShareImport].self, from: data)) ?? []
  }
}
