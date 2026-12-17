from typing import Annotated
from urllib.parse import urlsplit

from pydantic import AfterValidator

MAX_URL_LENGTH = 2048
_ALLOWED_SCHEMES = {"http", "https"}


def validate_http_url(value: str) -> str:
    """Accept only absolute http(s) URLs (or an empty string, kept for existing clients) up to MAX_URL_LENGTH.

    Surrounding whitespace is stripped first; the stripped value is what gets validated and returned.
    """
    value = value.strip()
    if value == "":
        return value
    if len(value) > MAX_URL_LENGTH:
        raise ValueError(f"URL must be at most {MAX_URL_LENGTH} characters")
    try:
        parts = urlsplit(value)
        has_host = bool(parts.hostname)
    except ValueError as exc:
        raise ValueError("Invalid URL") from exc
    if parts.scheme.lower() not in _ALLOWED_SCHEMES or not has_host:
        raise ValueError("URL must be an absolute http(s) URL")
    return value


# For user-supplied URL fields on request models only; never on response models (legacy rows may hold bad values).
HttpUrlStr = Annotated[str, AfterValidator(validate_http_url)]
