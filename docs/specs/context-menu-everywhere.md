# Context menu everywhere (mobile)

Status: pending — waiting on the user's design of the context menu. No implementation until that design lands; then all places below are migrated in one go.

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

## Open design decisions

- Home "+": drop subtitles, clipboard banner and tip, or support a richer row type?
- Share menu and "Move to": submenus/nested pages inside the menu, or a second menu after the first closes?
- Visual treatment of selected state, title/message header and colored icons.
- Fallback presentation for menus opened without an anchor.

## Implementation notes (for later)

- Keep repeated-tap safety: the menu already guards double selection (`handledRef`); keep existing per-action guards (`runExclusive`, `busyRef`, etc.).
- Keep accessibility actions that mirror long-press menus (DishRow, dish-type tiles, CompactRecipeRow).
- New strings go into all 7 locale files.
