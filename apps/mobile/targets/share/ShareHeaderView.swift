import SwiftUI

struct ShareHeaderView: View {
  let showsClose: Bool
  let isDisabled: Bool
  let onClose: () -> Void

  var body: some View {
    HStack {
      ShareLogoView()

      Spacer()

      if showsClose {
        Button(action: onClose) {
          Image(systemName: "xmark")
            .font(.system(size: 12, weight: .bold))
            .foregroundStyle(ShareTheme.closeGlyph)
            .frame(width: 32, height: 32)
            .background(ShareTheme.neutralFill, in: Circle())
        }
        .disabled(isDisabled)
        .accessibilityLabel("button.close")
        .transition(.opacity)
      } else {
        Color.clear.frame(width: 32, height: 32)
      }
    }
    .padding(.top, 20)
    .padding(.horizontal, 20)
  }
}

private struct ShareLogoView: View {
  var body: some View {
    HStack(spacing: 8) {
      Image(systemName: "bookmark")
        .font(.system(size: 12, weight: .semibold))
        .foregroundStyle(ShareTheme.logoGlyph)
        .frame(width: 24, height: 24)
        .background(ShareTheme.logoTile, in: RoundedRectangle(cornerRadius: 7, style: .continuous))

      Text(verbatim: "carrot")
        .font(.headline.weight(.heavy))
        .tracking(-0.34)
        .foregroundStyle(ShareTheme.ink)
    }
    .accessibilityHidden(true)
  }
}
