"""Neutralise spreadsheet formula injection in exported cells (CSV and XLSX)."""

_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
_ESCAPE = "'"


def _needs_escape(value: str) -> bool:
    # A literal leading apostrophe before a formula prefix is escaped too so `unescape_cell` stays exact.
    return value.startswith(_FORMULA_PREFIXES) or (
        value.startswith(_ESCAPE) and _needs_escape(value[1:])
    )


def escape_cell(value: str) -> str:
    """Prefix text a spreadsheet would evaluate as a formula with an apostrophe."""
    return _ESCAPE + value if _needs_escape(value) else value


def unescape_cell(value: str) -> str:
    """Inverse of `escape_cell`, for re-importing exported files."""
    if value.startswith(_ESCAPE) and _needs_escape(value[1:]):
        return value[1:]
    return value
