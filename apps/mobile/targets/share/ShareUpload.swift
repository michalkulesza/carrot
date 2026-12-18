import Foundation

// Uploads one share in a background session: iOS finishes it even after the sheet closes or the extension is killed.
// Background sessions need a delegate and a body file; async calls and completion handlers are not allowed in them.
final class ShareUpload: NSObject, URLSessionDataDelegate {
  private let onFinish: (ShareImportOutcome) -> Void
  private var responseData = Data()

  private init(onFinish: @escaping (ShareImportOutcome) -> Void) {
    self.onFinish = onFinish
  }

  static func start(
    _ request: URLRequest,
    bodyFile: URL,
    idempotencyKey: String,
    onFinish: @escaping (ShareImportOutcome) -> Void
  ) {
    // Only one process can use a session identifier at a time, so every share gets its own.
    let identifier = "\(ShareConfig.appGroupId).share-upload.\(idempotencyKey)"
    let configuration = URLSessionConfiguration.background(withIdentifier: identifier)
    configuration.sharedContainerIdentifier = ShareConfig.appGroupId
    configuration.timeoutIntervalForResource = ShareConfig.uploadLifetime
    // Otherwise iOS launches Carrot in the background to report the result. The app checks the queue when it opens.
    configuration.sessionSendsLaunchEvents = false

    // The session keeps its delegate alive until it is invalidated.
    let session = URLSession(configuration: configuration, delegate: ShareUpload(onFinish: onFinish), delegateQueue: nil)
    session.uploadTask(with: request, fromFile: bodyFile).resume()
  }

  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    responseData.append(data)
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    session.finishTasksAndInvalidate()

    let status = error == nil ? (task.response as? HTTPURLResponse)?.statusCode : nil
    onFinish(status.map { ShareImportOutcome(status: $0, body: responseData) } ?? .retryable)
  }
}
