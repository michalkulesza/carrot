# AI consent (Google Gemini)

Apple guideline 5.1.2(i) requires naming the third-party AI, saying what is sent, and getting explicit
permission first. Carrot asks once on a dedicated screen, stores the answer on the server, and enforces it there.

## Decisions
- Own screen, not part of the privacy policy line. Primary "Agree and continue", secondary "Not now".
- Declining does not lock the user out: recipes, meal plan and shopping list keep working.
- Declined: adding or importing a recipe reopens the screen, search is plain text only, no Gemini calls.
- Changeable any time in Settings → Privacy.

## Contract
- `user_preferences.ai_consent BOOLEAN NULL`, exposed as `ai_consent: bool | None` on GET/PUT `/api/preferences`
  (same pattern as `analytics_consent`). `null` = not asked, `true` = agreed, `false` = declined.
- Header `X-Carrot-AI-Consent: required`, sent by new mobile builds and the share extension. With it, `null` counts
  as no consent. Without it (older builds, web) `null` is allowed so existing clients keep working.
- Blocked user-initiated AI requests return `403` with `detail: "ai_consent_required"`.

## Server
- New module `api/services/ai_consent.py` owns every rule; call sites only add a line.
- 403: enqueue import, retry, import-anyway, captured HTML, linked-recipe import, substitutes. An idempotent replay
  of an already accepted import still returns its job.
- Semantic search returns an empty list without calling Gemini.
- Unit/cup resolution runs with `allow_llm=False`.
- Background work (import jobs, embeddings, allergen rechecks, variant rebuild, taxonomy backfill) is skipped when the
  owner (job user, otherwise recipe author) has `false`. Rows stay pending and are picked up after the user agrees;
  they must not spin, burn retries, or block other users' rows. A queued import job whose user declined fails
  with a clear `ai_consent_required` error instead of calling Gemini.
- A recipe without an author counts as allowed.
- Every showcase login resets that account's `ai_consent` to `null`, so each demo visitor (and App Review) is asked.

## Mobile
- Shared hook `useAiConsent` next to `useAnalyticsConsent`.
- One screen component, two routes: `(auth)/ai-consent` between name and all-set, and root `ai-consent`, shown to
  signed-in users outside onboarding whose loaded preferences have `ai_consent === null`. It cannot be swiped away then.
- Declined users who start any add/import action get the root screen; agreeing continues or returns them to retry.
- The choice is awaited before leaving the screen: on failure show an error and stay. Double taps are guarded.
- The analytics prompt waits until the AI question is answered and its screen is closed.
- Settings → Privacy: switch "AI features". Turning on opens the consent screen; turning off saves `false`.
- Never present "no allergens" as a result when checks did not run because AI is off.
- Share extension sends the header and, on `ai_consent_required`, tells the user to open Carrot.

## Web
No consent screen. `ai_consent_required` is shown as a translated message pointing to the app's Settings.

## Copy (en)
- `aiConsent.title`: Carrot runs on AI
- `aiConsent.message`: To import recipes, check allergens and power search, we send your recipe text, photos, links,
  notes, searches and the allergens you avoid to Google Gemini.
- `aiConsent.identity`: We never attach your name, email or account ID.
- `aiConsent.agree`: Agree and continue
- `aiConsent.notNow`: Not now
- `aiConsent.declineHint`: Without AI you can still use your saved recipes, meal plan and shopping list. You can change this in Settings.
- `aiConsent.saveError`: Couldn't save your choice. Please try again.
- `aiConsent.required`: AI features are off. Turn them on in the Carrot app under Settings → Privacy.
- `settings.aiFeatures`: AI features
- `settings.aiFeaturesDesc`: Uses AI for imports, allergen checks and search.
- Share extension: Open Carrot and allow AI features to import recipes.

## Verification
API tests for true/false/null with and without the header on every gated path; mobile and web type checks; on a
device: new sign-up, existing user, decline then import, share extension, Settings switch, demo login.
