"""Last-step redaction for everything Sentry receives.

The field-name denylist in monitoring.py cannot see values that libraries copy into free text, so the
hooks here clean error messages, log lines and breadcrumbs just before they are sent.
"""

import logging
import re
from collections.abc import Iterator
from typing import Any

import asyncpg

log = logging.getLogger(__name__)

REMOVED = "[removed]"
# Keeps the regexes fast on huge messages; the useful part of an error is at its start.
_MAX_TEXT_LENGTH = 10_000

# "\n" is a real line break in str(exc) and a backslash-n in repr(exc), which log arguments use.
_LINE_BREAK = r"(?:\n|\\n)"
_DETAIL_END = rf"(?={_LINE_BREAK}(?:HINT:|\[SQL|\(Background)|\Z)"

_REDACTIONS = (
    # Postgres puts the conflicting column values in DETAIL: "Key (email)=(x@y.com) already exists."
    (re.compile(rf"DETAIL:.*?{_DETAIL_END}", re.DOTALL), f"DETAIL: {REMOVED}"),
    (re.compile(rf"(?:Key \(.*?\)=\(|Failing row contains \().*?{_DETAIL_END}", re.DOTALL), REMOVED),
    # Pydantic: "[type=..., input_value='x@y', input_type=str]". Greedy first, so a value that itself
    # contains ", input_type=" is still removed whole; the second form covers multi-line values.
    (re.compile(r"input_value=(?!\[removed\]).*, input_type="), f"input_value={REMOVED}, input_type="),
    (re.compile(r"input_value=(?!\[removed\]).*?(?=, input_type=|\Z)", re.DOTALL), f"input_value={REMOVED}"),
    # FastAPI's validation errors print one error dict per line, with the value under 'input'.
    (re.compile(r"'input': .*"), f"'input': {REMOVED}}}"),
)

_REDACTED_EVENT_KEYS = ("exception", "logentry", "message", "breadcrumbs", "extra")
_REDUCED_EVENT_KEYS = (
    "event_id", "timestamp", "level", "platform", "environment", "release", "server_name", "transaction", "logger",
)


def redact_text(text: str) -> str:
    if len(text) > _MAX_TEXT_LENGTH:
        text = f"{text[:_MAX_TEXT_LENGTH]}… [truncated]"
    for pattern, replacement in _REDACTIONS:
        text = pattern.sub(lambda _match, value=replacement: value, text)
    return text


def _redact(value: Any, postgres_messages: dict[str, str]) -> Any:
    if isinstance(value, str):
        for detail, message in postgres_messages.items():
            # The SDK reports only `detail` for asyncpg errors, so put the useful message back.
            value = message if value == detail else value.replace(detail, REMOVED)
        return redact_text(value)
    if isinstance(value, dict):
        # Stack frames hold our source code, not runtime values.
        return {key: item if key == "stacktrace" else _redact(item, postgres_messages) for key, item in value.items()}
    if isinstance(value, list | tuple):
        return [_redact(item, postgres_messages) for item in value]
    return value


def _exception_chain(error: BaseException | None) -> Iterator[BaseException]:
    pending, seen = [error], set()
    while pending:
        current = pending.pop()
        if current is None or id(current) in seen:
            continue
        seen.add(id(current))
        yield current
        pending += [current.__cause__, current.__context__]
        if isinstance(current, BaseExceptionGroup):
            pending += current.exceptions


def _hinted_error(hint: dict) -> BaseException | None:
    exc_info = hint.get("exc_info")
    return exc_info[1] if isinstance(exc_info, tuple) and len(exc_info) == 3 else None


def _postgres_messages(hint: dict) -> dict[str, str]:
    """Each Postgres DETAIL text in the exception chain, mapped to the error's own message."""
    return {
        error.detail: str(error.args[0]) if error.args else REMOVED
        for error in _exception_chain(_hinted_error(hint))
        if isinstance(error, asyncpg.PostgresError) and error.detail
    }


def _reduced_event(event: dict, hint: dict) -> dict:
    """What can be sent without trusting the event's shape: where and what failed, with no messages."""
    reduced = {key: event[key] for key in _REDUCED_EVENT_KEYS if isinstance(event.get(key), str)}
    tags, user, error = event.get("tags"), event.get("user"), _hinted_error(hint)
    if isinstance(tags, dict):
        reduced["tags"] = {key: value for key, value in tags.items() if isinstance(value, str)}
    if isinstance(user, dict) and isinstance(user.get("id"), str):
        reduced["user"] = {"id": user["id"]}
    if error is not None:
        reduced["exception"] = {
            "values": [{"type": type(error).__name__, "module": type(error).__module__, "value": REMOVED}],
        }
    reduced["logentry"] = {"message": "Event details removed: Sentry redaction failed"}
    return reduced


def before_send(event: dict, hint: dict) -> dict:
    try:
        postgres_messages = _postgres_messages(hint)
        for key in _REDACTED_EVENT_KEYS:
            if key in event:
                event[key] = _redact(event[key], postgres_messages)
        request = event.get("request")
        # The SDK's scrubber skips lists and strings. An empty string is its own "body removed" marker.
        if request is not None and not isinstance(request.get("data", ""), dict) and request.get("data") != "":
            request.pop("data", None)
        return event
    except Exception as error:
        # A warning, not an error: an error record would itself become an event and come back here.
        log.warning("Sentry event redaction failed: %s", type(error).__name__)
        return _reduced_event(event, hint)


def before_send_log(entry: dict, _hint: dict) -> dict:
    try:
        entry["body"] = _redact(entry["body"], {})
        entry["attributes"] = _redact(entry["attributes"], {})
        return entry
    except Exception:
        return {**entry, "body": REMOVED, "attributes": {}}
