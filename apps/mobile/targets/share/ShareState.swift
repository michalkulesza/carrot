import Foundation

enum ShareState: Equatable {
  case saving
  case saved
  case signIn
  case sessionExpired
  case noLink
  case rejected
  case aiConsentRequired
  case failed

  var title: String {
    switch self {
    case .saving: return NSLocalizedString("saving.title", comment: "")
    case .saved: return NSLocalizedString("saved.title", comment: "")
    case .signIn, .sessionExpired: return NSLocalizedString("signIn.title", comment: "")
    case .noLink: return NSLocalizedString("noLink.title", comment: "")
    case .rejected: return NSLocalizedString("rejected.title", comment: "")
    case .aiConsentRequired: return NSLocalizedString("aiConsentRequired.title", comment: "")
    case .failed: return NSLocalizedString("failed.title", comment: "")
    }
  }

  var subtitle: String {
    switch self {
    case .saving: return NSLocalizedString("saving.subtitle", comment: "")
    case .saved: return NSLocalizedString("saved.subtitle", comment: "")
    case .signIn: return NSLocalizedString("signIn.subtitle", comment: "")
    case .sessionExpired: return NSLocalizedString("sessionExpired.subtitle", comment: "")
    case .noLink: return NSLocalizedString("noLink.subtitle", comment: "")
    case .rejected: return NSLocalizedString("rejected.subtitle", comment: "")
    case .aiConsentRequired: return NSLocalizedString("aiConsentRequired.subtitle", comment: "")
    case .failed: return NSLocalizedString("failed.subtitle", comment: "")
    }
  }

  var countdownDuration: TimeInterval? {
    switch self {
    case .saved: return 3
    case .noLink, .rejected, .failed: return 2
    case .saving, .signIn, .sessionExpired, .aiConsentRequired: return nil
    }
  }

  var showsClose: Bool {
    switch self {
    case .signIn, .sessionExpired, .aiConsentRequired, .noLink, .rejected, .failed: return true
    case .saving, .saved: return false
    }
  }

  var showsActions: Bool {
    self == .signIn || self == .sessionExpired || self == .aiConsentRequired
  }

  var shimmers: Bool {
    self == .saving || self == .saved
  }

  var dimsCard: Bool {
    self == .signIn || self == .aiConsentRequired || self == .noLink || self == .rejected || self == .failed
  }

  var showsQueuedPill: Bool {
    self == .sessionExpired
  }
}
