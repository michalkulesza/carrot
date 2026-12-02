# TikTok native captions

Get TikTok's own captions for free from the video-details call we already make, so most TikTok imports skip the video download, ffmpeg and Gemini transcription. Our Gemini path stays as the fallback for videos without captions.

Independent of `transcript-cache.md` and `youtube-import.md`; if spec 1 has shipped, it also provides the TikTok video id that spec 1 could not get for short links.

## Provider facts

- Today: `ScrapeCreatorsClient.fetch_reel` calls `GET /v1/tiktok/video` (`services/api/src/api/services/scraper.py`), parsed by the `tiktok` branch of `parse_scrapecreators_reel_response` (flat keys: `desc`, `cover`, `author.uniqueId`, `video_url`/`play`).
- New: `GET https://api.scrapecreators.com/v2/tiktok/video?url=...&get_transcript=true`. Same price as today (1 credit; `credits_charged: 1` in a live call by the user on 2026-12-02). Docs: native captions only, no AI, "missing captions return no transcript". Keep the existing `x-cache-max-age: 30d` header.
- Response shape, confirmed from that live call (video `7312508978880154888`, a music-only recipe video):
  - Top level: `success`, `credits_remaining`, `credits_charged`, `aweme_detail{...}`, `transcript` (`null` in the sample; WEBVTT string when captions exist, per docs).
  - `aweme_detail.aweme_id` (string video id), `aweme_detail.url` (canonical `https://www.tiktok.com/@<handle>/video/<id>`), `aweme_detail.desc` (caption), `aweme_detail.desc_language`.
  - `aweme_detail.author.unique_id` (handle), `author.uid` (id; also `aweme_detail.author_user_id`).
  - `aweme_detail.video.cover.url_list[]`: first entries are `.heic`, a later one is `.jpeg`. `video.origin_cover`, `video.dynamic_cover` similar.
  - `aweme_detail.video.play_addr.url_list[]` (h264 mp4, ~10 MB for 32 s), `play_addr_h264`, `play_addr_bytevc1` (HEVC), `download_addr` (watermarked).
  - `aweme_detail.video.duration` (ms, `32134`).
  - Speech signals: `aweme_detail.video.cla_info{caption_infos: null, no_caption_reason: 3, ...}`; `aweme_detail.music.has_human_voice: false`; `aweme_detail.video.meta` is a JSON string whose `VolumeInfoJson` (another JSON string) has `Metrics.AEDInfo{SpeechRatio: 0, MusicRatio: 1, SingingRatio: 0.23}`.
  - No comments in the response (same as today's `fetch_reel`, which gets none for TikTok either).

## Design

### Scraper (`scraper.py`)

- `fetch_reel` for TikTok calls `/v2/tiktok/video` with `params={"url": url, "get_transcript": "true"}` (extend `_get` to accept extra params).
- `parse_scrapecreators_reel_response` TikTok branch reads `aweme_detail` when present, else falls back to today's flat v1 keys (so stored v1 `raw_response` payloads used by re-extraction and tests still parse):
  - `description = aweme_detail.desc`
  - `thumbnail_url` = first `.jpeg`/`.jpg` URL in `video.cover.url_list`, else first entry. HEIC does not render in Chrome/web, so never prefer it.
  - `creator_handle = author.unique_id`, `creator_id = author.uid or aweme_detail.author_user_id`
  - `video_url = video.play_addr.url_list[0]` (h264; ffmpeg handles it like today)
  - `canonical_url = aweme_detail.url or url` (resolves `vm.tiktok.com` short links to the real video URL)
  - New `ReelMetadata` fields: `video_id = aweme_detail.aweme_id`, `duration_ms = video.duration`, `transcript` = plain text from the top-level `transcript` (see below) or None, `speech_detected: bool | None` (see below).
- `vtt_to_text(vtt: str) -> str` (pure helper in `scraper.py` or a small `captions.py`): drop the `WEBVTT` header, `NOTE`/`STYLE` blocks, cue ids, timing lines and inline tags (`<c>`, `<00:00:01.000>`), join cue text with spaces, collapse consecutive duplicate lines (auto-captions repeat rolling lines). Empty result -> None.

### Pipeline (`production.py`, orchestrator)

- `acquire_and_extract_url` passes the caption text into the payload: `audio = {"video_url": safe_video, "transcript": metadata.transcript, "status": ...}`. The orchestrator already prefers `payload.audio.transcript` over calling the transcription provider (`orchestrator.py` ~line 396), so no orchestrator change for the happy path. The lazy rule still holds: the transcript is only *used* when caption + creator comments + linked pages are incomplete; fetching it costs nothing extra.
- Trace: when the transcript came from native captions, record `TraceEvent(stage=TRANSCRIPT, event="native_captions_used")` instead of `transcribed`, so we can measure how often Gemini is skipped. Store `transcript_source: "tiktok_captions" | "gemini"` alongside the transcript in the audio payload for diagnostics.
- If spec 1 has shipped: fill `Audio.identity` from `metadata.video_id` (no URL parsing needed for TikTok any more, short links included) and `put` native captions into `transcript_cache` with `source = "tiktok_captions"`, so a later import of the same video with captions removed still hits.

### Skip Gemini for music-only videos

Many recipe TikToks have only music. Today we download and transcribe them anyway and get nothing.

- `speech_detected` = `False` only when the response clearly says there is no speech: `AEDInfo.SpeechRatio == 0` (parsed defensively from the nested JSON strings in `video.meta`) **and** `music.has_human_voice is False`. Anything missing or unparsable -> `None` (unknown).
- When `transcript is None` and `speech_detected is False`: skip the Gemini transcription and record `TraceEvent(stage=TRANSCRIPT, event="no_speech_detected")`. The recipe then classifies as today when audio is unavailable (partial with its missing-content code).
- When `speech_detected` is `True` or `None` and there is no caption transcript: today's Gemini path runs unchanged.
- Do not add `media_url_unavailable` to capture errors in this case; the video URL exists, we just chose not to use it.

### Recipe name from the caption (decided 2026-12-02, hybrid rule; also applies to Instagram)

TikTok (`aweme_detail.desc`, or v1 `desc`) and Instagram (`edge_media_to_caption` first node text, i.e. `ReelMetadata.description`) share one post-extraction rule, `production._with_social_title` -> `video_titles.caption_title_override(extracted_title, caption)`. YouTube instead always uses its cleaned video title (`youtube-import.md`).

1. **Caption body:** strip the ScrapeCreators Instagram wrapper (`13K likes, 99 comments - handle on May 1, 2026: "<caption>".`). Caption matching and the first sentence use only this text: no comments, linked pages or transcript.
2. **Keep a linked-page title:** if the extractor's title has a `title_references` entry pointing at `linked_page:N` evidence (an `h1`/JSON-LD title from a fetched creator-linked recipe page), keep it and its references as-is, even when it is not in the caption.
3. **Keep a caption-grounded extractor title:** normalize both the extractor's title and the caption body (NFC, casefold, diacritics kept, every non-alphanumeric character incl. punctuation and emoji -> space, whitespace collapsed). If the title appears in the caption as a whole-word substring, keep the extractor's title and its `title_references` unchanged.
4. **Otherwise use the first sentence** (`caption_title`):
   - remove `#hashtags` and `@mentions`;
   - a sentence ends at `. ! ? …` followed by whitespace or the end (so `1.5` and URLs don't split), at a line break, or after an emoji run followed by whitespace and a capital letter (`pasta🍝🤤 This pasta...`);
   - emojis attached after the end punctuation stay (`ramen!🍜` -> `ramen🍜`), and the punctuation itself is dropped;
   - sentences with no letters or digits (a leading `🥚`, `♡`, `⇩`) are skipped;
   - collapse whitespace, trim, and cap at 80 characters on a word boundary with no ellipsis.
   The override replaces `title` and clears `title_references`, since the cleaned text is not a verbatim evidence span.
5. **If the first sentence is empty, keep the extractor's title.**

Order: linked-page title -> title found in caption -> caption first sentence -> extractor title. Decided: no extra Gemini call for naming. Hooks are accepted for caption-only recipes; they affect about 25% of the caption-only Instagram captures (11 of 44).

Observed on the 44 Instagram captures: the reviewed expectations have `title: null` for all of them. Caption-only social extraction produces no title; titles only come from merged linked pages (HTML `h1`/JSON-LD). So for these captures the result equals the first-sentence rule: about 25 clean dish names, 8 dish names with an extra phrase, and 11 hooks ("GUARDA ESTA", "Lepszych nie zjecie", "Przepis obowiązkowo do zapisania", ...).

## Non-goals

- No ScrapeCreators AI transcription (`/v1/tiktok/video/transcript` with `use_ai_as_fallback`): 1 credit up to 2 min but 10 credits/min beyond, ~15x our Gemini cost for long videos.
- No change for Instagram (no native captions available from ScrapeCreators) or YouTube (see `youtube-import.md`).
- No `download_media` (10 credits).

## Tests

- Fixture already saved: `services/api/tests/captured-payloads/tiktok-v2-music-only.json` (live `/v2/tiktok/video?get_transcript=true` response, 2026-12-02, music-only, `transcript: null`). Capture a second full response for a talking video with captions (`transcript` populated) when implementing.
- `parse_scrapecreators_reel_response`: v2 music-only fixture (desc, jpeg thumbnail chosen over heic, handle, id, `video_id`, `duration_ms`, `canonical_url`, `transcript None`, `speech_detected False`); v2 with captions (`transcript` is clean plain text); legacy v1 flat payload still parses; `video.meta` missing or malformed -> `speech_detected None`.
- `vtt_to_text`: use the 2026-12-02 Spanish sample as the main case (7 cues starting `Ha llegado a Madrid el bocata más viral de todo París` -> one line of text, accents preserved, no timings); plus header/timings/cue ids/inline tags stripped, rolling duplicate lines collapsed, empty VTT -> None.
- `fetch_reel` sends `/v2/tiktok/video` with `get_transcript=true` (`httpx.MockTransport`); Instagram request unchanged.
- Production path (monkeypatch `production.scraper.fetch_reel` and the transcription provider):
  - captions present + incomplete caption -> recipe completed from captions, transcription provider never called, `native_captions_used` trace.
  - captions present + complete caption -> captions unused, provider never called.
  - no captions, `speech_detected False` -> provider never called, `no_speech_detected` trace, no `media_url_unavailable`.
  - no captions, `speech_detected None/True` -> provider called once (today's behaviour).

## Acceptance criteria

- TikTok imports still cost exactly 1 ScrapeCreators credit.
- A TikTok with captions and an incomplete written caption imports without any video download or Gemini transcription.
- A music-only TikTok never triggers a video download or Gemini transcription.
- TikTok thumbnails are JPEG, never HEIC.
- `vm.tiktok.com` short links store the canonical `tiktok.com/@handle/video/<id>` URL.
- Stored v1 payloads still re-extract.

## Open questions

- Resolved 2026-12-02 (live call by the user, Spanish talking video): a populated `transcript` is a plain WEBVTT string (`"WEBVTT\n\n\n00:00:00.000 --> 00:00:03.040\nHa llegado a Madrid ..."`): header, blank lines, timing line + one text line per cue, no cue ids, no inline tags, no rolling duplicates. That video's only track was `cla_info.caption_infos[0]{is_auto_generated: true, is_original_caption: true, translation_type: 0, language_code: "es", caption_format: "webvtt"}`, so TikTok's auto-generated captions do come through: most talking TikToks should skip Gemini.
- How often `SpeechRatio == 0` is wrong (voice-over mixed under loud music). Watch the `no_speech_detected` trace against recipes that end up partial; drop the `has_human_voice` requirement or the whole skip if it misfires.
