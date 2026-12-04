import io
import uuid
from datetime import timedelta
from xml.sax.saxutils import escape as xml_escape

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.routes.context import get_active_household_id
from api.routes.export.common import _DAY_HEADERS, _ROW_COUNT, _fetch_entries, _parse_month, _week_mondays
from api.users import User, current_active_user

router = APIRouter()


def _build_pdf(by_date: dict[str, list[str]], year: int, month: int) -> bytes:
    weeks = _week_mondays(year, month)

    header_style = ParagraphStyle(
        "header",
        fontName="Times-Roman",
        fontSize=12,
        textColor=colors.white,
        alignment=TA_CENTER,
        leading=14,
    )
    cell_style = ParagraphStyle(
        "cell",
        fontName="Helvetica",
        fontSize=9,
        textColor=colors.HexColor("#434343"),
        alignment=TA_CENTER,
        leading=11,
    )

    data = [[Paragraph(h, header_style) for h in _DAY_HEADERS]]
    for wi in range(_ROW_COUNT):
        row = []
        monday = weeks[wi] if wi < len(weeks) else None
        for i in range(7):
            if monday:
                ds = (monday + timedelta(days=i)).strftime("%Y-%m-%d")
                text = "<br/>".join(xml_escape(title) for title in by_date.get(ds, []))
            else:
                text = ""
            row.append(Paragraph(text, cell_style))
        data.append(row)

    page_w, _ = A4
    col_w = page_w / 7
    t = Table(
        data,
        colWidths=[col_w] * 7,
        rowHeights=[22] + [50] * _ROW_COUNT,
    )

    green = colors.HexColor("#356854")
    style_cmds = [
        ("BACKGROUND", (0, 0), (6, 0), green),
        ("BOX", (0, 0), (-1, -1), 1, green),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    for wi in range(_ROW_COUNT):
        if wi % 2 == 1:
            style_cmds.append(("BACKGROUND", (0, wi + 1), (6, wi + 1), colors.HexColor("#F6F8F9")))

    t.setStyle(TableStyle(style_cmds))

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=0,
        rightMargin=0,
        topMargin=0,
        bottomMargin=0,
    )
    doc.build([t])
    return buf.getvalue()


@router.get("/meal-plan.pdf")
async def export_meal_plan_pdf(
    month: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> Response:
    year, m = _parse_month(month)
    by_date = await _fetch_entries(year, m, user, household_id, session)
    data = _build_pdf(by_date, year, m)
    filename = f"meal-plan-{year}-{m:02d}.pdf"
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
