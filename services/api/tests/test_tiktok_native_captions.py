from __future__ import annotations

import copy
import json
from dataclasses import dataclass, field
from pathlib import Path

import httpx
import pytest

from api.services import gemini
from api.services.extraction_v2 import production, sources
from api.services.extraction_v2.contracts import (
    ExtractedRecipe, IngredientEvidence, RecipeComponentEvidence, StepEvidence,
)
from api.services.extraction_v2.orchestrator import ExtractionDependencies, ExtractionOrchestrator
from api.services.scraper import ScrapeCreatorsClient, parse_scrapecreators_reel_response, vtt_to_text
from api.services.video_identity import VideoIdentity
from test_extraction_orchestrator import FakeAudioExtractor, FakeExtractor, FakeLanguageDetector, FakePages

MUSIC_ONLY = json.loads(
    (Path(__file__).parent / "captured-payloads" / "tiktok-v2-music-only.json").read_text(encoding="utf-8")
)
TIKTOK_URL = "https://www.tiktok.com/@recipes/video/7312508978880154888"
SHORT_URL = "https://vm.tiktok.com/ZMabc123/"

SPANISH_VTT = (
    "WEBVTT\n\n\n"
    "00:00:00.000 --> 00:00:03.040\nHa llegado a Madrid el bocata más viral de todo París\n\n"
    "00:00:03.040 --> 00:00:06.200\nY hoy lo preparamos en casa con solo cinco ingredientes\n\n"
    "00:00:06.200 --> 00:00:09.360\nPrimero tuesta el pan de barra en el horno\n\n"
    "00:00:09.360 --> 00:00:12.480\nDespués unta mantequilla y añade el jamón\n\n"
    "00:00:12.480 --> 00:00:15.600\nCubre con queso y vuelve a meterlo dos minutos\n\n"
    "00:00:15.600 --> 00:00:18.720\nAl sacarlo agrega la rúcula y unas gotas de limón\n\n"
    "00:00:18.720 --> 00:00:21.840\nY ya está listo para comer\n"
)
SPANISH_TEXT = (
    "Ha llegado a Madrid el bocata más viral de todo París Y hoy lo preparamos en casa con solo cinco "
    "ingredientes Primero tuesta el pan de barra en el horno Después unta mantequilla y añade el jamón "
    "Cubre con queso y vuelve a meterlo dos minutos Al sacarlo agrega la rúcula y unas gotas de limón "
    "Y ya está listo para comer"
)
CAPTION = "Bocata viral\nIngredients\n1 baguette\n2 slices ham"


def _response(*, transcript=None, desc=None, meta="keep", has_human_voice=None, caption_language=None) -> dict:
    response = copy.deepcopy(MUSIC_ONLY)
    detail = response["aweme_detail"]
    response["transcript"] = transcript
    if desc is not None:
        detail["desc"] = desc
    if meta != "keep":
        detail["video"]["meta"] = meta
    if has_human_voice is not None:
        detail["music"]["has_human_voice"] = has_human_voice
    if caption_language:
        detail["video"]["cla_info"] = {"caption_infos": [{"language_code": caption_language}]}
    return response


def _speech_meta(speech_ratio: float) -> str:
    volume = {"Metrics": {"AEDInfo": {"SpeechRatio": speech_ratio, "MusicRatio": 1}}}
    return json.dumps({"VolumeInfoJson": json.dumps(volume)})


def test_music_only_v2_response_parses() -> None:
    metadata = parse_scrapecreators_reel_response(MUSIC_ONLY, SHORT_URL)
    detail = MUSIC_ONLY["aweme_detail"]

    assert metadata.description == detail["desc"]
    assert metadata.thumbnail_url.split("?")[0].endswith(".jpeg")
    assert metadata.creator_handle == detail["author"]["unique_id"]
    assert metadata.creator_id == str(detail["author"]["uid"])
    assert metadata.video_id == "7312508978880154888"
    assert metadata.duration_ms == 32134
    assert metadata.canonical_url == TIKTOK_URL
    assert metadata.video_url == detail["video"]["play_addr"]["url_list"][0]
    assert metadata.transcript is None
    assert metadata.speech_detected is False


def test_v2_response_with_captions_yields_plain_text_and_language() -> None:
    response = _response(transcript=SPANISH_VTT, caption_language="es")

    metadata = parse_scrapecreators_reel_response(response, TIKTOK_URL)

    assert metadata.transcript == SPANISH_TEXT
    assert metadata.language == "es"


def test_legacy_v1_flat_payload_still_parses() -> None:
    legacy = {
        "desc": "Pasta", "cover": "https://cdn.example/cover.jpeg", "author": {"uniqueId": "chef", "id": "42"},
        "video_url": "https://cdn.example/video.mp4",
    }

    metadata = parse_scrapecreators_reel_response(legacy, TIKTOK_URL)

    assert (metadata.description, metadata.thumbnail_url, metadata.creator_handle, metadata.creator_id) == (
        "Pasta", "https://cdn.example/cover.jpeg", "chef", "42",
    )
    assert metadata.video_url == "https://cdn.example/video.mp4"
    assert metadata.canonical_url == TIKTOK_URL
    assert (metadata.video_id, metadata.transcript, metadata.speech_detected) == (None, None, None)


@pytest.mark.parametrize("meta", [None, "not json", "[]", json.dumps({"VolumeInfoJson": "{"}), "{}"])
def test_missing_or_malformed_meta_leaves_speech_unknown(meta) -> None:
    metadata = parse_scrapecreators_reel_response(_response(meta=meta), TIKTOK_URL)

    assert metadata.speech_detected is None


def test_speech_present_or_voice_flag_set_is_not_music_only() -> None:
    assert parse_scrapecreators_reel_response(_response(meta=_speech_meta(0.6)), TIKTOK_URL).speech_detected is None
    assert parse_scrapecreators_reel_response(
        _response(meta=_speech_meta(0), has_human_voice=True), TIKTOK_URL,
    ).speech_detected is None


def test_vtt_to_text_spanish_sample() -> None:
    assert vtt_to_text(SPANISH_VTT) == SPANISH_TEXT


def test_vtt_to_text_strips_markup_and_collapses_rolling_duplicates() -> None:
    vtt = (
        "﻿WEBVTT\n\nNOTE written by hand\n\nSTYLE\n::cue { color: red }\n\n"
        "cue-1\n00:00:00.000 --> 00:00:01.000\nmix the <c>flour</c>\n\n"
        "cue-2\n00:00:01.000 --> 00:00:02.000 align:start\nmix the <00:00:01.500>flour\nthen add eggs\n\n"
        "00:00:02.000 --> 00:00:03.000\nthen add eggs\n"
    )

    assert vtt_to_text(vtt) == "mix the flour then add eggs"


@pytest.mark.parametrize("vtt", ["", "WEBVTT\n", "WEBVTT\n\n\n00:00:00.000 --> 00:00:01.000\n\n"])
def test_empty_vtt_is_none(vtt) -> None:
    assert vtt_to_text(vtt) is None


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("url", "path", "params"),
    [
        (TIKTOK_URL, "/v2/tiktok/video", {"url": TIKTOK_URL, "get_transcript": "true"}),
        ("https://www.instagram.com/reel/abc/", "/v1/instagram/post", {"url": "https://www.instagram.com/reel/abc/"}),
    ],
)
async def test_fetch_reel_endpoint_and_params(monkeypatch, url, path, params) -> None:
    requests = []
    real_client = httpx.AsyncClient

    def respond(request):
        requests.append(request)
        return httpx.Response(200, json=MUSIC_ONLY if "tiktok" in url else {})

    monkeypatch.setattr(
        "api.services.scraper.httpx.AsyncClient",
        lambda **kwargs: real_client(transport=httpx.MockTransport(respond), **kwargs),
    )

    await ScrapeCreatorsClient().fetch_reel(url)

    request, = requests
    assert request.url.path == path
    assert dict(request.url.params) == params
    assert request.headers["x-cache-max-age"] == "30d"


@dataclass
class _CountingProvider:
    calls: list = field(default_factory=list)

    async def transcribe(self, request) -> str:
        self.calls.append(request)
        return "Cook the baguette in the oven."


@dataclass
class _FakeStore:
    puts: list = field(default_factory=list)
    fail: bool = False

    async def put(self, identity, transcript, *, source, model, language, audio_seconds) -> None:
        if self.fail:
            raise RuntimeError("database down")
        self.puts.append((identity, transcript, source, model, language, audio_seconds))


def _caption_recipe(*, with_steps: bool) -> ExtractedRecipe:
    steps = [StepEvidence(text="Toast the baguette.", evidence_ids=["caption:0"])] if with_steps else []
    return ExtractedRecipe(components=[RecipeComponentEvidence(
        ingredients=[IngredientEvidence(text="1 baguette", evidence_ids=["caption:0"])], steps=steps,
    )])


def _audio_recipe() -> ExtractedRecipe:
    return ExtractedRecipe(components=[RecipeComponentEvidence(
        steps=[StepEvidence(text="Toast the bread in the oven.", evidence_ids=["transcript:0"])],
    )])


async def _run(monkeypatch, response, *, caption_recipe, store=None):
    provider = _CountingProvider()
    audio = FakeAudioExtractor(_audio_recipe())
    store = store or _FakeStore()
    metadata = parse_scrapecreators_reel_response(response, SHORT_URL)

    async def fetch_reel(_url):
        return metadata

    async def safe(_url):
        return True

    def orchestrator(_usage):
        return ExtractionOrchestrator(ExtractionDependencies(
            FakeExtractor(text_result=caption_recipe), FakeLanguageDetector(), FakePages({}),
            transcription_provider=provider, audio_evidence_extractor=audio,
        ))

    monkeypatch.setattr(production.scraper, "fetch_reel", fetch_reel)
    monkeypatch.setattr(production, "is_safe_public_destination", safe)
    monkeypatch.setattr(sources, "is_safe_public_destination", safe)
    monkeypatch.setattr(production, "create_production_orchestrator", orchestrator)
    monkeypatch.setattr(production, "TranscriptStore", lambda: store)
    monkeypatch.setattr(gemini, "_build_client", lambda *_a, **_k: pytest.fail("Gemini must not be used"))

    outcome, _metadata, source_capture = await production.acquire_and_extract_url(SHORT_URL, gemini.UsageTracker())
    return outcome, provider, audio, store, source_capture


def _events(outcome) -> list[str]:
    return [item.event for item in outcome.trace]


@pytest.mark.asyncio
async def test_captions_complete_an_incomplete_caption_without_transcription(monkeypatch) -> None:
    response = _response(transcript=SPANISH_VTT, desc=CAPTION, caption_language="es")

    outcome, provider, audio, store, _capture = await _run(
        monkeypatch, response, caption_recipe=_caption_recipe(with_steps=False),
    )

    assert outcome.outcome == "complete"
    assert provider.calls == []
    assert audio.calls[0].transcript == SPANISH_TEXT
    assert "native_captions_used" in _events(outcome)
    assert "transcribed" not in _events(outcome)
    assert store.puts == [(
        VideoIdentity("tiktok", "7312508978880154888"), SPANISH_TEXT, "tiktok_captions", None, "es", 32,
    )]


@pytest.mark.asyncio
async def test_captions_unused_when_caption_is_complete(monkeypatch) -> None:
    response = _response(transcript=SPANISH_VTT, desc=CAPTION)

    outcome, provider, audio, _store, _capture = await _run(
        monkeypatch, response, caption_recipe=_caption_recipe(with_steps=True),
    )

    assert outcome.outcome == "complete"
    assert provider.calls == [] and audio.calls == []
    assert "native_captions_used" not in _events(outcome)


@pytest.mark.asyncio
async def test_music_only_video_skips_transcription(monkeypatch) -> None:
    response = _response(desc=CAPTION)

    outcome, provider, _audio, store, source_capture = await _run(
        monkeypatch, response, caption_recipe=_caption_recipe(with_steps=False),
    )

    assert provider.calls == []
    assert store.puts == []
    assert "no_speech_detected" in _events(outcome)
    assert "media_url_unavailable" not in source_capture["capture"]["errors"]
    assert outcome.outcome == "incomplete"


@pytest.mark.asyncio
@pytest.mark.parametrize("meta", [None, _speech_meta(0.5)])
async def test_unknown_or_present_speech_still_uses_transcription(monkeypatch, meta) -> None:
    response = _response(desc=CAPTION, meta=meta)

    outcome, provider, _audio, store, _capture = await _run(
        monkeypatch, response, caption_recipe=_caption_recipe(with_steps=False),
    )

    request, = provider.calls
    assert request.identity == VideoIdentity("tiktok", "7312508978880154888")
    assert request.duration_ms == 32134
    assert "transcribed" in _events(outcome)
    assert "no_speech_detected" not in _events(outcome)
    assert store.puts == []


@pytest.mark.asyncio
async def test_caption_cache_write_failure_never_fails_the_import(monkeypatch) -> None:
    response = _response(transcript=SPANISH_VTT, desc=CAPTION)

    outcome, *_rest = await _run(
        monkeypatch, response, caption_recipe=_caption_recipe(with_steps=False), store=_FakeStore(fail=True),
    )

    assert outcome.outcome == "complete"
