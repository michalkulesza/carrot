import SwiftUI

struct ShimmerFill: View {
  let base: Color
  let isAnimating: Bool
  let duration: TimeInterval
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var sweeping = false

  private let bandFraction: CGFloat = 0.6

  var body: some View {
    GeometryReader { proxy in
      base
        .overlay(alignment: .leading) {
          if isAnimating && !reduceMotion {
            LinearGradient(
              colors: [base, ShareTheme.shimmerHighlight, base],
              startPoint: .leading,
              endPoint: .trailing
            )
            .frame(width: proxy.size.width * bandFraction)
            .offset(x: sweeping ? proxy.size.width : -proxy.size.width * bandFraction)
          }
        }
        .clipped()
    }
    .onAppear {
      withAnimation(.linear(duration: duration).repeatForever(autoreverses: false)) { sweeping = true }
    }
  }
}
