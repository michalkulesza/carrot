import re
from datetime import date as DateType

from fastapi import HTTPException

_ISO_DATE_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}")


def parse_client_today(value: str, server_today: DateType) -> DateType:
    """Parse the client's local "today" (YYYY-MM-DD), allowing +-1 day of drift from the server date."""
    if _ISO_DATE_PATTERN.fullmatch(value) is None:
        raise HTTPException(status_code=400, detail="Invalid date format, use YYYY-MM-DD")
    try:
        parsed = DateType.fromisoformat(value)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format, use YYYY-MM-DD")

    if abs((parsed - server_today).days) > 1:
        raise HTTPException(status_code=400, detail="today is too far from the server date")

    return parsed
