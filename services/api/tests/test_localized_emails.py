from types import SimpleNamespace

import pytest

from api.routes.signup import request_signup_code as request_signup_code_module
from api.routes.signup.common import RequestSignupCodeRequest
from api.routes.signup.request_signup_code import request_signup_code
from api.services import email
from api.services.email import resolve_email_language
from api.services.email_strings import EMAIL_STRINGS

SUPPORTED = ["en", "pl", "de", "fr", "es", "it", "pt"]


@pytest.fixture
def outbox(monkeypatch):
    sent = []

    async def fake_send_email(to, subject, html, text):
        sent.append(SimpleNamespace(to=to, subject=subject, html=html, text=text))

    monkeypatch.setattr(email, "send_email", fake_send_email)
    return sent


@pytest.mark.parametrize(
    ("code", "expected"),
    [("pl-PL", "pl"), ("pt_BR", "pt"), ("DE", "de"), ("en", "en"), ("ja", "en"), ("", "en"), (None, "en")],
)
def test_resolve_email_language(code, expected):
    assert resolve_email_language(code) == expected


def test_catalog_covers_every_language():
    for key, variants in EMAIL_STRINGS.items():
        assert set(variants) == set(SUPPORTED), key


@pytest.mark.asyncio
async def test_verification_email_is_localized_with_code_in_subject(outbox):
    await email.send_verification_code("a@b.c", "123456", "pl-PL")

    message = outbox[0]
    assert message.subject == "123456 to Twój kod weryfikacyjny Carrot"
    assert message.html.index("Twój kod weryfikacyjny to") < message.html.index("123456")
    assert "Kod wygasa po 15 minutach." in message.html
    assert "123456" in message.text
    assert "Twój kod weryfikacyjny to" in message.text


@pytest.mark.asyncio
@pytest.mark.parametrize("language", ["ja", None])
async def test_verification_email_falls_back_to_english(outbox, language):
    await email.send_verification_code("a@b.c", "654321", language)

    assert outbox[0].subject == "654321 is your Carrot verification code"
    assert "Your verification code is" in outbox[0].html


@pytest.mark.asyncio
async def test_invitation_email_escapes_names_in_html(outbox):
    await email.send_household_invitation("a@b.c", "<script>alert(1)</script>", "Tom & Jerry", "en")

    message = outbox[0]
    assert "<script>" not in message.html
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in message.html
    assert "Tom &amp; Jerry" in message.html
    assert "<script>alert(1)</script>" in message.text
    assert "Tom & Jerry" in message.text


@pytest.mark.asyncio
async def test_invitation_email_is_localized(outbox):
    await email.send_household_invitation("a@b.c", "Dom", "Ola", "pl")

    message = outbox[0]
    assert message.subject == "Masz zaproszenie do gospodarstwa w Carrot"
    assert "Ola" not in message.subject and "Dom" not in message.subject
    assert "Masz zaproszenie!" in message.html
    assert "Otwórz aplikację Carrot" in message.text


@pytest.mark.asyncio
@pytest.mark.parametrize(("resend", "locale"), [(False, "pl"), (True, "de-DE"), (False, None)])
async def test_signup_route_forwards_locale(monkeypatch, resend, locale):
    forwarded = []

    class Session:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

        async def execute(self, stmt):
            return SimpleNamespace(scalar_one_or_none=lambda: None)

        def add(self, row):
            return None

        async def commit(self):
            return None

    async def fake_send(to, code, language=None):
        forwarded.append(language)

    monkeypatch.setattr(request_signup_code_module, "async_session_maker", lambda: Session())
    monkeypatch.setattr(request_signup_code_module, "send_verification_code", fake_send)

    await request_signup_code(RequestSignupCodeRequest(email="x@y.z", resend=resend, locale=locale))

    assert forwarded == [locale]
