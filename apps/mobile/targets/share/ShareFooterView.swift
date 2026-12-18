import SwiftUI

struct ShareFooterView: View {
  @ObservedObject var model: ShareModel

  private var bottomPadding: CGFloat {
    model.state.showsActions ? 30 : 34
  }

  var body: some View {
    VStack(spacing: 0) {
      footerContent
    }
    .frame(maxWidth: .infinity)
    .padding(.horizontal, 20)
    .padding(.bottom, bottomPadding)
    .overlay(alignment: .bottom) {
      if let duration = model.countdownDuration {
        CountdownBar(duration: duration, fill: countdownFill)
          .id(model.state)
          .padding(.horizontal, 28)
          .padding(.bottom, 16)
      }
    }
  }

  private var countdownFill: Color {
    switch model.state {
    case .saved, .savedOnDevice: return ShareTheme.badgeSuccess
    case .rejected, .failed: return ShareTheme.badgeError
    default: return ShareTheme.countdownNeutral
    }
  }

  @ViewBuilder
  private var footerContent: some View {
    switch model.state {
    case .saving:
      Color.clear.frame(height: 54)
    case .saved, .savedOnDevice:
      FooterButton(title: "button.done", style: .primary, isDisabled: model.isFinished) {
        model.finish(openingApp: false)
      }
    case .signIn, .sessionExpired, .aiConsentRequired:
      FooterButton(title: "button.openApp", style: .primary, isDisabled: model.isFinished) {
        model.finish(openingApp: true)
      }
      FooterButton(title: "button.notNow", style: .text, isDisabled: model.isFinished) {
        model.finish(openingApp: false)
      }
    case .noLink, .rejected, .failed:
      FooterButton(title: "button.close", style: .neutral, isDisabled: model.isFinished) {
        model.finish(openingApp: false)
      }
    }
  }
}

private struct FooterButton: View {
  enum Style { case primary, neutral, text }

  let title: LocalizedStringKey
  let style: Style
  let isDisabled: Bool
  let action: () -> Void

  private var isText: Bool { style == .text }

  private var labelColor: Color {
    switch style {
    case .primary: return ShareTheme.primaryLabel
    case .neutral: return ShareTheme.ink
    case .text: return ShareTheme.textButton
    }
  }

  private var fillColor: Color {
    switch style {
    case .primary: return ShareTheme.primaryFill
    case .neutral: return ShareTheme.neutralFill
    case .text: return .clear
    }
  }

  var body: some View {
    Button(action: action) {
      Text(title)
        .font(isText ? .subheadline.weight(.semibold) : .headline)
        .foregroundStyle(labelColor)
        .frame(maxWidth: .infinity)
        .frame(height: isText ? 44 : 54)
        .background(fillColor, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .contentShape(Rectangle())
    }
    .buttonStyle(PressedOpacityStyle())
    .disabled(isDisabled)
  }
}

private struct PressedOpacityStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.opacity(configuration.isPressed ? 0.7 : 1)
  }
}

private struct CountdownBar: View {
  let duration: TimeInterval
  let fill: Color
  @State private var progress: CGFloat = 1

  var body: some View {
    Capsule()
      .fill(ShareTheme.countdownTrack)
      .frame(height: 3)
      .overlay {
        Capsule()
          .fill(fill)
          .scaleEffect(x: progress, y: 1, anchor: .leading)
      }
      .accessibilityHidden(true)
      .onAppear {
        withAnimation(.linear(duration: duration)) { progress = 0 }
      }
  }
}
