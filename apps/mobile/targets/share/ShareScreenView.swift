import SwiftUI

struct ShareScreenView: View {
  @ObservedObject var model: ShareModel
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var screenVisible = false
  @State private var cardEntered = false

  private var cardEntrance: Animation {
    reduceMotion ? .easeOut(duration: 0.25) : .timingCurve(0.2, 0.9, 0.3, 1.2, duration: 0.5)
  }

  var body: some View {
    ZStack {
      ShareTheme.screenBackground.ignoresSafeArea()

      VStack(spacing: 0) {
        ShareHeaderView(showsClose: model.state.showsClose, isDisabled: model.isFinished) {
          model.finish(openingApp: false)
        }

        GeometryReader { proxy in
          ScrollView {
            centerBlock
              .frame(maxWidth: .infinity, minHeight: proxy.size.height)
          }
          .scrollBounceBehavior(.basedOnSize)
        }

        ShareFooterView(model: model)
      }
    }
    .opacity(screenVisible ? 1 : 0)
    .animation(.easeInOut(duration: 0.25), value: model.state)
    .onAppear {
      withAnimation(.easeOut(duration: 0.25)) { screenVisible = true }
      withAnimation(cardEntrance) { cardEntered = true }
    }
  }

  private var centerBlock: some View {
    VStack(spacing: 34) {
      RecipeCardView(state: model.state, preview: model.preview)
        .opacity(cardEntered ? 1 : 0)
        .offset(y: cardEntered || reduceMotion ? 0 : 20)
        .scaleEffect(cardEntered || reduceMotion ? 1 : 0.96)

      ShareTextBlock(state: model.state)
    }
    .padding(.horizontal, 24)
  }
}

private struct ShareTextBlock: View {
  let state: ShareState

  var body: some View {
    VStack(spacing: 8) {
      Text(state.title)
        .font(.title.weight(.heavy))
        .tracking(-0.7)
        .foregroundStyle(ShareTheme.ink)

      Text(state.subtitle)
        .font(.callout)
        .lineSpacing(4)
        .foregroundStyle(ShareTheme.subtitle)
        .frame(maxWidth: 320)
    }
    .multilineTextAlignment(.center)
    .fixedSize(horizontal: false, vertical: true)
    .accessibilityElement(children: .combine)
  }
}
