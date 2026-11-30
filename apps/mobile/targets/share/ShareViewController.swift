import SwiftUI
import UIKit

final class ShareViewController: UIViewController {
  override func viewDidLoad() {
    super.viewDidLoad()

    view.backgroundColor = ShareTheme.screenBackgroundUIColor

    let model = ShareModel(
      openApp: { [weak self] in self?.openCarrot() },
      complete: { [weak self] in self?.extensionContext?.completeRequest(returningItems: nil, completionHandler: nil) }
    )

    let host = UIHostingController(rootView: ShareScreenView(model: model))
    host.view.backgroundColor = ShareTheme.screenBackgroundUIColor
    host.view.translatesAutoresizingMaskIntoConstraints = false

    addChild(host)
    view.addSubview(host.view)
    NSLayoutConstraint.activate([
      host.view.topAnchor.constraint(equalTo: view.topAnchor),
      host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
    ])
    host.didMove(toParent: self)

    let inputItems = extensionContext?.inputItems ?? []
    Task { @MainActor in await model.run(inputItems: inputItems) }
  }

  // Extensions can't call UIApplication.shared; walking the responder chain is the widely used workaround.
  private func openCarrot() {
    guard let url = ShareConfig.appURL else { return }

    var responder: UIResponder? = self
    while let current = responder {
      if let application = current as? UIApplication {
        application.open(url, options: [:], completionHandler: nil)
      }
      responder = current.next
    }
  }
}
