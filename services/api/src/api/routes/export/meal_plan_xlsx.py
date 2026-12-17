import io
import uuid
from datetime import date as DateType, timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.routes.context import get_active_household_id
from api.routes.export.common import (
    _DAY_HEADERS,
    _ROW_COUNT,
    _fetch_entries,
    _fetch_range_entries,
    _parse_month,
    _parse_range,
    _range_week_mondays,
    _week_mondays,
)
from api.spreadsheet_safety import escape_cell
from api.users import User, current_active_user

router = APIRouter()

_GREEN = "356854"


def _build_xlsx(by_date: dict[str, list[str]], weeks: list[DateType], row_count: int = _ROW_COUNT) -> bytes:
    total_rows = 1 + row_count
    edge = Side(style="thin", color=_GREEN)
    no_edge = Side(style=None)

    def _border(row_idx: int, col_idx: int) -> Border:
        return Border(
            top=edge if row_idx == 1 else no_edge,
            bottom=edge if row_idx == total_rows else no_edge,
            left=edge if col_idx == 1 else no_edge,
            right=edge if col_idx == 7 else no_edge,
        )

    wb = Workbook()
    ws = wb.active
    ws.title = "Week Meal Planner"

    for col in range(1, 8):
        ws.column_dimensions[get_column_letter(col)].width = 24.24

    ws.append(_DAY_HEADERS)
    ws.row_dimensions[1].height = 31.22
    for col in range(1, 8):
        cell = ws.cell(row=1, column=col)
        cell.fill = PatternFill("solid", fgColor=_GREEN)
        cell.font = Font(name="Times New Roman", size=16, color="FFFFFF")
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = _border(1, col)

    for wi in range(row_count):
        row_data: list[str | None] = []
        monday = weeks[wi] if wi < len(weeks) else None
        for i in range(7):
            if monday:
                ds = (monday + timedelta(days=i)).strftime("%Y-%m-%d")
                row_data.append(escape_cell("\n".join(by_date[ds])) if ds in by_date else None)
            else:
                row_data.append(None)
        ws.append(row_data)
        row_idx = wi + 2
        ws.row_dimensions[row_idx].height = 71.38
        bg = "FFFFFF" if wi % 2 == 0 else "F6F8F9"
        for col in range(1, 8):
            cell = ws.cell(row=row_idx, column=col)
            cell.fill = PatternFill("solid", fgColor=bg)
            cell.font = Font(name="Roboto", size=14, color="434343")
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            cell.border = _border(row_idx, col)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


@router.get("/meal-plan.xlsx")
async def export_meal_plan_xlsx(
    month: str | None = None,
    start: str | None = None,
    end: str | None = None,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> Response:
    """Export one month (`month=YYYY-MM`) or a date range (`start`/`end` as YYYY-MM-DD, inclusive)."""
    if start is not None and end is not None:
        first, last = _parse_range(start, end)
        by_date = await _fetch_range_entries(first, last, household_id, session)
        weeks = _range_week_mondays(first, last)
        data = _build_xlsx(by_date, weeks, len(weeks))
        filename = f"meal-plan-{first.isoformat()}-{last.isoformat()}.xlsx"
    elif month is not None:
        year, m = _parse_month(month)
        by_date = await _fetch_entries(year, m, user, household_id, session)
        data = _build_xlsx(by_date, _week_mondays(year, m))
        filename = f"meal-plan-{year}-{m:02d}.xlsx"
    else:
        raise HTTPException(status_code=400, detail="Provide month or start and end")
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
