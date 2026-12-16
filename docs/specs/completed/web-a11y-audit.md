# Web accessibility audit (apps/web, branch web-redesign)

Date: 2026-12-16. Target: WCAG 2.1 AA, plus WCAG 2.2 2.5.8 Target Size (Minimum) and 2.4.11 Focus Not Obscured (Minimum) where they can be checked from the code. The audit itself changed no code.

Paths are relative to `apps/web/`. Line numbers are from the review and may drift by a few lines.

## Status: fixed (2026-12-16)

All findings below were worked through; see `web-a11y-fixes-plan.md`. The findings are kept as written, so they describe the app before the fixes.

Checked in Chrome with mocked API data: axe on 15 screens in light and dark at 1280px and 390px (60 runs), keyboard flows for the main dialogs, menus, cook mode, meal plan and shopping, and page overflow at 320px.

Accepted exceptions:
- DayStrip cells ("Your cooking", 30 days) stay under 24px (2.5.8). Every day can also be reached through the week stepper and day rows.
- Aisle dots and decorative dividers stay below 3:1. They carry no information on their own.
- After cook mode closes, focus goes to the recipe dialog, not the Cook button.

Confirmed by the user on 2026-12-16: VoiceOver on iPhone, and the mobile welcome screen Privacy Policy link.

Not checked: NVDA, TalkBack, 400% zoom, and contrast of text over real photos.

## How it was checked

1. **Static HTML scan.** The `a11y-audit` skill's `a11y_scanner.py` was run on `index.html`, the only HTML file outside `dist/`. Result: 0 Level A, 0 AA, and 1 info finding (no `<main>`; the React shell fills that page). The scanner cannot see TSX markup.
2. **Token contrast.** The CSS variables in `src/index.css` (`@theme`, `:root`, `[data-theme='dark']`) were resolved, with translucent tokens composited over the surface they sit on. 98 foreground/background pairs were run per mode (196 checks) through `contrast_checker.py`. Text needs 4.5:1. UI components, icons and focus rings need 3:1. HeroUI's `--focus` is `var(--accent)`, which is `--color-action`.
3. **Code review.** Every `.tsx` file in `src/` was read, split into six areas: shared shell, RecipeDetailModal, modals and auth, Home and Recipes, Meal plan and Shopping, and Settings. The orchestrator checked the key claims against the source, including `lang`, `document.title`, `<main>`, the PageHeader h1, the Switch names, menu `checked` state, and the HeroUI `ModalHeader` and `ToastRegion` internals.
4. **Dev-server keyboard spot check: not done.** Home and the modals need a signed-in API. The only backend reachable is production, and pointing a local dev server at it was out of scope.

Severity uses the WCAG level of the criterion that fails: **A** (critical), **AA**, or **BP** (best practice, AAA, or advisory).

---

## Shared fixes that resolve many findings at once

| # | Fix | Where | Findings resolved |
|---|-----|-------|-------------------|
| S1 | **Name every HeroUI dialog.** `ModalHeader` is a plain `div`. Only `ModalHeading` (a React Aria `Heading` with `slot="title"`) labels the `Dialog`. Wrap the title in `<ModalHeading>`, or add a small `ModalTitle` helper. | 21 dialogs (A1) | 21 unnamed dialogs |
| S2 | **App shell landmarks and route announcements.** Use `<main id="main" tabIndex={-1}>` in `RoutedAppShell`, add a translated skip link, set `document.title` per route, move focus to `<main>` or the h1 after navigation, and sync `<html lang>` in `i18n.ts`. | `components/AppShell/RoutedAppShell/index.tsx`, `src/i18n.ts` | A2, A3, A4, A5, plus the missing-`<main>` notes in Meal plan, Shopping and PublicRecipe |
| S3 | **ContextMenu checked state.** When `action.checked !== undefined`, render `role="menuitemradio"` or `menuitemcheckbox` with `aria-checked`. Add those roles to `ENABLED_ITEMS`. | `components/ContextMenu/ContextMenuPanel/ContextMenuItemRow/index.tsx:104`, `ContextMenuPanel/index.tsx:58` | Language, units, sort, household, tags, aisle move, MenuSelect: every selection menu |
| S4 | **One focus-ring utility.** Replace `focus:outline-none … ring-action/30` and tint-only rings with a solid `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action`. Ship it as a shared class, such as the existing `Sidebar/styles` `FOCUS_RING`, and use it everywhere. | About 15 inputs (AA-FOCUS) | All the 2.4.7 and 1.4.11 focus findings |
| S5 | **One focus-managed overlay primitive.** Five custom overlays (`PickerSheet`, `CookMode`, `RecipeIngredientsSheet`, `ShareRecipeDialog`, `GetAppScreen`) are missing some or all of focus-in, trap, Esc, inert and focus return. Move them onto HeroUI `Modal`/`Drawer` through `AnimatedModal`, or add a `useDialogFocus` hook to `PopupSurface`. | A6 | 5 Level A findings, plus AllergenSwapPopover and AddToListPopover inert |
| S6 | **Field label and error wiring.** Give `ModalTextField` and `AuthTextField` `error` and `hint` props that set `aria-invalid` and `aria-describedby`, and use `role="alert"` on the error. | `pages/SettingsPage/desktop/ModalTextField.tsx`, `components/Auth/AuthTextField` | 3.3.1 across Login, Register, CompleteProfile and Settings |
| S7 | **NetworkImage fallback.** When `alt === ''`, render the failed state `aria-hidden`. Otherwise translate "Image unavailable for {alt}". Callers that repeat a visible title should pass `alt=""`. | `components/NetworkImage.tsx:72-75` | About 18 call sites |
| S8 | **RESOLVED. Token contrast.** Darken `ink-tertiary`, `ink-placeholder`, `menu-muted` and `fat-ink` in light mode, and give inputs a 3:1 boundary (see the contrast section). | `src/index.css` | 1.4.3 and 1.4.11 across 100+ files |
| S9 | **Live-region helper.** Add an always-mounted, visually hidden `role="status"` announcer (`announce(t(...))`) for counts, adds and moves, step changes and copy results. The HeroUI `ToastRegion` is a React Aria live region, so toasts are covered. | New shared hook | Most 4.1.3 findings |

---

## Level A (critical)

### A1. 21 dialogs have no accessible name (4.1.2, 2.4.6)
`ModalHeader` renders `dom.div` (`@heroui/react/dist/components/modal/modal.js:174`), so `Dialog` gets no `aria-labelledby`. Affected `ModalDialog` usages with no `ModalHeading` and no `aria-label`:
- `components/AssignToMealPlanModal.tsx:249`
- `components/ExpiredTimersModal.tsx:94`
- `components/HouseholdSwitcher.tsx:93`
- `components/RecipeDetailModal/index.tsx:419`
- `components/ResumeTimersModal.tsx:89`
- `pages/PublicRecipePage.tsx:175`
- `pages/RecipesPage/DeleteRecipeModal.tsx:39`
- `pages/RecipesPage/ImportDuplicateModal.tsx:34`
- `pages/RecipesPage/ImportManualActionModal.tsx:30`
- `pages/RecipesPage/MoveHouseholdConfirmModal/index.tsx:57`
- `pages/SettingsPage/CreateHouseholdModal.tsx:72`
- `pages/SettingsPage/ManageHouseholdModal.tsx:246`
- `pages/SettingsPage/LogoutConfirmModal.tsx:35`
- `pages/SettingsPage/desktop/ChangeEmailModal.tsx:124`
- `pages/SettingsPage/desktop/ChangePasswordModal.tsx:113`
- `pages/SettingsPage/desktop/DeleteAccountModal.tsx:121`
- `pages/SettingsPage/desktop/DisconnectGoogleModal.tsx:67`
- `pages/SettingsPage/desktop/EditProfileModal.tsx:71`
- `pages/SettingsPage/desktop/JoinHouseholdModal.tsx:70`
- `pages/SettingsPage/desktop/LeaveHouseholdModal.tsx:72`
- `pages/SettingsPage/desktop/TimerSettingsModal.tsx:33`

**Fix:** S1. For the recipe modal, pass `aria-labelledby` pointing at the title id. In edit mode, use `aria-label={recipe.title}`.

### A2. `<html lang>` never follows the locale (3.1.1)
`index.html:2` hard-codes `lang="en"`. Nothing calls `i18n.on('languageChanged')` or sets `documentElement.lang`, so screen readers speak Polish, German and the other locales with English rules.

**Fix:** in `src/i18n.ts`, add `i18n.on('languageChanged', l => { document.documentElement.lang = l })` and set it once after init.

### A3. No `<main>` landmark and no skip link in the signed-in app (2.4.1, 1.3.1)
`components/AppShell/RoutedAppShell/index.tsx:~186` wraps content in a `div.flex-1`. Keyboard users tab through about 12 sidebar stops on every page. `<main>` exists only in AuthLayout, CookMode, PublicRecipePage and `ShoppingListPage/DesktopLayout/index.tsx:111`.

**Fix:** S2. Then remove the duplicate `<main>` from Shopping DesktopLayout.

### A4. Pages are not titled (2.4.2)
No `document.title` is set anywhere, so every route is "Carrot".

**Fix:** in an effect keyed on `location.pathname`, set `document.title = \`${t(routeTitleKey)} · Carrot\``. Include the Settings sub-routes and the public recipe title.

### A5. The mobile page heading sits inside a button (1.3.1, 4.1.2)
At `components/PageHeader.tsx:40-46` the `<h1>` is a child of a `<button>`. Button children are presentational, so phone pages have no h1. The button's name ("title + household") doesn't say it opens a switcher.

**Fix:** move the h1 out as a sibling. Give the button `aria-haspopup="dialog"` and a label such as `t('households.switchContext')`.

### A6. Custom overlays without focus management (2.4.3, 4.1.2, 1.3.1)
- `components/RecipeDetailModal/CookMode.tsx:198`: a full-screen `fixed inset-0` div with no `role="dialog"` or name. Focus drops to `body` because the trigger unmounts, there is no trap, and the background is not inert.
- `pages/MealPlanPage/PickerSheet.tsx:23-40`: `role=dialog aria-modal` with no trap, no inert background and no focus return. The document-level Esc handler also fires while a nested menu is open.
- `components/RecipeDetailModal/RecipeIngredientsSheet.tsx:47-51`: `role="dialog"` with no `aria-modal`, no focus move or trap, and Esc closes the whole recipe modal.
- `components/RecipeDetailModal/ShareRecipeDialog.tsx:57-65`: `aria-modal` set, but no focus move, trap, Esc or focus restore.
- `components/GetAppScreen/index.tsx:441-445`: `role=dialog aria-modal` with no focus move, trap, Esc or inert background.

**Fix:** S5.

### A7. Settings switches have no names (4.1.2)
These HeroUI `<Switch>` elements contain only `Control`/`Thumb`, and the caption is a sibling `<p>`:
- `pages/SettingsPage/PreferencesSection.tsx:133` (wake lock)
- `pages/SettingsPage/TimerSettingsSection.tsx:267` (keep screen on; also used in TimerSettingsModal)
- `pages/SettingsPage/AllergiesSection.tsx:377` (auto-substitute)

**Fix:** add `aria-label={t(...)}`, as `desktop/RowSwitch.tsx` already does.

### A8. Icon-only or glyph-only buttons without names (4.1.2, 1.1.1)
- `components/RecipeDetailModal/CookMode.tsx:372-390`: the previous and next step chevrons have no name. **Fix:** `aria-label={t('cookMode.prevStep' / 'nextStep')}` and `aria-hidden` on the icons.
- `pages/SettingsPage/ManageHouseholdModal.tsx:295-297` (Copy) and `:299-306` (RefreshCw): HeroUI `Button`s with only an icon. **Fix:** `aria-label={t('common.copy')}` and `t('settingsPage.household.newCode')`.
- `pages/SettingsPage/TimerSettingsSection.tsx:193-219`: the ⏸ ▶ ✕ buttons are named only by the glyph, because `title` loses to content in the name computation. **Fix:** `aria-label={\`${t('common.pause')}: ${timer.recipeTitle}\`}`, with the glyph `aria-hidden`.
- Colour swatches at `pages/SettingsPage/ManageHouseholdModal.tsx:267-273` and `pages/SettingsPage/CreateHouseholdModal.tsx:489-495` have no name, role or state, and the selection shows only as a ring (also 1.4.1). `pages/SettingsPage/desktop/HouseholdNameCard.tsx:343` names them with the raw hex value. **Fix:** a `role="radiogroup"` with `aria-label`, and on each swatch `role="radio"`, `aria-checked` and a translated colour name.

### A9. Unlabelled form inputs (1.3.1, 3.3.2)
- `pages/SettingsPage/ManageHouseholdModal.tsx:253`: the household name input.
- `pages/SettingsPage/ManageHouseholdModal.tsx:331`: the invite email input, which has only a placeholder.

The captions at :250 and :328 are not associated with either input. **Fix:** use `<label htmlFor>`, or add an `aria-label`.

### A10. Selection state hidden from assistive tech (4.1.2, 1.3.1)
- **S3:** the ContextMenu `checked` state is shown only by an `aria-hidden` tick on a `role="menuitem"` (`ContextMenuItemRow/index.tsx:104`).
- **Household switcher:** `components/HouseholdSwitcher.tsx:40-55` marks the active household only by background and an unhidden Check icon. **Fix:** add `aria-current="true"`, make the icon and swatch `aria-hidden`, and add a focus ring.

### A11. Nested interactive elements (4.1.2, 2.1.1)
- `pages/RecipesPage/RecipeCard.tsx:60-68`: a `div role="button"` contains the favourite button, the RowMenu button and `span role="button"` tags. `handleKeyDown` (42-47) opens the recipe on Enter pressed on any inner button, and Space scrolls the page.
- `components/RecipeDetailModal/RecipeStepList.tsx:92-107`: each step is a `div role="button" aria-pressed` that contains a StepTimerChip `<button>`.
- `components/AddRecipeModal/ImportPhotoPanel.tsx:73-116`: the drop zone is `div role="button"` with a "Take photo" `<button>` inside it, and it has no focus style.
- `components/RecipesTable/RecipeRow/index.tsx:119-131`: the row is a `div tabIndex=0 onClick` with no role or name. It carries invalid `aria-selected` and `aria-current` and contains buttons.

**Fix:** make the wrapper non-interactive. Expose one real primary control (a title `<button>` or `Link`, or a "Mark step n done" checkbox) as a sibling of the other controls. A stretched-link pattern keeps whole-card click for the mouse.

### A12. Clickable containers that are not keyboard-complete (2.1.1, 4.1.2)
- `pages/RecipesPage/RecipeGrid/RecipeGridCard.tsx:84-92`: a focusable `div` with no role or name, handling Enter only (line 54), so Space does nothing in select mode. **Fix:** as A11.
- `pages/RecipesPage/RecipeSearch/SearchNoMatch.tsx:26-33`: the "Try again" button sits inside `role="listbox"` (`SearchPanel.tsx:62-74`) and can't be reached, because the panel closes on input blur. **Fix:** render it outside the listbox and keep the panel open while focus is inside it.
- `components/RecipeDetailModal/CookMode.tsx:325`: the 170px scrollable ingredient rail of plain text can't be scrolled by keyboard. **Fix:** `tabIndex={0} role="region" aria-label`.
- `pages/ShoppingListPage/WebItemRow/index.tsx:41,118-121`: desktop rows keep only `onPointerDown`, so reordering within an aisle is pointer-only. **Fix:** add a grip button with the dnd-kit listeners, as the phone row has, or "Move up/down" menu items. This also fails 2.5.7 (AA).

### A13. CookMode keyboard handler hijacks keys (2.1.1)
`components/RecipeDetailModal/CookMode.tsx:150-164`: a window-level ArrowLeft, ArrowRight and Esc handler ignores only input and textarea. Esc inside the conversion popover or a menu also closes cook mode. **Fix:** skip the event when `defaultPrevented` is set or when the target is inside `[role=dialog],[role=menu],[role=listbox]`, and scope the listener to the cook container.

### A14. Unnamed or role-less progress indicators (4.1.2)
- `components/RecipeDetailModal/CookMode.tsx:243-246`: the bar has an `aria-label` but no role. **Fix:** add `role="progressbar"` with `aria-valuemin`, `aria-valuemax` and `aria-valuenow`.
- `components/RecipeDetailModal/RecipeStepList.tsx:64-69`: `role="progressbar"` with no name. **Fix:** add `aria-label`, or `aria-valuetext={t('recipes.stepsDone', …)}`.

### A15. Hard-coded English in accessible names and visible UI (3.1.1)
`components/RecipeDetailModal/CookMode.tsx:240, 245, 257, 297-302, 311, 381` contains "Close cook mode", "Step n of m", "Done", "Tap to pause", "Tap to resume", "Ready to start" and "Start timer". More hard-coded English:
- `StepTimerChip.tsx:66, 86`
- `context/TimerContext.tsx:131-142`: notification text
- `components/NetworkImage.tsx:74`

**Fix:** add `t()` keys in all 7 locales.

### A16. Colour-only state (1.4.1)
- `pages/MealPlanPage/DayRow.tsx:112-121`: today is shown only by text colour and a tint. **Fix:** add a visible marker plus `aria-current="date"`.
- `components/AssignToMealPlanModal.tsx:126-142`: "today" and "already planned" are shown only by border colour. **Fix:** add the text to `ariaLabel`, add `aria-current="date"`, and use a glyph.
- `pages/MealPlanPage/SidePanel/Insights/DayStrip.tsx:10-14, 54-64`: cell states are distinguished visually only by fill colour (the aria-label is fine). **Fix:** add a pattern or icon per state.

### A17. Animation with no pause (2.2.2)
`components/HouseholdGate.tsx:45-84, 158-180`: the GSAP gradient drift and scale pulse loop forever (`repeat: -1`). **Fix:** use `gsap.matchMedia('(prefers-reduced-motion: no-preference)')` and stop the tweens after about 5 seconds.

### A18. Character-key shortcut (2.1.4)
`pages/HomePage/SearchLauncher.tsx:20-34`: a global "/" focuses search. It is skipped in editable fields, but it can't be turned off or remapped. **Fix:** add a setting to disable it, or require a modifier key. Low impact.

### A19. Label-in-name mismatches (2.5.3)
- `pages/MealPlanPage/WeekStepper.tsx:40-52`: the visible week range is replaced by `aria-label="Go to this week"`.
- `components/RecipeDetailModal/RecipeActionRow.tsx:54-86` with `RecipeActionButton.tsx:34`: the visible short labels (favouriteShort, share, planShort) differ from the aria-labels.

**Fix:** make the aria-label start with the visible text, or drop it.

### A20. Form errors not tied to their fields (3.3.1)
- `pages/LoginPage.tsx:149-174`, `pages/RegisterPage.tsx:322-337` and `pages/CompleteProfilePage.tsx:304-335` have no `aria-invalid` or `aria-describedby`. AuthError's `role="alert"` is good.
- These errors have no `role="alert"`: `pages/SettingsPage/desktop/EditProfileModal.tsx:86`, `JoinHouseholdModal.tsx:87`, `LeaveHouseholdModal.tsx:187`, `ManageHouseholdModal.tsx:349`, `CreateHouseholdModal.tsx:499`, `PhoneLayout.tsx:428`.
- These swallow the error with no message at all: `components/RecipeDetailModal/PopupRelatedSection.tsx:27`, and the clipboard failures at `pages/SettingsPage/desktop/HouseholdInviteCard.tsx:413-415, 435`.

**Fix:** S6, plus `toast.danger` in the empty catches.

---

## Level AA

### AA-CONTRAST: token contrast (1.4.3, 1.4.11), from `contrast_checker.py`

All failures are listed. Dark mode passes every text pair. Passing pairs are omitted; the full dump is in the scratchpad.

| Mode | Pair | Ratio | Need | Usage / note |
|------|------|-------|------|--------------|
| light | `ink-tertiary` #7d746d on `surface-page` #fbf8f4 | 4.32 | 4.5 | 153 uses in 100 files, often at 10 to 12px. Darken to about #716861. |
| light | `ink-tertiary` on `surface-card` #f7f5f2 | 4.20 | 4.5 | same |
| light | `ink-tertiary` on `control` #efebe6 | 3.85 | 4.5 | same; 4.57 on white passes narrowly |
| light | `ink-placeholder` #a39a92 on white / page | 2.77 / 2.61 | 4.5 | Placeholder text. It fails even the 3:1 floor. Darken to about #857c75 (4.5 needs about #7a716a). |
| light | `menu-muted` #8a817a on `menu-to` #ece9e5 | 3.15 | 4.5 | ContextMenu sub-labels and icons (`ContextMenuItemRow:60`, `ContextMenuChoiceRow:13`) |
| light | `fat-ink` #b97a12 on white | 3.59 | 4.5 | `RecipesTable/RecipeRow/MacrosCell:44` |
| light | `fat-ink` on `fat-track` | 3.18 | 4.5 | macro chips |
| light | `aisle-pantry-dot` #f0a43a / `aisle-frozen-dot` #3bafc4 on white | 2.08 / 2.59 | 3.0 | Aisle dots. They pass only if the label text carries the meaning. |
| light | `member-c` #e8894a on white | 2.59 | 3.0 | `Sidebar/HouseholdMemberAvatars` (decorative if names are present) |
| light | `toggle-off` #d6cec5 on white | 1.56 | 3.0 | Switch off track: `RecipeMetaBar.tsx:195`, `RecipeSpecSheet.tsx:170`. Use about #8f857d or add a border. |
| both | `line` / `line-strong` on raised and page | 1.2–1.65 | 3.0 | OK for decorative dividers. Fails where the border is the only boundary of an input, checkbox or chip. |
| both | Field background (`surface-raised`) vs page; `--field-border: transparent` | 1.06 light / 1.10 dark | 3.0 | HeroUI fields have no visible boundary on the page background. Add a `line-strong`-darkened border of at least 3:1 to fields, or check at runtime whether a shadow supplies one. |
| both | `control` fill vs page / raised | 1.1–1.2 | 3.0 | Chips and segmented controls that rely on the fill alone |

Near-misses (pass by less than 0.3): white on `action` #bb5b24 is 4.53, `ink-tertiary` on white is 4.57, `carbs-ink` on track is 4.55, the success tint is 4.73, `--danger` #e5534b on dark raised is 4.66, and the focus ring passes on all surfaces.

**Resolved (S8).** Values are changed in `src/index.css`; `tests/contrast.test.cjs` (`pnpm test:contrast`) checks the listed token pairs in both modes.

| Token (light) | Old | New |
|---|---|---|
| `ink-tertiary` | #7d746d | #6f665f (5.30 page, 5.16 card, 5.61 raised, 4.73 control) |
| `ink-placeholder` | #a39a92 | alias of `ink-tertiary` (dark keeps #948b84) |
| `menu-muted` | #8a817a | #6f665f (5.02 menu-from, 4.64 menu-to) |
| `fat-ink` | #b97a12 | #8f5f0d (5.51 raised, 4.89 on track) |
| `toggle-off` | #d6cec5 | #8f857c (3.61 raised, 3.41 page) |
| `member-a/b/c` | #4a7be0 / #3f9b62 / #e8894a | #3866c8 / #2f7e4d / #b8571a, with new `member-ink` (white light, #1c1511 dark) for initials |
| `source-image-solid` | #7c6ae0 | #6a58d0 (white text 5.36); dark tile icon uses `source-image-hint` |
| `input-border` (new) | none | light #8f857c, dark #7a716a (3.41 to 3.96 on page and raised) |

The new field-border token is named `--color-input-border` because HeroUI already owns `--color-field-border`. `--field-border` and `--field-border-width: 1px` are set in both theme blocks, so HeroUI checkboxes get a visible boundary (the app uses no other HeroUI field components). Text inputs, textareas and custom checkboxes that relied on `border-line` or `border-line-strong` now use `border-input-border`. Normal-size `text-action` text became `text-action-ink`.

Search and add bars (SearchLauncher, RecipeSearch, Picker SearchField, AddBar, AddItemRow, AddRecipeLibrary) now have a 1px `input-border` edge: `--elevation-search-field` uses it in both modes, the others use `ring-input-border`. Ratios: 3.61 on `search-field` light, 3.56 dark; 3.32 on `surface-card` light, 3.61 dark; 3.04 on `control` light (AddItemRow phone pill), 3.24 dark. AddRecipeLibrary may sit on the dialog gradient, where the edge is 3.23 (from) and 2.98 (to) in light, 3.37 and 3.65 in dark: the light `dialog-to` end is just under 3:1 and is left as is.

`Avatar` now takes background and text classes together in `colorClassName`; the "+N" avatar uses `bg-sidebar-icon text-member-ink` (4.99 light, 5.92 dark).

Deliberately unchanged: aisle dots (decorative, always beside the aisle text label), decorative dividers and card borders (`line`, `line-strong`), and `control` fills on text-labelled chips. Dark `ink-tertiary` on `control-hover` is 4.42, so tertiary text is not placed on that surface.

### AA-FOCUS: focus indicators removed or too faint (2.4.7, 1.4.11)
**No replacement at all:**
- `components/AddRecipeModal/ImportTextPanel.tsx:55` (`outline-none`)
- `components/NutritionBoxGrid.tsx:36`

**A 30% ring or a tint ring only:**
- `components/Auth/AuthTextField/index.tsx:54`
- `components/Auth/OtpInput/index.tsx:145`
- `components/HouseholdGate.tsx:268`
- `components/AddRecipeModal/AddRecipeLibrary.tsx:92`
- `pages/RecipesPage/RecipeSearch/index.tsx:132`
- `pages/SettingsPage/desktop/ModalTextField.tsx:23`
- `pages/SettingsPage/desktop/HouseholdNameCard.tsx:330`
- `pages/SettingsPage/desktop/HouseholdInviteCard.tsx:543`
- `pages/SettingsPage/ManageHouseholdModal.tsx:257, 336`
- `pages/SettingsPage/CreateHouseholdModal.tsx:480`

**A permanent `border-b` with no change on focus:** `pages/ShoppingListPage/WebItemRow/index.tsx:164-173` and `AddToAisleRow/index.tsx:68`.

**Fix:** S4.

### AA-TARGET: targets under 24×24 px (2.5.8)
- `components/TaxonomyRow.tsx:48-55` (tag-remove "×", about 10×16) and `:118-121` ("+", 20px)
- `components/AddToListPopover/SelectionBar.tsx:401-409` ("Select all" / "None", about 18px tall)
- `components/RecipesTable/RecipeRow/SelectCheckbox/index.tsx:12` (20px)
- `pages/RecipesPage/RecipeGrid/helpers.ts:35` (grid checkbox, 22px)
- `pages/RecipesPage/RecipeSearch/index.tsx:140` (clear button, 22px)
- `pages/RecipesPage/RecipeCard.tsx:171-180` (tag chips, about 20px)
- `components/RecipeDetailModal/IngredientChecklist.tsx:65, 106-127` (18px on desktop)
- `ViewComponent.tsx:160` and `UnifiedIngredientList.tsx:179` (`h-4 w-4` checkboxes)
- `RecipeSpecSheet.tsx:164-169` (22px switch)
- `pages/MealPlanPage/SidePanel/Insights/DayStrip.tsx:49` (about 12px-wide cells over 30 days)
- `components/Auth/FeatureOrbit/FeatureCaption.tsx:33-42` (8px dots)

**Fix:** use `min-h-6 min-w-6`, or a `before:absolute before:-inset-1` hit area, and keep the visual size.

### AA-STATUS: status messages not announced (4.1.3)
- **Recipe search:** the result count and no-match state are not announced (`RecipeSearch/index.tsx:112-166`, and the count at `SearchPanel.tsx:77-82` is `aria-hidden`).
- **Recipe filters:** the filter count live region at `ActiveFilterStrip/index.tsx:49-54` mounts already populated and exists on desktop only.
- **Bulk selection:** the selected count at `BulkBar/index.tsx:46-71` is not live.
- **Meal plan:** add, move and next-day give no confirmation (`MealPlanPage/useMealPlanActions.ts:39-67`, `useDishActions.ts:29-30`), and changing week is silent.
- **Cook mode:** step changes are not announced (`CookMode.tsx:150-161, 254-261`).
- **Import:** at `AddRecipeModal/ImportLoadingState.tsx:13-15` the live region is mounted along with its text.
- **Settings import:** the import result at `SettingsPage/desktop/PrivacyDataCard.tsx:422-429` and `DataSection.tsx:427` is not live.
- **Recipe notices:** `RecipeNotices.tsx:46-50` and `AllergenStatusNotice.tsx:25-28` are not announced.
- **Edit mode:** the dirty state is not live (`RecipeEditLayout.tsx:243-246, 284, 328`).

**Fix:** S9.

### AA-FOCUS-ORDER: focus lost or misplaced (2.4.3, which is Level A; grouped here because each is a focus-management bug rather than a missing feature)
- **Recipes grid preview:** opening a grid card unmounts it, and closing the preview doesn't restore focus (`pages/RecipesPage/index.tsx:351-361`, `PreviewHero.tsx:59-66`, `usePreviewEscape.ts`).
- **Step swaps:** focus drops when a step replaces the focused control: `EditDeleteZone.tsx:35-69`, `ChangePasswordModal.tsx:191-207`, `DeleteAccountModal.tsx:162-169`, `ChangeEmailModal.tsx:344-440`, `ManageHouseholdModal.tsx:352-381`, and the import loading at `ImportPhotoPanel.tsx:29-49` and `AddRecipeLinkView.tsx:60-114`.
- **Disabled while focused:** buttons become `disabled` while focused at `SettingsPage/desktop/CategoriesPage.tsx:123-134` (reorder ends) and `MealPlanPage/SidePanel/Picker/RecipeRow.tsx:61-64` (700ms disable).
- **AllergenSwapPopover** (`AllergenSwapPopover.tsx:60-94`) doesn't take focus on open and closes on any scroll, including scrolling inside itself.
- **Related-recipes picker:** focus isn't moved when `PopupRelatedSection.tsx:38-66` opens.

**Fix:** focus the new first control or heading with a ref, and use `aria-disabled` instead of `disabled`.

### AA-OTHER
- **Drag-only day move (2.5.7):** `pages/MealPlanPage/DayRow.tsx:3-9` and `buildDishMenu.ts:42-47` let you move a dish to any day only by dragging. The menu offers just "next day". **Fix:** add a "Move to day…" submenu.
- **Focus hidden behind fixed bars (2.4.11):**
  - `pages/ShoppingListPage/AddItemRow/index.tsx:54` with `PhoneLayout/index.tsx:62`: the fixed add bar plus bottom nav can cover focused rows. No `scroll-padding` exists anywhere.
  - `pages/RecipesPage/BulkBar/index.tsx:57`: the floating bulk bar covers the last grid row.
  - **Fix:** `scroll-padding-bottom` on the scroller.
- **Hover-only controls on touch:** at `components/RecipesTable/RecipeRow/index.tsx:49, 145, 216-224` the Plan button and select checkbox are `opacity-0` until hover or focus, so they are invisible but tappable on touch. **Fix:** `[@media(hover:none)]:opacity-100`.
- **Hidden but still in the tree (1.3.2, 2.4.3):** `RecipeRailBar.tsx:31, 37-41` stays in the accessibility tree while `opacity-0`. **Fix:** `inert` or `invisible` when hidden.
- **Sortable checkbox row (4.1.2):** at `pages/ShoppingListPage/WebItemRow/index.tsx:176-183` the spread dnd-kit `attributes` make the checkbox row announce as "sortable" with drag-only instructions. **Fix:** spread only `tabIndex`.
- **Repeated identical labels (2.4.6):**
  - Edit rows: `EditIngredients.tsx:60-72, 98-110` and `EditSteps.tsx:241-259`.
  - Shopping-mode ingredient buttons: "Add to list" on every row (`IngredientChecklist.tsx:110`, `ViewComponent.tsx:187`, `UnifiedIngredientList.tsx:227`).
  - Row menus named "Row actions" (`RowMenu`, `MyRecipeRowMenu.tsx:274`, `MyRecipeRow.tsx:183`).
  - Member buttons "Make admin" and "Remove" (`ManageHouseholdModal.tsx:76-92`).
  - Account-menu triggers named "Settings" (`Sidebar/SidebarUserRow.tsx:~38, 50-58`).
  - **Fix:** include the item name or number.
- **Non-colour cue missing (1.4.1):** `NutritionBoxGrid.tsx:60-130` disclaimer popover has no `aria-expanded`, no Esc, and mousedown-only dismiss (1.4.13, 4.1.2).
- **Language of parts (3.1.2):** see A15. NetworkImage's English fallback label also fails here.
- **ExpiredTimersModal / ResumeTimersModal:** dialog name is covered by A1. Timer completion relies on the modal opening, which is acceptable, but the notification text is English (A15).

---

## Best practice / advisory

- **Reduced motion (2.3.3, AAA):**
  - `scrollTo({behavior:'smooth'})` ignores the preference at `CookMode.tsx:146`, `RecipeViewLayout.tsx:269` and `RecipeEditLayout.tsx:269, 314`.
  - About 10 uses of `animate-spin` / `animate-pulse` have no `motion-reduce:`: `CreepingProgressBar`, `ProtectedRoute.tsx:14-16`, `NextMealCardSkeleton`, `NetworkImage.tsx:68, 93`, `SidebarCount.tsx:16`, `ImportLoadingState.tsx:18`.
  - Transitions at `RecipeIngredientsCard.tsx:251, 271` and `RecipeStepList.tsx:294` also lack it.
- **Toast and undo timing (2.2.1):** errors use 3–4s timeouts, and the undo toast (`AddToListPopover/useUndoToast.ts:21-35`) lasts 6s. **Fix:** 6–10s, or longer for anything with an action.
- **Headings and visual headings:**
  - Recipe modal: the title is an h2 with no h1, and edit mode has no headings (`RecipeEditLayout.tsx:62-65`, `EditControls.tsx:64`). `RecipeViewLayout.tsx:207-218, 230-245` and `RecipeIngredientsSheet.tsx:57` use div or span headings, and when the title is a source link it is not a heading.
  - Shopping aisles: h1 jumps to h3 on phone (`AisleCard/index.tsx:61`), and the desktop aisle name has no heading (`WebAisleCard/AisleHeader/index.tsx:27-34`).
  - Home has two consecutive h2s (`HomePage/Shopping/ShoppingCard.tsx:32, 76`).
  - Settings modals use `<p>` as headings (`ManageHouseholdModal.tsx:250-327`, `CreateHouseholdModal.tsx:484`).
- **Lists:** these are plain `div`s: the recipe grid and mobile list, meal-plan day chips, shopping aisle rows, settings member, household and category lists, and the CookMode ingredient rail. Use `ul/li`.
- **Landmarks:**
  - `BottomNav.tsx:~76` `<nav>` has no `aria-label`.
  - `<section aria-label>` duplicates the visible h2 on Home (WeekCard, ShoppingCard, IdeasSection, HomeImports, EmptyLibraryCard, TonightCard). Use `aria-labelledby`.
  - ContextMenu section titles are `role="presentation"`; wrap each section in `role="group" aria-labelledby`.
- **RecipesTable** (`components/RecipesTable/index.tsx:72-122`, `ColumnHeader/index.tsx:27-38`): a div grid with no table roles, and sort buttons use `aria-pressed` instead of `aria-sort`.
- **Redundant alt text and decoration:**
  - `alt={recipe.title}` next to the visible title appears in `ThumbCell`, `RecipeGridCard`, `RecipeThumb`, `PreviewHero`, and the hero and rail images in `RecipeViewLayout`. Use `alt=""`.
  - The 🍽 placeholders and ⚠ / ✓ glyphs are not `aria-hidden`.
  - Feather icons inside named buttons are not `aria-hidden`: `AssignToMealPlanModal.tsx:94-100`, `AddRecipeLibrary.tsx:85`, `SortableItemRow:209, 218`, `CookMode.tsx:222-389`, `PublicSidebar.tsx`.
- **Compressed text:** macros read as "12P 5F 8C" (`RecipesTable/RecipeRow/MacrosCell/index.tsx:36-48`). Add a spelled-out `aria-label`.
- **Phone shopping list:**
  - Each row has two tab stops with the same action (`SortableItemRow/index.tsx:119-190`).
  - Collaborator avatars are named only by `title` (`PresenceBar/index.tsx:26-33`).
  - Phone delete and clear have no undo (`PhoneLayout/index.tsx:15-45`).
- **Loading states:** no `role="status"` on ShoppingList `LoadingState:7`, `RecipesLoadingSkeleton.tsx:59` (`aria-busy` plus `aria-hidden` on the same node), `AddRecipeLibrary.tsx:40-65`, `AddToListPopover/index.tsx:143-159`, `PublicRecipePage.tsx:417-428`, or `HouseholdMembersCard:645`.
- **Root error boundary:** the fallback at `components/ErrorBoundary.tsx:~46` needs `role="alert"`.
- **New tabs:** `target=_blank` links don't warn that they open a new tab: `PublicRecipePage.tsx:439-445, 473-492`, `PublicSidebar.tsx:9-37`, and the source-title link.
- **Paste auto-import:** pasting a URL immediately starts the import and closes the modal (`AddRecipeModal/AddRecipeLinkField.tsx:32-38, 63-78`). This is arguably a 3.2.2 change of context. Confirm, or announce it.
- **Popover modality:** AddToListPopover sets `aria-modal="true"` without making the background inert, and it closes on resize, so the mobile keyboard can dismiss it (`AddToListPopover/index.tsx:127-135`, `WeekAddToListPopover.tsx:109-116`).
- **Mixed checkbox:** the mixed state draws a full tick (`AddToListPopover/SelectionBar.tsx:53, 386-398`, `CheckBox.tsx:210`).
- **Search combobox:** `aria-controls` points at a listbox that doesn't exist while the panel is closed, and hovering moves the active descendant (`RecipeSearch/index.tsx:121`).
- **Truncated headings:** the Home h1 and h2s are truncated, with the full text only in `title` (`HomeHeader.tsx:27-30`, `SectionHeader.tsx:11-16`). Use `line-clamp-2` (1.4.10).
- **Password fields:** no show/hide toggle in the Settings password fields (`ChangePasswordModal.tsx:141-173`, `ChangeEmailModal.tsx:360-370`, `DeleteAccountModal.tsx:141-148`).
- **Settings forms:**
  - `PreferencesSection.tsx:88, 100, 112`: `<label>` elements not associated with any control.
  - `MyRecipesSection.tsx:82-88`: the show-more toggle has no `aria-expanded`.
  - `HouseholdInviteCard.tsx:491-505`: the invite panels are not tied to the segmented tabs, and the code is labelled by an `aria-label` on a plain `div`.
  - `CreateHouseholdModal.tsx:431, 508`: the minimum-length rule is not shown.
- **Dead code:** `RecipeNotesSection.tsx` and `RelatedRecipesSection.tsx` are unreferenced and contain an unnamed icon button. Delete them.

---

## Positives (keep these patterns)

- **ContextMenu:** a full menu keyboard model with arrows, Home/End, type-ahead, submenus, Esc, focus-in and focus-return.
- **Sidebar:** `<nav aria-label>`, NavLink `aria-current`, and badge counts in the link name.
- **SegmentedControl:** a proper roving `radiogroup`.
- **AnimatedModal:** inherits the HeroUI trap, Esc and return, and marks the exiting layer `inert`.
- **Auth:**
  - Real `<label htmlFor>`, correct `autoComplete` values (`email`, `current-password`, `new-password`, `one-time-code`, `nickname`), one h1 per page and a `<main>`.
  - `AuthError` uses `role="alert"`.
  - OtpInput is exemplary: a labelled group, per-digit labels, multi-digit paste (3.3.8 passes) and arrow navigation.
  - PasswordStrength uses text plus `aria-live`, not colour alone. SignupProgress is a real `progressbar`.
- **Reduced motion** is honoured by `PageTransition`, `PopupSurface`, the modal exit hook, `FeatureOrbit`, `useStepRequestScroll` and `useSettingsHashScroll`. Most hand-built transitions carry `motion-reduce:`.
- **Shopping check-off** isn't colour-only: tick, strikethrough and `aria-checked`. Progress bars have `role=progressbar`. AllergenChips use `aria-pressed` plus an icon.
- **Home day strip:** real buttons with `aria-current="date"`. The hover menus are also revealed by `group-focus-within` and are always visible on touch.
- **Toasts:** HeroUI's `ToastProvider` wraps React Aria `UNSTABLE_ToastRegion`, which is a live landmark region, so toasts are announced. Timing still needs checking (see the timing finding).

## Not checked

- Screen-reader testing (NVDA, JAWS, VoiceOver, TalkBack) and voice control.
- Runtime keyboard flow and focus order, including the planned Home and modal spot check. No dev server was run, because it needs a signed-in API and only production is available.
- Rendered contrast:
  - text and controls over photos and gradients: GetAppScreen `text-white/60` on the scrim, white glass buttons on recipe images, and the `get-app-scrim`;
  - `oklch` step highlight in real browsers;
  - opacity-modified utilities such as `text-ink/60`;
  - any colours hard-coded in TSX rather than tokens.
- Actual rendered sizes for 2.5.8 beyond what the Tailwind classes show, and the HeroUI component internals: Checkbox border contrast, Switch size, whether a field shadow supplies an input boundary.
- Reflow at 320px and 400% zoom (1.4.10), text spacing (1.4.12), and orientation (1.3.4).
- Third-party content: the AdSense unit (`AdUnit.tsx`) and the Google Sign-In iframe.
- Captions and media: none were found.
- PDF and email output, the service worker offline page, and the native and mobile apps (`apps/mobile`).
- Whether the ExpiredTimersModal can stack over CookMode.

## Counts

- **Level A:** 20 finding groups, covering about 75 locations. 21 of those are unnamed dialogs (A1), all fixed by one pattern.
- **Level AA:** 7 groups, covering about 70 locations:
  - contrast: 13 token-pair rows (S8);
  - focus indicators: 15 locations;
  - target size: 13 locations;
  - status messages: 9 groups;
  - focus order: 5 groups;
  - other: 7.
- **Best practice:** about 25 items.
