# Transcript cache

Persist spoken-audio transcripts so a video is transcribed once, not on every import and re-import. Spec 2 (`youtube-import.md`) builds on this; this spec can ship first and alone.

## Background

- An in-memory import cache (`services/api/src/api/services/cache.py`) was disabled on 2026-07-22 (c0fe59e2) while debugging transcription and dropped from use in the v2 cutover (745f2d72). It has no importers; delete it.
- Today only ScrapeCreators caches (`x-cache-max-age: 30d` in `ScrapeCreatorsClient.__init__`). Every social import and re-import whose caption + links are incomplete re-downloads the video, runs ffmpeg and calls Gemini (`transcription.transcribe_video`, `gemini-3.1-flash-lite`).
- Constraint from `completed/extraction-v2-production-cutover.md`: never reuse extracted recipes unless the key includes extractor version + source-input identity. We avoid this entirely by caching transcripts only: a transcript is a function of the video's audio, independent of the extractor.

## Scope

- Cache transcripts only. Not recipes, captions or ScrapeCreators responses.
- Instagram, TikTok now; YouTube plugs in via spec 2 (`source = scrapecreators_youtube`).
- Out of scope: caching text/html imports, cache admin UI, cross-model re-transcription.

## Data model

New SQLAlchemy model `TranscriptCache` in `services/api/src/api/models.py`, table `transcript_cache` (created by `Base.metadata.create_all` in `main.py` lifespan; no ALTER needed since the table is new; any later column additions use the idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` pattern in `main.py`).

| column | type | notes |
| --- | --- | --- |
| `platform` | `VARCHAR(20)` | `instagram` / `tiktok` / `youtube`; PK part 1 |
| `video_id` | `VARCHAR(64)` | PK part 2 |
| `transcript` | `TEXT NOT NULL` | non-empty after strip |
| `language` | `VARCHAR(32) NULL` | provider-reported only; null for Gemini (we do not guess) |
| `source` | `VARCHAR(30) NOT NULL` | `gemini` \| `scrapecreators_youtube` |
| `model` | `VARCHAR(60) NULL` | e.g. `gemini-3.1-flash-lite`; null for ScrapeCreators |
| `audio_seconds` | `INTEGER NULL` | seconds actually transcribed (Gemini path is capped at 600), informational |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | |

Primary key `(platform, video_id)`.

## Video identity

Pure helper `video_identity(url: str) -> VideoIdentity | None` (`VideoIdentity(platform, video_id)`) in new `services/api/src/api/services/video_identity.py`, unit-tested:

- Instagram: `instagram.com/(reel|reels|p|tv)/<shortcode>` (regex from `cache.py`, plus `reels`); shortcode is case-sensitive, keep as-is. Ignore query/fragment, `www.`/`m.` hosts.
- TikTok: `tiktok.com/@handle/video/<digits>` -> digits. Short links (`vm.tiktok.com/...`, `tiktok.com/t/...`) have no id in the URL: return `None` at URL level; `acquire_and_extract_url` then reads the id from the ScrapeCreators response (`data["aweme_id"]` or `data["id"]`; confirm field name against a fixture in `tests/captured-payloads` / a live call) and builds the identity from that. A missing id means no caching (never fall back to keying on the raw URL).
- YouTube: defined in spec 2 (`youtube_video_id`); this helper delegates to it once it exists.
- Anything else -> `None` (no caching).

## Provider wiring

The orchestrator stays source-agnostic; the cache lives behind `TranscriptionProvider`.

- `sources.py`: change the protocol to `async def transcribe(self, request: TranscriptionRequest) -> str`, with `TranscriptionRequest(video_url: str | None, identity: VideoIdentity | None, duration_ms: int | None)` (frozen dataclass next to `TranscriptionProvider`).
- `contracts.py` `Audio`: add `identity: VideoIdentity-shaped dict | None` (`{"platform","video_id"}`, optional, default None so persisted v1 payloads still validate). `production.py` fills it from `video_identity(...)` or the scraper response when building `SocialPayload`.
- `orchestrator.py` (~lines 270 and 396): the gate `payload.audio.video_url and transcription_provider` becomes `(payload.audio.video_url or payload.audio.identity) and transcription_provider`; the call becomes `transcribe(TranscriptionRequest(...))`. Trace events unchanged (`transcribed` / `transcription_failed`); add `detail="cache_hit"` on `transcribed` when the provider reports a hit (provider returns `str`; expose hit via a tiny `TranscriptionResult` return type only if cheap, otherwise log it in the provider and skip the trace detail).
- New `CachedTranscriptionProvider(inner: TranscriptionProvider, store: TranscriptStore)` in `services/api/src/api/services/transcript_cache.py`:
  1. `identity is None` -> delegate, no cache.
  2. `store.get(identity)` hit and not expired -> return it.
  3. Miss -> `await inner.transcribe(request)`; on success `store.put(...)`; return.
  4. Store errors (DB down, etc.) are logged and swallowed on both read and write: the cache must never fail an import.
- `production.create_production_orchestrator` wraps `GeminiTranscriptionProvider()` in `CachedTranscriptionProvider`. `GeminiTranscriptionProvider.transcribe` takes the new request and uses `request.video_url` (raises if None).
- `TranscriptStore` (same module): `get(identity)` -> row or None; `put(identity, transcript, *, source, model, language, audio_seconds)` using `postgresql.insert(...).on_conflict_do_nothing(index_elements=["platform","video_id"])` so concurrent imports of the same video both succeed (first write wins; transcripts of the same audio are interchangeable). Uses its own short session from `api.database`, not the import job's session.
- Single-flight is NOT required: duplicate concurrent transcription is bounded waste and the repeated-action rule is satisfied by the conflict-tolerant insert. (Optional: per-key `asyncio.Lock` dict in-process if cost shows up in monitoring.)

## Policy

- TTL: no expiry for `gemini` and `scrapecreators_youtube` rows by default; a video's audio is effectively immutable and edits are rare. A setting `transcript_cache_ttl_days: int | None = None` (`api/config.py`) enables expiry; `get` treats rows older than it as a miss, and the following `put` replaces the row (use `ON CONFLICT DO UPDATE` only when replacing an expired row; otherwise DO NOTHING).
- Invalidation: model change does not invalidate (transcript quality gain from a newer model is not worth re-spend). Manual purge: `DELETE FROM transcript_cache WHERE platform=... AND video_id=...` via `ssh myvps`/psql; document in the module docstring in one line.
- Failures are not cached. A failure is usually transient (download 4xx/5xx, ffmpeg, Gemini timeout) and a user re-import is exactly when we want a retry. No negative cache.
- Only successful, non-empty transcripts are stored. Do not store transcripts of a truncated video as "complete": store as-is and record `audio_seconds`; truncation is deterministic (first 10 min) so reuse is correct.
- Privacy: transcripts are of public creator content, keyed by public video id, with no user id stored.

## Cleanup

- Delete `services/api/src/api/services/cache.py`.
- Remove the unused local import in `transcription.py` (`from urllib.parse import urljoin` inside `_download_video` -> hoist to the top-level import) since the file is touched.
- Update `docs/diagrams/extraction-v2-flow.md`: transcript fallback node gets "transcript cache (Postgres) before Gemini".

## Tests (`services/api/tests/test_transcript_cache.py`, `test_video_identity.py`)

- `video_identity`: IG reel/p/tv/reels with query strings and `www.`; TikTok full URL; TikTok short link -> None; unrelated URL -> None.
- `CachedTranscriptionProvider` with a fake inner provider and the test DB: miss calls inner once and stores; second call is a hit and inner is not called; inner raising stores nothing and re-raises; `identity=None` bypasses the store; store `get`/`put` raising does not fail `transcribe`.
- Concurrency: two simultaneous `put` for the same key -> no exception, one row.
- TTL: with `transcript_cache_ttl_days=1` and a row aged 2 days -> miss; fresh row -> hit.
- Production path (`test_extraction_v2_production_path.py` style, monkeypatch `production.scraper.fetch_reel`): re-importing the same IG URL twice transcribes once; extraction output identical on both runs.
- Existing v2 tests that construct a `TranscriptionProvider` fake are updated to the `TranscriptionRequest` signature.

## Acceptance criteria

- Second import (or re-import) of an Instagram/TikTok video that needs the transcript fallback does zero video downloads, zero ffmpeg runs and zero Gemini transcription calls.
- Recipes extracted from a cached transcript are indistinguishable from fresh ones (same trace except `cache_hit` detail).
- A transcription failure leaves no row; the next import retries.
- DB errors in the cache never fail or slow an import beyond the failed query.
- `cache.py` is gone; `pytest services/api/tests` and the project typecheck/lint pass.

## Open questions

- TikTok video-id field name in the ScrapeCreators response for short-link imports (verify on a fixture/live call).
- Whether to surface `cache_hit` in the trace (needs a result type) or only in logs.
