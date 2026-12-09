# Recipe edit/read style parity

## Context

On the one-page recipe screen (`apps/mobile/src/screens/RecipeDetailScreen`, `RecipePage.tsx` and
`DeferredSections.tsx`) every section swaps between a read form and an edit form in place. The edit forms had
drifted from the read forms (card margins, fonts, reading font size, header heights, hidden legend slot, title
width), so switching to edit visibly restyled the recipe. Goal: the only visible differences are genuine edit
affordances (row chevrons, placeholders, add buttons, delete footer, inputs, dimmed read-only boxes). The edit
components now reuse the read styles (`readIngredient*`, `ingredientName`, `stepText`, `stepBody`, `groupCard`,
`titleRow`/`titleColumn`, `MacroStrip`) and the reading metrics (`getReadingMetrics(fontSizeIndex)`).
NewRecipeScreen (`EditView`) shares the edit components, so it inherits the same layout (its font size comes from
the new `useFontSizeIndex` hook).

Legend: ☑ fixed in code, "kept" = intentional difference.

## Audit

| Section | Property | Read value | Edit value (before) | Action |
| --- | --- | --- | --- | --- |
| Hero | image height / width | `readHero` 100% x 296 | same `HeroImage` reused | ☑ identical (Change photo overlay is an affordance) |
| Hero | no-photo state | small spacer (`topInset + 56`) | `heroPlaceholder` pressable, `HERO_HEIGHT` (0.75 x width) | kept: add-photo tile is an affordance; ☑ its height now uses `readHero` (296) so it matches the read "image failed" placeholder |
| Title | font, size, line height, letter spacing, colour | `typography.recipeTitle`, ink | `typography.recipeTitle` + `editInput` (padding 0, ink) | ☑ identical (padding 0 removes TextInput default padding) |
| Title | available width | `titleRow`: column + 40pt favourite button, gap 12 | full width (no star) so wrapping differed | ☑ edit uses `titleRow`/`titleColumn` plus `favouriteSpacer` (`ICON_BUTTON_DEFAULT_SIZE`) in RecipePage (`reserveFavouriteSpace`); NewRecipe has no star so no spacer |
| Title | gap title to byline | `titleColumn` gap 6 | `editTitleColumn` gap 6 | ☑ same style now |
| Taxonomy | pills (size, tone, gaps) | `Pill md`, `tagRow` | same component | ☑ identical; "+ Edit tags" pill is an affordance |
| Nutrition | container, padding, radius, background | `MacroStrip` | custom `editStatsCard` copy | ☑ edit renders `MacroStrip` with `valueNode` inputs |
| Nutrition | cell padding | 2 | 4 | ☑ shared cell |
| Nutrition | label | `tileMeta` 13/18 | `meta` 14/19 | ☑ shared cell |
| Nutrition | value font | `cardTitle` + tabular nums | `cardTitle`, no tabular nums | ☑ `editStatInput` adds tabular nums |
| Nutrition | value content | formatted time (`1h30m`), `–` | raw minutes input, `–` placeholder | kept: inputs and placeholders |
| Serves / cook | stepper width | stepper shares the row with the Cook button | stepper full width (button removed) | ☑ Cook button stays in edit, wrapped in `DimmedWhileEditing` (dimmed, inert) |
| Serves / cook | row height | 54 | 54 | identical |
| Reading prefs, issue banner, allergen box, source notes | all | read forms | same, dimmed | kept: dimmed read-only boxes |
| Ingredients header | row height | 36 (HeaderPillButton) | 28 (no action) | ☑ `SectionHeader.trailingMinHeight = HEADER_PILL_HEIGHT` |
| Ingredients header | top gap, title style | 32, `sectionHeading` | same | identical |
| Ingredients | legend slot under header | `LinkLegend` slot (20 high + 12 margin) | absent (32pt shorter) | ☑ empty `linkLegendSlot` rendered |
| Group card | horizontal margin | 16 (`groupCard`) | 20 (`groupCardEdit`) | ☑ edit uses `groupCard`, `groupCardEdit` removed |
| Group card | header trailing chevron space | `Expandable` chevron (14 + 12 gap) | none, count sat 26pt further right | ☑ `editGroupHeaderInset` reserves `EXPANDABLE_TRAILING_WIDTH` (no fake chevron) |
| Group card | count label | `meta` tertiary tabular | no tabular | ☑ tabular added |
| Group card | group name | `groupTitle` text (capitalised) | multi-group: `groupTitle` input, padding 0, ink | kept: editable input (raw value, not capitalised); single group shows the same static title |
| Group card | extra "All ingredients" card | shown when more than one group | absent | kept: derived read-only view |
| Ingredient row | quantity font | reading `fontSize` + `ingredientLineHeight`, width 84, tabular, top padding 12 | 17/23 fixed (ignored font size setting) | ☑ `metrics` passed to the row; same `readIngredientLeading` + `readIngredientQuantity` |
| Ingredient row | name font | `ingredientName` + metrics | `ingredientName` without metrics | ☑ metrics applied |
| Ingredient row | body width | full row width | 18pt chevron column shrank the text | ☑ chevron is absolutely positioned in the card padding (`editRowChevron`); body is `readIngredientBody` |
| Ingredient row | row min height, divider | 46, hairline `dividerCard` | same values, separate style | ☑ `readIngredientRow` reused |
| Ingredient row | amount | scaled and converted (`ConvertedAmountBox`) | raw stored amount | kept: edit shows stored values; invalid amount red and empty-name placeholder are affordances |
| Ingredient row | chevron | none | right chevron | kept: edit affordance (whole row is the 44pt+ tap target) |
| Ingredients | add button | none | "+ Add ingredient" (hitSlop 8) | kept: affordance |
| Steps header | top gap 36, title | same | same | identical |
| Step row | text font | reading `fontSize` + `stepLineHeight` | 17/25 fixed | ☑ `metrics` passed; shared `stepText` |
| Step row | body | `stepBody` (centred, min 34) | `editStepBody` + 4pt top padding hack | ☑ shared `stepBody` + `stepBodySpaced` |
| Step row | circle, number, timeline line, column gap, list padding | `stepCircle`, `stepNumber`, `stepLine`, `stepRow`, `stepsList` | same styles | identical (circle always ink: read open state) |
| Step row | timer chip | live `TimerChip` | `GhostTimerChip` (40% opacity, same box) | kept: inert preview |
| Step row | last row | no line, no spacing | line + spacing then add button | kept: leads into the add step row |
| Steps | add step | none | dashed circle + "Add step" (hitSlop 8) | kept: affordance |
| Notes | all | `NotesSection` | same component | identical |
| Related | tile size, row padding, header | 140 tiles, `relatedRecipesRow` | same | identical |
| Related | header action / remove / add tile | "Edit" / none / none | "Link recipe", remove button (28 + hitSlop 8), dashed add tile | kept: affordances |
| Footer | spacing | `insets.bottom + 40` with delete button | same | identical; delete footer in edit is an affordance |

## Verification

- `pnpm exec tsc --noEmit -p .` in `apps/mobile`: clean.
- Not run on device. Compare on device: title wrapping (long title with and without star), nutrition strip and
  stats card height and label size, ingredients header position and first card top, group card edges and count
  position, ingredient quantity and name size at all three font sizes, step text size and wrapping, Cook button dimmed
  in edit, scroll position when toggling edit (no jump), and the NewRecipe screen.
