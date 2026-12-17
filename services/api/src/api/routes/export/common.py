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
        year, number = int(parts[0]), int(parts[1])
    except (ValueError, IndexError):
        raise HTTPException(status_code=400, detail="Invalid month format, use YYYY-MM")
    if not (1 <= number <= 12 and DateType.min.year <= year <= DateType.max.year):
        raise HTTPException(status_code=400, detail="Invalid month format, use YYYY-MM")
    return year, number


_MAX_RANGE_DAYS = 93


def _parse_range(start: str, end: str) -> tuple[DateType, DateType]:
    try:
        first = DateType.fromisoformat(start)
        last = DateType.fromisoformat(end)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format, use YYYY-MM-DD")
    if last < first or (last - first).days >= _MAX_RANGE_DAYS:
        raise HTTPException(status_code=400, detail="Invalid date range")
    return first, last


_MONDAY = 1


def _week_floor(day: DateType, week_start: int) -> DateType:
    """First day of the week containing `day`; `week_start` is 0 = Sunday … 6 = Saturday."""
    js_weekday = (day.weekday() + 1) % 7
    return day - timedelta(days=(js_weekday - week_start) % 7)


def _range_week_starts(start: DateType, end: DateType, week_start: int = _MONDAY) -> list[DateType]:
    weeks: list[DateType] = []
    d = _week_floor(start, week_start)
    while d <= end:
        weeks.append(d)
        d += timedelta(days=7)
    return weeks


def _range_week_mondays(start: DateType, end: DateType) -> list[DateType]:
    return _range_week_starts(start, end, _MONDAY)


async def _fetch_entries(
    year: int,
    month: int,
    user: User,
    household_id: uuid.UUID,
    session: AsyncSession,
) -> dict[str, list[str]]:
    last_day = cal.monthrange(year, month)[1]
    return await _fetch_range_entries(
        DateType(year, month, 1), DateType(year, month, last_day), household_id, session
    )


async def _fetch_range_entries(
    start: DateType,
    end: DateType,
    household_id: uuid.UUID,
    session: AsyncSession,
) -> dict[str, list[str]]:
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


def _week_starts(year: int, month: int, week_start: int = _MONDAY) -> list[DateType]:
    first = DateType(year, month, 1)
    last = DateType(year, month, cal.monthrange(year, month)[1])
    return _range_week_starts(first, last, week_start)


def _week_mondays(year: int, month: int) -> list[DateType]:
    return _week_starts(year, month, _MONDAY)
