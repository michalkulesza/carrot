import csv
import io

import pytest

from api.routes.export.meal_plan_xlsx import _build_xlsx
from api.spreadsheet_safety import escape_cell, unescape_cell


@pytest.mark.parametrize("value", ["=1+1", "+1", "-2", "@SUM(A1)", "\tx", "\rx"])
def test_formula_prefixes_are_escaped(value: str) -> None:
    assert escape_cell(value) == "'" + value


@pytest.mark.parametrize("value", ["", "Soup", "a=b", "'quoted", "[]"])
def test_plain_text_is_untouched(value: str) -> None:
    assert escape_cell(value) == value


@pytest.mark.parametrize("value", ["=1+1", "-2", "Soup", "'quoted", "", "'=x"])
def test_unescape_round_trips(value: str) -> None:
    assert unescape_cell(escape_cell(value)) == value


def test_csv_round_trip_through_reader() -> None:
    buf = io.StringIO()
    csv.writer(buf).writerow([escape_cell('=HYPERLINK("http://x")')])
    cell = next(csv.reader(io.StringIO(buf.getvalue())))[0]
    assert cell.startswith("'=")
    assert unescape_cell(cell) == '=HYPERLINK("http://x")'


def test_xlsx_meal_names_are_escaped() -> None:
    from datetime import date
    from io import BytesIO

    from openpyxl import load_workbook

    monday = date(2026, 1, 5)
    data = _build_xlsx({"2026-01-05": ["=cmd()"]}, [monday], 1)
    ws = load_workbook(BytesIO(data)).active
    assert ws.cell(row=2, column=1).value == "'=cmd()"
