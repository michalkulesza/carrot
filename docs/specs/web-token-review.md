# Web design-token review

Review only; no code was changed. Scope: `apps/web/src` (Tailwind v4.3.0; every token lives in `apps/web/src/index.css`; `tailwind.config.js` is empty). Written 2026-12-16 against branch `web-redesign` at `3ff41a7f`.

**How the numbers were produced.** Node scripts regex over every `.ts/.tsx` under `apps/web/src` (tests excluded from the hardcoded sweep; `index.css` excluded from usage counts). Utility forms counted per colour token: `bg- text- border(-x/y/t/b/l/r/s/e)- ring- ring-offset- from- via- to- fill- stroke- outline- divide- shadow- decoration- accent- caret- placeholder-`, with any variant prefix (`hover:`, `dark:`, `lg:`) and any opacity suffix (`/50`) counted as a hit, plus literal `--color-x` / `--elevation-x` strings (`var()` in TSX). Sizes, radii, tracking, containers use `text- rounded- tracking- max-w-/w-`. Caveats: aisle (18) and platform (8) colours are built with template strings (`var(--color-aisle-${token}-bg)` in `pages/ShoppingListPage/aisles.ts`, `components/AddRecipeModal/importSources.ts`), so their literal counts are 0 although all 6 aisles are live; tokens consumed only by other CSS rules in `index.css` (scrollbar, step-highlight) show 0 in TSX. Contrast ratios are WCAG 2.x relative luminance; semi-transparent backgrounds composited over `surface-raised`.

## Implementation decisions (2026-12-16)

Scope: every step of section 13. Where these decisions differ from the proposals below, these win.

**Stage 1, no visible change:** steps 1, 2, 3, 6, 9, 14 and the leftover of 5. Must be proven with before/after screenshots.
**Stage 2, visible:** steps 4, 7, 8, 10, 11, 12, 13, 15, then the lint rule.

- **Text sizes are in rem, not px,** so they follow the browser's font-size setting. Final scale: `micro` 10, `label` 11, `xs` 12, `meta` 13, `sm` 14, `body` 15, `input` 16, `subtitle` 17, `title` 22, `display` 28. `caption` and `body-sm` go; Tailwind `text-xs` / `text-sm` stay.
- **Editable fields stay at 16px on phones** (`text-input`). iOS Safari zooms the page when a focused field is under 16px. This overrides "`text-base` -> `body`" for `input`, `textarea` and `select`.
- `text-xl` (20): headings become `title`, everything else `subtitle`. `text-3xl` / `text-4xl`: `display`, except cook mode's step text, which must be readable from a distance and keeps a large size behind a named token.
- **Avatar initials** (8px) become `micro` only if two letters fit the 20px circle.
- **Weights:** 650 becomes `semibold`, 750 becomes `bold`.
- **Radii:** the six-step scale of 5.3 (4, 8, 12, 16, 20, 28, full), under Tailwind names plus `card` and `sheet`.
- **Letter spacing:** `caps`, `brand`, `display`, `title`. `tracking-wide` becomes `caps` on uppercase text and is removed elsewhere.
- **Breakpoints:** drop `xs` and `tablet`.
- **Colours:** the palette of 1.4. Merges must keep every pair in `tests/contrast.test.cjs` passing. `input-border`, `member-ink` and `toggle-off` stay as they are.
- **Exempt:** `Auth/FeatureOrbit/cards` (illustrations), print stylesheets, SVG mask values, brand and platform marks. The lint rule lists them explicitly.
- `theme.ts` must mirror `surface-page`; a test checks it.

## 0. Headline numbers

| # | Finding | Number |
|---|---|---|
| 1 | Colour tokens defined | 130 light, 125 dark overrides (5 light-only: `success-check, fat, carbs, get-app-backdrop, source-image-solid`) |
| 2 | Colour tokens with <=3 uses | 87 of 130; 32 are used exactly once |
| 3 | Colour tokens with 0 uses | 4: `note-ink` (value-identical to `allergen-ink`), `protein-track`, `fat-track`, `carbs-track`; elevation `menu` also 0 |
| 4 | Exact duplicate values, light | 21 groups, e.g. `#ffffff` on 9 tokens, `#1c1511` on 5, `#ece9e5` on 4, `#f4f2ef` on 3; dark has 16 groups (`surface-card = surface-raised`) |
| 5 | Font sizes | 169 arbitrary `text-[Npx]` (22 distinct sizes, 20 folders) plus 478 Tailwind `text-xs/sm/base/...`; tokens `text-caption` (12) and `text-body-sm` (14) have 1 and 2 uses and duplicate `text-xs` (145) / `text-sm` (209) |
| 6 | Half-pixel size tokens | 4 (`label-lg, caption-lg, meta-lg, body-sm-lg`) = 27 uses, plus 7 more half sizes as arbitrary values (12.5 x16, 11.5 x5, 15.5 x4, 13.5 x3, 10.5 x2, 14.5, 9.5) |
| 7 | Radii | 119 arbitrary `rounded-[..]` (14 distinct values; 10px x31, 14px x23, 13px x14, 9px x13, 11px x8) vs 58 uses of the 8 radius tokens; 19 distinct radii in total |
| 8 | Contrast (AA text 4.5:1) | light: `ink-tertiary` (153 uses) 4.32 / 4.20 / 3.85 on page / card / control; `ink-placeholder` 2.33-2.77; `menu-muted` 3.15-3.42; white initials on `member-a/b/c` 4.04 / 3.46 / 2.59. Dark: white on `member-a/b/c` 3.01 / 2.48 / 3.01 |
| 9 | Motion | 37 hardcoded `duration-*` (300 x14, 200 x13, 150 x7, 500 x2, 1000 x1), 132 `transition-colors` on the implicit 150ms, the same cubic-bezier written 3 times, 12 hardcoded JS/CSS animation durations (0.12-0.4 s); no motion tokens exist |
| 10 | Hardcoded values outside tokens | 607 arbitrary text/radius/size/tracking/leading/shadow/colour values; RecipeDetailModal 172, RecipesPage 97, MealPlanPage 75, AddRecipeModal 48, Auth 47 (first six categories). The redesigned HomePage, SettingsPage, ShoppingListPage are nearly clean (only `shadow-[]` x5 plus dynamic inline `style`) |

## 1. Colours

### 1.1 Current tokens and usage

Dark column is the `[data-theme='dark']` override; "(same)" = no dark override, light value applies in dark. "Utility uses" counts every class form; "dyn" = used via template string.

**Surfaces and controls**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| surface-page | #fbf8f4 | #14100d | 4 | 0 | 4 |
| surface-card | #f7f5f2 | #1f1a16 | 29 | 0 | 24 |
| surface-raised | #ffffff | #1f1a16 | 136 | 3 | 93 |
| surface-overlay | #ffffff | #26201b | 4 | 0 | 4 |
| control | #efebe6 | #2a231f | 142 | 2 | 106 |
| control-hover | #e6e0d9 | #342c27 | 44 | 2 | 42 |
| divider | #e6dfd6 | rgba(255, 255, 255, 0.08) | 21 | 1 | 21 |
| line | #e8e2db | rgba(255, 255, 255, 0.1) | 119 | 8 | 85 |
| line-strong | #d6cec5 | rgba(255, 255, 255, 0.16) | 20 | 3 | 22 |

**Ink**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| ink | #1c1c1e | #f2ede7 | 176 | 0 | 124 |
| ink-body | #3a332e | #d8d0c8 | 43 | 0 | 35 |
| ink-secondary | #6b625b | #a39a92 | 142 | 0 | 100 |
| ink-tertiary | #7d746d | #9a918a | 153 | 0 | 100 |
| ink-placeholder | #a39a92 | #948b84 | 50 | 1 | 39 |
| ink-inverse | #ffffff | #1c1511 | 2 | 0 | 2 |

**Action**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| action | #bb5b24 | #cf6528 | 226 | 9 | 147 |
| action-hover | #a75120 | #e3773c | 26 | 0 | 25 |
| action-foreground | #ffffff | #1c1511 | 47 | 2 | 45 |
| action-ink | #a9521d | #f3a673 | 81 | 0 | 62 |
| action-tint | #fcebdd | rgba(207, 101, 40, 0.16) | 48 | 1 | 35 |
| action-tint-ink | #7e3c14 | #f3a673 | 14 | 0 | 10 |

**Status (note/allergen/danger/success)**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| note | #fff7e8 | rgba(242, 169, 59, 0.12) | 6 | 0 | 6 |
| note-ink | #7a4e00 | #f2c46b | 0 **0** | 0 | 0 |
| allergen | #fff2d1 | rgba(242, 169, 59, 0.18) | 16 | 0 | 12 |
| allergen-ink | #7a4e00 | #f2c46b | 27 | 0 | 19 |
| danger-ink | #b3261e | #f2b8b5 | 32 | 0 | 26 |
| danger-tint | #fbe4e1 | rgba(179, 38, 30, 0.24) | 14 | 0 | 13 |
| success-ink | #1f7a3a | #7dd69a | 16 | 0 | 13 |
| success-tint | #e3f5e7 | rgba(52, 168, 83, 0.18) | 11 | 1 | 8 |
| success-check | #34a853 | (same) | 19 | 1 | 13 |

**Sidebar**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| sidebar-from | #ece9e5 | #1d1814 | 1 | 0 | 1 |
| sidebar-to | #e3dfda | #17120f | 1 | 0 | 1 |
| sidebar-ink | #26201c | #ede6df | 7 | 0 | 5 |
| sidebar-icon | #776e67 | #9c928a | 6 | 0 | 5 |
| sidebar-border | rgba(28, 28, 30, 0.06) | rgba(255, 255, 255, 0.06) | 1 | 0 | 1 |
| sidebar-active | #1c1511 | #f2ede7 | 2 | 0 | 1 |
| sidebar-active-ink | #f7f2ec | #1c1511 | 2 | 0 | 1 |
| sidebar-active-icon | #f3a673 | #a9521d | 1 | 0 | 1 |
| sidebar-hover | rgba(28, 21, 17, 0.06) | rgba(255, 255, 255, 0.06) | 4 | 0 | 4 |
| sidebar-card | rgba(255, 255, 255, 0.6) | rgba(255, 255, 255, 0.06) | 6 | 0 | 5 |
| sidebar-ring | #ffffff | #1d1814 | 1 | 0 | 1 |

**Tonight / home-tonight**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| tonight | #1c1511 | #2a221c | 5 | 0 | 3 |
| tonight-ink | #f7f2ec | #f2ede7 | 14 | 0 | 4 |
| tonight-muted | #b3a99f | #a39a92 | 4 | 0 | 3 |
| home-tonight | #ffffff | #3a322c | 4 | 0 | 2 |
| home-tonight-ink | #1c1c1e | #f2ede7 | 3 | 0 | 3 |
| home-tonight-muted | #6b625b | #b3a99f | 3 | 0 | 3 |
| home-tonight-control | #efebe6 | rgba(255, 255, 255, 0.12) | 3 | 0 | 3 |
| home-tonight-control-hover | #e6e0d9 | rgba(255, 255, 255, 0.18) | 1 | 0 | 1 |
| tonight-danger | #ff8a80 | #ff8a80 | 1 | 0 | 1 |

**Search / dialog / menu surfaces**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| search-panel-from | #f4f2ef | #26201b | 1 | 0 | 1 |
| search-panel-to | #ece9e5 | #1e1915 | 1 | 0 | 1 |
| search-row-active | rgba(28, 21, 17, 0.06) | rgba(255, 255, 255, 0.06) | 2 | 0 | 2 |
| search-highlight | rgba(207, 101, 40, 0.22) | rgba(207, 101, 40, 0.22) | 0 | 1 | 1 |
| search-field | #ffffff | #211b17 | 4 | 0 | 2 |
| search-skeleton | #e0d9d1 | #2a231f | 1 | 2 | 1 |
| search-skeleton-shine | #eee8e1 | #3a312b | 0 | 1 | 1 |
| dialog-from | #f4f2ef | #26201b | 2 | 0 | 2 |
| dialog-to | #ece9e5 | #1e1915 | 1 | 0 | 1 |
| menu-from | #f4f2ef | #2a2420 | 1 | 0 | 1 |
| menu-to | #ece9e5 | #211c18 | 1 | 0 | 1 |
| menu-ink | #26201c | #f2ede7 | 3 | 0 | 2 |
| menu-muted | #8a817a | #a8a099 | 9 | 0 | 3 |
| menu-hover | rgba(28, 21, 17, 0.07) | rgba(255, 255, 255, 0.08) | 3 | 0 | 1 |
| menu-separator | rgba(28, 28, 30, 0.08) | rgba(255, 255, 255, 0.08) | 2 | 0 | 2 |
| menu-segment | #ffffff | rgba(255, 255, 255, 0.14) | 2 | 0 | 2 |
| menu-segment-ink | #1c1c1e | #f2ede7 | 2 | 0 | 2 |
| menu-danger | #b3261e | #ff8a7a | 2 | 0 | 1 |
| dialog-tile | rgba(255, 255, 255, 0.7) | rgba(255, 255, 255, 0.05) | 1 | 0 | 1 |
| dialog-tile-hover | #ffffff | rgba(255, 255, 255, 0.09) | 1 | 0 | 1 |

**Rows, bars, toggle, scrollbar, fill-strong, members**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| row-hover | #fff8f2 | rgba(207, 101, 40, 0.1) | 6 | 0 | 4 |
| bar-track | #f1ece6 | rgba(255, 255, 255, 0.08) | 2 | 0 | 2 |
| row-active | #f1eeea | rgba(255, 255, 255, 0.08) | 2 | 0 | 1 |
| row-active-ring | #1c1511 | rgba(255, 255, 255, 0.4) | 0 | 1 | 1 |
| toggle-off | #d6cec5 | #7a716a | 2 | 0 | 2 |
| scrollbar-thumb | rgba(28, 21, 17, 0.2) | rgba(255, 255, 255, 0.18) | 0 **0** | 0 | 0 |
| scrollbar-thumb-hover | rgba(28, 21, 17, 0.38) | rgba(255, 255, 255, 0.32) | 0 **0** | 0 | 0 |
| fill-strong | #1c1511 | #f2ede7 | 29 | 2 | 16 |
| fill-strong-ink | #f7f2ec | #1c1511 | 11 | 0 | 11 |
| fill-strong-icon | #f3a673 | #a9521d | 1 | 0 | 1 |
| member-a | #4a7be0 | #6a93ea | 1 | 0 | 1 |
| member-b | #3f9b62 | #4fb878 | 1 | 0 | 1 |
| member-c | #e8894a | #e3773c | 1 | 0 | 1 |
| get-app-backdrop | #1c1511 | (same) | 1 | 0 | 1 |
| step-highlight | oklch(0.97 0.05 85) | rgba(242, 169, 59, 0.2) | 0 **0** | 0 | 0 |

**Macros**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| protein | #7c5ce0 | #9b83f0 | 2 | 1 | 3 |
| protein-ink | #5b3fc4 | #b9a8f7 | 1 | 0 | 1 |
| protein-track | #eeebfa | rgba(124, 92, 224, 0.2) | 0 **0** | 0 | 0 |
| fat | #f2a93b | (same) | 5 | 1 | 5 |
| fat-ink | #b97a12 | #f2c46b | 1 | 0 | 1 |
| fat-track | #fcf0dc | rgba(242, 169, 59, 0.18) | 0 **0** | 0 | 0 |
| carbs | #e8894a | (same) | 2 | 1 | 3 |
| carbs-ink | #a9521d | #f3a673 | 2 | 0 | 2 |
| carbs-track | #fbe9dc | rgba(232, 137, 74, 0.18) | 0 **0** | 0 | 0 |

**Aisles (used dynamically via template strings in ShoppingListPage/aisles.ts)**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| aisle-produce-bg | #e5f4ea | rgba(63, 155, 98, 0.18) | 0 (dyn) | 0 | 0 |
| aisle-produce-fg | #2f7a4a | #7dd69a | 0 (dyn) | 0 | 0 |
| aisle-produce-dot | #3f9b62 | #4fb878 | 0 (dyn) | 0 | 0 |
| aisle-meat-bg | #fde8e8 | rgba(212, 84, 84, 0.2) | 0 (dyn) | 0 | 0 |
| aisle-meat-fg | #a83434 | #f2a0a0 | 0 (dyn) | 0 | 0 |
| aisle-meat-dot | #d45454 | #e06b6b | 0 (dyn) | 0 | 0 |
| aisle-dairy-bg | #e6eefd | rgba(74, 123, 224, 0.2) | 0 (dyn) | 0 | 0 |
| aisle-dairy-fg | #2b5bc4 | #9bb8f5 | 0 (dyn) | 0 | 0 |
| aisle-dairy-dot | #4a7be0 | #6a93ea | 0 (dyn) | 0 | 0 |
| aisle-pantry-bg | #fef3dc | rgba(240, 164, 58, 0.18) | 0 (dyn) | 0 | 0 |
| aisle-pantry-fg | #9a5508 | #f2c46b | 0 (dyn) | 0 | 0 |
| aisle-pantry-dot | #f0a43a | #f0a43a | 0 (dyn) | 0 | 0 |
| aisle-frozen-bg | #e3f5f8 | rgba(59, 175, 196, 0.18) | 0 (dyn) | 0 | 0 |
| aisle-frozen-fg | #1b6b7b | #7fd3e3 | 0 (dyn) | 0 | 0 |
| aisle-frozen-dot | #3bafc4 | #3bafc4 | 0 (dyn) | 0 | 0 |
| aisle-other-bg | #f1eff5 | rgba(140, 138, 153, 0.18) | 0 (dyn) | 0 | 0 |
| aisle-other-fg | #4a4858 | #c4c2d0 | 0 (dyn) | 0 | 0 |
| aisle-other-dot | #8c8a99 | #a09eae | 0 (dyn) | 0 | 0 |

**Import sources and platforms**

| Token | Light | Dark | Utility uses | var() uses | Files |
|---|---|---|---:|---:|---:|
| source-url-title | #7a3a12 | #f3a673 | 0 | 1 | 1 |
| source-text-title | #1e5634 | #7dd69a | 0 | 1 | 1 |
| source-image-tile | #eeeafe | rgba(124, 106, 224, 0.2) | 2 | 1 | 2 |
| source-image-solid | #7c6ae0 | (same) | 8 | 0 | 1 |
| source-image-title | #3b2f8c | #cfc6fa | 2 | 1 | 2 |
| source-image-hint | #5b4bc4 | #b3a8f5 | 3 | 0 | 1 |
| source-image-surface | #fbfafe | rgba(124, 106, 224, 0.08) | 3 | 0 | 1 |
| source-image-surface-hover | #f6f4fe | rgba(124, 106, 224, 0.14) | 3 | 0 | 1 |
| source-image-border | #e4dff7 | rgba(124, 106, 224, 0.3) | 2 | 0 | 1 |
| source-image-border-strong | #c9c0f0 | rgba(124, 106, 224, 0.45) | 3 | 0 | 1 |
| platform-instagram-bg | #fce7f1 | rgba(228, 75, 150, 0.2) | 1 | 0 | 1 |
| platform-instagram-fg | #b4236a | #f59cc8 | 1 | 0 | 1 |
| platform-tiktok-bg | #e9e8ee | rgba(255, 255, 255, 0.1) | 1 | 0 | 1 |
| platform-tiktok-fg | #1f1d2b | #e4e2ee | 1 | 0 | 1 |
| platform-youtube-bg | #fde8e8 | rgba(229, 83, 75, 0.2) | 1 | 0 | 1 |
| platform-youtube-fg | #c53030 | #f5a0a0 | 1 | 0 | 1 |
| platform-website-bg | #e6eefd | rgba(74, 123, 224, 0.2) | 3 | 0 | 1 |
| platform-website-fg | #2b5bc4 | #9bb8f5 | 3 | 0 | 1 |

HeroUI bridge variables (`--background, --foreground, --surface, --muted, --border, --accent, --danger, --success, --field-*, --segment, --backdrop`) are set in `:root` / `[data-theme='dark']` and alias onto the tokens above. Direct utility use is tiny (`bg-background` 5, `text-danger` 6, `bg-danger` 2, `text-foreground` 1, `text-success` 1; the rest 0), so those names exist almost only for HeroUI components.

### 1.2 Problems

**Unused / single-use**
- 0 uses: `note-ink` (same value as `allergen-ink` in both themes; `bg-note` is always paired with `text-allergen-ink`), `protein-track`, `fat-track`, `carbs-track`. (`scrollbar-thumb*`, `step-highlight`, `search-highlight`, `row-active-ring` are consumed only through `var()` and are fine.)
- 32 tokens used once: sidebar chrome (`sidebar-from/to/border/active-icon/ring`), `search-panel-from/to`, `search-skeleton-shine`, `search-highlight`, `dialog-to/tile/tile-hover`, `menu-from/to`, `member-a/b/c`, `protein-ink`, `fat-ink`, `tonight-danger`, `fill-strong-icon`, `home-tonight-control-hover`, `get-app-backdrop`, `source-url-title`, `source-text-title`, `row-active-ring`, and six platform bg/fg tokens. A scale of 130 where 87 tokens have <=3 uses is a per-component palette, not a system.

**Exact duplicates in one theme (candidates for one token)**

| Value (light) | Tokens |
|---|---|
| `#ffffff` | surface-raised, surface-overlay, ink-inverse, action-foreground, sidebar-ring, home-tonight, search-field, menu-segment, dialog-tile-hover (9) |
| `#1c1511` | sidebar-active, tonight, row-active-ring, fill-strong, get-app-backdrop (5) |
| `#ece9e5` | sidebar-from, search-panel-to, dialog-to, menu-to (4) |
| `#f4f2ef` | search-panel-from, dialog-from, menu-from (3) |
| `#1c1c1e` | ink, home-tonight-ink, menu-segment-ink |
| `#f7f2ec` | sidebar-active-ink, tonight-ink, fill-strong-ink |
| `#efebe6`, `#e6e0d9` | control = home-tonight-control; control-hover = home-tonight-control-hover |
| `#6b625b` | ink-secondary = home-tonight-muted |
| `#d6cec5` | line-strong = toggle-off |
| `#a9521d` | action-ink = carbs-ink |
| `#b3261e` | danger-ink = menu-danger |
| `#26201c` | sidebar-ink = menu-ink |
| `#f3a673` | sidebar-active-icon = fill-strong-icon |
| `#7a4e00` | note-ink = allergen-ink |
| `#4a7be0`, `#3f9b62`, `#e8894a` | member-a/b/c = aisle-dairy-dot / aisle-produce-dot / carbs |
| `#fde8e8`, `#e6eefd`, `#2b5bc4` | aisle-meat-bg = platform-youtube-bg; aisle-dairy-bg = platform-website-bg; aisle-dairy-fg = platform-website-fg |

Dark exact duplicates: `surface-card = surface-raised (#1f1a16)` (cards and raised surfaces indistinguishable in dark); `surface-overlay = search-panel-from = dialog-from (#26201b)`; `control = search-skeleton (#2a231f)`; `ink = sidebar-active = tonight-ink = home-tonight-ink = menu-ink = menu-segment-ink = fill-strong (#f2ede7)`; `ink-secondary = tonight-muted (#a39a92)`; `ink-inverse = action-foreground = sidebar-active-ink = fill-strong-ink = get-app-backdrop (#1c1511)`; `action-ink = action-tint-ink = carbs-ink = source-url-title (#f3a673)`; `note-ink = allergen-ink = fat-ink = aisle-pantry-fg (#f2c46b)`; `success-ink = aisle-produce-fg = source-text-title (#7dd69a)`; `action-hover = member-c (#e3773c)`.

**Near-duplicates (CIE76 dE <= 3; below ~2 is hard to see on screen)**
- Light: `line #e8e2db` vs `control-hover #e6e0d9` (0.7) vs `divider #e6dfd6` (1.2-1.5); `control #efebe6` vs `bar-track #f1ece6` (0.7) vs `sidebar-from/search-panel-to/dialog-to/menu-to #ece9e5` (1.0) vs `row-active #f1eeea` (1.2); `action-tint #fcebdd` vs `carbs-track #fbe9dc` (0.9); `surface-page #fbf8f4` vs `surface-card #f7f5f2` (1.3, the page/card step is barely visible); `surface-card` vs `search-panel-from/dialog-from/menu-from #f4f2ef` (1.0); `action-tint-ink #7e3c14` vs `source-url-title #7a3a12` (1.4); `action-hover #a75120` vs `action-ink #a9521d` (2.0); `ink-tertiary #7d746d` vs `sidebar-icon #776e67` (2.4); `fat #f2a93b` vs `aisle-pantry-dot #f0a43a` (2.5); `fat-track #fcf0dc` vs `aisle-pantry-bg #fef3dc` (1.8); `danger-tint #fbe4e1` vs `aisle-meat-bg #fde8e8` (2.2); `success-tint #e3f5e7` vs `aisle-produce-bg #e5f4ea` (2.3); `protein-track #eeebfa` vs `source-image-tile #eeeafe` (2.6).
- Dark: `surface-card/raised #1f1a16` vs `search-panel-to/dialog-to #1e1915` (0.5) vs `search-field #211b17` (0.8) vs `sidebar-from/ring #1d1814` (1.0) vs `menu-to #211c18` (1.0); `ink-tertiary #9a918a` vs `sidebar-icon #9c928a` (0.8) vs `ink-placeholder #948b84` (2.3); `home-tonight #3a322c` vs `search-skeleton-shine #3a312b` (0.6); `control #2a231f` vs `menu-from #2a2420` (0.7) vs `tonight #2a221c` (1.6); `aisle-meat-fg #f2a0a0` vs `platform-youtube-fg #f5a0a0` (1.3); `ink-secondary #a39a92` vs `menu-muted #a8a099` (2.3); `ink #f2ede7` vs `sidebar-ink #ede6df` (2.5); `protein-ink #b9a8f7` vs `source-image-hint #b3a8f5` (2.3).

**Inconsistent semantics and naming**
- Five different dark "danger" colours: `danger-ink #f2b8b5` (pale pink), HeroUI `--danger #e5534b`, `menu-danger #ff8a7a`, `tonight-danger #ff8a80`, `aisle-meat-fg #f2a0a0`. In light `danger-ink = menu-danger = #b3261e` and HeroUI `--danger = danger-ink`, so `--danger` changes kind between themes (dark `#e5534b` is a fill red, not an ink).
- `home-tonight*` (5 tokens, 14 uses) and `tonight*` (4 tokens, 27 uses) are two parallel "tonight card" palettes; in light, `home-tonight-ink/muted/control` repeat `ink/ink-secondary/control`.
- Names mix role (`ink-secondary`), component (`sidebar-*, menu-*, dialog-*, search-*`) and appearance (`fill-strong`, `-from/-to`). Aisle uses `-bg/-fg/-dot`, status uses `-tint/-ink`, macros `-ink/-track`. `surface-raised` and `surface-overlay` are identical in light.
- No dark override for `success-check, fat, carbs, get-app-backdrop, source-image-solid`.

**Colours outside tokens**
- 16 `bg/text/from/to-[#hex|rgba()]` utilities (RecipeDetailModal 5, RecipesPage 5, GetAppScreen 4, AddRecipeModal 2): `bg-[rgba(28,21,17,0.35)]` x2 with hover `0.55` x2, `rgba(20,16,24,0.45)` scrim x4, `from-[#E3773C] to-[#CF6528]` (= dark `action-hover` / `action`), `text-[#1C1C1E]` (= `ink`), `text-[#3A332E]` (= `ink-body`).
- 26 raw hex strings in code: `printMealPlan.ts` x6 and `printShoppingList.ts` x5 (print CSS), `DishTypeChips` mask `#000` x6, `GetAppScreen` x4, `HouseholdGate` gradient `#f0a869 / #d97a3a`, `stroke="#fff"` x2, `theme.ts` x2 (`#fbf8f4`, `#14100d` browser theme-colour, must mirror `surface-page`).
- 56 Tailwind default-palette utilities (`bg-green-100`, `text-violet-700`, `dark:text-blue-300` ...) all in `components/Auth/FeatureOrbit/cards/*`, plus 35 `white/black` and 32 `transparent/current`; 18 `dark:` variants in 9 files.
- 85 opacity-modifier forms (`focus:ring-action/30` x8, `bg-surface-raised/95` x4, `bg-tonight-ink/10` x4 ...), meaning ad-hoc tints coexist with `action-tint`.

### 1.3 Contrast of the real pairings

Targets: 4.5:1 text, 3:1 large text and UI glyphs/boundaries. 79 pairs were computed in both themes (ink on every surface, ink-secondary/tertiary/placeholder, action-ink, action-foreground on action and hover, danger/success/allergen on tints, sidebar, tonight, home-tonight, menu, fill-strong, aisle and platform pairs, macros, source-image). Only pairs under about 4.75 are listed; every other pair passes in both themes (lowest passing dark text pair is `action-ink` on `action-tint` 7.11; `ink` >= 13.3; `ink-body` >= 11.3; `ink-secondary` 4.55-6.84; sidebar-ink, tonight-*, home-tonight-* (5.2+), menu-ink, fill-strong-*, danger-ink, success-ink, allergen-ink all comfortable).

| Pair (fg on bg) | Light | Dark | Verdict / where it matters |
|---|---:|---:|---|
| ink-tertiary on surface-page | **4.32** | 6.12 | FAIL light. 152 `text-ink-tertiary`, mostly 11-13px captions |
| ink-tertiary on surface-card | **4.20** | 5.58 | FAIL light |
| ink-tertiary on control | **3.85** | 5.00 | FAIL light (chips, inputs) |
| ink-tertiary on control-hover | **3.49** | 4.42 | FAIL both (dark marginal) |
| ink-tertiary on surface-raised | 4.57 | 5.58 | passes barely |
| ink-placeholder on page / raised / control | **2.61 / 2.77 / 2.33** | 5.66 / 5.16 / 4.63 | FAIL light: 48 `text-ink-placeholder`, plus HeroUI `--field-placeholder`; WCAG 1.4.3 applies to placeholder text |
| menu-muted on menu-from / menu-to | **3.42 / 3.15** | 5.94 / 6.55 | FAIL light: 8 text uses in ContextMenu (12-13px shortcut hints, descriptions) |
| action on surface-page | **4.28** | 5.00 | FAIL light as text. `text-action` used as text in `RecipeDetailModal/PopupSourceNotes`, `RegionErrorFallback`, `ShoppingListPage/PhoneLayout` x2 (14px bold); other 18 uses are icons (3:1 OK). Text should use `action-ink` (5.07) |
| action on surface-raised | 4.53 | 4.55 | borderline |
| action-foreground on action | 4.53 | 4.76 | borderline (white on `#bb5b24`); 47 button labels |
| `text-white` on dark action `#cf6528` | n/a | **3.79** | FAIL if white sits on `bg-action` in dark (one co-occurrence in `ShoppingListPage/WebItemRow`); use `text-action-foreground` |
| Avatar initials: `text-white` on member-a / b / c (`components/Avatar.tsx`, 8-12px bold) | **4.04 / 3.46 / 2.59** | **3.01 / 2.48 / 3.01** | FAIL both themes (household avatars in `Sidebar/HouseholdMemberAvatars.tsx`) |
| `text-white` on source-image-solid `#7c6ae0` (14px extrabold, `AddRecipeModal/ImportPhotoPanel`) | **4.20** | 4.20 | FAIL (same value both themes) |
| fat-ink on fat-track / surface-raised | **3.18 / 3.59** | 7.33 / 10.58 | FAIL light; 1 use (`MacrosCell`) |
| carbs-ink on carbs-track | 4.55 | 6.37 | borderline |
| sidebar-icon on sidebar-from / to | 4.12 / **3.76** | 5.78 / 6.10 | passes 3:1 icon bar; the 5 `text-sidebar-icon` uses are icons |
| success-check on surface-raised | 3.06 | 5.64 | passes 3:1 as graphic; the 2 `text-success-check` uses would fail as text |
| toggle-off vs surface-raised | **1.56** | 3.61 | FAIL non-text 1.4.11 in light: off-track of the 2 switches (`RecipeSpecSheet`, `RecipeMetaBar`) almost invisible on white |
| line / line-strong vs surface-raised | 1.29 / 1.56 | 1.34 / 1.65 | decorative dividers fine; input borders on `border-line` fall under 1.4.11 |
| ink-secondary on control-hover | 4.55 | 4.95 | borderline |
| action-ink on control | 4.52 | 7.74 | borderline |
| aisle-produce-fg 4.61, platform-youtube-fg 4.66, action-ink on action-tint 4.62, success-ink on success-tint 4.73 | as listed | 6.7-7.7 | pass, tuned to the minimum |
| HeroUI dark `--danger #e5534b` on raised; white on `#e5534b` | n/a | 4.66; **3.70** | fine as text, white on a danger fill fails |

### 1.4 Proposed consolidated palette (130 -> about 60 tokens)

| Group | Keep / new token | Absorbs | Value change (max dE) |
|---|---|---|---|
| Surface (4) | `surface-page, surface-card, surface-raised, surface-overlay` | `search-field, home-tonight, menu-segment, dialog-tile-hover, sidebar-ring` -> `surface-raised` | 0 |
| Panel gradient (2) | `panel-from`, `panel-to` | `search-panel-*`, `dialog-*`, `menu-*` (6 -> 2) | light 0; dark menu pair differs by 0.7-2.2, use the search/dialog values |
| Control (2) | `control`, `control-hover` | `home-tonight-control(-hover)` (identical), `bar-track` (0.7), `row-active` (1.2), `search-skeleton` (dark identical) | <= 1.2 |
| Lines (2-3) | `line`, `line-strong` (+ `divider` merged into `line`, dE 1.2-1.5) | `toggle-off` becomes its own darker value | divider +1.5 |
| Ink (5) | `ink, ink-body, ink-secondary, ink-tertiary, ink-inverse` | `home-tonight-ink/muted`, `menu-ink`, `menu-segment-ink`, `sidebar-ink`, `menu-muted`, `sidebar-icon`, `ink-placeholder` | tertiary darkened (1.5) |
| Action (6) | `action, action-hover, action-foreground, action-ink, action-tint, action-tint-ink` | `carbs-ink`, `source-url-title`; make `action-hover` reuse `action-ink` (dE 2.0) | <= 2.0 |
| Status (7) | `danger-ink, danger-tint, success-ink, success-tint, success-check (add dark), note (= allergen), allergen-ink` | delete `note-ink`, `menu-danger`, `tonight-danger` | unify 5 dark danger shades to 2 |
| Inverse card (4) | `fill-strong, -ink, -icon, -muted` | `tonight*`, `sidebar-active*`, `row-active-ring`, `get-app-backdrop` | 0 (values identical) |
| Hover overlay (1) | `overlay-hover` rgba 0.06 | `sidebar-hover`, `search-row-active`, `menu-hover` (0.06/0.06/0.07), `row-hover` is a solid and stays | 0.01 alpha |
| Sidebar (3) | `sidebar-from/to/border` | | 0 |
| Macros (6) | `protein/fat/carbs` + the 3 inks | delete 3 unused `*-track` | 0 |
| Members (3) | `member-a/b/c` (re-valued, 1.5) | | contrast fix |
| Aisle (18), platform, source | keep as data palettes; collapse `platform-website` -> `aisle-dairy`, `platform-youtube` -> `aisle-meat` (-4 tokens) | | 0 |
| Scrollbar (2), highlights (2) | keep | | |

Visible changes: placeholders and tertiary text darker in light mode (every input and ~150 caption sites across `pages/*` and `components/*`), darker toggle track (`RecipeSpecSheet.tsx`, `RecipeMetaBar.tsx`), re-valued household/avatar colours (`Avatar.tsx`, `Sidebar/HouseholdMemberAvatars.tsx`); all other merges are <= 1.8 dE.

### 1.5 Contrast fixes (smallest edits, ratios computed)

| Token | Light now -> proposed | Dark now -> proposed | Result |
|---|---|---|---|
| `ink-tertiary` | `#7d746d` -> `#6f665f` | keep `#9a918a` | 5.2 card, ~5.3 page, 4.73 control (use `ink-secondary` on control-hover: 4.28 fails) |
| `ink-placeholder` | alias to `ink-tertiary` | keep | 2.6 -> 5.2 |
| `menu-muted` | `#8a817a` -> `#6f665f` | keep | 4.64 on menu-to, 4.95 on menu-from |
| `toggle-off` | `#d6cec5` -> `#8f857c` | keep (3.61) | 3.61 on white |
| `fat-ink` | `#b97a12` -> `#8f5f0d` | keep | 5.51 raised, 4.89 track |
| `member-a/b/c` + initials | fills `#3866c8 / #2f7e4d / #b8571a` with white | keep fills, switch to `#1c1511` initials | light 5.38 / 4.99 / 4.76; dark 5.99 / 7.26 / 5.98 |
| `source-image-solid` | `#7c6ae0` -> `#6a58d0` with white | same | 5.36 |
| `text-action` as text (4 sites) | use `text-action-ink` | | 5.07 |
| `action` (optional) | `#bb5b24` -> `#b05520` | keep | white 5.04, 4.76 on page |
| `success-check` | no dark override today | `#34a853` already 5.64 | consistency only |

## 2. Font sizes

### 2.1 Current tokens

| Token | Value | Utility uses | var() | Files |
|---|---|---:|---:|---:|
| micro | 10px | 1 | 0 | 1 |
| label | 11px | 6 | 0 | 6 |
| label-lg | 11.5px | 4 | 0 | 4 |
| caption | 12px | 1 | 0 | 1 |
| caption-lg | 12.5px | 12 | 0 | 11 |
| meta | 13px | 22 | 0 | 16 |
| meta-lg | 13.5px | 8 | 0 | 8 |
| body-sm | 14px | 2 | 0 | 2 |
| body-sm-lg | 14.5px | 3 | 0 | 3 |
| body | 15px | 16 | 0 | 13 |
| subtitle | 17px | 4 | 0 | 4 |
| title | 22px | 1 | 0 | 1 |
| display | 28px | 6 | 0 | 6 |

Tailwind defaults still in use (no token): `text-xs` 12px 145, `text-sm` 14px 209 (+11 responsive), `text-base` 16px 48, `text-lg` 18px 23, `text-xl` 20px 20, `text-2xl` 24px 18, `text-3xl` 30px 2, `text-4xl` 36px 4. Arbitrary `text-[Npx]`: 169 (13px x50, 15px x43, 11px x20, 12.5px x16, 17px x8, 11.5px x5, 15.5px x4, 22px x4, 10px x3, 13.5px x3, 10.5px x2, 28px x2, 30px x2, 14px x2; 14.5, 9.5, 8, 21, 26 once). Where: RecipeDetailModal 51, MealPlanPage 24, RecipesPage 22, Auth 18, AddRecipeModal 13, AddToListPopover 10, Sidebar 6, GetAppScreen 4, RecipesTable 4, Avatar 3, ContextMenu 3, plus 9 folders with 1-2.

### 2.2 Problems
- Half-pixel tokens `label-lg 11.5, caption-lg 12.5, meta-lg 13.5, body-sm-lg 14.5`: 27 uses, each a 0.5px step from its neighbour; the `-lg` suffix is also inconsistent with the otherwise semantic names. 7 more half-pixel sizes exist only as arbitrary values.
- `text-caption` (12) and `text-body-sm` (14) duplicate Tailwind `text-xs` / `text-sm` exactly (3 uses vs 354). One difference: Tailwind's `text-xs/sm` carry a paired line-height (16px / 20px) while custom `--text-*` tokens have no `--text-*--line-height` and inherit 1.5. Two systems, two behaviours.
- 13px is the most-used size (22 token + 50 arbitrary = 72) with neighbours at 12, 12.5, 13, 13.5, 14, 14.5: six values inside 2.5px.
- One-offs: 8 (Avatar xs), 9.5, 21, 26, 30 (x2), 15.5 (x4).

### 2.3 Proposed scale

Step 1 (safe, sub-pixel only): 9 tokens on ramp 10/11/12/13/14/15/17/22/28, delete the four `-lg` tokens.

| Old | Uses | New | Max shift |
|---|---:|---|---:|
| `text-[8px]` (Avatar xs) | 1 | micro 10 | +2 (check initials fit the 20px circle) |
| `text-[9.5px]`, `text-micro`, `text-[10px]`, `text-[10.5px]` | 7 | micro 10 | +/-0.5 |
| `text-label`, `text-[11px]`, `text-label-lg`, `text-[11.5px]` | 35 | label 11 | -0.5 |
| `text-xs`, `text-caption`, `text-caption-lg`, `text-[12.5px]` | 174 | caption 12 | -0.5 |
| `text-meta`, `text-[13px]`, `text-meta-lg`, `text-[13.5px]` | 83 | meta 13 | -0.5 |
| `text-sm`, `text-body-sm`, `text-[14px]`, `text-body-sm-lg`, `text-[14.5px]` | ~228 | body-sm 14 | -0.5 |
| `text-body`, `text-[15px]`, `text-[15.5px]` | 63 | body 15 | -0.5 |
| `text-subtitle`, `text-[17px]` | 12 | subtitle 17 | 0 |
| `text-[21px]`, `text-title`, `text-[22px]` | 6 | title 22 | -1 |
| `text-[26px]`, `text-display`, `text-[28px]`, `text-[30px]` | 11 | display 28 | +2 / -2 |

Screens that visibly change at step 1 (half-pixel flips): `pages/HomePage/{Ideas/IdeasSection, Imports/ImportCard, Shopping/ShoppingCard, Shopping/ShoppingHint, Week/DayTile}`; `pages/SettingsPage/desktop/{AllergenChips, AllergiesPage, CategoriesPage, HouseholdInviteCard, HouseholdMembersCard, HouseholdNameCard, HouseholdPage, ProfileCard, SettingsRow, SettingsSection, SubPageLayout}`; `pages/ShoppingListPage/{BuyAgainCard, MealsCard}`; `pages/RecipesPage/RecipeSearch/SearchResultItem.tsx`; and once the arbitrary half sizes are converted: `components/{AddRecipeModal/AddRecipeTile, AddToListPopover/{IngredientRow, PopoverFooter, PopoverHeader, WeekAddToListPopover}, ContextMenu/ContextMenuPanel, RecipesTable/{ColumnHeader, RecipeRow, RecipeTags}, Sidebar/AccountMenu}`, `pages/MealPlanPage/{DayRow, WeekSection, WeekStepper, SidePanel/Insights/*, SidePanel/Picker/*}`, `pages/RecipesPage/{DuplicateRecipeDialog/*, RecipeGrid/RecipeGridCard, RecipePreview/{PreviewHero, PreviewIngredients}}`. Outliers (21/26/30px): `GetAppScreen/index.tsx`, `RecipeDetailModal/RecipeViewLayout.tsx`, `RecipesPage/RecipePreview/PreviewHeader.tsx`.

Step 2 (optional, needs design sign-off, 8-9 tokens): retire the default sizes that sit 1px from a token: `text-base` 16 -> body 15 (48 sites, -1), `text-lg` 18 -> subtitle 17 (23, -1), `text-xl` 20 -> subtitle 17 or title 22 (20, -3/+2), `text-2xl` 24 -> title 22 (18, -2), `text-3xl/4xl` -> display 28 (6, -2/+8). Result: micro 10, label 11, caption 12, meta 13, body-sm 14, body 15, subtitle 17, title 22, display 28; to hit 8, fold `micro` into `label` (+1px on 4 sites). Biggest exposure: RecipeDetailModal (152 default-size hits), SettingsPage (98), Auth.

Decision on `caption`/`body-sm`: either (a) delete both and use `text-xs`/`text-sm` (3 files: `SettingsPage/desktop/KitchenCard`, `ShoppingListPage/AddToAisleRow`, `RecipesPage/RecipeSearch`), or (b) override `--text-xs/--text-sm` and migrate 354 uses. (a) is far cheaper.

## 3. Line heights

| Source | Uses |
|---|---|
| Custom `--leading-*` tokens | none |
| Tailwind named: `tight` 1.25 x19, `snug` 1.375 x13, `none` x5, `relaxed` x3, `normal` x2 | 42 |
| Tailwind numeric: `leading-4` x2, `leading-7` x1 | 3 |
| Arbitrary `leading-[x]` | 19: 1.45 x4, 1.2 x3, 1.55 x2 (+`lg:` 1), 1.15 x2, 1.1 x2, 1.35, 1.08, 1.65, 1.5, `lg:1.7` |

Arbitrary leading by folder: RecipeDetailModal 8, Auth 4, GetAppScreen 3, AddRecipeModal, ContextMenu, RecipesPage, VerifyPage 1 each. Problem: 11 arbitrary values for about 4 intents (display ~1.1, heading ~1.2, snug ~1.4, copy 1.5-1.65), and no pairing with the custom font-size tokens (2.2).

Proposal: `--leading-display: 1.1` (absorbs 1.08, 1.1), `--leading-heading: 1.2` (1.15, 1.2), keep Tailwind `snug 1.375` (1.35, 1.45: +0.025 / -0.075), `relaxed 1.625` (1.5, 1.55, 1.65, 1.7: max 0.125, about 1.9px on a 15px line). Files: `components/{RecipeDetailModal, Auth, GetAppScreen, AddRecipeModal, ContextMenu}`, `pages/{RecipesPage/RecipePreview, VerifyPage.tsx}`.

## 4. Letter spacing

### 4.1 Current tokens

| Token | Value | Utility uses | var() | Files |
|---|---|---:|---:|---:|
| caps | 0.08em | 6 | 0 | 6 |
| brand | 0.28em | 1 | 0 | 1 |
| display | -0.03em | 4 | 0 | 4 |
| title | -0.02em | 1 | 0 | 1 |
| snug | -0.01em | 2 | 0 | 2 |

Also in code: Tailwind `tracking-wide` (0.025em) 24, `tight` (-0.025em) 5, `widest` (0.1em) 5, `normal` 3, `wider` (0.05em) 1; arbitrary 26: `0.08em` x7 + `.08em` x6, `0.07em` x4 + `.07em` x1, `-0.03em` x3, `-0.02em` x2, `-0.01em` x1, `0.05em` x1, `0.18em` x1.

### 4.2 Problems
- 19 of the 26 arbitrary values are exactly an existing token (caps 13, display 3, title 2, snug 1); 5 more (`0.07em`) are 0.01em off `caps`.
- The uppercase-eyebrow role uses three values: `tracking-caps` 0.08em (6), `tracking-wide` 0.025em (24: `HouseholdGate`, `ConversionMarker`, `PageHeader`, `AssignToMealPlanModal`, SettingsPage 18), `tracking-widest` 0.1em (5); 0.055em is 0.6px at 11px.
- `tracking-tight` -0.025em sits between `title` -0.02 and `display` -0.03.

### 4.3 Proposed set (4 tokens)

| New | Value | Absorbs | Max shift |
|---|---|---|---|
| caps | 0.08em | arbitrary 0.08/.08/0.07/.07/0.05 (19), `tracking-widest` 5, `wider` 1, `wide` 24 | `wide` +0.055em (+0.6px at 11px); `widest` -0.02em |
| brand | 0.28em | `0.18em` x1 (`CookMode`) | -0.10em, or leave local |
| display | -0.03em | arbitrary 3 | 0 |
| title | -0.02em | arbitrary 2, `snug` 2 + `-0.01em` 1, `tracking-tight` 5 | 0.01em (0.2px at 22px) |

Decision needed: fold `tracking-wide` (24) into `caps` (visible in SettingsPage, HouseholdGate, ConversionMarker, PageHeader) or keep `wide` as a 5th token.

## 5. Radii

### 5.1 Current tokens

| Token | Value | Utility uses | var() | Files |
|---|---|---:|---:|---:|
| card | 20px | 20 | 0 | 18 |
| control | 14px | 6 | 0 | 5 |
| field | 10px | 10 | 0 | 10 |
| popup | 18px | 15 | 0 | 13 |
| badge | 9px | 1 | 0 | 1 |
| thumb | 13px | 1 | 0 | 1 |
| panel | 15px | 2 | 0 | 2 |
| hero | 22px | 3 | 0 | 3 |

All radii actually in code (token + arbitrary + Tailwind): 3 x4, 5 x4, 6 (`md`) 27, 7 x5, 8 (`lg`) 61, 9 x14, 10 x41, 11 x8, 12 (`xl`) ~112, 13 x15, 14 x29, 15 x4, 16 (`2xl`) 25, 18 x15, 20 x29, 22 x3, 24 (`3xl`) ~9, 28 x2, 30 x1, full 148: 19 distinct values.

### 5.2 Problems
- 119 arbitrary `rounded-[..]` with 14 distinct values; 9/10/11/12/13/14/15 is a continuous run of seven values across 6px.
- `badge 9`, `thumb 13`, `panel 15`, `hero 22` have 1, 1, 2, 3 uses and each sits 1-2px from `field 10`, `control 14`, `card 20`.
- The most-used radius, Tailwind `rounded-xl` 12 (112 uses), has no token.

### 5.3 Proposed scale (6 steps on a 4px ramp, Tailwind default names kept)

| Step | px | Absorbs | Max shift |
|---|---:|---|---:|
| xs (`rounded-sm`) | 4 | 3, 5 | +/-1 |
| sm (`rounded-lg`) | 8 | 6 (`rounded-md` 27), 7, 8, 9 (`badge`) | +2 (`md` 27 sites) |
| md (`rounded-xl`) = `field` | 12 | 10 (`field`, 31 arbitrary), 11, 12, 13 (`thumb`) | +2 / -1 |
| lg (`rounded-2xl`) = `control` | 16 | 14 (`control`, 23 arbitrary), 15 (`panel`), 16 | +2 / +1 |
| card | 20 | 18 (`popup`), 20 (`card`), 22 (`hero`) | +2 / -2 |
| sheet | 28 | 24 (`rounded-3xl`, ~9 sites), 28, 30 | +4 |
| full | 9999 | unchanged | 0 |

Biggest visible changes: 10 -> 12 on about 41 chip/field/button sites and 14 -> 16 on about 29 (RecipeDetailModal, RecipesPage FilterBar/RecipeGrid/RecipePreview, MealPlanPage, ContextMenu panel `rounded-[14px]`, RecipesTable, AddRecipeModal, Auth); `popup 18 -> 20` on 15 popovers. Lower-risk alternative: keep six semantic tokens (`xs 4, badge 9, field 10, control 14, card 20, sheet 28`) and only merge neighbours (11 -> 10, 13 -> 14, 15 -> 14, 18/22 -> 20, 30 -> 28; max 2px) without touching Tailwind defaults (233 uses).

## 6. Spacing and sizes

No custom `--spacing` (Tailwind 0.25rem step). Only spacing variable: `--bottom-nav-height: 3.8125rem` (used in `BottomNav`, `AppShell/RoutedAppShell`, `ShoppingListPage/AddItemRow`, `index.css`).

Arbitrary `[Npx]` in size/space utilities: 239 (h 76, w 46, gap 17, px 26, py 15, max-w 11, min-h 10, p 7, max-h 5, min-w 4, ...), about 70 distinct values; most common 18px x30 (`px-[18px]` x13, `gap-[18px]` x8), 22px x23, 30px x18, 5px x16, 34px x13, 52px x11, 68px x8, 42px x8, 7px x8, 9px x8. In Tailwind v4 every one is a spacing-scale number (`px-[18px]` = `px-4.5`, `h-[52px]` = `h-13`, `h-[30px]` = `h-7.5`); the repo already writes `w-3.25`, `pb-37.5`. 0px shift.

By folder: RecipeDetailModal 79, RecipesPage 37, MealPlanPage 23, RecipesTable 21, AddRecipeModal 19, Auth 13, Sidebar 8, AddToListPopover 5, plus 16 folders with <= 4. 9 `grid-cols-[...]` (RecipeDetailModal 5, RecipesPage 2, MealPlanPage 1, ShoppingListPage 1), including `[340px_minmax(0,1fr)]` x2 (a neighbour of `--container-narrow` 340 / `--container-rail` 330) and the table template `[minmax(260px,1fr)_90px_80px_80px_170px_70px_96px]`.

Proposal: no new spacing tokens; convert to scale numbers and name only repeated component dimensions (`--size-control: 3.25rem` for the 52px button height, 11 uses).

## 7. Shadows / elevations

21 `--elevation-*` (light and dark values) feed `--shadow-*` through `@theme inline`.

| Token | Utility uses | var() uses | Note |
|---|---:|---:|---|
| segment | 12 | 0 | 11 files |
| grid-card | 7 | 2 | |
| sidebar-card | 4 | 0 | |
| dialog, menu-panel | 3 each | 0 | identical to each other and to `search-panel` (all 4 values, both themes) |
| fill-strong | 3 | 0 | identical to `sidebar-active` |
| button, sheet, search-field, home-tonight | 2 each | 0 | |
| auth-card, orbit-card, orbit-card-active, rail, row-actions, drag, sidebar-active, search-panel, bulk-bar | 1 each | 0 | |
| grid-card-hover | 0 | 2 | only inside an arbitrary `shadow-[inset...,var(--elevation-grid-card-hover)]` (`RecipesPage/RecipeGrid/helpers.ts`) |
| **menu** | **0** | 0 | unused (replaced by `menu-panel`) |

Problems: three identical tokens (`search-panel`, `dialog`, `menu-panel`) and a fourth pair (`sidebar-active` = `fill-strong`); `menu` unused; 19 arbitrary `shadow-[...]` (RecipesPage 6, HomePage 4, AddRecipeModal 3, GetAppScreen 2, RecipeDetailModal 2, RecipesTable 1, ShoppingListPage 1), of which about 9 are `inset 0 0 0 1-2px var(--color-...)` ring outlines and a few are hardcoded rgba glows that do not switch for dark (`rgba(207,101,40,0.9)`, `rgba(232,137,74,0.35)`, `rgba(0,0,0,0.2)`); 21 Tailwind default `shadow-sm/lg/xl` (RecipeDetailModal 10, AppShell 2, MealPlanPage 2, App 1, ...) bypass the tokens; `BuyAgainCard` repeats the `home-tonight` recipe inline.

Proposal (about 7): `card` (segment, sidebar-card, row-actions), `raised` (button, rail, grid-card), `hover` (grid-card-hover, drag), `popup` (dialog = search-panel = menu-panel), `sheet`, `hero` (auth-card, orbit-card(-active), fill-strong = sidebar-active, bulk-bar), plus a `ring-line` inset utility for the outline-ring role. Shift: blur/offset rounding <= 4px on soft shadows. Files: `components/{Sidebar, RecipeDetailModal, ContextMenu, Auth, GetAppScreen}`, `pages/{RecipesPage, MealPlanPage, HomePage, ShoppingListPage}`.

## 8. Containers and breakpoints

### 8.1 Containers

| Token | Value | Utility uses | var() | Files |
|---|---|---:|---:|---:|
| page | 1280px | 2 | 0 | 2 |
| wide | 1640px | 1 | 0 | 1 |
| settings | 760px | 2 | 0 | 2 |
| narrow | 340px | 1 | 0 | 1 |
| rail | 330px | 1 | 0 | 1 |

- `--container-page: 1280px` equals Tailwind `max-w-7xl`; used 2x (HomePage, ShoppingList desktop).
- `wide` (1640) has 1 use: `ShoppingListPage/PhoneLayout` (a phone layout, `md:` aware).
- Tokens are used only on Home/Shopping/Settings. `RecipesPage`, `MealPlanPage`, `AppShell` still use `max-w-[..]` (11 arbitrary: RecipesHeader, DuplicateRecipeDialog, BulkBar, PublicRecipePage, DishChip, RecipeMetaBar, RecipeHeroSection, PublicRecipeDetailContent, RecipeDetailModal, RecipesTable/helpers) and Tailwind `max-w-sm..4xl` x10.
- `narrow` 340 and `rail` 330 are 10px apart and both near the two hardcoded `grid-cols-[340px_...]`.
- Proposal: keep `page`, `settings`, `rail`, `narrow` (rename to role names if desired), fold `wide` into `page` unless the phone layout truly needs 1640, convert the 11 arbitrary `max-w`. 0px shift.

### 8.2 Breakpoints

| Token | Value | Utility uses | var() | Files |
|---|---|---:|---:|---:|
| xs | 560px | 1 | 0 | 1 |
| tablet | 720px | 1 | 0 | 1 |

Tailwind defaults in use: `md:` 146, `lg:` 143, `sm:` 35, `xl:` 3. Custom: `xs:` 1 (`HomePage/Ideas/IdeasSection`), `tablet:` 1 (`HomePage/Imports/HomeImports`).
- `tablet` 720 sits 48px under `md` 768 (146 uses), `xs` 560 sits 80px under `sm` 640: two custom breakpoints for two call sites adds bands that nothing else shares.
- JS media queries are hardcoded copies: `(min-width: 1024px)` in both `components/Auth/FeatureOrbit/useMediaQuery.ts` and `components/RecipeDetailModal/useIsDesktop.ts`, `(max-width: 767.98px)` in `components/GetAppScreen/getAppScreen.ts`, plus `hooks/useMediaQuery.ts`.
- Proposal: drop `xs` and `tablet` (use `sm`/`md`; +80 / +48px on the 2 Home grids), and export one `BREAKPOINTS` TS module for the 3 JS queries.

## 9. Motion

### 9.1 Current state
No motion tokens. Three `--animate-*` keyframes (`search-shimmer 1.2s linear`, `search-dot 1s ease-in-out`, `duplicate-dialog-in 140ms ease-out`) and a hardcoded `--tw-duration: 0.18s` (HeroUI exit transitions) in `index.css`.

| Form | Count |
|---|---:|
| `transition-colors` (implicit 150ms = `--default-transition-duration`) | 132 |
| other `transition-*` (transform 12, opacity 11, `[width]` 8, `[filter]` 6, `all` 5, `shadow` 4, ~14 arbitrary property lists) | ~60 |
| `duration-300` / `200` / `150` / `500` / `1000` | 14 / 13 / 7 / 2 / 1 (= 37) |
| arbitrary `duration-[]`, `delay-*` | 0 |
| `ease-[cubic-bezier(.22,.8,.2,1)]` (`RecipesTable/helpers.ts`, `Sidebar/index.tsx`) + same curve as `[0.22,0.8,0.2,1]` (`RecipesPage/RecipePreview/helpers.ts`) | 3 |
| `ease-out`, `ease-in-out`, `ease-linear` | 1 each |
| `motion-reduce:` mentions | 130 |
| framer-motion `duration` literals: 0.18 (`PopupSurface`, `BulkBar`), 0.16 (`AllergenSwapPopover`), `RecipePreview` (variable) | 3 |
| gsap literals: `PageTransition` 0.12 / 0.2 `power2.out`; `HouseholdGate` 0.4 / 0.18 `power2.out`, 7 / 9 `sine.inOut` loops | 6 |
| `*_MS` timing constants (toast 6000, grace 700, poll 10 000, `SIDEBAR_FOLD_DURATION_MS` 500, ...) | ~30, behavioural not visual |

Durations in play: 120, 140, 150, 160, 180, 200, 300, 400, 500 ms; easings: default `(.4,0,.2,1)`, `ease-out`, `power2.out`, `(.22,.8,.2,1)`.

### 9.2 Problems
- `duration-150` x7 equals the default; 120/140/160/180 are within 30ms of 150.
- The same curve is written three ways; `SIDEBAR_FOLD_DURATION_MS = 500` (JS) must stay equal to `duration-500` in CSS by comment only.
- Tailwind 4.3.0 has no `--duration-*` namespace (only `--ease-*`, `--animate-*`, `--default-transition-duration`), so duration tokens need CSS variables plus a `@utility` (e.g. `@utility duration-fast { transition-duration: var(--duration-fast) }`) or `duration-(--duration-fast)`; easing can use `@theme --ease-*`.

### 9.3 Proposed tokens

| Token | Value | Replaces | Max shift |
|---|---|---|---:|
| `--duration-fast` | 150ms | `transition-colors` default, `duration-150` x7, 0.12 / 0.14 / 0.16 / 0.18 s | 30ms |
| `--duration-base` | 200ms | `duration-200` x13, 0.2 s, `--tw-duration`, `duplicate-dialog-in` 140ms | 20-60ms |
| `--duration-slow` | 300ms | `duration-300` x14 (you suggested 250: that would shift 14 sites by 50ms, 300 shifts none) | 0 |
| `--duration-long` | 500ms | `duration-500` x2, `SIDEBAR_FOLD_DURATION_MS`, `RecipesTable/helpers.ts` | 0 |
| `--ease-standard` | `cubic-bezier(.4,0,.2,1)` = Tailwind default | all defaults | 0 |
| `--ease-emphasized` | `cubic-bezier(.22,.8,.2,1)` | the 3 copies | 0 |
| JS | `motion.ts` exporting the same durations/curves (seconds) for framer-motion and gsap | 9 sites | 30ms |

Loop animations (`duration-1000`, shimmer, dot, gsap 7/9s) stay as is. CSS files: `components/RecipeDetailModal` 12, `pages/ShoppingListPage` 7, `pages/HomePage` 5, `pages/RecipesPage` 4, `components/Sidebar` 3, `components/Auth` 2, `components/RecipesTable` 2, `components/AddRecipeModal` 1. JS: `components/{PopupSurface, PageTransition, HouseholdGate, RecipeDetailModal/AllergenSwapPopover}`, `pages/RecipesPage/{BulkBar, RecipePreview}`.

## 10. Z-index

Tokens are `@utility` rules (Tailwind has no z theme namespace): `z-sidebar` 69, `z-modal` 100, `z-banner` 150, `z-toast` 200, `z-fullscreen` 300, `z-popup` 9999, plus `.modal__backdrop { z-index: 100 }` in plain CSS duplicating `z-modal`.

| Token | Uses | Files |
|---|---:|---:|
| z-sidebar | 1 | 1 |
| z-modal | 3 | 3 |
| z-banner | 1 | 1 |
| z-toast | 1 | 1 |
| z-fullscreen | 1 | 1 |
| z-popup | 3 | 3 |

Problems:
- 20 raw numeric z-indexes: `z-10` x4, `z-20` x4, `z-30` x4 (+`lg:z-30`), `z-40` x4, `z-50` x2, `z-[1]` x1, in RecipesPage 4, Auth 3, RecipeDetailModal 3, RecipesTable 2, ShoppingListPage 2, AppShell, BottomNav, LanguageSwitcher, NutritionBoxGrid, PageHeader, PublicRecipePage.
- `z-sidebar` 69 is an odd value between the numeric layers (10-50) and `z-modal`; `BottomNav`, `AddRecipeFab`, `SearchPanel`, `FeatureCaption` use numeric `z-40` (below the sidebar token) for what is chrome-level stacking.
- `DuplicateRecipeDialog` uses `z-50`, `RecipeIngredientsSheet` `z-30`, while other dialogs use `z-modal`.
- `z-popup` 9999 vs `z-fullscreen` 300: popups intentionally above fullscreen, but the gap is arbitrary.
- Proposal: one ordered scale as CSS vars + utilities: `z-raised 10`, `z-sticky 20` (PageHeader, RecipesHeader, AddItemRow), `z-nav 40` (BottomNav, FAB, SearchPanel), `z-sidebar 50`, `z-modal 100`, `z-banner 150`, `z-toast 200`, `z-fullscreen 300`, `z-popup 400`; `.modal__backdrop` uses `var(--z-modal)`. Needs a manual layering test (Sidebar vs RecipeRouteOverlay vs BottomNav vs dialogs).

## 11. Fonts

- `--font-sans` only (system stack). `font-serif` (3 uses, all `RecipeDetailModal/CookMode.tsx`) and `font-mono` (7: `StepTimerChip`, `ResumeTimersModal`, `HouseholdGate`) fall back to Tailwind's default stacks; `printShoppingList.ts` hardcodes `Roboto` (print).
- Weights: `font-bold` 142, `font-semibold` 141, `font-extrabold` 138, `font-medium` 58, `font-normal` 2, plus arbitrary `font-[650]` x12 and `font-[750]` x2 (AddRecipeModal, AddToListPopover, ContextMenu, RecipesPage/RecipePreview, RecipesTable, RecipeGridCard): 650 sits between semibold and bold, 750 between bold and extrabold.
- Proposal: define `--font-serif` and `--font-mono` explicitly; map 650 -> semibold or bold, 750 -> bold or extrabold (+/-50 weight, 14 sites in 8 folders).

## 12. Hardcoded values outside tokens, by folder

Occurrences in `.ts/.tsx`, tests excluded; "size/space" = `w/h/p/m/gap/inset/max-w..-[Npx]`; last column sums the first six categories.

| Folder | text-[px] | rounded-[] | tracking-[] | leading-[] | size/space [px] | shadow-[] | colour-[] in class | raw #hex in code | rgba( in code | style={{}} | z-N/[N] | grid-cols-[] | Sum of first 6 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| components/RecipeDetailModal | 51 | 27 | 5 | 8 | 79 | 2 | 5 |  | 5 | 8 | 3 | 5 | 172 |
| pages/RecipesPage | 22 | 26 | 5 | 1 | 37 | 6 | 5 | 7 | 4 | 4 | 4 | 2 | 97 |
| pages/MealPlanPage | 24 | 24 | 4 |  | 23 |  |  | 6 |  | 2 |  | 1 | 75 |
| components/AddRecipeModal | 13 | 10 | 2 | 1 | 19 | 3 | 2 |  | 2 | 5 |  |  | 48 |
| components/Auth | 18 | 9 | 3 | 4 | 13 |  |  |  |  |  | 3 |  | 47 |
| components/RecipesTable | 4 | 4 | 1 |  | 21 | 1 |  |  |  | 5 | 2 |  | 31 |
| components/AddToListPopover | 10 | 1 | 1 |  | 5 |  |  |  |  |  |  |  | 17 |
| components/GetAppScreen | 4 | 2 | 2 | 3 | 4 | 2 | 4 | 4 | 1 | 1 |  |  | 17 |
| components/Sidebar | 6 | 3 |  |  | 8 |  |  |  |  |  |  |  | 17 |
| components/ContextMenu | 3 | 7 | 1 | 1 | 4 |  |  |  |  | 1 |  |  | 16 |
| components/AdUnit | 1 |  | 1 |  | 4 |  |  |  |  |  |  |  | 6 |
| components/Avatar | 3 | 1 |  |  | 2 |  |  |  |  |  |  |  | 6 |
| pages/CompleteProfilePage | 2 |  |  |  | 3 |  |  |  |  |  |  |  | 5 |
| components/NextMealCard | 2 |  |  |  | 2 |  |  |  |  |  |  |  | 4 |
| pages/HomePage |  |  |  |  |  | 4 |  |  |  | 1 |  |  | 4 |
| components/SegmentedControl | 1 | 1 |  |  | 1 |  |  |  |  |  |  |  | 3 |
| pages/VerifyPage | 1 |  |  | 1 | 1 |  |  |  |  |  |  |  | 3 |
| components/HeaderIconButton |  | 1 |  |  | 2 |  |  |  |  |  |  |  | 3 |
| components/NutritionBoxGrid |  | 3 |  |  |  |  |  |  |  |  | 1 |  | 3 |
| pages/RegisterPage |  |  |  |  | 3 |  |  |  |  |  |  |  | 3 |
| components/NextMealCardLabel | 1 |  | 1 |  |  |  |  |  |  |  |  |  | 2 |
| components/PageHeader | 1 |  |  |  | 1 |  |  |  |  | 1 | 1 |  | 2 |
| components/NextMealCardSkeleton |  |  |  |  | 2 |  |  |  |  |  |  |  | 2 |
| pages/PublicRecipePage |  |  |  |  | 2 |  |  |  |  |  | 1 |  | 2 |
| components/AssignToMealPlanModal | 1 |  |  |  |  |  |  |  |  |  |  |  | 1 |
| components/InvitationCountBadge | 1 |  |  |  |  |  |  |  |  |  |  |  | 1 |
| components/ExpiredTimersModal |  |  |  |  | 1 |  |  |  |  |  |  |  | 1 |
| components/PublicSidebar |  |  |  |  | 1 |  |  |  |  |  |  |  | 1 |
| pages/LoginPage |  |  |  |  | 1 |  |  |  |  |  |  |  | 1 |
| pages/ShoppingListPage |  |  |  |  |  | 1 |  | 5 |  | 19 | 2 | 1 | 1 |
| components/HouseholdGate |  |  |  |  |  |  |  | 2 |  |  |  |  |  |
| theme.ts |  |  |  |  |  |  |  | 2 |  |  |  |  |  |
| components/CreepingProgressBar |  |  |  |  |  |  |  |  |  | 1 |  |  |  |
| components/HouseholdSwitcher |  |  |  |  |  |  |  |  |  | 1 |  |  |  |
| pages/SettingsPage |  |  |  |  |  |  |  |  |  | 3 |  |  |  |
| components/AppShell |  |  |  |  |  |  |  |  |  |  | 1 |  |  |
| components/BottomNav |  |  |  |  |  |  |  |  |  |  | 1 |  |  |
| components/LanguageSwitcher |  |  |  |  |  |  |  |  |  |  | 1 |  |  |
| **Total** | 169 | 119 | 26 | 19 | 239 | 19 | 16 | 26 | 12 | 52 | 20 | 9 | 591 |

The first six categories total 591 in about 25 folders; RecipeDetailModal (172) and RecipesPage (97) hold 45 percent. `style={{}}` (52 uses) is mostly dynamic (aisle colours via `var()`, progress widths, drag transforms, presence colours from API data) and is not a token problem unless a static px/colour appears. Raw hex in `ShoppingListPage` and `MealPlanPage` is print-stylesheet CSS.

## 13. Recommended order of fixes (smallest risk first)

| # | Step | Shift | Files | Visible change |
|---|---|---|---:|---|
| 1 | Delete unused tokens: `note-ink`, `protein-track`, `fat-track`, `carbs-track` (light + dark), `--elevation-menu` / `--shadow-menu`; point `search-panel` and `dialog` elevations at `menu-panel`'s value | 0 | 1 (`index.css`) + 2 | none |
| 2 | Alias exact-duplicate colours (`home-tonight*` -> base tokens, `menu-ink` / `sidebar-ink`, `row-active-ring` / `get-app-backdrop` -> `fill-strong`, `search/dialog/menu-from/to` -> one pair); add dark `success-check`, `fat`, `carbs` | 0 | `index.css` + about 12 | none |
| 3 | Replace arbitrary values that equal an existing token: `tracking-[0.08em]` x13, `-0.03em` x3, `-0.02em` x2, `-0.01em` x1; `rounded-[10/14/9/13/20/15px]` (about 89); `text-[13/15/11/17/22/28/10px]` (about 125); brand-gradient and ink hex | 0 | about 60-70 (RecipeDetailModal, RecipesPage, MealPlanPage, AddRecipeModal, Auth, AddToListPopover, ContextMenu, Sidebar, GetAppScreen, Avatar, RecipesTable) | none |
| 4 | Remove sub-pixel sizes: delete `label-lg, caption-lg, meta-lg, body-sm-lg`, convert half-pixel arbitrary sizes; decide `caption`/`body-sm` vs `text-xs`/`text-sm` | <= 0.5px | about 45 (listed in 2.3) | sub-pixel on Home, Settings, Shopping, RecipeSearch, MealPlan, popovers |
| 5 | Fix contrast (1.5): `ink-tertiary`, `ink-placeholder`, `menu-muted`, `toggle-off`, `fat-ink`, `source-image-solid`, member colours + Avatar initials, `text-action` -> `text-action-ink` at 4 sites, `text-white` on `bg-action` | token values | `index.css` + about 8 | light-mode captions and placeholders darker, toggle track, avatars |
| 6 | Convert `[Npx]` size/space (239) and `max-w-[]` (11), `grid-cols-[340px_..]` (2) to scale numbers / container tokens | 0 | about 45 | none |
| 7 | Motion tokens (`--duration-*` utilities, `--ease-emphasized`, `motion.ts`); replace 37 `duration-*`, 3 curve copies, 9 JS literals, `--tw-duration`, `duplicate-dialog-in` | <= 60ms | about 35 | imperceptible |
| 8 | Radius merge to the 6-step scale (or the low-risk neighbour merge) | up to 2-4px | about 60 + `index.css` | visible on inputs, buttons, popovers: design review |
| 9 | z-index scale: `--z-*`, replace 20 numerics, `.modal__backdrop` | stacking | about 22 | none if layering tested |
| 10 | Tracking and leading consolidation (`tracking-wide` 24, `tight` 5, `widest` 5; 19 arbitrary `leading-`) | <= 0.06em / 0.125 | about 35 | small |
| 11 | Breakpoints: decide `xs`/`tablet`, one `BREAKPOINTS` module for the 3 JS queries | up to 80px at 2 grids | about 6 | HomePage grids at 560-768px |
| 12 | Shadow consolidation 21 -> about 7; replace 19 arbitrary and 21 default shadows | blur <= 4px | about 25 | subtle |
| 13 | Font-size step 2 (retire `text-base..4xl`), weights 650/750, `--font-serif/mono` | up to 3px | about 100 (RecipeDetailModal, SettingsPage, Auth) | visible, needs sign-off |
| 14 | Remaining colour sweep: 16 colour-in-class, 26 raw hex (`theme.ts` must mirror `surface-page`; print CSS), 56 default-palette utilities in `Auth/FeatureOrbit` (decide if marketing cards are exempt) | 0 | about 14 | none |
| 15 | Colour-token reduction 130 -> about 60 via near-duplicates (dE <= 1.8) after steps 2 and 5 | dE <= 1.8 | `index.css` + about 30 | not perceivable |

Enforcement after steps 3-6: a lint rule or CI grep banning `(text|rounded|tracking|leading)-\[` with px/em values and raw `#hex` / `rgba(` in `className`; the three redesigned pages are clean largely because tokens arrived in the same commit as the redesign.

## Progress

### Stage 1 (done, no visible change)

Proof: 118 before/after screenshots (5 viewports x light/dark, signed in and out, plus opened menus, dialogs and sheets). 117 of 118 are pixel-identical to the baseline. The 118th, `register-1280`, differs only in sub-pixel text on two rotating orbit cards; a run on the unmodified code today differs from the original baseline in exactly the same pixels, and is identical to the run on the edited code, so the edits do not cause it. Lint, `tsc`, `node --test tests/*.test.cjs` and the two Playwright flow scripts pass.

| Step | What changed |
|---|---|
| 1 | Deleted `note-ink`, `protein-track`, `fat-track`, `carbs-track` (both themes), `--elevation-menu` and `--shadow-menu`. `--elevation-dialog` now aliases `search-panel` and `--elevation-sidebar-active` aliases `fill-strong` (equal in both themes). The three `*-track` contrast pairs left `tests/contrast.test.cjs`; the inks stay checked on `surface-raised`. |
| 2 | Merged exact-equal pairs: `home-tonight-ink`, `menu-segment-ink` -> `ink`; `carbs-ink` -> `action-ink`; `sidebar-active`, `-ink`, `-icon` -> `fill-strong`, `-ink`, `-icon`; `sidebar-hover` + `search-row-active` -> new `overlay-hover`; `search-panel-from/to` + `dialog-from/to` -> new `panel-from/to`. Colour tokens 132 -> 119. |
| 3 | 131 `text-[Npx]` (10, 11, 13, 15, 17, 22, 28) -> `text-micro/label/meta/body/subtitle/title/display`, 19 `tracking-[..em]` -> `caps/display/title/snug`, 97 `rounded-[Npx]` -> `field/control/card/popup/badge/thumb/panel/hero` plus `xl` and `3xl` for 12px and 24px. A custom `text-*` token sets only `font-size`, like the arbitrary value did, so line-height is unchanged. |
| 5 | `WebItemRow` checkbox tick `text-white` -> `text-action-foreground` (the one intended change: the tick turns dark on the dark theme's orange). The harness has no checked item, so this one is verified by reading and by the contrast test. |
| 6 | 239 `[Npx]`/`[Nrem]` size and space utilities -> spacing-scale numbers (`px-[18px]` -> `px-4.5`), `max-w-[330px]` -> `max-w-rail`, both `grid-cols-[340px_..]` -> `[var(--container-narrow)_..]`. New `--size-control: 3.25rem` for the 52px button height (11 uses, `h-(--size-control)`). |
| 9 | `--z-*` variables and `z-*` utilities: `raised 10, sticky 20, overlay 30, nav 40, anchored 45, sidebar 50, modal 100, banner 150, toast 200, fullscreen 300, popup 400`. 26 raw `z-N` replaced, `AllergenSwapPopover` inline 9999 -> `var(--z-popup)`, `.modal__backdrop` uses `var(--z-modal)`. `overlay` and `anchored` are additions to the section 10 list, needed to keep today's order (see below). |
| 14 | `theme.ts` mirrors `surface-page`: new `tests/themeColors.test.cjs`. The light HeroUI bridge (`--surface`, `--overlay`, `--field-background`, `--segment`) now aliases tokens instead of repeating `#ffffff`. |

Stacking: the sidebar moving from 69 to 50 changes nothing because no other layer sat between 50 and 69 except the duplicate-recipe dialog (was `z-50`, below the sidebar and above the phone nav and FAB). It becomes `z-anchored` (45) so it still sits above `nav` 40 and below `sidebar` 50. HeroUI's own 50s (`.toast-region`, `.alert-dialog__backdrop`, `.drawer__*`) are either overridden (`z-toast`, `.modal__backdrop`) or unused. The 20-versus-30 merge of sticky headers is safe because those elements never overlap; the two real 30s (`RecipeIngredientsSheet`, Auth card) became `overlay`.

### Stage 2 (partly done)

| Step | State |
|---|---|
| Aisle and platform colours missing in light mode | Done: `@theme static`, `tests/dynamicTokens.test.cjs`, contrast pairs added |
| 15 and the one-theme colour merges | Done: colour tokens 119 -> 104 |
| 4, 13 text sizes | Done: rem-based scale with paired line heights, no arbitrary or default sizes left. Editable fields are 16px below `md` (`tests/fieldFontSize.test.cjs`) |
| 7 motion, 8 radii, 10 letter spacing and arbitrary leading, 11 breakpoints, 12 shadows | Not started |
| Lint rule | Not started |

The "Left for stage 2" list below was written before this and is kept as the stage 1 record.

### Left for stage 2

- Equal in both themes but not merged: `ink-inverse` = `action-foreground` = `member-ink`, and `input-border` = `toggle-off` (kept on purpose, section decisions). `platform-website-*` = `aisle-dairy-*`: merging them makes Tailwind emit the aisle variables in light mode, which today it does not (see the bug below), so it changes the Dairy aisle's colour.
- Equal in one theme only: light `ink-secondary` = `home-tonight-muted`, `ink-tertiary` = `menu-muted`, `danger-ink` = `menu-danger`, `control(-hover)` = `home-tonight-control(-hover)`, `sidebar-ink` = `menu-ink`, `menu-from/to` = `panel-from/to` (dark differs by 0.7-2.2 dE), `surface-raised` = `surface-overlay` = `search-field` = `home-tonight`; dark `surface-card` = `surface-raised`, `control` = `search-skeleton`, `ink-secondary` = `tonight-muted`, `action-ink` = `action-tint-ink` = `source-url-title`, `allergen-ink` = `fat-ink` = `aisle-pantry-fg`, `success-ink` = `aisle-produce-fg` = `source-text-title`, `action-hover` = `member-c`, `divider` family. `menu-panel` elevation equals `search-panel` in light only.
- Arbitrary values that match no token or are the stage 2 text steps: 12.5/11.5/13.5/14.5/15.5/10.5/9.5/8/21/26/30px text, 14px, 12px; `rounded` 3/5/7/11/30px; `tracking` 0.07em/0.05em/0.18em; the brand gradient `from-[#E3773C] to-[#CF6528]` (equals `action-hover`/`action` in dark only); `text-[#1C1C1E]` and `text-[#3A332E]` on fixed light surfaces (the tokens flip in dark); the other `grid-cols-[..]` templates; `calc()`, `min()`, `%` sizes.
- Found while testing, not changed: the light values of the six aisle tokens are never emitted, because Tailwind only emits `@theme` variables it sees used as literals and the aisle ones are built from a template string in `aisles.ts`. In light mode the aisle chips and labels lose their colours (the Dairy label renders black). Fix in stage 2 with `@theme static` or literal references.
