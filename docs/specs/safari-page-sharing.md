# Sharing a blocked page from Safari

Status: implemented. The background upload is not yet tried on an iPhone

## Problem

Some sites (e.g. behind DataDome) refuse our server, so an import fails with `source_blocked` and the only way out is
pasting text. The person can still open the page in Safari. Let them share that open page with Carrot.

This is not a way around the bot check: nothing is automated, no cookies are reused, and no CAPTCHA is handled. The
person opens the page in their own browser and shares what they see.

## Flow

1. An import fails with `source_blocked`. On iPhone, Home shows a sheet: "This page can't be imported automatically" / "Open the
   recipe in Safari, then tap Share and choose Carrot." with **Open**, **Later** and a quiet "Paste the recipe text".
2. Open goes to Safari. The person taps Share > Carrot.
3. The share extension's page script returns the URL and the trimmed HTML. The extension sends both with the import.
4. The API replaces the failed import with a new one. The worker reads the page and never fetches the site.

## Share extension (`apps/mobile/targets/share`)

- `assets/SafariPage.js` (`NSExtensionJavaScriptPreprocessingFile`) works on a copy of the DOM. It drops scripts, styles,
  media, frames, comments, form fields (typed text, CSRF tokens) and unneeded attributes. It keeps
  `application/ld+json`, title, meta tags and text. Limit 2 MB UTF-8; a bigger page is reduced to its recipe data and
  main content, then to recipe data only. If that is still too big it returns only the URL.
- `SharedContent.page(SharedPage)`. No usable HTML means today's link import. Social links always go as links, because
  the server reads those another way.
- Queue: the HTML goes to `PendingSharePages/<idempotencyKey>.html` in the app group, never to UserDefaults.
  At most 5 pages, kept 7 days. A dropped page leaves its link in the queue. Files are deleted with their item, on
  logout and on account change.

### Sending without blocking the sheet

1. Every share is added to the queue first. If that fails, the sheet says it couldn't be saved.
2. `ShareUpload` sends it in a background `URLSession` with its own identifier. The request body is a file,
   `PendingShareUploads/<idempotencyKey>.json`. It never holds the token. iOS finishes the upload after the sheet closes or
   the extension is killed. An upload gives up after an hour.
3. The sheet waits 1.2 s for an answer. A quick one shows the same states as before (saved, session expired, rejected, AI
   consent). Otherwise, or after a retryable error, it shows "Saved to Carrot" and says the import finishes in the background
   or the next time Carrot opens.
4. A successful answer removes the share from the queue. The extension asks iOS for up to 30 s after the sheet closes to
   catch a late one. Every other late answer leaves the share queued, and the app gets the same answer when it opens.

- `sessionSendsLaunchEvents` is off, so iOS does not start the app when an upload ends. If the extension was gone by then, the
  app sends the share again with the same `idempotency_key` and the API returns the import it already made.
- The app shows no placeholder for these shares, and ignores a returned import that is no longer pending or running, so a
  finished or dismissed import never comes back as new. Live updates show the ones that need attention.
- Upload files go with their queue item, on logout and on account change. Leftovers over two hours old go at the next share.
- Known limit: sharing the same page twice while its first import runs returns that import under the first key only. If the
  second answer is also lost, the app's resend starts another import once the first one has ended.

## API

- `POST /api/imports/jobs` takes an optional `captured_page: { html, final_url }` (kind `url` only). The 3 MB, http(s) and
  related-host checks are shared with `submit_captured_html` (`services/captured_pages.py`).
- `captured_html`, `captured_final_url`, `device_capture_used` and `shared_by_user` inside `input` are ignored, so the checks can't be
  skipped. Social URLs ignore the page.
- In one transaction, under an advisory lock per user, household and URL:
  - an active import of the same page that already has its HTML is returned (200), with no new job or quota use;
  - the same user's undismissed `source_blocked` failures of the same URL in the same household are dismissed and replaced
    by the new job, which keeps the parent-recipe link and flags. URLs match after `normalize_source_url`, ignoring
    http/https.
- Replacing, rather than reusing the row, keeps both idempotency keys, so a late replay of either request is harmless.
- A shared page that is itself a block page fails as `no_recipe_content`, not `source_blocked`, so the popup cannot loop.
  A page the app captured by itself keeps `source_blocked`, so the popup
  can still ask for a share. Paywalled pages already end as `no_recipe_content`. Retrying such a card fetches the site again, as before.
- HTML is masked in Sentry request data, is not in responses or events, and is removed from the job when it ends.

## Popup rules

- iOS only, own imports only. Android keeps its menu.
- By itself: only on a focused Home with the app active, no sheet, menu or consent question open; at most once per import
  (ids kept on the device). Several blocked imports produce one popup, for the newest.
- Tapping the card shows it again. Long press still opens the menu (paste, retry, cancel).

## Opening Safari

`x-safari-https://…` opens Safari itself rather than the default browser or the site's app. Apple does not document it.
If iOS refuses it, the normal link opens. Only http(s) URLs are opened.

## Out of scope

Safari Web Extension, Android sharing, web app.
