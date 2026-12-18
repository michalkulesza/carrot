import SwiftUI

struct ShareBadgeView: View {
  let state: ShareState
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var popped = false

  private var fill: Color {
    switch state {
    case .saving, .signIn, .sessionExpired, .aiConsentRequired: return ShareTheme.badgeBrand
    case .saved, .savedOnDevice: return ShareTheme.badgeSuccess
    case .noLink: return ShareTheme.badgeNeutral
    case .rejected, .failed: return ShareTheme.badgeError
    }
  }

  var body: some View {
    ZStack {
      Circle().fill(fill)

      content
        .id(state)
        .transition(.opacity.combined(with: reduceMotion ? .identity : .scale(scale: 0.5)))
    }
    .frame(width: 52, height: 52)
    .padding(4)
    .background(ShareTheme.cardSurface, in: Circle())
    .shadow(color: fill.opacity(0.6), radius: 20, x: 0, y: 10)
    .scaleEffect(popped || reduceMotion ? 1 : 0.3)
    .opacity(popped ? 1 : 0)
    .animation(.spring(response: 0.4, dampingFraction: 0.7), value: state)
    .accessibilityHidden(true)
    .onAppear {
      let animation: Animation = reduceMotion
        ? .easeOut(duration: 0.25)
        : .spring(response: 0.45, dampingFraction: 0.55).delay(0.25)
      withAnimation(animation) { popped = true }
    }
  }

  @ViewBuilder
  private var content: some View {
    switch state {
    case .saving:
      SpinnerRing()
    case .saved, .savedOnDevice:
      SavedCheckmark()
    case .signIn, .sessionExpired:
      glyph("lock")
    case .aiConsentRequired:
      glyph("sparkles")
    case .noLink:
      glyph("link")
        .overlay(Capsule().fill(Color.white).frame(width: 3, height: 30).rotationEffect(.degrees(-45)))
    case .rejected, .failed:
      glyph("exclamationmark", weight: .heavy)
    }
  }

  private func glyph(_ name: String, weight: Font.Weight = .semibold) -> some View {
    Image(systemName: name)
      .font(.system(size: 24, weight: weight))
      .foregroundStyle(Color.white)
  }
}

private struct SpinnerRing: View {
  @State private var spinning = false

  var body: some View {
    ZStack {
      Circle().stroke(Color.white.opacity(0.2), lineWidth: 3)

      Circle()
        .trim(from: 0, to: 0.25)
        .stroke(Color.white, style: StrokeStyle(lineWidth: 3, lineCap: .round))
        .rotationEffect(.degrees(spinning ? 360 : 0))
    }
    .frame(width: 26, height: 26)
    .onAppear {
      withAnimation(.linear(duration: 0.8).repeatForever(autoreverses: false)) { spinning = true }
    }
  }
}

private struct CheckmarkShape: Shape {
  func path(in rect: CGRect) -> Path {
    let scale = rect.width / 24
    var path = Path()
    path.move(to: CGPoint(x: 5 * scale, y: 12.5 * scale))
    path.addLine(to: CGPoint(x: 9.5 * scale, y: 17 * scale))
    path.addLine(to: CGPoint(x: 19 * scale, y: 7 * scale))
    return path
  }
}

private struct SavedCheckmark: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var drawn = false

  var body: some View {
    CheckmarkShape()
      .trim(from: 0, to: reduceMotion || drawn ? 1 : 0)
      .stroke(Color.white, style: StrokeStyle(lineWidth: 3.2 * 28 / 24, lineCap: .round, lineJoin: .round))
      .frame(width: 28, height: 28)
      .onAppear {
        withAnimation(.easeOut(duration: 0.35).delay(0.15)) { drawn = true }
      }
  }
}
