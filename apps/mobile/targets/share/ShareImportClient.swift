import Foundation

enum ShareImportOutcome {
  case enqueued
  case unauthorized
  case retryable
  case rejected
  case aiConsentRequired

  init(status: Int, body: Data) {
    switch status {
    case 200, 201: self = .enqueued
    case 401: self = .unauthorized
    case 403 where Self.isAiConsentRequired(body): self = .aiConsentRequired
    case 429, 500...: self = .retryable
    default: self = .rejected
    }
  }

  // The API refuses with 403 {"detail": "ai_consent_required"} until the user has agreed to AI features in the app.
  private static func isAiConsentRequired(_ data: Data) -> Bool {
    let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]

    return json?["detail"] as? String == "ai_consent_required"
  }
}

enum ShareImportClient {
  // iOS normally suspends the extension sooner than this. The upload itself does not depend on it.
  private static let maxHoldDuration: TimeInterval = 30

  // Sends a share that is already in the queue. Returns the server's answer if it comes within the grace period,
  // otherwise nil, and the upload goes on by itself.
  static func send(content: SharedContent, token: String, idempotencyKey: String) async -> ShareImportOutcome? {
    guard let endpoint = ShareConfig.apiBaseURL?.appendingPathComponent("api/imports/jobs"),
          let body = requestBody(for: content, idempotencyKey: idempotencyKey),
          let bodyFile = PendingUploadStore.write(body, idempotencyKey: idempotencyKey)
    else { return nil }

    var request = URLRequest(url: endpoint)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    request.setValue("required", forHTTPHeaderField: "X-Carrot-AI-Consent")

    let (answers, answer) = AsyncStream.makeStream(of: ShareImportOutcome.self)
    let finished = DispatchSemaphore(value: 0)

    ShareUpload.start(request, bodyFile: bodyFile, idempotencyKey: idempotencyKey) { outcome in
      PendingUploadStore.remove(idempotencyKey: idempotencyKey)
      // Any other answer stays queued: the app gets it again when it opens, and handles it there.
      if outcome == .enqueued { PendingShareQueue.remove(idempotencyKey: idempotencyKey) }

      answer.yield(outcome)
      answer.finish()
      finished.signal()
    }
    stayAwake(until: finished)

    return await firstAnswer(in: answers)
  }

  // Keeps the extension running for a while after the sheet closes, so a finished share leaves the queue and the app
  // does not have to send it again.
  private static func stayAwake(until finished: DispatchSemaphore) {
    ProcessInfo.processInfo.performExpiringActivity(withReason: "Uploading a shared recipe") { expired in
      if expired {
        finished.signal()
      } else {
        _ = finished.wait(timeout: .now() + maxHoldDuration)
      }
    }
  }

  private static func firstAnswer(in answers: AsyncStream<ShareImportOutcome>) async -> ShareImportOutcome? {
    await withTaskGroup(of: ShareImportOutcome?.self) { group in
      group.addTask { await answers.first { _ in true } }
      group.addTask {
        try? await Task.sleep(nanoseconds: UInt64(ShareConfig.answerGracePeriod * 1_000_000_000))
        return nil
      }
      defer { group.cancelAll() }

      return await group.next() ?? nil
    }
  }

  private static func requestBody(for content: SharedContent, idempotencyKey: String) -> Data? {
    let (kind, input) = payload(for: content)
    var body: [String: Any] = [
      "kind": kind,
      "input": input,
      "idempotency_key": idempotencyKey,
      "entry_point": ShareConfig.entryPoint,
    ]
    if case .page(let page) = content {
      body["captured_page"] = ["html": page.html, "final_url": page.url.absoluteString]
    }

    return try? JSONSerialization.data(withJSONObject: body)
  }

  private static func payload(for content: SharedContent) -> (String, [String: String]) {
    switch content {
    case .url(let url):
      return ("url", ["url": url.absoluteString])
    case .page(let page):
      return ("url", ["url": page.url.absoluteString])
    case .text(let text):
      return ("text", ["text": text])
    case .image(let data):
      return ("image", ["image_base64": data.base64EncodedString(), "mime_type": "image/jpeg"])
    }
  }
}
