from __future__ import annotations

import logging
from html import escape

import httpx

from api.config import settings
from api.services.email_strings import DEFAULT_LANGUAGE, localize_email
from api.services.extraction_v2.language import SUPPORTED_LANGUAGE_CODES
from api.services.monitoring import report_service_failure

log = logging.getLogger(__name__)
# Prints recipients and codes, so monitoring.py keeps this logger out of Sentry.
console_log = logging.getLogger(f"{__name__}.console")

_RESEND_URL = "https://api.resend.com/emails"


def resolve_email_language(code: str | None) -> str:
    base = code.replace("_", "-").split("-")[0].strip().lower() if code else ""
    return base if base in SUPPORTED_LANGUAGE_CODES else DEFAULT_LANGUAGE


async def send_email(to: str, subject: str, html: str, text: str) -> None:
    if not settings.email_configured:
        if settings.is_development:
            console_log.info("EMAIL (console fallback) to=%s subject=%r\n%s", to, subject, text)
        else:
            log.error("Email not configured; message not sent")
            report_service_failure("email_not_configured")
        return

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(
                _RESEND_URL,
                headers={"Authorization": f"Bearer {settings.resend_api_key}"},
                json={"from": settings.email_from, "to": [to], "subject": subject, "html": html, "text": text},
            )
        if resp.status_code not in (200, 201):
            log.warning("Resend failed status=%d", resp.status_code)
            report_service_failure("email_send", status_code=resp.status_code)
    except Exception as exc:
        log.warning("Email send error: %s", type(exc).__name__)
        report_service_failure("email_send", error=exc)


async def send_verification_code(to: str, code: str, language: str | None = None) -> None:
    lang = resolve_email_language(language)
    subject = localize_email("verification_subject", lang, code=code)
    label = localize_email("verification_label", lang)
    expiry = localize_email("verification_expiry", lang)
    intro = localize_email("verification_intro", lang)
    ignore = localize_email("verification_ignore", lang)

    text = f"{label}: {code}\n\n{expiry}"
    html = f"""
<!DOCTYPE html>
<html lang="{lang}">
<body style="font-family:sans-serif;max-width:480px;margin:40px auto;color:#1c1c1e">
  <h2 style="font-size:22px;margin-bottom:8px">{localize_email("verification_heading", lang)}</h2>
  <p style="color:#6e6e73;font-size:16px;margin-bottom:24px">
    {intro} {expiry}
  </p>
  <p style="color:#6e6e73;font-size:14px;margin:0 0 8px;text-align:center">{label}</p>
  <div style="font-size:36px;font-weight:700;letter-spacing:12px;text-align:center;
              background:#f2f2f7;border-radius:12px;padding:24px 0;margin-bottom:24px">
    {code}
  </div>
  <p style="color:#aeaeb2;font-size:13px">
    {ignore}
  </p>
</body>
</html>"""
    await send_email(to, subject, html, text)


async def send_account_action_code(to: str, code: str, purpose: str, language: str | None = None) -> None:
    """Security code for a sensitive account action; `purpose` selects the intro line
    (email_change, email_change_current, password_set, account_delete, apple_link)."""
    lang = resolve_email_language(language)
    subject = localize_email("account_code_subject", lang, code=code)
    label = localize_email("verification_label", lang)
    expiry = localize_email("verification_expiry", lang)
    intro = localize_email(f"account_code_intro_{purpose}", lang)
    ignore = localize_email("account_code_ignore", lang)

    text = f"{intro}\n\n{label}: {code}\n\n{expiry}"
    html = f"""
<!DOCTYPE html>
<html lang="{lang}">
<body style="font-family:sans-serif;max-width:480px;margin:40px auto;color:#1c1c1e">
  <h2 style="font-size:22px;margin-bottom:8px">{localize_email("account_code_heading", lang)}</h2>
  <p style="color:#6e6e73;font-size:16px;margin-bottom:24px">
    {intro} {expiry}
  </p>
  <p style="color:#6e6e73;font-size:14px;margin:0 0 8px;text-align:center">{label}</p>
  <div style="font-size:36px;font-weight:700;letter-spacing:12px;text-align:center;
              background:#f2f2f7;border-radius:12px;padding:24px 0;margin-bottom:24px">
    {code}
  </div>
  <p style="color:#aeaeb2;font-size:13px">
    {ignore}
  </p>
</body>
</html>"""
    await send_email(to, subject, html, text)


async def send_email_changed_notice(to: str, new_email: str, language: str | None = None) -> None:
    """Tells the previous address that the account email changed, so a hijack is noticed."""
    lang = resolve_email_language(language)
    subject = localize_email("email_changed_subject", lang)
    text = localize_email("email_changed_body", lang, new_email=new_email)
    html = f"""
<!DOCTYPE html>
<html lang="{lang}">
<body style="font-family:sans-serif;max-width:480px;margin:40px auto;color:#1c1c1e">
  <h2 style="font-size:22px;margin-bottom:8px">{subject}</h2>
  <p style="color:#6e6e73;font-size:16px">
    {localize_email("email_changed_body", lang, new_email=escape(new_email))}
  </p>
</body>
</html>"""
    await send_email(to, subject, html, text)


async def send_household_invitation(
    to: str, household_name: str, inviter: str, language: str | None = None
) -> None:
    lang = resolve_email_language(language)
    subject = localize_email("invitation_subject", lang)
    text = (
        f"{localize_email('invitation_body', lang, inviter=inviter, household=household_name)}\n\n"
        f"{localize_email('invitation_action', lang)}"
    )
    body_html = localize_email(
        "invitation_body",
        lang,
        inviter=f"<strong>{escape(inviter)}</strong>",
        household=f"<strong>{escape(household_name)}</strong>",
    )
    html = f"""
<!DOCTYPE html>
<html lang="{lang}">
<body style="font-family:sans-serif;max-width:480px;margin:40px auto;color:#1c1c1e">
  <h2 style="font-size:22px;margin-bottom:8px">{localize_email("invitation_heading", lang)}</h2>
  <p style="font-size:16px;color:#6e6e73;margin-bottom:24px">
    {body_html}
  </p>
  <p style="font-size:16px">{localize_email("invitation_action", lang)}</p>
  <p style="color:#aeaeb2;font-size:13px;margin-top:32px">
    {localize_email("invitation_footer", lang)}
  </p>
</body>
</html>"""
    await send_email(to, subject, html, text)
