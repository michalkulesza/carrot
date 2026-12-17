import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Household
from api.users import User, current_active_user
from api.services.allergen_rechecks import ensure_allergen_checks, household_audience_recipe_ids
from api.routes.households.common import HouseholdOut, PRESET_COLORS, _household_out, _require_member

router = APIRouter()


class HouseholdUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    color: str | None = Field(default=None, max_length=20)
    allergens: list[str] | None = Field(default=None, max_length=50)


@router.patch("/households/{household_id}", response_model=HouseholdOut)
async def update_household(
    household_id: uuid.UUID,
    body: HouseholdUpdate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> HouseholdOut:
    await _require_member(session, household_id, user.id)
    household = await session.get(Household, household_id)
    if not household:
        raise HTTPException(status_code=404, detail="Household not found")

    if body.name is not None:
        stripped = body.name.strip()
        if stripped:
            household.name = stripped
    if body.color is not None and body.color in PRESET_COLORS:
        household.color = body.color
    started_avoiding = False
    if body.allergens is not None:
        started_avoiding = not household.allergens and bool(body.allergens)
        household.allergens = body.allergens

    checks_queued = 0
    if started_avoiding:
        await session.flush()
        checks_queued = await ensure_allergen_checks(session, await household_audience_recipe_ids(session, household_id))

    await session.commit()
    await session.refresh(household)
    out = await _household_out(session, household)
    out.checks_queued = checks_queued
    return out
