# Web accessibility fixes: implementation plan

Source of findings: `docs/specs/web-a11y-audit.md` (finding ids below refer to it). Branch `web-redesign`, `apps/web` only, plus locale files in `packages/shared/src/locales`.

Scope: every open finding, Level A, AA and best practice. S8 (contrast) is done in `e5f7d31b`. `docs/specs/web-review-fixes.md` and `docs/specs/web-token-review.md` are separate work.

## Rules for every agent

- Read root `CLAUDE.md`, `apps/web/CLAUDE.md` and `../resources/ml-guidelines/typescript-react-guidelines.md` first.
- Line numbers in the audit have drifted and some paths are short names. Find the code by content. If a finding is already fixed or is wrong, say so in the report instead of forcing a change.
- Edit only files you own. If you need a change elsewhere, report it.
- Keep the visual design. Enlarge hit areas invisibly; use `sr-only` for added text unless the finding asks for something visible.
- No commits, pushes, production builds (they upload to Sentry), new dependencies, dev server against production, or edits to unrelated code.
- Every action stays correct when clicked repeatedly.
- Do not weaken or delete tests to get a pass.
- Verify with `pnpm exec tsc --noEmit -p tsconfig.json`, `pnpm exec eslint` and Prettier on your changed files, `pnpm test:contrast`, `pnpm test:i18n`. During phase 2 other agents are editing too: ignore errors in files you do not own.
- Report per finding: fixed / already fine / skipped with the reason. Never claim a runtime or screen-reader check that was not run.

### Translations

Reuse existing keys where the meaning matches. Phase 1 edits the 7 locale files directly. Phase 2 agents must NOT edit them, because parallel writes would collide. Each writes one fragment, `<scratchpad>/i18n/<agent>.json`, shaped `{ "en": { "dotted.key": "text" }, "pl": {...}, "de": {...}, "fr": {...}, "es": {...}, "it": {...}, "pt": {...} }`, with real translations, every key in all 7 languages, and the plural suffixes each language needs. The orchestrator merges them.

## Phase 1: shared foundations (one agent)

1. `components/ModalTitle/index.tsx`: wraps HeroUI `ModalHeading` so the dialog gets its name; takes `className` and `children`, with no default visual styling that changes existing titles.
2. `hooks/useDialogFocus.ts`: `useDialogFocus(ref, { isOpen, onClose, modal })`. Moves focus in (first focusable, or an element marked `data-autofocus`), traps Tab when modal, handles Esc only for the topmost layer and not when `defaultPrevented`, makes the background inert when modal, restores focus on close, and falls back to `<main>` if the trigger has unmounted. Must nest correctly, including inside a HeroUI modal and with a ContextMenu open on top.
3. `components/LiveAnnouncer` + `useAnnounce()`: always-mounted visually hidden polite `role="status"`; `announce(text)` re-announces repeated text. Mounted so it works in the app, auth and public routes, and while a modal makes the background inert.
4. `utils/focusRing.ts`: exports `FOCUS_RING` (moved from `Sidebar/styles`, re-exported there) and `FIELD_FOCUS_RING` for inputs: solid 2px `action` outline.
5. `ContextMenu`: `menuitemradio` / `menuitemcheckbox` with `aria-checked`, included in `ENABLED_ITEMS`; sections as `role="group" aria-labelledby` (S3, A10). Add an optional field on the action type if radio and checkbox must be told apart.
6. `NetworkImage`: failed state hidden when `alt === ''`, otherwise translated (S7). `motion-reduce:` on its pulse.
7. App shell (S2, A2-A5): `<main id="main" tabIndex={-1}>`, translated skip link as the first tab stop, focus moved to main after a page change but not on first load, overlay open/close or Settings sub-tab changes that manage their own focus; `document.title` per route including Settings sub-routes, auth pages and the public recipe; `<html lang>` synced. Exactly one `<main>` per page: remove the duplicate in Shopping DesktopLayout, and make sure pages with their own `<main>` are not nested. PageHeader h1 out of the button.
8. `index.css`: `scroll-padding` for the fixed bars (2.4.11).
9. `AuthTextField` and Settings `ModalTextField`: `error` and `hint` props wired to `aria-invalid` / `aria-describedby` (S6); both use `FIELD_FOCUS_RING`.
10. Remaining shared components: HouseholdSwitcher, AssignToMealPlanModal, ExpiredTimersModal, ResumeTimersModal, GetAppScreen, HouseholdGate, TaxonomyRow, NutritionBoxGrid, BottomNav, PublicSidebar, Sidebar, ErrorBoundary, ProtectedRoute, CreepingProgressBar, NextMealCard*, `context/TimerContext.tsx`: every finding that names them.

## Phase 2: features (four agents in parallel, after phase 1 is reviewed)

| Agent | Owns |
|---|---|
| recipe | `components/RecipeDetailModal/**` |
| library | `pages/RecipesPage/**`, `components/RecipesTable/**`, `components/AddRecipeModal/**`, `pages/PublicRecipePage.tsx` |
| account | `pages/SettingsPage/**`, `components/Auth/**`, `pages/{Login,Register,CompleteProfile,Verify}Page.tsx` |
| planning | `pages/MealPlanPage/**`, `pages/ShoppingListPage/**`, `pages/HomePage/**`, `components/AddToListPopover/**` |

Each fixes every A, AA and best-practice finding that names its files, plus the same defect elsewhere in those files.

## Decisions

- **A18 shortcut:** "/" becomes Ctrl/Cmd+K. A modifier takes it out of 2.1.4 without adding a setting. The visible key hint changes to match.
- **Paste auto-import:** keep it, and tell users beforehand with a hint tied to the field by `aria-describedby`, and announce it when it starts.
- **Move a dish by keyboard:** "Move to day…" submenu. "Next day" stays.
- **Reorder shopping rows by keyboard:** "Move up" / "Move down" in the row menu plus a grip for dragging.
- **Password fields in Settings:** show/hide toggle matching the auth pages.
- **Phone delete and clear on Shopping:** undo toast, reusing the existing undo pattern.
- **Toasts:** 6s minimum, 10s when they carry an action.
- **Dead code:** delete `RecipeNotesSection.tsx` and `RelatedRecipesSection.tsx` after confirming nothing imports them.

## Phase 3: verification

1. Merge translation fragments; run types, lint, i18n and contrast tests.
2. Review the diffs against the audit, finding by finding, and mark each one in the audit.
3. Render what can be reached without production data and check keyboard flow.
4. List what still needs a person: screen readers, signed-in flows.

## Status

- [x] S8 contrast
- [x] Phase 1
- [x] Phase 2: recipe, library, account, planning
- [x] Phase 3: automated and browser checks
- [ ] Manual check by a person (list in the audit), then move both files to `completed/`
