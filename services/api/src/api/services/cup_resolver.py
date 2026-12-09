"""Resolve cup-to-gram/ml conversions for ingredient names, caching new links in ingredient_conversions."""

from __future__ import annotations

import asyncio
import logging
import re
import time
from collections import OrderedDict
from dataclasses import dataclass
from datetime import timedelta
from decimal import Decimal
from fractions import Fraction
from typing import Literal

from google.genai import types
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.database import async_session_maker
from api.services import gemini
from api.services.ingredient_conversions import CupConversion, lookup_keys, normalize_ingredient_name
from api.services.monitoring import report_ingredient_conversion

log = logging.getLogger(__name__)

_RESOLVE_TIMEOUT_SECONDS = 10
_MAX_CONCURRENT_RESOLUTIONS = 3
_CACHE_MAX_NAMES = 4000
_CACHE_HIT_TTL_SECONDS = 60 * 60
_CACHE_MISS_TTL_SECONDS = 60
_now = time.monotonic
_MAX_CANDIDATES = 15
_MAX_RELATED_ROWS = 15
_MIN_GRAMS_PER_CUP = 10.0
_MAX_GRAMS_PER_CUP = 400.0
_MIN_WORD_LENGTH = 3
_TRANSIENT_RETRY = timedelta(hours=1)
_REJECTED_RETRY = timedelta(days=7)

_CUP_MEASURE = re.compile(r"\bcups?\b", re.IGNORECASE)
_LEADING_NUMBER = re.compile(r"^\s*(\d+\s+\d+/\d+|\d+/\d+|\d*\.\d+|\d+)")

_SYSTEM_INSTRUCTION = """\
You link a recipe ingredient to a weight-per-cup entry so a cup measure can be shown in metric.
Answer with exactly one choice:
- "alias": the ingredient is the same thing as one of the listed existing rows (translations, synonyms, \
e.g. "mąka pszenna" is plain flour). Set alias_of_id to that row's id.
- "fdc": one of the listed USDA foods fits. Set fdc_id and portion_id from the same candidate, \
choosing the portion that matches the full source line ("chopped", "grated", "packed", "sifted" ...). \
Set unit.
- "estimate": only when nothing listed fits. Set unit and your best grams_per_cup (grams in one US cup).
Never invent ids; use only the listed ones.
Unit rule: pick how a metric home cook would measure it. Liquids such as milk, water, oil, stock, \
juice, wine and cream are "ml". Yoghurt, honey, syrup, butter and all solids and powders are "g"."""

class _CupAnswer(BaseModel):
    choice: Literal["alias", "fdc", "estimate"]
    alias_of_id: int | None = None
    fdc_id: int | None = None
    portion_id: int | None = None
    unit: str | None = None
    grams_per_cup: float | None = None


@dataclass(frozen=True)
class _Portion:
    id: int
    measure: str
    gram_weight: float
    grams_per_cup: float


@dataclass(frozen=True)
class _Candidate:
    fdc_id: int
    description: str
    portions: dict[int, _Portion]


@dataclass(frozen=True)
class _Related:
    id: int
    normalized_name: str
    unit: str
    grams_per_cup: float | None
    fdc_id: int | None
    fdc_portion_id: int | None


@dataclass(frozen=True)
class _Choice:
    source: str
    unit: str
    grams_per_cup: float | None
    fdc_id: int | None
    fdc_portion_id: int | None
    fdc_description: str | None
    portion_measure: str | None


@dataclass(frozen=True)
class _Outcome:
    conversion: CupConversion | None
    created: bool
    choice: _Choice | None = None
    reason: str | None = None


def _to_conversion(unit: str, grams_per_cup: float | None) -> CupConversion:
    grams = Decimal(str(grams_per_cup)) if grams_per_cup is not None else None
    return CupConversion(unit=unit, grams_per_cup=grams)  # type: ignore[arg-type]


def cups_in_portion(measure: str, amount: float | None) -> float | None:
    """Cups covered by one FDC portion, or None when the portion is not a cup measure."""
    if not _CUP_MEASURE.search(measure):
        return None
    leading = _LEADING_NUMBER.match(measure)
    if leading:
        try:
            cups = float(sum(Fraction(part) for part in leading.group(1).split()))
        except (ValueError, ZeroDivisionError):
            return None
    elif amount is not None and amount > 0:
        cups = float(amount)
    else:
        cups = 1.0
    return cups if cups > 0 else None


async def _select_conversions(session: AsyncSession, names: list[str]) -> dict[str, CupConversion]:
    result = await session.execute(
        text("SELECT normalized_name, unit, grams_per_cup FROM ingredient_conversions WHERE normalized_name = ANY(:names)"),
        {"names": names},
    )
    return {row.normalized_name: _to_conversion(row.unit, row.grams_per_cup) for row in result}


class _ConversionCache:
    """Bounded in-process LRU of cup-table lookups by name. Prod is a single process, so no invalidation fan-out is
    needed: a hit lives long, a miss only briefly so an entry resolved by AI shows up quickly."""

    def __init__(self) -> None:
        self._entries: OrderedDict[str, tuple[float, CupConversion | None]] = OrderedDict()

    def get(self, name: str) -> tuple[bool, CupConversion | None]:
        entry = self._entries.get(name)
        if entry is None:
            return False, None
        if entry[0] <= _now():
            del self._entries[name]
            return False, None
        self._entries.move_to_end(name)
        return True, entry[1]

    def put(self, name: str, conversion: CupConversion | None) -> None:
        ttl = _CACHE_HIT_TTL_SECONDS if conversion is not None else _CACHE_MISS_TTL_SECONDS
        self._entries[name] = (_now() + ttl, conversion)
        self._entries.move_to_end(name)
        while len(self._entries) > _CACHE_MAX_NAMES:
            self._entries.popitem(last=False)

    def clear(self) -> None:
        self._entries.clear()


_conversion_cache = _ConversionCache()
_resolution_slots = asyncio.Semaphore(_MAX_CONCURRENT_RESOLUTIONS)
_inflight: dict[str, asyncio.Task[CupConversion | None]] = {}


def reset_cup_state() -> None:
    """Forget the cache, in-flight resolutions and AI slots (tests; also lets a new event loop start clean)."""
    global _resolution_slots
    _conversion_cache.clear()
    _inflight.clear()
    _resolution_slots = asyncio.Semaphore(_MAX_CONCURRENT_RESOLUTIONS)


async def load_cup_conversions(names: list[str]) -> dict[str, CupConversion]:
    """Conversions keyed by the given names; a name misses only when none of its lookup keys is in the table.
    Answered from the in-process cache where possible; the rest costs one batched query."""
    unique = sorted({name for name in names if name})
    if not unique:
        return {}

    found: dict[str, CupConversion] = {}
    uncached: list[str] = []
    for name in unique:
        known, conversion = _conversion_cache.get(name)
        if not known:
            uncached.append(name)
        elif conversion is not None:
            found[name] = conversion
    if not uncached:
        return found

    keys_by_name = {name: lookup_keys(name) for name in uncached}
    async with async_session_maker() as session:
        rows = await _select_conversions(session, sorted({key for keys in keys_by_name.values() for key in keys}))

    for name, keys in keys_by_name.items():
        match = next((rows[key] for key in keys if key in rows), None)
        _conversion_cache.put(name, match)
        if match is not None:
            found[name] = match
    return found


async def _fetch_candidates(session: AsyncSession, name: str) -> dict[int, _Candidate]:
    patterns = [f"%{word}%" for word in re.findall(r"\w+", name) if len(word) >= _MIN_WORD_LENGTH]
    found = await session.execute(
        text(
            """
            SELECT f.fdc_id FROM fdc_foods f
            WHERE EXISTS (SELECT 1 FROM fdc_portions p WHERE p.fdc_id = f.fdc_id AND p.measure ILIKE '%cup%')
              AND (f.description % :q OR f.description ILIKE ANY(:patterns))
            ORDER BY word_similarity(:q, f.description) DESC, similarity(f.description, :q) DESC, f.fdc_id
            LIMIT :limit
            """
        ),
        {"q": name, "patterns": patterns, "limit": _MAX_CANDIDATES},
    )
    ids = [row.fdc_id for row in found]
    if not ids:
        return {}
    rows = await session.execute(
        text(
            """
            SELECT f.fdc_id, f.description, p.id AS portion_id, p.measure, p.gram_weight, p.amount
            FROM fdc_foods f JOIN fdc_portions p ON p.fdc_id = f.fdc_id
            WHERE f.fdc_id = ANY(:ids) AND p.measure ILIKE '%cup%'
            ORDER BY p.id
            """
        ),
        {"ids": ids},
    )
    portions: dict[int, dict[int, _Portion]] = {}
    descriptions: dict[int, str] = {}
    for row in rows:
        cups = cups_in_portion(row.measure, row.amount)
        if cups is None or row.gram_weight <= 0:
            continue
        descriptions[row.fdc_id] = row.description
        portions.setdefault(row.fdc_id, {})[row.portion_id] = _Portion(
            id=row.portion_id,
            measure=row.measure,
            gram_weight=row.gram_weight,
            grams_per_cup=row.gram_weight / cups,
        )
    return {
        fdc_id: _Candidate(fdc_id, descriptions[fdc_id], portions[fdc_id])
        for fdc_id in ids
        if fdc_id in portions
    }


async def _fetch_related(session: AsyncSession, name: str) -> dict[int, _Related]:
    rows = await session.execute(
        text(
            """
            SELECT id, normalized_name, unit, grams_per_cup, fdc_id, fdc_portion_id
            FROM ingredient_conversions
            WHERE normalized_name % :q OR word_similarity(:q, normalized_name) > 0.4
            ORDER BY similarity(normalized_name, :q) DESC, id
            LIMIT :limit
            """
        ),
        {"q": name, "limit": _MAX_RELATED_ROWS},
    )
    return {row.id: _Related(*row) for row in rows}


def _build_prompt(line: str, name: str, candidates: dict[int, _Candidate], related: dict[int, _Related]) -> str:
    candidate_lines = [
        f"- fdc_id={candidate.fdc_id}: {candidate.description}\n"
        + "\n".join(
            f"    portion_id={portion.id}: {portion.measure} = {portion.gram_weight:g} g "
            f"(about {portion.grams_per_cup:.0f} g per cup)"
            for portion in candidate.portions.values()
        )
        for candidate in candidates.values()
    ]
    related_lines = [
        f"- id={row.id}: {row.normalized_name} ({row.unit}"
        + (f", {row.grams_per_cup:g} g per cup" if row.grams_per_cup is not None else "")
        + ")"
        for row in related.values()
    ]
    return (
        f"Source line: {line}\nIngredient name: {name}\n\n"
        f"USDA candidates:\n{chr(10).join(candidate_lines) or '(none)'}\n\n"
        f"Existing rows:\n{chr(10).join(related_lines) or '(none)'}"
    )


async def _ask_gemini(prompt: str) -> _CupAnswer:
    client = gemini._build_client()
    async with client.aio as aio:
        response = await aio.models.generate_content(
            model=settings.gemini_extraction_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=_SYSTEM_INSTRUCTION,
                temperature=0,
                response_mime_type="application/json",
                response_schema=_CupAnswer,
            ),
        )
    return _CupAnswer.model_validate_json(response.text)


def _validate_unit_and_grams(unit: str | None, grams_per_cup: float | None) -> str | None:
    if unit not in ("ml", "g"):
        return "invalid_unit"
    if unit == "g" and (grams_per_cup is None or not _MIN_GRAMS_PER_CUP <= grams_per_cup <= _MAX_GRAMS_PER_CUP):
        return "grams_out_of_range"
    return None


def _validate_answer(
    answer: _CupAnswer, candidates: dict[int, _Candidate], related: dict[int, _Related]
) -> _Choice | str:
    """A validated choice, or the rejection reason."""
    if answer.choice == "alias":
        row = related.get(answer.alias_of_id) if answer.alias_of_id is not None else None
        if row is None:
            return "alias_not_offered"
        rejection = _validate_unit_and_grams(row.unit, row.grams_per_cup)
        if rejection:
            return rejection
        return _Choice("alias", row.unit, row.grams_per_cup, row.fdc_id, row.fdc_portion_id, f"alias of {row.normalized_name}", None)

    if answer.choice == "fdc":
        candidate = candidates.get(answer.fdc_id) if answer.fdc_id is not None else None
        portion = candidate.portions.get(answer.portion_id) if candidate and answer.portion_id is not None else None
        if candidate is None or portion is None:
            return "fdc_not_offered"
        grams = portion.grams_per_cup if answer.unit == "g" else None
        rejection = _validate_unit_and_grams(answer.unit, grams)
        if rejection:
            return rejection
        return _Choice("fdc", answer.unit, grams, candidate.fdc_id, portion.id, candidate.description, portion.measure)  # type: ignore[arg-type]

    rejection = _validate_unit_and_grams(answer.unit, answer.grams_per_cup)
    if rejection:
        return rejection
    grams = answer.grams_per_cup if answer.unit == "g" else None
    return _Choice("llm_estimate", answer.unit, grams, None, None, None, None)  # type: ignore[arg-type]


async def _insert_or_read(session: AsyncSession, name: str, choice: _Choice) -> tuple[CupConversion, bool]:
    inserted = await session.execute(
        text(
            """
            INSERT INTO ingredient_conversions
                (normalized_name, unit, grams_per_cup, fdc_id, fdc_portion_id, source, verified, created_at)
            VALUES (:name, :unit, :grams, :fdc_id, :portion_id, :source, false, (now() AT TIME ZONE 'utc'))
            ON CONFLICT (normalized_name) DO NOTHING
            RETURNING unit, grams_per_cup
            """
        ),
        {
            "name": name, "unit": choice.unit, "grams": choice.grams_per_cup,
            "fdc_id": choice.fdc_id, "portion_id": choice.fdc_portion_id, "source": choice.source,
        },
    )
    row = inserted.first()
    if row is not None:
        return _to_conversion(row.unit, row.grams_per_cup), True
    existing = (await _select_conversions(session, [name])).get(name)
    if existing is None:
        raise RuntimeError("ingredient conversion vanished after insert conflict")
    return existing, False


async def _cached_failures(session: AsyncSession, names: list[str]) -> set[str]:
    result = await session.execute(
        text(
            "SELECT normalized_name FROM ingredient_conversion_failures "
            "WHERE normalized_name = ANY(:names) AND retry_after > (now() AT TIME ZONE 'utc')"
        ),
        {"names": names},
    )
    return {row.normalized_name for row in result}


async def _record_failure(name: str, reason: str) -> bool:
    """Caches the failure until its retry time; True only when no live entry existed, so it's reported once per window."""
    retry = _TRANSIENT_RETRY if reason == "timeout" or reason.startswith("error:") else _REJECTED_RETRY
    async with async_session_maker() as session:
        result = await session.execute(
            text(
                """
                INSERT INTO ingredient_conversion_failures (normalized_name, reason, retry_after, updated_at)
                VALUES (:name, :reason, (now() AT TIME ZONE 'utc') + :retry, now() AT TIME ZONE 'utc')
                ON CONFLICT (normalized_name) DO UPDATE
                SET reason = EXCLUDED.reason, retry_after = EXCLUDED.retry_after, updated_at = EXCLUDED.updated_at
                WHERE ingredient_conversion_failures.retry_after <= (now() AT TIME ZONE 'utc')
                RETURNING normalized_name
                """
            ),
            {"name": name, "reason": reason, "retry": retry},
        )
        recorded = result.first() is not None
        await session.commit()
    return recorded


async def _resolve_locked(name: str, line: str) -> _Outcome:
    async with async_session_maker() as session:
        await session.execute(text("SELECT pg_advisory_xact_lock(hashtext(:name))"), {"name": name})

        existing = (await _select_conversions(session, [name])).get(name)
        if existing is not None:
            return _Outcome(existing, created=False)
        if await _cached_failures(session, [name]):
            return _Outcome(None, created=False, reason="cached")

        candidates = await _fetch_candidates(session, name)
        related = await _fetch_related(session, name)
        answer = await _ask_gemini(_build_prompt(line, name, candidates, related))

        choice = _validate_answer(answer, candidates, related)
        if isinstance(choice, str):
            return _Outcome(None, created=False, reason=choice)

        conversion, created = await _insert_or_read(session, name, choice)
        await session.commit()
        return _Outcome(conversion, created=created, choice=choice)


async def _report_unresolved(name: str, line: str, reason: str) -> None:
    if reason == "cached":
        return
    try:
        if not await _record_failure(name, reason):
            return
    except Exception as exc:
        log.warning("could not cache cup conversion failure for %r: %s", name, type(exc).__name__)
    report_ingredient_conversion(
        "unresolved", line=line, normalized_name=name, fdc_description=None,
        portion_measure=None, unit=None, grams_per_cup=None, reason=reason,
    )


async def _resolve_one(name: str, line: str) -> CupConversion | None:
    try:
        async with asyncio.timeout(_RESOLVE_TIMEOUT_SECONDS):
            outcome = await _resolve_locked(name, line)
    except TimeoutError:
        await _report_unresolved(name, line, "timeout")
        return None
    except Exception as exc:
        log.warning("cup conversion resolution failed for %r: %s", name, type(exc).__name__)
        await _report_unresolved(name, line, f"error:{type(exc).__name__}")
        return None

    if outcome.conversion is None:
        await _report_unresolved(name, line, outcome.reason or "unresolved")
        return None

    choice = outcome.choice
    if outcome.created and choice is not None:
        report_ingredient_conversion(
            choice.source, line=line, normalized_name=name,
            fdc_description=choice.fdc_description, portion_measure=choice.portion_measure,
            unit=choice.unit, grams_per_cup=choice.grams_per_cup,
        )
    _conversion_cache.put(name, outcome.conversion)
    return outcome.conversion


async def _resolve_gated(name: str, line: str) -> CupConversion | None:
    async with _resolution_slots:
        return await _resolve_one(name, line)


async def resolve_with_ai(name: str, line: str) -> CupConversion | None:
    """One AI resolution per name at a time across every caller (single-flight), within the global concurrency bound."""
    task = _inflight.get(name)
    if task is None:
        task = asyncio.create_task(_resolve_gated(name, line))
        _inflight[name] = task
        task.add_done_callback(lambda done: _inflight.pop(name, None) if _inflight.get(name) is done else None)
    return await asyncio.shield(task)


async def resolve_cup_conversions(lines: list[str], *, allow_llm: bool) -> dict[str, CupConversion]:
    """Conversions by normalised name for cup lines; misses are resolved only when allow_llm. Never raises."""
    try:
        line_by_name: dict[str, str] = {}
        for line in lines:
            name = normalize_ingredient_name(line)
            if name is not None:
                line_by_name.setdefault(name, line)
        if not line_by_name:
            return {}

        found = await load_cup_conversions(list(line_by_name))
        misses = [name for name in line_by_name if name not in found]
        if not allow_llm or not misses:
            return found

        async with async_session_maker() as session:
            cached = await _cached_failures(session, misses)
        misses = [name for name in misses if name not in cached]
        if not misses:
            return found

        async def resolve_named(name: str) -> tuple[str, CupConversion | None]:
            return name, await resolve_with_ai(name, line_by_name[name])

        for name, conversion in await asyncio.gather(*(resolve_named(name) for name in misses)):
            if conversion is not None:
                found[name] = conversion
        return found
    except Exception:
        log.exception("cup conversion resolution failed")
        return {}
