import Foundation

struct SharedPage {
  let url: URL
  let html: String
}

enum SharedContent {
  case url(URL)
  case page(SharedPage)
  case text(String)
  case image(Data)

  var link: URL? {
    switch self {
    case .url(let url): return url
    case .page(let page): return page.url
    case .text, .image: return nil
    }
  }
}
