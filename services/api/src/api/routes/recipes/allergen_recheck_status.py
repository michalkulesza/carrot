import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.routes.context import get_active_household_id
from api.services.allergen_rechecks import household_recheck_status

router = APIRouter()


@router.get("/allergen-recheck-status")
async def allergen_recheck_status(
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict[str, int | bool]:
    return await household_recheck_status(session, household_id)
