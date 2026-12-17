"""Reject oversized request bodies early (413), counting streamed bytes when there is no Content-Length.

Most endpoints take small JSON, so the default is small; the few that legitimately carry files get
their own, larger allowance (each endpoint still enforces its own exact limit).
"""

import json

from starlette.types import ASGIApp, Message, Receive, Scope, Send

MB = 1024 * 1024
DEFAULT_MAX_BODY_BYTES = 2 * MB  # largest real recipe payload seen in prod is ~0.6 MB
# (path prefix, bytes): first match wins. Thumbnail upload is capped at 15 MB by the route,
# CSV import at 5 MB, image import jobs carry up to 8 MB of base64 (~10.7 MB) and captured HTML up to 3 MB.
PATH_LIMITS: tuple[tuple[str, int], ...] = (
    ("/api/images/thumbnail", 16 * MB),
    ("/api/recipes/import", 6 * MB),
    ("/api/imports/jobs", 12 * MB),
)
_BODY_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def limit_for_path(path: str) -> int:
    for prefix, limit in PATH_LIMITS:
        if path == prefix or path.startswith(prefix + "/"):
            return limit
    return DEFAULT_MAX_BODY_BYTES


async def _send_413(send: Send) -> None:
    body = json.dumps({"detail": "Request body too large"}).encode()
    await send({
        "type": "http.response.start",
        "status": 413,
        "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())],
    })
    await send({"type": "http.response.body", "body": body})


class BodySizeLimitMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] not in _BODY_METHODS:
            await self.app(scope, receive, send)
            return

        limit = limit_for_path(scope["path"])
        for name, value in scope["headers"]:
            if name == b"content-length":
                try:
                    declared = int(value)
                except ValueError:
                    declared = 0
                if declared > limit:
                    await _send_413(send)
                    return
                break

        received = 0
        too_large = False
        response_started = False

        async def counting_receive() -> Message:
            nonlocal received, too_large
            if too_large:
                return {"type": "http.disconnect"}
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    # Frameworks may swallow exceptions raised while reading the body, so instead
                    # stop feeding the app and answer 413 ourselves.
                    too_large = True
                    return {"type": "http.disconnect"}
            return message

        async def tracking_send(message: Message) -> None:
            nonlocal response_started
            if too_large and not response_started:
                return  # drop whatever the app says about the truncated request
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, counting_receive, tracking_send)
        except Exception:
            if not too_large:
                raise
        if too_large and not response_started:
            await _send_413(send)
