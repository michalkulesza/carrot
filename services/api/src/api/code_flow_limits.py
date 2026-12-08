"""Rate limits for the emailed-code auth flows (request-*-code / verify-*-code).

Per-code attempt caps and the 60 s resend cooldown live in the routes; these limits sit
on top of them so nobody can brute-force codes from one IP across many emails, or spam
code emails to a victim's inbox (email bombing) from many IPs.

Applied as route dependencies that read the JSON body, so the route signatures stay as
they are. Uses the shared in-process limiter (single uvicorn process, no Redis).
"""

from fastapi import Request

from api.rate_limit import Limit, client_ip, enforce_rate_limit

MINUTE = 60
HOUR = 60 * MINUTE
DAY = 24 * HOUR

RATE_LIMITED_DETAIL = "TOO_MANY_REQUESTS"

# Sending a code: a real user requests once and maybe resends a few times.
CODE_REQUEST_PER_IP = (Limit(10, 15 * MINUTE), Limit(40, DAY))
CODE_REQUEST_PER_EMAIL = (Limit(6, HOUR), Limit(15, DAY))

# Checking a code: each code already allows only 5 guesses; this caps guesses per IP
# across every email (typos and a resend or two stay well under it).
CODE_VERIFY_PER_IP = (Limit(20, 15 * MINUTE), Limit(100, DAY))


async def _body_email(request: Request) -> str | None:
    try:
        body = await request.json()
    except Exception:
        return None
    email = body.get("email") if isinstance(body, dict) else None
    return email.lower().strip() if isinstance(email, str) and email.strip() else None


async def limit_code_request(request: Request) -> None:
    keyed = [(f"code-request:ip:{client_ip(request)}", CODE_REQUEST_PER_IP)]
    email = await _body_email(request)
    if email:
        keyed.append((f"code-request:email:{email}", CODE_REQUEST_PER_EMAIL))
    enforce_rate_limit(*keyed, detail=RATE_LIMITED_DETAIL)


async def limit_code_verify(request: Request) -> None:
    enforce_rate_limit(
        (f"code-verify:ip:{client_ip(request)}", CODE_VERIFY_PER_IP),
        detail=RATE_LIMITED_DETAIL,
    )
