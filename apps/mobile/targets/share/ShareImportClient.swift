import Foundation

enum ShareImportOutcome {
  case enqueued
  case unauthorized
  case retryable
  case rejected
  case aiConsentRequired
}

enum ShareImportClient {
  static func enqueue(content: SharedContent, token: String, idempotencyKey: String) async -> ShareImportOutcome {
    guard let endpoint = ShareConfig.apiBaseURL?.appendingPathComponent("api/imports/jobs") else { return .retryable }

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
    guard let data = try? JSONSerialization.data(withJSONObject: body) else { return .rejected }

    var request = URLRequest(url: endpoint, timeoutInterval: timeout(for: content))
    request.httpMethod = "POST"
    request.httpBody = data
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    request.setValue("required", forHTTPHeaderField: "X-Carrot-AI-Consent")

    guard let (responseData, response) = try? await URLSession.shared.data(for: request),
          let status = (response as? HTTPURLResponse)?.statusCode
    else { return .retryable }

    if status == 403 && isAiConsentRequired(responseData) { return .aiConsentRequired }

    return outcome(for: status)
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

  private static func timeout(for content: SharedContent) -> TimeInterval {
    switch content {
    case .page, .image: return ShareConfig.uploadRequestTimeout
    case .url, .text: return ShareConfig.requestTimeout
    }
  }

  // The API refuses with 403 {"detail": "ai_consent_required"} until the user has agreed to AI features in the app.
  private static func isAiConsentRequired(_ data: Data) -> Bool {
    guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let detail = json["detail"] as? String
    else { return false }

    return detail == "ai_consent_required"
  }

  private static func outcome(for status: Int) -> ShareImportOutcome {
    switch status {
    case 200, 201: return .enqueued
    case 401: return .unauthorized
    case 429, 500...: return .retryable
    default: return .rejected
    }
  }
}
