# Context menu everywhere (mobile)

Status: implemented, awaiting on-device check (iOS + Android) — design landed (Claude Design canvas "Carrot Mobile Design", page *Mobile - Menu*, "Carrot menu v2"). All places below are migrated in one go.

## Context

The meal plan screen has a new anchored context menu (`apps/mobile/src/components/ContextMenu/`), opened from a dish row's long-press or tap (`screens/MealPlanScreen/DishRow.tsx`, `index.tsx`). The rest of the app still uses a mix of native menus (`@react-native-menu/menu` `MenuView`), iOS-only `ActionSheetIOS` sheets (which do nothing on Android), the shared action-sheet helper (`context/DialogContext.tsx` `useActionMenu` + `components/dialogs/ActionMenuSheet.tsx`), alerts used as choice lists, and a custom popover for Home "+". Goal: one consistent menu across the app.

All paths below are relative to `apps/mobile/src`.

## Required menu changes (part of the design)

1. **Cover the header.** The menu renders as `absoluteFill` inside the screen, so it cannot appear over the native header (Home household switcher, Home "+"). Host it once at the app root and open it through a hook, like `context/DialogContext.tsx`.
2. **Selected state.** `ContextMenuItem` has no checked/selected state; sort, settings and household pickers need a checkmark on the current choice.
3. **Richer content.** No menu title or message, no item subtitle, no colored icon (household color dot), no submenus or nested pages.
4. **Finish the meal plan menu.** "Move to…" still opens the iOS-only day sheet (`screens/MealPlanScreen/useDishActions.ts`, `showDayPicker`, including the "Next week…" step).

## Places to migrate

**A. Simple item lists (need change 1 where in the header)**
1. Home household switcher: `components/HouseholdHeaderTitle.tsx`, `hooks/useHouseholdMenu.ts` (MenuView). Needs root hosting, checkmark on active household, colored dots.
2. Browse recipe tile/row long-press: `screens/BrowseScreen/useRecipeActions.ts` (`handleRecipeLongPress`; favourite, edit, add/remove per household, delete). iOS-only today.
3. Home import row menus: `screens/HomeScreen/useImportJobActions.ts` (duplicate, failed, pending menus; trigger in `ImportRow.tsx`). iOS-only; uses title + message (change 3).
4. Recipe detail household chip long-press: `screens/RecipeDetailScreen/RecipeMemberRow.tsx` (MenuView, "Delete").
5. Household detail member actions: `screens/HouseholdDetailScreen/useMemberActions.ts` (Make admin / Remove) via `useActionMenu`.
6. Household detail invite code: `screens/HouseholdDetailScreen/useInviteActions.ts` (Copy / Regenerate) via `useActionMenu`.
7. Dish-type tile/pill "Change thumbnail": `components/taxonomy/DishTypeTile.tsx`, `components/taxonomy/DishTypeSlimPill.tsx`, `components/taxonomy/useDishTypeThumbnailMenu.ts` (MenuView).
8. My Recipes row long-press: `screens/MyRecipesScreen/useMyRecipeActions.ts` (`confirmDelete`, alert with 1–2 delete choices).

**B. Need the selected state (change 2)**
9. Browse sort: `screens/BrowseScreen/CountLine.tsx` (MenuView with `state: 'on'`).
10. Settings Language / Week start / Units / Appearance: `screens/SettingsScreen/PreferencesSection.tsx` via `useActionMenu`. Language has 7 options; mind menu height.

**C. Need extra design work**
11. Home "+" add menu: `screens/HomeScreen/AddMenuPopover/` (custom Modal popover with subtitles, clipboard "Import" banner, tip footer). Needs root hosting.
12. Recipe detail share/actions button: `screens/RecipeDetailScreen/HeaderItems.tsx` (`ShareHeaderItem`; households submenu with checkmarks).
13. Meal plan "Move to" day picker: `screens/MealPlanScreen/useDishActions.ts` (change 4).
14. Shopping list "Clear done" confirm: `screens/ShoppingListScreen/useClearDone.ts` (iOS-only); anchored one-item destructive menu under the button.
15. Retire the shared helper: `context/DialogContext.tsx` `showActionMenu` + `components/dialogs/ActionMenuSheet.tsx` once 5, 6, 10 move. Callers without an anchor may need a centered fallback.

## Leave alone

- Confirmation and error alerts (log out, delete account, leave household, discard changes, invitation accept/decline, recipe changed/reload).
- Bottom sheets: AddRecipeDrawer, AddToMealPlanSheet, QuantityUnitPickerModal, Browse GroupSheet, TaxonomyEditorSheet, PromptSheet.
- Tooltips: nutrition disclaimer (`components/NutritionBoxGrid.tsx`), `screens/RecipeDetailScreen/AiEstimatePopover.tsx`.

## Design (menu v2, from the Mobile - Menu page)

One shared component grown from the meal plan "M1 Glass list". Same glass, type and spacing; every new slot is optional.

- **Frame:** width 270 (opt-in `wide` = 300 for long rows, e.g. Home "+"), radius 20, glass tint/ring/shadow as today. Blocks are separate glass cards 8 apart; destructive items always sit in their own last block. Inside a block a *section break* is a 6 px band (`palette.menuSectionBand`).
- **Row:** padding 14 × 16, gap 12. **Icon on the left** (20 px, ink; optional per-item colour) or a **colour dot** (12 px circle, 2 px faint ring, centred in a 20 px box). Label 16 / 500 (line height 20); optional **subtitle** 13 secondary under it. Right side, in this order: optional **trailing value** (15, secondary), **checkmark** (18 px, accent `palette.actionText`-like orange: light `#CF6528`, dark `#F3A673`), or **chevron** (16 px, secondary) for a submenu. Disabled = opacity 0.38. Destructive = `palette.menuDestructive` for label and icon.
- **Header** (optional): title 13 / 650 secondary + message 13 tertiary (max 2 lines), padding 13/16/11, hairline under it.
- **Footer tip** (optional): lightbulb 16 + 13 secondary text, hairline above.
- **Banner slot** (optional, top of the first block): tinted rounded card (margin 8, radius 14, padding 10 × 12): icon + title 14 / 600 + one-line subtitle + small accent pill button. Used by the Home "+" clipboard "Import".
- **Submenus: push** (the design's recommended S1). The menu keeps its frame and swaps to the child page (slide in from +24 px, 260 ms); the child page starts with a back row (accent `chevron.left` 18 + page title 15 / 600). Child rows use 13 px vertical padding. No cascade menus.
- **Opens from anywhere:** mounted once at the app root and opened through a hook with an anchor (header button, chip, long-pressed row). It covers native headers. Grows from the nearest corner, opens below the anchor and flips above when there is no room. A dim scrim sits behind it (light `rgba(40,30,20,0.22)`, dark `rgba(0,0,0,0.45)`).
- Icons are `expo-symbols` with an Android Material Symbol for each (`{ ios, android }`), so Android shows icons too.

## Decisions

- Icon side: left (design's new default). Submenus: push. All v2 slots are implemented.
- Home "+": keep subtitles, the clipboard banner and the tip (design: "behaviour kept"), `wide` width.
- Share menu, Browse "Households" and meal plan "Move to": push submenus. "Move to" shows the current weekday as trailing value; the day list shows the current day with a checkmark (selecting it just closes); "Next week…" pushes a second page.
- Selected state: orange checkmark on the right. Household rows: colour dot on the left.
- Fallback without an anchor: centred on screen. In practice every caller passes an anchor (settings rows, member rows and the invite card anchor to the pressed row).
- Only existing actions are migrated. Mock-only items in the design (e.g. "View profile", "Share invite", "Try again", "Rename", "Move to other household", "Copy link") are not added by this work.
- Not in this pass: lifting the pressed source above the scrim with an orange ring, and blurring the scrim (needs a per-caller snapshot of the source; left as a follow-up).

## Component API (`components/ContextMenu/`)

- `ContextMenuProvider` (rendered once at the root, inside `DialogProvider`) hosts the menu in a transparent `Modal` so it sits above native headers and native modals. `useContextMenu()` returns `openMenu(request)`.
- `request`: `{ anchor?, title?, message?, items, tip?, banner?, wide?, accessibilityLabel?, onClose? }`.
- Item: `{ key, label, subtitle?, icon?, iconColor?, dotColor?, value?, checked?, destructive?, disabled?, sectionStart?, submenu?: { title, items }, onPress? }`.
- Repeated taps: opening while a menu is open or closing is ignored; one selection per opening (`handledRef`); the chosen action runs after the menu has fully closed (after `Modal` dismiss), so it can safely open alerts, sheets or navigate.
- Accessibility: menu is modal (`accessibilityViewIsModal`, escape / back closes), rows are buttons with `selected` state for checked rows, the back row is labelled "Back".

## Implementation status

All 15 places are migrated; `useActionMenu` / `ActionMenuSheet` are removed; typecheck passes. Not yet run on a device.

- Household switcher has no member-count subtitles (`HouseholdOut` has no count). Settings Units has no subtitles (the "original" option has no short hint).
- My Recipes: the menu's delete items still ask for a final Alert confirmation (the old alert was the confirmation).
- `@react-native-menu/menu` is no longer imported; removing the dependency needs a native rebuild (left for a separate change).
- `addMenu.close` locale key is now unused.

## Implementation notes

- Keep repeated-tap safety: the menu already guards double selection (`handledRef`); keep existing per-action guards (`runExclusive`, `busyRef`, etc.).
- Keep accessibility actions that mirror long-press menus (DishRow, dish-type tiles, CompactRecipeRow).
- New strings go into all 7 locale files.
