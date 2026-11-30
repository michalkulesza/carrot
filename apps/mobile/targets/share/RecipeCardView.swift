import SwiftUI

struct RecipeCardView: View {
  let state: ShareState
  let preview: SharedPreview?

  private let cornerRadius: CGFloat = 28
  private let imageShape = UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous)

  private var contentOpacity: Double {
    state.dimsCard ? 0.55 : 1
  }

  private var sharedImage: UIImage? {
    if case .image(let image) = preview { return image }
    return nil
  }

  var body: some View {
    VStack(spacing: 0) {
      imageArea
        .zIndex(1)

      cardBody
    }
    .background(
      RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        .fill(ShareTheme.cardSurface)
        .overlay(
          RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
            .strokeBorder(ShareTheme.cardRing, lineWidth: 1)
        )
        .shadow(color: ShareTheme.cardShadow, radius: 30, x: 0, y: 30)
    )
    .frame(maxWidth: .infinity)
    .accessibilityHidden(preview == nil)
  }

  private var imageArea: some View {
    ZStack {
      ShimmerFill(base: ShareTheme.imagePlaceholder, isAnimating: state.shimmers, duration: 1.6)
        .clipShape(imageShape)

      if let sharedImage {
        Image(uiImage: sharedImage)
          .resizable()
          .scaledToFill()
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .clipped()
          .clipShape(imageShape)
          .opacity(contentOpacity)
      } else {
        Image(systemName: "photo")
          .font(.system(size: 44, weight: .light))
          .foregroundStyle(ShareTheme.imageGlyph)
          .opacity(contentOpacity)
      }
    }
    .frame(height: 200)
    .overlay(alignment: .topLeading) {
      if state.showsQueuedPill {
        QueuedPill().padding(14)
      }
    }
    .overlay(alignment: .bottomTrailing) {
      ShareBadgeView(state: state)
        .padding(.trailing, 14)
        .offset(y: 26)
    }
    .accessibilityHidden(true)
  }

  private var cardBody: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let preview {
        SourceRow(preview: preview)
      }

      PlaceholderLine(fraction: 0.92, isAnimating: state.shimmers)
      PlaceholderLine(fraction: 0.78, isAnimating: state.shimmers)
      PlaceholderLine(fraction: 0.85, isAnimating: state.shimmers)
      PlaceholderLine(fraction: 0.6, isAnimating: state.shimmers)
    }
    .padding(.horizontal, 20)
    .padding(.vertical, 22)
    .frame(maxWidth: .infinity, alignment: .leading)
    .opacity(contentOpacity)
  }
}

private struct SourceRow: View {
  let preview: SharedPreview

  var body: some View {
    switch preview {
    case .link(let link):
      LinkRow(link: link)
    case .text(let firstLine):
      LabelRow(symbol: "text.alignleft", label: Text(firstLine).font(.subheadline).foregroundStyle(ShareTheme.ink))
    case .image:
      LabelRow(
        symbol: "photo",
        label: Text("source.image").font(.subheadline.weight(.semibold)).foregroundStyle(ShareTheme.ink)
      )
    }
  }
}

private struct LabelRow<Label: View>: View {
  let symbol: String
  let label: Label

  var body: some View {
    HStack(spacing: 8) {
      Image(systemName: symbol)
        .font(.system(size: 18))
        .foregroundStyle(ShareTheme.urlPath)

      label
        .lineLimit(1)
        .truncationMode(.tail)
    }
    .padding(.bottom, 4)
  }
}

private struct LinkRow: View {
  let link: SharedLink

  private var text: AttributedString {
    var host = AttributedString(link.host)
    host.font = .subheadline.weight(.semibold)
    host.foregroundColor = ShareTheme.ink

    var path = AttributedString(link.path)
    path.font = .subheadline
    path.foregroundColor = ShareTheme.urlPath

    return host + path
  }

  var body: some View {
    LabelRow(symbol: "link", label: Text(text))
  }
}

private struct PlaceholderLine: View {
  let fraction: CGFloat
  let isAnimating: Bool

  var body: some View {
    GeometryReader { proxy in
      ShimmerFill(base: ShareTheme.linePlaceholder, isAnimating: isAnimating, duration: 1.4)
        .frame(width: proxy.size.width * fraction)
        .clipShape(RoundedRectangle(cornerRadius: 5, style: .continuous))
    }
    .frame(height: 10)
    .accessibilityHidden(true)
  }
}

private struct QueuedPill: View {
  var body: some View {
    HStack(spacing: 6) {
      Circle()
        .fill(ShareTheme.primaryFill)
        .frame(width: 7, height: 7)

      Text("badge.queued")
        .font(.caption.bold())
        .foregroundStyle(ShareTheme.queuedLabel)
    }
    .padding(.vertical, 5)
    .padding(.horizontal, 10)
    .background(Color.white.opacity(0.9), in: Capsule())
  }
}
