"""Source-aware sequencing for extraction v2; no legacy import paths call this yet."""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Any
from urllib.parse import urljoin

from pydantic import ValidationError

from api.services.extraction_v2.challenge import looks_like_bot_challenge
from api.services.extraction_v2.contracts import (
    AudioEvidenceExtractor, AudioExtractionInput, CompleteOutcome, EvidenceKind,
    EvidenceSource, ExtractedRecipe, ExtractionInput, ExtractionOutcome,
    ExtractionStage, ExtractorV2, FailedOutcome, FailureReason, HtmlPayload,
    ImageTextPayload, IncompleteOutcome, IssueCode, LanguageDetector, LanguageResult, SocialPayload, TextPayload,
    SOURCE_PAYLOAD_ADAPTER, TraceEvent,
    validate_extracted_recipe,
)
from api.services.extraction_v2.language import SUPPORTED_LANGUAGE_CODES, html_lang_fallback, visible_text
from api.services.extraction_v2.evidence import text_reference
from api.services.extraction_v2.extractor import parse_yield_servings
from api.services.extraction_v2.lexicons import heading_kind, looks_like_ingredient, looks_like_step
from api.services.extraction_v2.merge import has_ingredients, has_instructions, merge_recipes, recipes_can_merge
from api.services.extraction_v2.sources import (
    URL_IN_TEXT, LinkedPageProvider, TextSegment, TranscriptionProvider, TranscriptionRequest, is_safe_http_url, normalize_segments,
    parse_social_metadata, text_segments, unique_safe_links, verified_creator_comments,
)
from api.services.html_cleaner import clean_html_body
from api.services.video_identity import VideoIdentity

log = logging.getLogger(__name__)
MAX_LINKED_PAGES = 3
NATIVE_CAPTIONS_SOURCE = "tiktok_captions"


def _ground_image_title(recipe: ExtractedRecipe, source: ExtractionInput) -> ExtractedRecipe:
    """Keep a short printed title near recipe section headings, with its source span."""
    if recipe.title or not (has_ingredients(recipe) or has_instructions(recipe)):
        return recipe
    lines: list[tuple[str, int, int]] = []
    offset = 0
    for raw in source.content.splitlines(keepends=True):
        value = raw.strip()
        if value:
            start = offset + len(raw) - len(raw.lstrip())
            lines.append((value, start, start + len(value)))
        offset += len(raw)

    def plausible(value: str) -> bool:
        return (
            len(value) <= 100 and len(value.split()) <= 12
            and not value.endswith((".", "!", "?"))
            and heading_kind(value) is None
            and not looks_like_ingredient(value)
            and not looks_like_step(value)
            and parse_yield_servings(value) is None
            and not re.search(r"\b\d+(?:[.,]\d+)?\s*(?:min(?:utes?)?|hours?|hrs?)\b", value, re.IGNORECASE)
        )

    candidate: list[tuple[str, int, int]] | None = None
    for index, (value, _, _) in enumerate(lines):
        if heading_kind(value) != "ingredients":
            continue
        for title_index in range(index - 1, max(-1, index - 4), -1):
            line = lines[title_index]
            if not plausible(line[0]):
                continue
            candidate = [line]
            if title_index > 0:
                previous = lines[title_index - 1]
                separator = source.content[previous[2]:line[1]]
                same_heading_style = (
                    (previous[0].isupper() and line[0].isupper())
                    or (previous[0].istitle() and line[0].istitle())
                )
                if (
                    separator in {"\n", "\r\n"}
                    and same_heading_style
                    and plausible(previous[0])
                    and len(previous[0]) + len(line[0]) + 1 <= 80
                    and len(previous[0].split()) + len(line[0].split()) <= 8
                ):
                    candidate.insert(0, previous)
            break
        if candidate:
            break
    if candidate is None:
        for index in range(len(lines) - 2):
            if (
                plausible(lines[index][0])
                and parse_yield_servings(lines[index + 1][0]) is not None
                and heading_kind(lines[index + 2][0]) == "instructions"
            ):
                candidate = [lines[index]]
                break
    if candidate is None:
        return recipe
    return recipe.model_copy(update={
        "title": " ".join(line[0] for line in candidate),
        "title_references": [text_reference(source, start, end) for _, start, end in candidate],
    })


def _transcription_request(payload: SocialPayload) -> TranscriptionRequest:
    audio_identity = payload.audio.identity
    identity = VideoIdentity(audio_identity.platform, audio_identity.video_id) if audio_identity else None
    return TranscriptionRequest(
        video_url=payload.audio.video_url, identity=identity, duration_ms=payload.audio.duration_ms, source_url=str(payload.source_url),
    )


def _supported_social_segments(
    segments: list[TextSegment], language_detector: LanguageDetector,
) -> tuple[list[TextSegment], dict[str, LanguageResult], list[str]]:
    """Drop unsupported secondary caption paragraphs once supported text exists.

    Social captions frequently repeat a recipe in another language, or contain
    mojibake from a failed character decode. An unsupported appendix must not
    reject an otherwise supported recipe. Keep the original source layout so
    reviewed source line IDs remain stable, but use the supported paragraphs to
    establish the source language. If no supported paragraph exists, return the
    original segments so the normal closed language-failure policy still applies.
    """

    blocks_by_segment: list[tuple[TextSegment, list[tuple[str, LanguageResult]]]] = []
    has_supported = False
    for segment in segments:
        blocks = [block.strip() for block in re.split(r"\n\s*\n", segment.text) if block.strip()]
        detected = [(block, language_detector.detect(block)) for block in blocks]
        has_supported |= any(result.code in SUPPORTED_LANGUAGE_CODES for _, result in detected)
        blocks_by_segment.append((segment, detected))
    if not has_supported:
        return segments, {}, []

    retained = []
    language_overrides: dict[str, LanguageResult] = {}
    ignored: list[str] = []
    for segment, detected in blocks_by_segment:
        supported_blocks = [block for block, result in detected if result.code in SUPPORTED_LANGUAGE_CODES]
        ignored_count = sum(result.code not in {None, *SUPPORTED_LANGUAGE_CODES} for _, result in detected)
        if ignored_count:
            ignored.append(f"{segment.id}:unsupported_secondary:{ignored_count}")
        if supported_blocks:
            language_overrides[segment.id] = language_detector.detect("\n\n".join(supported_blocks))
            retained.append(segment)
    return retained, language_overrides, ignored


@dataclass(frozen=True)
class ExtractionDependencies:
    extractor: ExtractorV2
    language_detector: LanguageDetector
    linked_page_provider: LinkedPageProvider | None = None
    transcription_provider: TranscriptionProvider | None = None
    audio_evidence_extractor: AudioEvidenceExtractor | None = None


class ExtractionOrchestrator:
    def __init__(self, dependencies: ExtractionDependencies) -> None:
        self._dependencies = dependencies

    async def extract(self, raw_payload: dict[str, Any]) -> ExtractionOutcome:
        try:
            payload = SOURCE_PAYLOAD_ADAPTER.validate_python(raw_payload)
        except ValidationError:
            return FailedOutcome(
                outcome="failed", source_url=str(raw_payload.get("source_url", "")) if isinstance(raw_payload, dict) else "", evidence=[], trace=[],
                reason=FailureReason.INVALID_INPUT, failed_stage=ExtractionStage.INPUT,
            )
        if isinstance(payload, HtmlPayload):
            return await self._extract_html_payload(payload)
        if isinstance(payload, (TextPayload, ImageTextPayload)):
            return await self._extract_text_payload(payload)
        return await self._extract_social_payload(payload)

    async def _extract_text_payload(self, payload: TextPayload | ImageTextPayload) -> ExtractionOutcome:
        source_url = payload.source_url
        language = self._dependencies.language_detector.detect(payload.text)
        image_source = isinstance(payload, ImageTextPayload)
        source = EvidenceSource(id="image_transcript:0" if image_source else "pasted_text:0",
                                kind=EvidenceKind.IMAGE_TRANSCRIPT if image_source else EvidenceKind.PASTED_TEXT,
                                source_url=source_url, text=payload.text, language=language)
        evidence = [source]
        trace = [TraceEvent(stage=ExtractionStage.INPUT, event="image_transcript_received" if image_source else "text_received", evidence_ids=[source.id])]
        failure = self._language_failure(language, source_url, evidence, trace, source.id)
        if failure:
            return failure
        try:
            extraction_input = ExtractionInput(content=payload.text, evidence_ids=[source.id])
            recipe = await self._dependencies.extractor.extract_text(extraction_input)
            if image_source:
                recipe = _ground_image_title(recipe, extraction_input)
            recipe = validate_extracted_recipe(recipe, {source.id})
        except TimeoutError:
            return FailedOutcome(outcome="failed", source_url=source_url, evidence=evidence, trace=trace,
                                 reason=FailureReason.MODEL_TIMEOUT, failed_stage=ExtractionStage.TEXT)
        except Exception:
            log.warning("text extraction failed", exc_info=True)
            return FailedOutcome(outcome="failed", source_url=source_url, evidence=evidence, trace=trace,
                                 reason=FailureReason.INVALID_MODEL_RESPONSE, failed_stage=ExtractionStage.TEXT)
        trace.append(TraceEvent(stage=ExtractionStage.TEXT, event="image_transcript_extracted" if image_source else "pasted_text_extracted", evidence_ids=[source.id]))
        return self._classify(source_url, recipe, evidence, trace)

    def _language_failure(
        self, result: LanguageResult, source_url: str, evidence: list[EvidenceSource], trace: list[TraceEvent], evidence_id: str,
    ) -> FailedOutcome | None:
        if result.code and result.code not in SUPPORTED_LANGUAGE_CODES:
            trace.append(TraceEvent(stage=ExtractionStage.LANGUAGE, event="unsupported_language", evidence_ids=[evidence_id]))
            return FailedOutcome(outcome="failed", source_url=source_url, evidence=evidence, trace=trace,
                                 reason=FailureReason.UNSUPPORTED_LANGUAGE, failed_stage=ExtractionStage.LANGUAGE)
        if result.code is None and result.confidence is not None:
            trace.append(TraceEvent(stage=ExtractionStage.LANGUAGE, event="undetermined_language", evidence_ids=[evidence_id]))
            return FailedOutcome(outcome="failed", source_url=source_url, evidence=evidence, trace=trace,
                                 reason=FailureReason.LANGUAGE_UNDETERMINED, failed_stage=ExtractionStage.LANGUAGE)
        return None

    def _classify(self, source_url: str, recipe: ExtractedRecipe, evidence: list[EvidenceSource], trace: list[TraceEvent]) -> ExtractionOutcome:
        ingredients, instructions = has_ingredients(recipe), has_instructions(recipe)
        if ingredients and instructions:
            trace.append(TraceEvent(stage=ExtractionStage.COMPLETE, event="complete"))
            return CompleteOutcome(outcome="complete", source_url=source_url, recipe=recipe, evidence=evidence, trace=trace)
        if ingredients or instructions:
            issue = IssueCode.MISSING_INSTRUCTIONS if ingredients else IssueCode.MISSING_INGREDIENTS
            return IncompleteOutcome(outcome="incomplete", source_url=source_url, recipe=recipe, evidence=evidence, trace=trace, issue_codes=[issue])
        return FailedOutcome(outcome="failed", source_url=source_url, evidence=evidence, trace=trace,
                             reason=recipe.failure_reason or FailureReason.NO_RECIPE_CONTENT, failed_stage=ExtractionStage.TEXT)

    @staticmethod
    def _resolve_links(recipe: ExtractedRecipe, base_url: str) -> ExtractedRecipe:
        """Expose only policy-approved absolute component links to callers."""

        resolved = recipe.model_copy(deep=True)
        for component in resolved.components:
            for ingredient in component.ingredients:
                safe_links = []
                for link in ingredient.links:
                    destination = urljoin(base_url, link.url)
                    if is_safe_http_url(destination):
                        safe_links.append(link.model_copy(update={"url": destination}))
                ingredient.links = safe_links
                ingredient.link_url = safe_links[0].url if safe_links else None
        return resolved

    async def _extract_html_payload(self, payload: HtmlPayload) -> ExtractionOutcome:
        if looks_like_bot_challenge(payload.html):
            return FailedOutcome(outcome="failed", source_url=str(payload.source_url), evidence=[],
                                 trace=[TraceEvent(stage=ExtractionStage.INPUT, event="bot_challenge_detected")],
                                 reason=FailureReason.SOURCE_BLOCKED, failed_stage=ExtractionStage.INPUT)
        cleaned = clean_html_body(payload.html)
        language = html_lang_fallback(self._dependencies.language_detector.detect(visible_text(cleaned)), payload.html)
        source = EvidenceSource(id="html:0", kind=EvidenceKind.HTML, source_url=str(payload.source_url), text=cleaned, language=language)
        evidence, trace = [source], [TraceEvent(stage=ExtractionStage.INPUT, event="html_received", evidence_ids=[source.id])]
        failure = self._language_failure(language, str(payload.source_url), evidence, trace, source.id)
        if failure:
            return failure
        try:
            recipe = self._resolve_links(validate_extracted_recipe(
                await self._dependencies.extractor.extract_html(ExtractionInput(content=cleaned, evidence_ids=[source.id])), {source.id},
            ), str(payload.source_url))
        except TimeoutError:
            return FailedOutcome(outcome="failed", source_url=str(payload.source_url), evidence=evidence, trace=trace,
                                 reason=FailureReason.MODEL_TIMEOUT, failed_stage=ExtractionStage.TEXT)
        except Exception:
            log.warning("html extraction failed for %s", payload.source_url, exc_info=True)
            return FailedOutcome(outcome="failed", source_url=str(payload.source_url), evidence=evidence, trace=trace,
                                 reason=FailureReason.INVALID_MODEL_RESPONSE, failed_stage=ExtractionStage.TEXT)
        trace.append(TraceEvent(stage=ExtractionStage.TEXT, event="html_extracted", evidence_ids=[source.id]))
        return self._classify(str(payload.source_url), recipe, evidence, trace)

    async def _extract_social_payload(self, payload: SocialPayload) -> ExtractionOutcome:
        source_url, trace, evidence = str(payload.source_url), [], []
        last_operational_failure: tuple[FailureReason, ExtractionStage] | None = None
        # A saved transcript (or a configured way to obtain one) is an independent
        # source. Do not reject it based solely on a sparse social caption whose
        # language disagrees with the spoken recipe.
        audio_language_fallback_available = bool(
            self._dependencies.audio_evidence_extractor
            and (
                payload.audio.transcript
                or (
                    (payload.audio.video_url or payload.audio.identity)
                    and payload.audio.speech_detected is not False
                    and self._dependencies.transcription_provider
                )
            )
        )
        deferred_language_reason: FailureReason | None = None
        metadata = parse_social_metadata(payload.scrapecreators_response, source_url)
        verified, excluded = verified_creator_comments(payload.comments, metadata.creator_handle, metadata.creator_id)
        trace.extend(TraceEvent(stage=ExtractionStage.INPUT, event="comment_excluded", detail=item) for item in excluded)
        segments = text_segments(metadata, verified)
        segments, language_overrides, ignored_secondary = _supported_social_segments(
            segments, self._dependencies.language_detector,
        )
        trace.extend(TraceEvent(stage=ExtractionStage.LANGUAGE, event="unsupported_secondary_ignored", detail=item)
                     for item in ignored_secondary)
        extraction_segments: list[TextSegment] = []
        for segment in segments:
            language = language_overrides.get(segment.id) or self._dependencies.language_detector.detect(segment.text)
            source = EvidenceSource(id=segment.id, kind=segment.kind, source_url=segment.source_url, text=segment.text,
                                    language=language, author_verified=segment.author_verified)
            evidence.append(source)
            failure = self._language_failure(language, source_url, evidence, trace, segment.id)
            if failure:
                if audio_language_fallback_available:
                    deferred_language_reason = deferred_language_reason or failure.reason
                    trace.append(TraceEvent(
                        stage=ExtractionStage.LANGUAGE, event="unsupported_language_deferred_for_audio",
                        evidence_ids=[segment.id],
                    ))
                    continue
                return failure
            extraction_segments.append(segment)
        normalized = normalize_segments(extraction_segments)
        text, evidence_ids = normalized.content, normalized.evidence_ids
        evidence = [
            item.model_copy(update={"locator": f"normalized:{normalized.spans[item.id][0]}-{normalized.spans[item.id][1]}"})
            if item.id in normalized.spans else item
            for item in evidence
        ]
        recipe = ExtractedRecipe()
        if text:
            try:
                recipe = validate_extracted_recipe(await self._dependencies.extractor.extract_text(
                    ExtractionInput(
                        content=text,
                        evidence_ids=evidence_ids,
                        spans=[{"evidence_id": evidence_id, "start": start, "end": end}
                               for evidence_id, (start, end) in normalized.spans.items()],
                    ),
                ), set(evidence_ids))
            except TimeoutError:
                last_operational_failure = (FailureReason.MODEL_TIMEOUT, ExtractionStage.TEXT)
                trace.append(TraceEvent(stage=ExtractionStage.TEXT, event="extract_timeout", evidence_ids=evidence_ids))
            except Exception:
                last_operational_failure = (FailureReason.INVALID_MODEL_RESPONSE, ExtractionStage.TEXT)
                trace.append(TraceEvent(stage=ExtractionStage.TEXT, event="invalid_model_response", evidence_ids=evidence_ids))
            else:
                trace.append(TraceEvent(stage=ExtractionStage.TEXT, event="social_text_extracted", evidence_ids=evidence_ids))
                diagnostic = getattr(self._dependencies.extractor, "last_diagnostic", None)
                if diagnostic:
                    trace.append(TraceEvent(stage=ExtractionStage.TEXT, event=diagnostic, evidence_ids=evidence_ids))
            if has_ingredients(recipe) and has_instructions(recipe):
                return self._classify(source_url, recipe, evidence, trace)

        # Caption links are already normalized by the scraper adapter. Also
        # accept links explicitly posted by verified creators; viewer comments
        # never reach this list.
        creator_comment_links = [
            match.group(0).rstrip(".,;:!?) ]}")
            for comment in verified
            for match in URL_IN_TEXT.finditer(comment.text)
        ]
        links, skipped = unique_safe_links(
            [*metadata.linked_urls, *creator_comment_links],
            metadata.canonical_url,
            MAX_LINKED_PAGES,
            "\n".join([metadata.description, *(comment.text for comment in verified)]),
        )
        trace.extend(TraceEvent(stage=ExtractionStage.LINKED_PAGE, event="link_skipped", detail=item) for item in skipped)
        if self._dependencies.linked_page_provider:
            for index, link in enumerate(links):
                try:
                    page = await self._dependencies.linked_page_provider.fetch(link)
                except Exception as error:
                    last_operational_failure = (FailureReason.SOURCE_FETCH_FAILED, ExtractionStage.LINKED_PAGE)
                    trace.append(TraceEvent(stage=ExtractionStage.LINKED_PAGE, event="fetch_failed", detail=type(error).__name__))
                    continue
                trace.append(TraceEvent(
                    stage=ExtractionStage.LINKED_PAGE,
                    event=f"html_{page.render_status}",
                    detail=page.renderer_failure,
                ))
                cleaned = clean_html_body(page.html)
                language = html_lang_fallback(self._dependencies.language_detector.detect(visible_text(cleaned)), page.html)
                source = EvidenceSource(id=f"linked_page:{index}", kind=EvidenceKind.LINKED_PAGE, source_url=page.final_url, text=cleaned, language=language)
                evidence.append(source)
                failure = self._language_failure(language, source_url, evidence, trace, source.id)
                if failure:
                    # A creator-linked page in another language must not abort
                    # extraction: the caption and audio remain independent sources.
                    trace.append(TraceEvent(
                        stage=ExtractionStage.LINKED_PAGE, event="linked_page_skipped",
                        detail="unsupported_language", evidence_ids=[source.id],
                    ))
                    continue
                try:
                    linked_recipe = self._resolve_links(validate_extracted_recipe(
                        await self._dependencies.extractor.extract_html(ExtractionInput(content=cleaned, evidence_ids=[source.id])), {source.id},
                    ), page.final_url)
                except TimeoutError:
                    last_operational_failure = (FailureReason.MODEL_TIMEOUT, ExtractionStage.LINKED_PAGE)
                    trace.append(TraceEvent(stage=ExtractionStage.LINKED_PAGE, event="extract_timeout", evidence_ids=[source.id]))
                    continue
                except Exception:
                    last_operational_failure = (FailureReason.INVALID_MODEL_RESPONSE, ExtractionStage.LINKED_PAGE)
                    trace.append(TraceEvent(stage=ExtractionStage.LINKED_PAGE, event="invalid_model_response", evidence_ids=[source.id]))
                    continue
                if recipes_can_merge(recipe, linked_recipe):
                    recipe = merge_recipes(recipe, linked_recipe)
                    trace.append(TraceEvent(stage=ExtractionStage.LINKED_PAGE, event="linked_page_merged", evidence_ids=[source.id]))
                else:
                    trace.append(TraceEvent(stage=ExtractionStage.LINKED_PAGE, event="linked_page_skipped", detail="different_recipe", evidence_ids=[source.id]))
                if has_ingredients(recipe) and has_instructions(recipe):
                    return self._classify(source_url, recipe, evidence, trace)

        transcript = payload.audio.transcript
        if transcript and payload.audio.transcript_source == NATIVE_CAPTIONS_SOURCE:
            trace.append(TraceEvent(stage=ExtractionStage.TRANSCRIPT, event="native_captions_used"))
        elif not transcript and payload.audio.speech_detected is False:
            trace.append(TraceEvent(stage=ExtractionStage.TRANSCRIPT, event="no_speech_detected"))
        elif not transcript and (payload.audio.video_url or payload.audio.identity) and self._dependencies.transcription_provider:
            try:
                transcript = await self._dependencies.transcription_provider.transcribe(_transcription_request(payload))
                trace.append(TraceEvent(stage=ExtractionStage.TRANSCRIPT, event="transcribed"))
            except Exception as error:
                last_operational_failure = (FailureReason.TRANSCRIPTION_FAILED, ExtractionStage.TRANSCRIPT)
                detail = getattr(error, "trace_detail", None) or type(error).__name__
                trace.append(TraceEvent(stage=ExtractionStage.TRANSCRIPT, event="transcription_failed", detail=detail))
        if transcript and self._dependencies.audio_evidence_extractor:
            language = self._dependencies.language_detector.detect(transcript)
            source = EvidenceSource(id="transcript:0", kind=EvidenceKind.TRANSCRIPT, source_url=source_url, text=transcript, language=language)
            evidence.append(source)
            failure = self._language_failure(language, source_url, evidence, trace, source.id)
            # A transcript whose language is merely undetermined (short or mixed
            # speech) is still usable when supported caption text already
            # established the recipe's language; only a confidently unsupported
            # transcript is rejected.
            retained_partial = has_ingredients(recipe) or has_instructions(recipe)
            if failure and retained_partial and failure.reason == FailureReason.LANGUAGE_UNDETERMINED:
                trace.append(TraceEvent(
                    stage=ExtractionStage.TRANSCRIPT, event="undetermined_transcript_language_accepted", evidence_ids=[source.id],
                ))
                failure = None
            if failure:
                if retained_partial:
                    trace.append(TraceEvent(
                        stage=ExtractionStage.TRANSCRIPT, event="unsupported_secondary_ignored", evidence_ids=[source.id],
                    ))
                    return self._classify(source_url, recipe, evidence, trace)
                return failure
            try:
                audio_recipe = validate_extracted_recipe(await self._dependencies.audio_evidence_extractor.extract_audio(AudioExtractionInput(transcript=transcript, retained_recipe=recipe)), {source.id})
                has_retained_content = has_ingredients(recipe) or has_instructions(recipe)
                ignored_unanchored_partial = not has_retained_content and not (
                    has_ingredients(audio_recipe) and has_instructions(audio_recipe)
                )
                if ignored_unanchored_partial:
                    trace.append(TraceEvent(
                        stage=ExtractionStage.AUDIO_MODEL, event="unanchored_partial_audio_ignored", evidence_ids=[source.id],
                    ))
                else:
                    if has_ingredients(recipe):
                        for component in audio_recipe.components:
                            component.ingredients = []
                    if has_instructions(recipe):
                        for component in audio_recipe.components:
                            component.steps = []
                    recipe = merge_recipes(recipe, audio_recipe)
                    trace.append(TraceEvent(stage=ExtractionStage.AUDIO_MODEL, event="audio_merged", evidence_ids=[source.id]))
            except TimeoutError:
                last_operational_failure = (FailureReason.MODEL_TIMEOUT, ExtractionStage.AUDIO_MODEL)
                trace.append(TraceEvent(stage=ExtractionStage.AUDIO_MODEL, event="audio_model_timeout"))
            except Exception as error:
                last_operational_failure = (FailureReason.INVALID_MODEL_RESPONSE, ExtractionStage.AUDIO_MODEL)
                trace.append(TraceEvent(stage=ExtractionStage.AUDIO_MODEL, event="audio_model_failed", detail=type(error).__name__))
        elif has_ingredients(recipe) != has_instructions(recipe):
            # Record why the other half was not supplied by audio so a
            # re-import preview can explain an incomplete result.
            trace.append(TraceEvent(
                stage=ExtractionStage.TRANSCRIPT,
                event="audio_unavailable_for_missing_half" if not transcript else "audio_extractor_unavailable",
            ))
        if deferred_language_reason:
            # A successfully language-gated transcript supersedes the
            # unsupported/ambiguous caption. Preserve the original closed failure
            # if audio could not be acquired or could not establish a supported
            # source language.
            transcript_is_supported = any(
                item.kind == EvidenceKind.TRANSCRIPT and item.language.code in SUPPORTED_LANGUAGE_CODES
                for item in evidence
            )
            if not transcript_is_supported:
                return FailedOutcome(
                    outcome="failed", source_url=source_url, evidence=evidence, trace=trace,
                    reason=deferred_language_reason, failed_stage=ExtractionStage.LANGUAGE,
                )
        outcome = self._classify(source_url, recipe, evidence, trace)
        if outcome.outcome == "failed" and last_operational_failure:
            reason, failed_stage = last_operational_failure
            return FailedOutcome(outcome="failed", source_url=source_url, evidence=evidence, trace=trace,
                                 reason=reason, failed_stage=failed_stage)
        return outcome
