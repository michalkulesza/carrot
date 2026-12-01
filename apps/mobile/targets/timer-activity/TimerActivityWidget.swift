import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

@main
struct TimerActivityBundle: WidgetBundle {
  var body: some Widget {
    TimerActivityWidget()
  }
}

private let maxChipSlots = 3
private let lockScreenBackground = Color(red: 0xC2 / 255, green: 0x41 / 255, blue: 0x0C / 255)

private func formatRemaining(_ seconds: Int) -> String {
  let clamped = max(0, seconds)
  let hours = clamped / 3600
  let minutes = (clamped % 3600) / 60
  let secs = clamped % 60
  if hours > 0 { return String(format: "%d:%02d:%02d", hours, minutes, secs) }
  return String(format: "%d:%02d", minutes, secs)
}

private func deepLinkURL(_ item: TimerItem?) -> URL? {
  item.flatMap { URL(string: $0.deepLink) }
}

private struct TimerCountdownText: View {
  let item: TimerItem

  var body: some View {
    if item.isRunning, let endDate = item.endDate {
      Text(timerInterval: Date()...endDate, countsDown: true)
        .monospacedDigit()
    } else {
      Text(formatRemaining(item.remainingSeconds))
        .monospacedDigit()
    }
  }
}

private struct TimerControls: View {
  let item: TimerItem
  let accent: Color

  var body: some View {
    if #available(iOS 17.0, *) {
      HStack(spacing: 8) {
        if item.isRunning {
          Button(intent: PauseTimerIntent(timerId: item.id)) {
            Image(systemName: "pause.fill").frame(width: 20, height: 20)
          }
        } else if !item.isRunning {
          Button(intent: ResumeTimerIntent(timerId: item.id)) {
            Image(systemName: "play.fill").frame(width: 20, height: 20)
          }
        }
        Button(intent: CancelTimerIntent(timerId: item.id)) {
          Image(systemName: "xmark").frame(width: 20, height: 20)
        }
      }
      .buttonStyle(.bordered)
      .buttonBorderShape(.circle)
      .controlSize(.small)
      .tint(accent)
    }
  }
}

private struct HeroHeader: View {
  let item: TimerItem
  let accent: Color

  var body: some View {
    let title = "\(item.recipeTitle) · \(item.stepLabel)"

    HStack(spacing: 8) {
      if let url = deepLinkURL(item) {
        Link(destination: url) { heroTitle(title) }
      } else {
        heroTitle(title)
      }
      TimerControls(item: item, accent: accent)
    }
  }

  private func heroTitle(_ title: String) -> some View {
    Text(title)
      .font(.subheadline)
      .fontWeight(.semibold)
      .lineLimit(1)
      .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct TimerChip: View {
  let item: TimerItem

  var body: some View {
    if let url = deepLinkURL(item) {
      Link(destination: url) { content }
    } else {
      content
    }
  }

  private var content: some View {
    HStack(spacing: 4) {
      if !item.isRunning {
        Image(systemName: "pause.fill")
      }
      Text(item.stepLabel)
        .lineLimit(1)
        .truncationMode(.tail)
      TimerCountdownText(item: item)
        .lineLimit(1)
        .frame(maxWidth: 56, alignment: .leading)
        .layoutPriority(1)
    }
    .font(.caption)
    .fontWeight(.semibold)
    .padding(.horizontal, 8)
    .padding(.vertical, 4)
    .background(.white.opacity(0.2), in: Capsule())
  }
}

private struct OverflowChip: View {
  let text: String

  var body: some View {
    Text(text)
      .font(.caption)
      .fontWeight(.semibold)
      .lineLimit(1)
      .padding(.horizontal, 8)
      .padding(.vertical, 4)
      .background(.white.opacity(0.2), in: Capsule())
  }
}

private struct TimerChips: View {
  let timers: [TimerItem]
  let moreFormat: String

  var body: some View {
    let overflows = timers.count > maxChipSlots
    let visible = Array(timers.prefix(overflows ? maxChipSlots - 1 : maxChipSlots))
    let hidden = timers.count - visible.count

    HStack(spacing: 6) {
      ForEach(visible) { item in
        TimerChip(item: item)
      }
      if hidden > 0 {
        OverflowChip(text: moreFormat.replacingOccurrences(of: "{{count}}", with: "\(hidden)"))
      }
      Spacer(minLength: 0)
    }
  }
}

private struct TimerSummary: View {
  let state: TimerAttributes.ContentState
  let accent: Color

  var body: some View {
    let ordered = state.sorted().timers

    if let hero = ordered.first {
      VStack(alignment: .leading, spacing: 4) {
        HeroHeader(item: hero, accent: accent)
        TimerCountdownText(item: hero)
          .font(.system(size: 28, weight: .semibold))
          .foregroundStyle(hero.isRunning ? HierarchicalShapeStyle.primary : HierarchicalShapeStyle.secondary)
          .frame(maxWidth: .infinity, alignment: .leading)
        if ordered.count > 1 {
          TimerChips(timers: Array(ordered.dropFirst()), moreFormat: state.moreFormat)
            .padding(.top, 4)
        }
      }
    }
  }
}

private struct HeadlineCountdown: View {
  let state: TimerAttributes.ContentState

  var body: some View {
    if let item = state.headline(at: Date()) {
      TimerCountdownText(item: item)
    }
  }
}

struct TimerActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: TimerAttributes.self) { context in
      TimerSummary(state: context.state, accent: .white)
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .foregroundStyle(.white)
        // The tint alone is drawn slightly translucent; the solid fill keeps the card opaque.
        .background(lockScreenBackground)
        .activityBackgroundTint(lockScreenBackground)
        .activitySystemActionForegroundColor(.white)
        .widgetURL(deepLinkURL(context.state.headline(at: Date())))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.bottom) {
          TimerSummary(state: context.state, accent: .orange)
        }
      } compactLeading: {
        Image(systemName: "timer")
          .foregroundStyle(.orange)
      } compactTrailing: {
        HeadlineCountdown(state: context.state)
          .frame(maxWidth: 52)
      } minimal: {
        HeadlineCountdown(state: context.state)
          .frame(maxWidth: 40)
      }
      .widgetURL(deepLinkURL(context.state.headline(at: Date())))
    }
  }
}
