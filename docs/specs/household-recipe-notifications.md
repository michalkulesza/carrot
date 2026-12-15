# Household recipe notifications

## Behaviour
- Own import success push: title "Your recipe has been added" (localized), body "Tap to view “{title}”" using each language's own quotes (en “”, pl „”, de „“, fr «  » with non-breaking spaces, es/it/pt «») (title truncated to 60 chars). Falls back to the old generic body if the title is unavailable.
- New household push, sent to every member of the target household except the actor when:
  - an import job with a household finishes successfully (import worker push relay), or
  - a recipe is created directly in a household (`POST /recipes`, background task), or
  - an existing recipe is added to a household via `PUT /recipes/{id}/households` (only newly added households; a retried request adds nothing new, so nothing resends).
- Not sent on edits, deletes or removals.
- Title "{name} added a recipe"; " to {household}" appended only if the recipient belongs to more than one household. Body as above. Name = actor nickname, else email local part.
- Localized per recipient (en, pl, de, fr, es, it, pt). Collapse id `hrecipe:{recipe_id}:{household_id}`, thread `household`, kind `household_recipe_added`; tap opens `/recipe/{id}`.
- Route sends via FastAPI BackgroundTasks (own session); worker sends inline in the push relay with errors swallowed.

## Preference
`user_preferences.notify_household_activity` (bool, default true; startup `ALTER TABLE ... IF NOT EXISTS`). Exposed in preferences API/shared types. Settings > Notifications switch "Notifications from household members" (optimistic, last-write-wins via `usePreferences`).

## Not covered
Public-share add-to-library does not notify (by decision).
