import calendar as cal
import uuid
from datetime import date as DateType, timedelta

from fastapi import HTTPException
from sqlalchemy import and_
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import MealPlanEntry
from api.users import User

_DAY_HEADERS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
_ROW_COUNT = 6


def _parse_month(month: str) -> tuple[int, int]:
    try:
        parts = month.split("-")
        return int(parts[0]), int(parts[1])
    except (ValueError, IndexError):
        raise HTTPException(status_code=400, detail="Invalid month format, use YYYY-MM")


async def _fetch_entries(
    year: int,
    month: int,
    user: User,
    household_id: uuid.UUID,
    session: AsyncSession,
) -> dict[str, list[str]]:
    last_day = cal.monthrange(year, month)[1]
    start = DateType(year, month, 1)
    end = DateType(year, month, last_day)

    where = and_(
        MealPlanEntry.household_id == household_id,
        MealPlanEntry.date >= start,
        MealPlanEntry.date <= end,
    )

    from sqlalchemy import select

    result = await session.execute(
        select(MealPlanEntry)
        .where(where)
        .order_by(MealPlanEntry.date, MealPlanEntry.created_at, MealPlanEntry.id)
    )
    by_date: dict[str, list[str]] = {}
    for e in result.scalars().all():
        title = e.recipe.title if e.recipe is not None else e.text or ""
        by_date.setdefault(str(e.date), []).append(title)
    return by_date


def _week_mondays(year: int, month: int) -> list[DateType]:
    first = DateType(year, month, 1)
    last = DateType(year, month, cal.monthrange(year, month)[1])
    start = first - timedelta(days=first.weekday())
    weeks: list[DateType] = []
    d = start
    while d <= last:
        weeks.append(d)
        d += timedelta(days=7)
    return weeks
