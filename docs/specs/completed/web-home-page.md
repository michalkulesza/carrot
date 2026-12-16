# Web redesign: Home page

Status: ☑ done

## Context

Implements the desktop **Home — Today** board from the claude.ai design project (artifact
`QoRQGAvyX7tzj94kmzCZ1a`, canvas **App – Home**, section "Picked", plus its "States" and "Dark"
boards). The web app currently has no Home: it opens on Recipes at `/`, and the sidebar already
shows an inert "Home" nav item, the Tonight card (`NextMealCard`) and the Imports activity card.

The app shell, tokens, context menus, `AddToListPopover`, meal-plan hooks and the redesigned
Shopping / Settings pages (see `completed/web-shopping-redesign.md`,
`completed/web-settings-redesign.md`) are the patterns to follow.

## Decisions

| Topic | Decision |
| --- | --- |
| Routes | Home lives at `/`. Recipes moves to `/recipes`. Legacy `/` URLs that carry recipe filter params (`q, fav, dish, time, diet, protein, carb, cuisine, meal, method, sort, dir, view`) are `replace`-redirected to `/recipes` with the same search + hash. `/?recipe=<id>` keeps working on both `/` and `/recipes`. A direct `/recipe/:id` load renders Recipes behind the overlay (as today). |
| Sidebar | Home nav item becomes a real link (`/`, `end`). Recipes → `/recipes`. Tonight (`NextMealCard`) and the Imports card stay in the sidebar on every page except Home (hidden when the content route is `/`, also under a recipe overlay). Timers card stays, only while a timer is running. |
| Bottom nav (< md) | Adds Home as the first item; Recipes points to `/recipes`. |
| Import feedback off Home | The sidebar Imports card (shown on every page except Home) covers it; no extra toast or Recipes chip. |
| Data we don't have | No meal time and no "who cooks" on plan entries, no shopper presence on Home: those parts of the design are left out (label is "TONIGHT · THU 10"). |
| Shopping hint | "Is the list ready for X?" uses the existing `shopped_at` flag: the first recipe dish from today to the end of the week with `shopped_at` unset gives "<Dish> (<Sat>) isn't on the list yet · Add items", which opens the existing `AddToListPopover`. |
| Ideas | Client-side heuristic only (no new API): shown when a day from today to the end of the current week has nothing planned. Up to 4 library recipes, not already planned this week, ranked favourites first, then least cooked (`useCookCounts`), stable per day (seeded by date). "+" plans the recipe on that free day. |
| Week dish menu | Each planned day tile has a ··· menu (shared `DishMenuButton`/`useDishMenu` with Tonight): move to next day, swap, add to list, remove with Undo. Multi-dish days: the menu acts on the dish shown on the tile. |
| Search | Home search field is a launcher: Enter (non-empty) navigates to `/recipes?q=<text>` and focuses the Recipes search so its results panel (incl. Carrot AI) opens. `/` focuses the Home field when focus is not in an editable element. |
| Swap (···) | Tonight's ··· menu reuses the meal-plan dish menu entries that make sense off the plan page: Move to next day, Swap dish, Add to shopping list, Remove from plan. Swap navigates to `/plan?week=<week>&swap=<entryId>`; the plan page opens its picker in replace mode for that entry and drops the param. |
| Strings | New keys under `webHome.*` (mobile owns `home.*`) in all 7 locales; reuse existing keys where the text is identical. |
| Breakpoint | Board layout at ≥1024px (`DESKTOP_QUERY`). Below: single column, week strip scrolls horizontally, ideas 2-up then 1-up. |

## Layout (desktop, from the design)

Content column, 24px top padding, 16px gaps:

1. **Header** — localized date ("Thursday, 10 December", 13px muted) above "Good
   morning/afternoon/evening, <first name>" (28px, extra-bold, tight tracking). Morning 5–11,
   afternoon 12–17, evening otherwise; no name → greeting without it.
2. **Search launcher** — 50px raised field, 15px radius, hairline inset ring, orange ✦ sparkle,
   placeholder "Search or describe a dish… “quick, no dairy”", trailing `/` key hint chip.
3. **Tonight card** — raised white card in light mode (`radius-card`+, soft shadow), espresso in
   dark mode. 120px rounded thumb, kicker "TONIGHT · THU 10" (orange-ink, 12px, tracked caps; for a
   later day "TOMORROW · FRI 11" / weekday), title 28px, meta line: "25 min · serves 4" + " · Got
   everything" when `shopped_at`. Buttons: **Start cooking** (primary orange, play icon), **View
   recipe** (neutral), **···** (icon button, menu above). Quick-meal (text) entries: no thumb image
   (calendar glyph), no Start/View, ··· only. Several dishes that day: first recipe dish is shown,
   kicker gets " · +N more". Empty: "Nothing planned for tonight" + **Plan tonight** (→ `/plan`).
4. **Imports** (only if jobs exist) — header "Imports" + "N of M in progress"; up to 3 most
   recent job cards in a row: running (source badge IG/TT/web, "Reading the video…"-style stage,
   4px progress), failed ("Couldn't read the recipe", **Retry**, **Finish myself**), needs
   attention (opens the existing duplicate/manual modals), saved (thumb, "✓ Saved · 35 min",
   **Open**). Reuse the sidebar `ImportsCard`/`ImportRow` logic (move it, don't fork it).
5. **This week + Shopping** row (`flex 1.6 : 1`):
   - **This week** header + "See all" (→ `/plan`). 7 day tiles (week from user's
     `week_start_day`): caps day label, 64px image area, dish name. Today: tinted background +
     orange inset ring + orange label. Text-only dishes: striped placeholder with the first
     letter. Free day: dashed "+ Plan" box, label "Free". Tiles are buttons: dish → open recipe;
     free → `/plan?week=…`.
   - **Shopping** card: bag icon tile, "Shopping list", "6 of 20 in cart" (or "Your list is
     empty"), "See all" (→ `/shopping`), 6px progress bar, hint line from the decision above.
6. **Ideas for <Sunday> — it's free** (only when a free day exists; "Ideas for tonight" when the
   free day is today) + caption "✦ From your favourites and dishes you haven't cooked lately".
   Up to 4 cards in a row: 52px thumb, title, sub-line (time · first diet tag, or "Favourite",
   or "Not cooked yet"), round "+" button (aria-label "Plan <title> for <day>"). Card body opens
   the recipe.

States: per-section skeletons while loading; per-section error with Retry (wrap each in
`RegionErrorBoundary`); empty library → ideas hidden and a single "Add your first recipe" card
with the add action; long titles truncate with ellipsis and full text in `title`.

Motion: 150–250ms colour/shadow transitions on hover/focus/press; progress bars animate width;
all `motion-reduce:` safe. Repeated taps: Start/View/Open go through the existing route guards
and a 1s repeat guard; "+" plan and Add items disable while pending and the mutation tolerates
duplicates (button stays disabled until the stream reflects the new entry).

## Work split

- **A — routing & shell**: routes, redirect, sidebar/bottom nav, `isSafeReturnPath`,
  `recipeFiltersPath`, `AddRecipeFab` condition, hide Tonight/Imports in the sidebar on Home,
  `?swap=` on the plan page.
- **B — Home page**: `apps/web/src/pages/HomePage/*` (one component per file, helpers in
  `helpers.ts`), tokens for the Tonight card, strings, tests for helpers.

## Tokens

Arbitrary Tailwind values in Home, Shopping, Settings and Recipes search were replaced by theme
tokens in `index.css` (`--text-*`, `--radius-badge/thumb/panel/hero`, `--tracking-*`,
`--container-*`, `--breakpoint-xs/tablet`) and the default spacing scale; px values unchanged.

## Test plan

- Unit (`apps/web/tests/*.test.cjs`): greeting by hour, week tiles / free-day pick, tonight entry
  selection, ideas ranking + seeding, legacy-URL redirect target.
- `pnpm --filter web lint`, `tsc -b`, `SENTRY_AUTH_TOKEN= pnpm --filter web build`, node tests.
- Manual: light/dark, folded sidebar, keyboard (Tab order, `/`, Enter, Esc on menu), empty
  household, no plan, failed import, narrow window.
