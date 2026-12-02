# YouTube import (videos and Shorts)

Add YouTube as a third social source next to Instagram and TikTok. Depends on `transcript-cache.md` (spec 1) for storing transcripts; it can ship without the cache first (skip the `CachedTranscriptionProvider` wrapping and every `store.put`), but spec 1's `video_identity.py`, `TranscriptionRequest`, `Audio.identity` and the orchestrator gate change (`video_url or identity`) are required either way, because YouTube never has a `video_url`. Without the cache, every re-import of an incomplete video pays one transcript credit again.

## Background and provider facts

Source: ScrapeCreators docs, read 2026-12-02. Anything marked "verify" must be confirmed with a live call or `https://docs.scrapecreators.com/openapi.json` before coding the parser.

- `GET https://api.scrapecreators.com/v1/youtube/video?url=...`, header `x-api-key`, optional `language`, `cache_max_age` (1d/3d/7d/14d/30d; cached hit = 0 credits). Accepts video and Short URLs. 1 credit.
  - Fields: `id`, `url`, `type`, `title`, `description` (was null in the docs example; may be missing), `descriptionLinks`, `channel{id,url,handle,title}`, `ownerByline`, `uploader{channelId,author,url}`, `thumbnail`, `durationMs`, `keywords`, `captionTracks[]{baseUrl,languageCode,kind,...}` (`kind == "asr"` = auto-generated), `publishDate`.
  - No downloadable video/audio URL ("No hosted video downloads"). This is the key difference from IG/TikTok.
- `GET /v1/youtube/video/transcript?url=...` (optional `language`, `original_audio` bool, `cache_max_age`). 1 credit; a null result when there are no captions is free. Response: `videoId`, `type`, `url`, `transcript[]{text,startMs,endMs,startTimeText}`, `transcript_only_text`, `language`.
- No documented rate limits (stay under 500 concurrent). Not documented: max video length, timeouts, whether ASR captions are returned, credit expiry. Errors: 400, 401, 402 (out of credits), 403 (blocked, e.g. age-restricted), 404, 500.
- Existing client: `ScrapeCreatorsClient` in `services/api/src/api/services/scraper.py` hardcodes `x-cache-max-age: 30d`, `_platform()` returns `tiktok` or defaults to `instagram`, and `_get(endpoint, url)` uses a 20 s timeout and a 4 MB response cap.

## Design

YouTube maps onto the existing social pipeline (`SocialPayload` -> `ExtractionOrchestrator._extract_social_payload`): description plays the caption, `descriptionLinks` feed the linked-recipe stage, the channel is the creator, and the transcript fallback calls ScrapeCreators instead of download + ffmpeg + Gemini.

### Explicit flow

1. `GET /v1/youtube/video` for the video or Short; `title` + `description` (+ `descriptionLinks`) are the primary text evidence, evaluated by the normal stages (caption extraction, then linked recipe pages).
2. Only if the recipe is still missing ingredients or instructions after the linked-page stage, call `GET /v1/youtube/video/transcript` and use its `transcript_only_text` as the transcript. The timed `transcript[]` array is ignored (not parsed, not stored).
3. The transcript goes through the existing language gate and `audio_evidence_extractor` unchanged.

### Scraper (`scraper.py`)

- `_platform(url)` returns `"youtube"` for `youtube.com` / `youtu.be` hosts (host-suffix match like `production._host_matches`, not substring); keep the existing substring behaviour for tiktok; unknown falls back to instagram as today.
- `fetch_reel` routes youtube to `/v1/youtube/video`. Send `cache_max_age=30d` as a query param (the endpoint documents the param, not the header; verify the header is not honoured and keep header for IG/TikTok untouched).
- `parse_scrapecreators_reel_response(data, url)` gets a `youtube` branch (platform detection by host, replacing the `"tiktok.com" in url` check):
  - `description = (data.get("title") or "")` + `"\n\n"` + `(data.get("description") or "")` stripped; title is included so a title-only recipe ("Easy carbonara") still yields caption evidence. Verify with a live call whether titles pollute extraction; if so, use description only and fall back to title when description is empty.
  - `thumbnail_url = data["thumbnail"]` (verify it is a string, not an object list).
  - `title = clean_youtube_title(data["title"])` on `ReelMetadata`: strip `#hashtags` (incl. `#shorts`), collapse whitespace, trim; emojis and wording untouched; empty -> None.
- **Recipe name (decided 2026-12-02):** for YouTube only, `production.acquire_and_extract_url` replaces the extracted recipe's `title` with the cleaned video title (via the shared `_with_source_title` override; TikTok/Instagram use their caption's first sentence, see `tiktok-native-captions.md`) (and clears `title_references`, since the cleaned title is no longer a verbatim evidence span). If the cleaned title is None, the extractor's title stays. The raw title stays in the caption evidence (title + description): it still helps title-only recipes, language detection and ingredient context, and it does not duplicate anything in the stored recipe.
  - `creator_handle = channel.handle` stripped of `@` (fallback `uploader.author`); `creator_id = channel.id` (fallback `uploader.channelId`).
  - `video_url = None` always.
  - `linked_urls = [url for url in descriptionLinks (string or {url}) ] + _URL_RE.findall(description)`, de-duplicated preserving order. Filtering and ranking happen later in `unique_safe_links` (see "Linked-page selection").
  - `comments = []` (no creator comments in v1).
  - `canonical_url = https://www.youtube.com/watch?v=<id>` for videos and `https://www.youtube.com/shorts/<id>` for `type == "short"` (verify the `type` value), built from `data["id"]`, so tracking params never reach stored `source_url`.
- New `ScrapeCreatorsClient.fetch_youtube_transcript(url, *, language: str | None = None) -> YoutubeTranscript | None`, endpoint `/v1/youtube/video/transcript`, `cache_max_age=30d`, timeout 60 s (connect 8) via a `timeout` parameter on `_get` (default stays 20 s for the other calls). Returns `None` for a null / empty `transcript_only_text` (the `transcript[]` array is never read); otherwise `YoutubeTranscript(text, language)` where `text = transcript_only_text`. HTTP errors raise `ScrapeCreatorsHttpError` (existing class).
- Do not pass `original_audio` or `language` in v1 (default behaviour); revisit if the language gate misfires (see open questions).

### Linked-page selection (decided 2026-12-02; all social sources)

YouTube descriptions put sponsor, shop and social links before the recipe link, so a plain first-3 rule wasted the linked-page budget. `sources.unique_safe_links(urls, base_url, limit, text)` (called by the orchestrator with the caption/description plus verified creator comments as `text`) now:

1. Drops unsafe and duplicate links as before.
2. Drops links to hosts that are never recipe pages, by host-suffix match: youtube.com, youtu.be, instagram.com, tiktok.com, facebook.com, fb.com, fb.me, fb.watch, x.com, twitter.com, threads.net/.com, any `amazon.*` host, amzn.to, amzn.eu, a.co, patreon.com, spotify.com, discord.gg/.com, podcasts.apple.com, and link hubs (linktr.ee, beacons.ai, lnk.bio, bio.link, linkin.bio). Link hubs are skipped: the hub page itself never holds a recipe and we don't follow a second hop, so fetching it only burns a slot. Each is traced as `link_skipped` with `link:<url>:non_recipe_host`.
3. Ranks the rest with `rank_candidate_links(urls, text)` (stable within tiers): (a) a recipe word (recipe, przepis, receta, rezept, recette, ricetta, receita; case- and diacritic-insensitive) in the label: up to 60 characters before the URL, stopping at the previous URL, so "Full recipe:" on the line above counts but a neighbouring link's label doesn't; (b) a URL path segment starting with one of those words (`/recipes/`, `/rezepte/`); (c) the rest in original order. `descriptionLinks` not present verbatim in the text rank by URL only.
4. Keeps the top 3 (`MAX_LINKED_PAGES`); the rest are traced `link:<url>:limit`.

### URL identity and acceptance

- New `youtube_video_id(url) -> str | None` in `services/api/src/api/services/video_identity.py` (spec 1) and a `canonicalize_youtube_url(url) -> str | None` next to it. Accepted: `youtube.com/watch?v=<id>`, `youtu.be/<id>`, `youtube.com/shorts/<id>`, `youtube.com/live/<id>`, `youtube.com/embed/<id>`, hosts `youtube.com`, `www.`, `m.`; id = `[A-Za-z0-9_-]{11}`. Rejected (return None -> `unsupported_source`): `music.youtube.com`, channel/playlist/`@handle` pages, `watch` without `v`. `watch?v=ID&list=...` imports the single video, ignoring `list`/`index`.
- Strip tracking: the URL sent to ScrapeCreators is the canonical form (`https://www.youtube.com/watch?v=<id>` or `/shorts/<id>`), dropping `si`, `feature`, `utm_*`, `t`, `list`, etc. `t` (timestamp) is dropped too.
- `production.py`:
  - `_SOCIAL_SUFFIXES = ("instagram.com", "tiktok.com", "youtube.com", "youtu.be")`; remove `youtube.com`, `youtu.be` from `_UNSUPPORTED_SOCIAL_SUFFIXES`.
  - In `acquire_and_extract_url`, for a youtube host: canonicalize first; if `canonicalize_youtube_url` returns None -> `_failure(url, UNSUPPORTED_SOURCE, INPUT)`. Then continue the social branch. `safe_video` is None for YouTube, so the existing `media_url_unavailable` capture error must NOT be appended for youtube (it is not an error there); set `audio = {"video_url": None, "identity": {...}, "status": "transcript_provider"}`.
  - `analytics.py` `_SOCIAL_SOURCE_TYPES`: add `"youtube.com": "youtube"` (and handle `youtu.be`).
  - `import_worker._source_host_is_html` already treats YouTube as non-HTML; no change.
- Duplicate-import detection (`duplicate-import-detection.md`, `normalize_source_url`): compare YouTube URLs by video ID (`youtube_video_id`), not by canonical URL string. The stored canonical form depends on the scraper's `type` (`/shorts/ID` vs `watch?v=ID`), but a new `youtu.be/ID` link can only be canonicalized from the URL, so a string compare would miss a Short imported earlier. Normalize both sides to `youtube:<id>` for the comparison; add `si`, `feature` to dropped params for other hosts' safety.

### Transcript fallback via ScrapeCreators

- New `ScrapeCreatorsTranscriptionProvider` implementing `TranscriptionProvider` (spec 1's `TranscriptionRequest`, with `source_url` added: add `source_url: str | None` to `TranscriptionRequest`) in `services/api/src/api/services/extraction_v2/sources.py`. `transcribe` calls `scraper.fetch_youtube_transcript`; `None` raises `TranscriptUnavailable` (a plain `Exception` subclass) so the orchestrator records `transcription_failed` as today.
- A router provider `PlatformTranscriptionProvider` picks by `request.identity.platform`: `youtube` -> ScrapeCreators provider, else -> `GeminiTranscriptionProvider`. Production wiring: `CachedTranscriptionProvider(PlatformTranscriptionProvider(...))`, so cache rows get `source = "scrapecreators_youtube"`, `model = None`, `language = response language`. Cached hits cost 0 credits and skip the HTTP call.
- Lazy rule unchanged: the orchestrator only requests a transcript after caption/description + verified comments + linked pages failed to yield both ingredients and instructions (`orchestrator.py` ~line 396). No new eager call in `production.py`.
- Length cap before Gemini: audio path caps at 10 min (`_MAX_AUDIO_SECONDS = 600`). Equivalent for YouTube:
  - If `durationMs` is known (carry it in `Audio` / `TranscriptionRequest.duration_ms`) and exceeds 30 min, skip the transcript call and record `transcription_failed` with `detail="video_too_long"`; long videos are rarely single recipes and each costs a credit. (30 min decided 2026-12-02: the transcript credit is flat and Gemini text cost is ~$0.001 extra, so the cap is about relevance and latency, not cost.)
  - Truncate `text` to the first 45,000 characters (about 30 minutes of speech at ~150 wpm; decided 2026-12-02: covers long-form recipe videos, costs ~$0.001 more per import than a 10-min cap) before returning, never mid-word. Constants `_MAX_YOUTUBE_TRANSCRIPT_CHARS`, `_MAX_YOUTUBE_DURATION_MS` in `sources.py`.
- Timeouts and failures: 60 s HTTP timeout on the transcript endpoint; any failure (402, 403, 404, 5xx, timeout, `None` transcript) -> `transcription_failed` trace with the exception type, partial recipe as today. 402 additionally logs a Sentry-visible error via the existing monitoring helper (out of credits is an operator problem, not a user one).
- Caption-less + transcript-less video -> existing failure classification (`incomplete`/`no_recipe_found`); no new failure code.

## UI support

Every place Instagram/TikTok (or YouTube as "unsupported") is special-cased, found by grepping `apps/mobile`, `apps/web/src`, `packages/shared/src`. Share extension and Info.plist need no activation-rule change (it accepts any web URL; `NSExtensionActivationSupportsWebURLWithMaxCount` in `apps/mobile/targets/share/Info.plist`), and there are no Android intent filters (iOS-only app; `app.json` only sets `scheme: carrot`). Each "must stay in sync" comment below lists the sibling files.

| # | File | Today | YouTube change |
| --- | --- | --- | --- |
| 1 | `packages/shared/src/utils/importSource.ts` (`UNSUPPORTED_HOST_SUFFIXES`, `isUnsupportedImportUrl`) | `youtube.com`, `youtu.be` blocked | Remove both. Keep `music.youtube.com` blocked via an explicit exclusion checked first (suffix matching alone would allow it). Channel/playlist/`@handle` URLs pass the client and get `unsupported_source` from the server (the client cannot cheaply tell). Add unit tests. |
| 2 | `apps/mobile/targets/share/UnsupportedHosts.swift` (consumed by `ShareModel.swift:63`) | `youtube.com`, `youtu.be` blocked | Same as row 1: remove, keep `music.youtube.com` blocked. Update the sync comment. |
| 3 | `services/api/.../production.py` `_UNSUPPORTED_SOCIAL_SUFFIXES` | blocked | See Design; the sync comment in rows 1-3 gets updated together. |
| 4 | `apps/mobile/src/components/AddRecipeDrawer/helpers.ts` (`KnownSource`, `getSourceLabel`) | `'instagram' \| 'tiktok'` | Add `'youtube'`; match hosts `youtube.com`, `*.youtube.com`, `youtu.be` (not `music.`). Detection moves to shared `getKnownImportSource` (see row 7); the drawer's `getSourceLabel` calls it. |
| 5 | `apps/mobile/src/components/AddRecipeDrawer/LinkSheet.tsx:28` | `t('addRecipe.source.<known>')` | No code change; needs `addRecipe.source.youtube`. |
| 6 | `apps/mobile/src/components/AddRecipeDrawer/index.tsx:43` and `apps/mobile/src/screens/HomeScreen/useAddMenu.ts:46` | `isUnsupportedImportUrl` gate | No code change; behaviour follows row 1. |
| 7 | `apps/mobile/src/screens/HomeScreen/helpers.ts` `getSourceLabel` (used by `ImportRow.tsx:34`) | generic `host/path` string, not platform-specific | **Decided: show the friendly label.** Move the drawer's host detection (row 4) into `packages/shared/src/utils/importSource.ts` as `getKnownImportSource(url): KnownSource \| null` (`KnownSource = 'instagram' \| 'tiktok' \| 'youtube'`), used by both the drawer and `ImportRow`. `ImportRow` renders `t('addRecipe.source.<known>')` ("YouTube video", and likewise the existing Instagram/TikTok labels) for known sources, else the current `host/path`. Keep `HomeScreen/helpers.ts` `getSourceLabel` as the fallback. Unit-test `getKnownImportSource` (incl. `music.youtube.com` -> null). |
| 8 | `apps/web/src/components/AddRecipeModal/importSources.ts` (`LinkPlatform`, `PLATFORM_COLORS`, `detectPlatform`) | already has `YouTube` with colours and `text.includes('youtu')` detection | No change needed; note `youtu` also matches `music.youtube.com` and the server still rejects it. Verify the platform pill appears in `ImportUrlPanel.tsx`. Check `ImportIcons.tsx` has a YouTube glyph for the pill; add if missing. |
| 9 | `packages/shared/src/locales/*.json` (see keys below) | copy lists only Instagram/TikTok | Update copy. |
| 10 | Recipe detail byline: `apps/mobile/src/screens/RecipeDetailScreen/Byline.tsx` (`creator_handle` -> `recipes.byCreator`, else host; tap opens `source_url` via `Linking.openURL`), `TitleBlock.tsx`; web `RecipeDetailModal/RecipeHeroSection.tsx:230` (`source_url` link) | generic, driven by `creator_handle` + `source_url` | No code change: the YouTube channel handle (without `@`) is stored as `creator_handle`, `source_url` is the canonical video URL, "open original" works. Acceptance check only. |
| 11 | Import job cards: `apps/web/src/pages/RecipesPage/ImportJobCard.tsx:52`, `ImportJobCards.tsx`, mobile `HomeScreen/ImportRow.tsx` | show `source_url`, no platform icons | No change. The `unsupported_source` failure text (`importJobs.failure.unsupported_source`) stays; it now applies to music/channel/playlist links only. Check wording in all locales does not claim "YouTube is not supported". |
| 12 | `packages/shared/src/types.ts` | No platform enum; `ImportFailureCode` already has `unsupported_source` | No change. (Server-side `services/api/.../analytics.py` `_SOCIAL_SOURCE_TYPES` gets `youtube`, see Design.) |

Icons/colours: no platform icons exist on mobile today (labels are text), so none are added; if a glyph is wanted later use an SF Symbol (`play.rectangle`) and `PlatformColor`, never the brand red. The web pill colours in row 8 already exist.

### Translation keys (all 7 locales: en, pl, de, fr, es, it, pt)

Update or add in `packages/shared/src/locales/{en,pl,de,fr,es,it,pt}.json`; line numbers are for `en.json`. Keep "Instagram", "TikTok", "YouTube" untranslated.

| Key | en value |
| --- | --- |
| `addRecipe.urlPlaceholder` (~800) | "Instagram, TikTok, YouTube, or any recipe page URL" |
| `addRecipe.unsupportedUrl` (~814) | "This link isn't supported yet. Carrot imports recipe websites, Instagram, TikTok and YouTube." |
| `addRecipe.source.youtube` (new, next to `source.instagram`/`source.tiktok`, ~877) | "YouTube video" (covers Shorts; fr "Vidéo YouTube", de "YouTube-Video", es "Vídeo de YouTube", it "Video YouTube", pt "Vídeo do YouTube", pl "Film z YouTube") |
| import-link subtitle `importLinkSubtitle` (~1151) | "Instagram, TikTok, YouTube or any recipe site" |
| share-extension / tip copy `tip` (~1149) | "Tip: in Safari, Instagram or YouTube, tap Share → Carrot to import straight away." |
| `addRecipe.tileLinkHint` (~840) | already lists YouTube; no change |

Also grep the share extension's own strings (`apps/mobile/targets/share/*`, any `.strings`/`Localizable` files) for platform lists and for an "unsupported" message mentioning YouTube; update if present. Edit the JSON with a JSON-aware tool and verify UTF-8 (`python -c 'import json;json.load(open(f))'` per file); some locale files show corrupted characters in grep output.

## Non-goals and future options

- No yt-dlp or direct media download in v1: server/datacenter IPs get blocked by YouTube, and the egress (`warp-egress.md`, residential RPi) is not built for video downloads. Future option: residential-egress yt-dlp + the existing Gemini transcription path when ScrapeCreators returns no captions.
- No creator comments, no chapters, no playlist/channel imports, no YouTube Music, no live streams, no `original_audio`/dubbed-track selection.
- No Gemini audio path for YouTube (we cannot obtain media).

## Tests

`services/api/tests/test_youtube_import.py` (+ fixtures under `tests/fixtures/` captured from a live call; scrub nothing sensitive, API key is a header only):

- `youtube_video_id` / `canonicalize_youtube_url`: watch with extra params, `youtu.be/ID?si=`, shorts, mobile host, live/embed; reject music, channel, playlist-only, garbage id length.
- `parse_scrapecreators_reel_response` youtube branch with: full fixture; `description: null`; missing `descriptionLinks`; links as strings vs objects; `channel` missing but `uploader` present; `video_url` always None. Title cleanup (hashtags stripped, emojis kept, hashtag-only -> None); production path: video title overrides the extracted title, hashtag-only title keeps the extracted one.
- `fetch_youtube_transcript` with `httpx.MockTransport`: success, null transcript -> None, 402/403/404/500 raise `ScrapeCreatorsHttpError`, 60 s timeout is applied (assert the `httpx.Timeout`).
- Production path (follow `test_extraction_v2_production_path.py`, monkeypatch `production.scraper.fetch_reel` and `fetch_youtube_transcript`):
  - description with full recipe -> `fetch_youtube_transcript` never called (lazy rule).
  - description with recipe link -> linked page stage runs, transcript not called when linked page completes it.
  - sparse description -> transcript called once, recipe completed; second import hits the transcript cache (zero calls).
  - transcript endpoint raises / returns None -> `transcription_failed` trace and partial recipe, job does not crash.
  - `durationMs` over cap -> transcript not called, `video_too_long` trace.
  - capture errors do not include `media_url_unavailable` for YouTube.
  - unsupported YouTube URL (music/channel) -> `UNSUPPORTED_SOURCE`.
- Shared TS tests for `isUnsupportedImportUrl`; run `pnpm` typecheck for shared/mobile/web and the project test commands.

## Acceptance criteria

- A YouTube watch URL, `youtu.be` link and Shorts URL import end-to-end from the mobile app, the iOS share extension and web, producing a recipe with source URL in canonical form, thumbnail and creator (channel handle).
- Description-complete videos cost exactly 1 ScrapeCreators credit; transcript credit is spent only when needed, and never twice for the same video (cache).
- Videos with no captions and an incomplete description fail soft with a partial recipe / existing failure code, never a crash.
- `music.youtube.com`, channel and playlist URLs still return `unsupported_source`.
- Duplicate detection treats `youtu.be/ID` and `watch?v=ID` as the same recipe.
- All new/changed strings present in all 7 locales; TS typecheck and Python tests pass.

## Open questions (resolve with one live call before coding)

Checked against `https://docs.scrapecreators.com/openapi.json` on 2026-12-02 (no paid calls):

- Resolved 2026-12-02 (live call by the user): `/v1/youtube/video` returns a populated `description`. Still open: on a Short with only auto-generated captions (`captionTracks[].kind == "asr"`), does the transcript endpoint return an ASR transcript or null?
- `language` parameter: resolved. Both endpoints document a 2-letter (or `en-US`) code. The transcript response `language` is a display name ("English"), stored as returned. v1 still omits the request parameter.
- Shorts `type` value: `"short"` (seen in channel listings; the video endpoint example only shows `"video"`, so the parser keys off `type == "short"` and verify with one live Short). `thumbnail` is a string in the docs example (parser also accepts object/list). `descriptionLinks` is `[]` in the example and its item shape is undocumented (parser accepts strings and `{url}` objects).
- Still open: max video length / latency of the transcript endpoint; tune the 60 s timeout and the 30 min cap from observed data.
- `cache_max_age` is documented as a query param on both endpoints (header form not documented); the YouTube calls send the query param and the existing header is left as is.
- Credit expiry (undocumented). 402 handling is decided: Sentry-visible error (`report_service_failure("scrapecreators_out_of_credits")`), see "Timeouts and failures".
