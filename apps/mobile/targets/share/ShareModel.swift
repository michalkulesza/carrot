import SwiftUI
import UIKit

struct SharedLink: Equatable {
  let host: String
  let path: String

  init?(url: URL) {
    guard let host = url.host else { return nil }

    self.host = host
    self.path = url.path == "/" ? "" : url.path
  }
}

enum SharedPreview {
  case link(SharedLink)
  case text(String)
  case image(UIImage)

  init?(content: SharedContent) {
    switch content {
    case .url, .page:
      guard let link = content.link.flatMap(SharedLink.init(url:)) else { return nil }
      self = .link(link)
    case .text(let text):
      let firstLine = text.split(whereSeparator: \.isNewline).first.map { String($0).trimmingCharacters(in: .whitespaces) }
      self = .text(firstLine ?? text)
    case .image(let data):
      guard let image = UIImage(data: data) else { return nil }
      self = .image(image)
    }
  }
}

@MainActor
final class ShareModel: ObservableObject {
  private static let minimumSavingDuration: TimeInterval = 0.45

  @Published private(set) var state: ShareState = .saving
  @Published private(set) var preview: SharedPreview?
  @Published private(set) var isFinished = false

  private let idempotencyKey = UUID().uuidString.lowercased()
  private let notifier = UINotificationFeedbackGenerator()
  private let openApp: () -> Void
  private let complete: () -> Void
  private var closeTask: Task<Void, Never>?

  init(openApp: @escaping () -> Void, complete: @escaping () -> Void) {
    self.openApp = openApp
    self.complete = complete
  }

  func run(inputItems: [Any]) async {
    guard let content = await SharedContentExtractor.extract(from: inputItems) else {
      enter(.noLink)
      return
    }

    preview = SharedPreview(content: content)

    if let link = content.link, UnsupportedHosts.matches(link) {
      enter(.rejected)
      return
    }

    guard let token = SharedKeychain.readToken() else {
      enter(.signIn)
      return
    }

    let startedAt = Date()

    // Stored on the device before anything is sent, so the share survives whatever happens to the upload.
    guard PendingShareQueue.append(content: content, idempotencyKey: idempotencyKey) else {
      enter(.failed)
      return
    }

    let outcome = await ShareImportClient.send(content: content, token: token, idempotencyKey: idempotencyKey)

    let remaining = Self.minimumSavingDuration - Date().timeIntervalSince(startedAt)
    if remaining > 0 { try? await Task.sleep(nanoseconds: UInt64(remaining * 1_000_000_000)) }

    switch outcome {
    case .enqueued:
      enter(.saved)
    case .retryable, nil:
      enter(.savedOnDevice)
    case .unauthorized:
      enter(.sessionExpired)
    case .rejected:
      PendingShareQueue.remove(idempotencyKey: idempotencyKey)
      enter(.rejected)
    case .aiConsentRequired:
      // Not kept: the user must open Carrot and agree first, then share again.
      PendingShareQueue.remove(idempotencyKey: idempotencyKey)
      enter(.aiConsentRequired)
    }
  }

  func finish(openingApp: Bool) {
    guard !isFinished else { return }

    isFinished = true
    closeTask?.cancel()

    if openingApp { openApp() }

    complete()
  }

  // Auto-dismissing would cut VoiceOver off mid-announcement, so those users close it themselves.
  var countdownDuration: TimeInterval? {
    UIAccessibility.isVoiceOverRunning ? nil : state.countdownDuration
  }

  private func enter(_ next: ShareState) {
    guard !isFinished else { return }

    state = next
    notifier.notificationOccurred(next.isSaved ? .success : .warning)
    announce(next)

    guard let duration = countdownDuration else { return }

    closeTask = Task {
      try? await Task.sleep(nanoseconds: UInt64(duration * 1_000_000_000))
      guard !Task.isCancelled else { return }
      finish(openingApp: false)
    }
  }

  private func announce(_ state: ShareState) {
    let message = [state.title, state.subtitle].joined(separator: ". ")
    UIAccessibility.post(notification: .announcement, argument: message)
  }
}
