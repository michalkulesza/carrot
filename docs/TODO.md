# TODO

Open work only. When an item is completed, move it to the matching category in [TODO-COMPLETED.md](TODO-COMPLETED.md).

## Most urgent

- [ ] **Extractor v2** — Core extraction and production integration are complete. Add 25 reviewed TikTok fixtures (five each in en, pl, de, fr, es); Facebook support is tracked separately under Core product features. The extractor stays source-agnostic, accepting cleaned HTML or normalized text. Plan: [Extractor v2](specs/extractor-v2.md).

## Core product features

- [ ] **Web redesign: app shell and Recipes page** — Stone sidebar, search with Carrot AI, Sort & filter card, list ↔ preview, grid view, row menu and multi-select, Add recipe, dark mode, and a "get the app" screen on phones. Plan: [Web recipes redesign](specs/completed/web-recipes-redesign.md).
- [ ] **Mobile Home "Most cooked" section** — Show recipes whose cook count (past meal-plan days, see [GLOSSARY.md](../GLOSSARY.md)) is above zero, most cooked first. Uses the cook-count endpoint from the web recipes redesign.
- [ ] **Show cook counts on Web Home** — The web Home page exists ([Web Home page](specs/completed/web-home-page.md)); show cook counts there.
- [ ] **Copy photos when copying recipes** — "Add to library" from a shared recipe (`public_recipes.py`) and the copies made when a member leaves a household (`households.py` `_detach_member`) reuse the original's photo URL. Normal deletes are safe: the photo stays until no recipe uses it. Photos are now deleted only after the database commit succeeds; `tests/test_shared_thumbnail_deletion.py`, which checks this, still has to be run against Postgres. Still to do: copy the image with `r2.copy_image` (added for Duplicate in the web recipes redesign), as Duplicate does.
- [ ] **Drop the manual recipe order column** — After drag reordering is removed in the web recipes redesign and that release is live, drop the stored order column.

- [ ] **Multiple meals per day** — Support breakfast, lunch, dinner, and leftovers instead of a single recipe for each date.
- [ ] **Round up fractional shopping-list quantities** — Display purchasable whole-item amounts while retaining the precise underlying quantity to prevent over-buying.
- [ ] **Cook from what I have / pantry** — Track pantry staples, rank recipes by missing ingredients, and subtract pantry items from the shopping list.
  - [ ] Pantry-staple concept for ingredients (salt, oil…), so the Add to shopping list popover can mark staples (see the L1 popover in [Web recipes redesign](specs/completed/web-recipes-redesign.md)).
- [ ] **Web recipe import source icons** — Add icons for supported sources beneath the import method buttons.
- [ ] **Threads, YouTube, Facebook, and Pinterest recipe imports** — Support recipe URLs from these platforms through source-specific acquisition adapters feeding extractor v2. Preserve source provenance and apply the existing safe-fetch and fallback rules. Keep this work separate from the extractor-v2 release.
- [ ] Support Threads posts, including post text, media, and linked recipe pages where available.
- [ ] Support YouTube videos and Shorts, including descriptions, captions or transcripts, and linked recipe pages where available.
- [ ] **Facebook and Facebook short-video imports** — Support Facebook post, Reel/short-video, and `fb.watch` URLs through a Facebook-specific acquisition adapter. Capture the description, creator identity, verified creator-authored comments, linked recipe pages, and video/audio evidence where available; pass a versioned payload to the extraction-v2 orchestrator.
- [ ] Add reviewed Facebook extraction-v2 fixtures: five recipes for each of English, Polish, German, French, and Spanish (25 fixtures total), plus end-to-end import tests before enabling the source.
- [ ] Support Pinterest pins, including pin text, images, and linked recipe pages where available.
- [ ] **European Portuguese (pt-PT) extraction fixture** — Italian/Portuguese support ([spec](specs/completed/italian-portuguese-support.md)) ships with pt-BR fixtures only (receitasnestle.com.br). Pt-PT sites Pingo Doce and Teleculinária (ingredients in divs, no heading tags) are not readable by the deterministic HTML extractor, and pt-PT wording (chávena, modo de preparação, dentes de alho) is only unit-tested. The pt-BR site TudoGostoso also fails, because its h2 headings are lost in `html_cleaner`. Capture and review at least one pt-PT recipe fixture, fixing the `html_cleaner`/extractor gap if needed.
- [ ] **Multi-page photo import** — The Import Recipe design lets users add up to 5 photos and combine them into one recipe. The import API (`kind: "image"`) accepts a single `image_base64`, so the web import modal currently takes one photo. Extend the job input and extractor to accept several pages, then add the numbered page grid with "Add page" and remove buttons.
- [ ] **Custom shopping categories** — Let users add their own shopping categories ("+ Add category" in the Settings redesign). Categories are a fixed backend enum today, so this needs DB, API, shared types and the Gemini categorisation prompt to support user-defined categories.
- [ ] **Allergen full check** — Check each recipe once against every allergen and intolerance, filter per person on device, run only when the recipe's audience avoids something, re-check only edited ingredient names, show a "checking" banner and row indicator. Spec: [docs/specs/allergen-full-check.md](specs/allergen-full-check.md). Replaces "Make the allergen pass opt-in".
- [ ] **Auto-translate imports** — Optionally translate imported recipes (title, ingredient names, steps, component names, notes) into the user's app language (now 7 locales: en, pl, de, fr, es, it, pt) instead of keeping the source language. Today every extraction prompt forbids translation and stores the original wording. Decide: per-user setting vs. per-import toggle; keep the original text so users can switch back and so re-imports/grounding (evidence spans) still work; translate after extraction/enrichment so parsing, units and allergen detection run on the source language; keep quantities/units structured (only names translated); shared household recipes when members use different languages; cost/latency of an extra Gemini call; mark translated recipes in the UI.
- [ ] **Reconcile caption ingredients with audio when audio is already used** — For social reels whose caption is incomplete, the audio evidence call already receives the caption recipe (`retained_recipe`). Let that same call propose additive, transcript-grounded ingredients missing from the caption (e.g. "uma pitada de sal" in the Rosca de Laranja reel, recipe `cf015036-…`), never deleting or rewriting caption lines; on quantity conflicts keep the caption value and record the conflict in the trace; mark audio-added lines with their own evidence source. No extra Gemini/transcription calls — reels with complete captions still skip audio. Typos in the caption (e.g. "cado" for "caldo") stay out of scope because grounding forbids rewriting source text. A per-recipe on-demand "check against video" action could follow later instead of always pulling audio.

## Experience and product polish

- [ ] **Web recipe details looks not great** !!!!!!!
  - [ ] Match mobile recipe editing: add and remove ingredients and steps, edit component names and shopping categories, and add a photo when none exists.
  - [ ] Let users change a recipe's household memberships from web recipe detail.
  - [ ] Let users edit a single ingredient before adding it to the shopping list from web recipe detail.
  - [ ] Add cook-mode text size controls and a recipe bug-report action on web.
  - [ ] Revisit the new recipe popup's step cards once ingredients can be assigned to steps (if feasible): show the "uses" ingredient chips under each step, as in the Recipe Popup Final design.
  - [ ] Show a way to set a base serving count for recipes imported without one before offering ingredient scaling on web and mobile.
- [ ] **iOS Universal Links for recipe URLs** — Configure the Associated Domains entitlement and `apple-app-site-association` hosting so supported Carrot web recipe links can open the native app, with authenticated scope handling and browser fallback.
- [ ] **Step titles** — Recipe steps have no title in the data model, so Cook Mode shows "Step N" in the title slot. Add an optional title per step to the extractor, API and editors, then show it in Cook Mode and the recipe step list. Plan: [Cook Mode redesign](specs/completed/mobile-cook-mode-redesign.md).
- [ ] **Android fallback for SF Symbols** — `SymbolView` (expo-symbols) renders nothing on Android; add `md`/Material fallbacks across the app (checkmarks, taxonomy tile icons, headers).
- [ ] **Web redesign polish** — Follow-ups from the [Web recipes redesign](specs/completed/web-recipes-redesign.md).
  - [ ] Show the Imports activity card at phone widths; it lives in the sidebar, which phones don't have.
  - [ ] Dark mode primary buttons use dark text on orange for AA contrast; revisit with design.
  - [ ] Grid card selection checkbox and ··· placement were invented; confirm with design.
  - [ ] Bulk Add to list adds all ingredients directly, with no per-recipe popover; decide whether it needs one.

## Quality, release, and growth

- [ ] **Verify rendered HTML imports after deployment** — Run a production import of a JavaScript-created recipe card and confirm title, ingredients, steps, servings, total time, available nutrition, source evidence, and renderer diagnostics. Check the renderer health and import trace.
- [ ] **Verify the no-recipe-content import UI** — Import the "Chocolate Lava Cake" Instagram reel (https://www.instagram.com/reel/DcN5C3VxozV/?stkn=MTkzbGZnOHFmY3JoaA==), which correctly fails extraction v2 with `no_recipe_content`. Confirm web and mobile show the failure clearly in the import queue and notification, with a localized message and a way to dismiss or retry.
- [ ] **Web Sentry source maps served publicly** — The web build uploads source maps to Sentry but still serves them publicly. Decide whether to delete them after upload.
- [ ] **Sweep unreferenced R2 thumbnails** (low priority) — Photos uploaded but never saved to a recipe stay in R2 forever (`routes/images.py`). Periodically delete `thumbnails/` objects that no `Recipe.thumbnail_url` references. Never decide by the recipe UUID in the path: copied recipes reuse the original's photo URL. Treat each image and its `_sm` file as a pair, and skip recent objects so unsaved drafts survive.
- [ ] **Remove the raw-secret session fallback** — `decode_session_token` in `services/api/src/api/auth_cookie.py` still accepts sessions signed with the raw `SECRET`, so people stayed signed in when per-purpose signing keys were introduced (`4d3aa1fe`). Remove it 30 days or more after that commit is deployed to production; every old session has expired by then.
- [ ] **Safari share-extension HTML preprocessing** — Capture the page DOM from the Safari share extension with `NSExtensionJavaScriptPreprocessingFile` and send it as captured HTML, so blocked pages import without the in-app hidden WebView. Follow-up to [device HTML capture](specs/completed/device-html-capture.md).
- [ ] **Premium lock** — Gate paid capabilities with a clear upgrade flow.
- [ ] **Home "Most cooked" section** — Needs cook tracking (record each time a recipe is cooked), then show the most-cooked recipes as a Home row. See [Home and Browse tabs](specs/completed/home-and-browse-tabs.md).
- [ ] **Home "Highest rated" section** — Needs recipe ratings, then show the top-rated recipes as a Home row.
- [ ] **Home social feed** — Grow Home with social sections once the social tab and shareable recipes exist.
- [ ] **Social tab and shareable recipes** — Add a discovery surface for recipes users choose to publish.
- [ ] **Weekly meal-plan generator** — Auto-fill a week while honoring allergens, preferences, and variety, then generate its shopping list. Specify the week as craving quotas (Chicken ×2, Pasta ×2, Asian ×1) plus an optional free-text wish; a deterministic solver proposes a week from the library with per-day lock/reroll and an honest coverage bar. Blocked on [household v2](specs/completed/household-v2.md). See [the plan](specs/completed/weekly-meal-plan-generator.md).
- [ ] **Polished stats and insights dashboard** — Visualize cooking habits, favourite cuisines, streaks, and import history using the existing stats data.
- [ ] **Operational import dashboard** — Track pipeline latency, queue depth, cost, cache-hit rate, failures, retries, model usage, and per-job traces.
