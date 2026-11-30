import SwiftUI
import UIKit

enum ShareTheme {
  static let screenBackgroundUIColor = pair(light: 0xFBF8F4, dark: 0x14110E)

  static let screenBackground = Color(uiColor: screenBackgroundUIColor)
  static let cardSurface = color(light: 0xFFFFFF, dark: 0x26211C)
  static let cardRing = color(light: 0x1A1512, lightAlpha: 0.06, dark: 0xFFFFFF, darkAlpha: 0.08)
  static let cardShadow = color(light: 0x502810, lightAlpha: 0.35, dark: 0x000000, darkAlpha: 0.4)
  static let imagePlaceholder = color(light: 0xF3ECE4, dark: 0x332C26)
  static let imageGlyph = color(light: 0xD9CFC4, dark: 0x4A4037)
  static let linePlaceholder = color(light: 0xEFE7DF, dark: 0x3A332C)
  static let shimmerHighlight = color(light: 0xFBF7F2, dark: 0x3A322B)
  static let ink = color(light: 0x1C1C1E, dark: 0xF3EEE6)
  static let subtitle = color(light: 0x6B625B, dark: 0xB8AEA3)
  static let urlPath = color(light: 0x7D746D, dark: 0xA39A90)
  static let primaryFill = color(light: 0xCF6528, dark: 0xE8894A)
  static let primaryLabel = color(light: 0xFFFFFF, dark: 0x1A0F08)
  static let textButton = color(light: 0xA9521D, dark: 0xF0A06A)
  static let neutralFill = color(light: 0xEFEBE6, dark: 0x332C26)
  static let closeGlyph = color(light: 0x3A332E, dark: 0xDDD5CA)
  static let countdownTrack = color(light: 0xF1EEEA, dark: 0x3A332C)
  static let countdownNeutral = Color(hex: 0xB8AEA5)
  static let badgeBrand = color(light: 0xCF6528, dark: 0xE8894A)
  static let badgeSuccess = color(light: 0x1F7A3A, dark: 0x6FD08A)
  static let badgeNeutral = color(light: 0x8E8780, dark: 0x7D746D)
  static let badgeError = color(light: 0xB3261E, dark: 0xF2877F)
  static let logoTile = Color(hex: 0xCF6528)
  static let logoGlyph = Color(hex: 0xFCEBDD)
  static let queuedLabel = Color(hex: 0xA9521D)

  private static func pair(light: UInt32, lightAlpha: CGFloat = 1, dark: UInt32, darkAlpha: CGFloat = 1) -> UIColor {
    UIColor { traits in
      traits.userInterfaceStyle == .dark
        ? UIColor(hex: dark, alpha: darkAlpha)
        : UIColor(hex: light, alpha: lightAlpha)
    }
  }

  private static func color(light: UInt32, lightAlpha: CGFloat = 1, dark: UInt32, darkAlpha: CGFloat = 1) -> Color {
    Color(uiColor: pair(light: light, lightAlpha: lightAlpha, dark: dark, darkAlpha: darkAlpha))
  }
}

private extension UIColor {
  convenience init(hex: UInt32, alpha: CGFloat) {
    self.init(
      red: CGFloat((hex >> 16) & 0xFF) / 255,
      green: CGFloat((hex >> 8) & 0xFF) / 255,
      blue: CGFloat(hex & 0xFF) / 255,
      alpha: alpha
    )
  }
}

extension Color {
  init(hex: UInt32) {
    self.init(uiColor: UIColor(hex: hex, alpha: 1))
  }
}
