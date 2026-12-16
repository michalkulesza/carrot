from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import StatedEquivalent
from api.rate_limit import Limit, enforce_rate_limit
from api.services import ai_consent
from api.services import variant_rebuild
from api.services.ingredient_conversions import cup_ml_for_source
from api.services.stated_equivalents import extract_stated_equivalent, valid_equivalent
from api.showcase_limits import AI_BUCKET, enforce_for_user
from api.users import User, current_active_user

router = APIRouter()


class UnitPreviewRequest(BaseModel):
    line: str = Field(max_length=500)
    source_url: str | None = Field(default=None, max_length=2048)
    resolve: bool = False
    stated_equivalent: StatedEquivalent | None = None


class UnitPreviewVariant(BaseModel):
    line: str
    conversion: dict | None = None


class UnitPreviewResponse(BaseModel):
    status: Literal["converted", "unchanged", "pending", "failed"]
    metric: UnitPreviewVariant | None = None
    imperial: UnitPreviewVariant | None = None
    # The source's own conversion of the line as written, for the original-units "≈" chip.
    original: UnitPreviewVariant | None = None


_UNIT_PREVIEW_LIMIT = Limit(120, 60)
_UNIT_PREVIEW_RESOLVE_LIMIT = Limit(20, 10 * 60)


def _within_rate_limit(key: str, limit: Limit) -> bool:
    try:
        enforce_rate_limit((key, (limit,)))
    except HTTPException:
        return False
    return True


def _within_showcase_quota(request: Request, user: User) -> bool:
    try:
        enforce_for_user(AI_BUCKET, request, user)
    except HTTPException:
        return False
    return True


@router.post("/unit-preview", response_model=UnitPreviewResponse)
async def unit_preview(
    body: UnitPreviewRequest, request: Request, user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> UnitPreviewResponse:
    """How one ingredient line converts in each unit system, using the same converter as a recipe save.

    Over a rate limit this answers `pending` rather than an error, so the editor just keeps its "Converting" state."""
    if not _within_rate_limit(f"unit-preview:user:{user.id}", _UNIT_PREVIEW_LIMIT):
        return UnitPreviewResponse(status="pending")
    ai_declined = body.resolve and not await ai_consent.user_allows_ai(session, user.id, request)
    resolve = (
        body.resolve
        and not ai_declined
        and _within_showcase_quota(request, user)
        and _within_rate_limit(f"unit-preview-resolve:user:{user.id}", _UNIT_PREVIEW_RESOLVE_LIMIT)
    )

    cup_ml = cup_ml_for_source(body.source_url)
    # A bracket typed into the line is the source's own amount, like on save; otherwise the sent equivalent applies.
    line, from_text = extract_stated_equivalent(body.line.strip(), cup_ml)
    equivalent = from_text or valid_equivalent(body.stated_equivalent)
    converted = variant_rebuild.convert_line(line, {}, cup_ml, equivalent)
    if converted.original_conversion is None:
        conversions = {}
        if line and variant_rebuild.is_cup_line(line):
            conversions = await variant_rebuild.resolve_cup_conversions([line], allow_llm=resolve)
        converted = variant_rebuild.convert_line(line, conversions, cup_ml, equivalent)

    metric = UnitPreviewVariant(line=converted.metric_line, conversion=converted.metric_conversion)         if converted.metric_conversion is not None or converted.metric_line != line else None
    imperial = UnitPreviewVariant(line=converted.imperial_line, conversion=converted.imperial_conversion)         if converted.imperial_conversion is not None or converted.imperial_line != line else None
    original = UnitPreviewVariant(line=line, conversion=converted.original_conversion)         if converted.original_conversion is not None else None
    if metric is not None or imperial is not None:
        return UnitPreviewResponse(status="converted", metric=metric, imperial=imperial, original=original)
    if converted.cup_miss is not None:
        return UnitPreviewResponse(status="failed" if resolve or ai_declined else "pending")
    return UnitPreviewResponse(status="unchanged")
