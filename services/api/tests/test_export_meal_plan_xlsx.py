import io
from datetime import date

import pytest
from fastapi import HTTPException
from openpyxl import load_workbook

from api.routes.export.common import _parse_range, _range_week_mondays
from api.routes.export.meal_plan_xlsx import _build_xlsx


def test_range_week_mondays_covers_two_weeks_across_months() -> None:
    first, last = date(2026, 12, 28), date(2027, 1, 10)

    assert _range_week_mondays(first, last) == [date(2026, 12, 28), date(2027, 1, 4)]


def test_range_week_mondays_starts_on_the_monday_of_the_first_day() -> None:
    assert _range_week_mondays(date(2026, 12, 17), date(2026, 12, 30)) == [
        date(2026, 12, 14),
        date(2026, 12, 21),
        date(2026, 12, 28),
    ]


@pytest.mark.parametrize(
    ("start", "end"),
    [("nope", "2026-12-20"), ("2026-12-20", "2026-12-10"), ("2026-01-01", "2026-12-31")],
)
def test_parse_range_rejects_bad_ranges(start: str, end: str) -> None:
    with pytest.raises(HTTPException) as exc_info:
        _parse_range(start, end)

    assert exc_info.value.status_code == 400


def test_range_workbook_has_one_row_per_week_with_entries_from_both_months() -> None:
    weeks = _range_week_mondays(date(2026, 12, 28), date(2027, 1, 10))
    data = _build_xlsx({"2026-12-31": ["Soup"], "2027-01-05": ["Pasta"]}, weeks, len(weeks))

    ws = load_workbook(io.BytesIO(data)).active

    assert ws.max_row == 1 + len(weeks)
    assert ws.cell(row=2, column=4).value == "Soup"
    assert ws.cell(row=3, column=2).value == "Pasta"


def test_week_starts_on_sunday_when_requested() -> None:
    from api.routes.export.common import _range_week_starts

    assert _range_week_starts(date(2026, 12, 17), date(2026, 12, 20), 0) == [date(2026, 12, 13), date(2026, 12, 20)]


def test_week_starts_on_saturday() -> None:
    from api.routes.export.common import _range_week_starts

    assert _range_week_starts(date(2026, 12, 17), date(2026, 12, 18), 6) == [date(2026, 12, 12)]


def test_workbook_headers_are_localized_and_rotated_to_week_start() -> None:
    from api.routes.export.common import _range_week_starts

    weeks = _range_week_starts(date(2026, 12, 13), date(2026, 12, 19), 0)
    data = _build_xlsx({"2026-12-13": ["Zupa"]}, weeks, len(weeks), lang="pl", week_start=0)

    ws = load_workbook(io.BytesIO(data)).active

    assert [c.value for c in ws[1]][:3] == ["Niedziela", "Poniedziałek", "Wtorek"]
    assert ws.cell(row=2, column=1).value == "Zupa"
    assert ws.title == "Plan posiłków"


def test_unsupported_lang_falls_back_to_english_and_region_codes_resolve() -> None:
    from api.routes.export.day_names import day_headers

    assert day_headers("xx", 1)[0] == "Monday"
    assert day_headers("pt-BR", 1)[0] == "Segunda-feira"
