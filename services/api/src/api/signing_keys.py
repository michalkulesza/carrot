"""Per-purpose signing keys derived from the root secret."""

import hashlib
import hmac

from api.config import settings

SESSION = "session"
SIGNUP = "signup"
IMAGE_PROXY = "image-proxy"
GOOGLE_NONCE = "google-nonce"
PASSWORD_RESET = "password-reset"
EMAIL_VERIFICATION = "email-verification"


def derive_key(purpose: str) -> str:
    """Hex HMAC-SHA256 of the purpose under the root secret: a leaked purpose key reveals neither
    the other purposes' keys nor the root secret."""
    message = f"carrot-signing-key:{purpose}".encode()
    return hmac.new(settings.secret.encode(), message, hashlib.sha256).hexdigest()
