# Web loading skeletons

Every place in `apps/web` that waits for its first data (or its code chunk) shows a placeholder that
matches the loaded layout, so nothing moves when the content arrives. Web only: no mobile or API changes.

## Why only Home seemed to have skeletons

- `ProtectedRoute` shows a spinner while the session loads.
- `HouseholdGate` renders nothing while households load, so every gated page is blank at first.
- Lazy routes fall back to a spinner; the meal plan and the phone shopping list use a spinner or text.
- The existing skeletons differ from the loaded cards in height, padding and colour.

## Rules

1. Primitives: `components/Skeleton` (block), `Skeleton/SkeletonText` (one line of text, sized by the real
   text classes), `Skeleton/SkeletonRegion` (the one `role="status"` per loading area). No other
   `animate-pulse` blocks, except `NetworkImage` and progress bars.
2. Components named `*Skeleton` are decorative and never announce. The place that renders one while
   loading wraps it in a single `SkeletonRegion`, except `PublicRecipeSkeleton`, `PreviewSkeleton`,
   `AddRecipeLibrarySkeleton`, `PopoverListSkeleton` and `AuthFrameSkeleton`, which hold their own region.
   Regions never nest. No `aria-busy` on the region: it
   can silence the announcement.
3. Copy the real component's container classes (padding, gap, border, radius, background, breakpoints).
   Share constants with it when they exist. Keep real card surfaces; only unknown content is a block.
4. Text known before the data (page titles, section headings, labels) is shown as real text with the same
   classes. Inside a skeleton it is a `<p>`/`<span>`, never a heading, link, button or input: page
   transitions move focus to the first `h1`. Where the page shell can already render for real while only
   the data waits, render it for real and put the skeleton only where the data goes.
5. Show a skeleton only for a first load with no cached data (`isLoading`/`isPending` without data), never
   on a background refetch. Error and empty states stay separate.
6. Tailwind with theme tokens only, light and dark, phone and desktop. Reduced motion is in the primitive.
7. Page skeletons (`pages/X/XPageSkeleton`) draw the whole page including its header. They are in the
   entry bundle, so they import only light modules, never the page itself.

## Page skeletons and where they are used

`components/PageSkeleton` picks one by pathname and wraps it in the region. It is used for the lazy-route
fallback and for `HouseholdGate`. `components/AppShell/AppShellSkeleton` adds the sidebar and bottom nav
for the session check.

## Left without a skeleton

Button-pending states, AI work of unknown length (recipe import, Carrot AI search, allergen checks,
substitutes), import progress, `NetworkImage` (it has its own placeholder).
