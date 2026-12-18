from pathlib import Path
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

SERVICE_ROOT = Path(__file__).resolve().parents[2]

DEFAULT_SECRET = "CHANGE-ME-IN-PRODUCTION-USE-LONG-RANDOM-STRING"
MIN_SECRET_LENGTH = 32
_INSECURE_SECRET_ALLOWED_ENVIRONMENTS = {"development", "test"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(SERVICE_ROOT / ".env"),
        extra="ignore",
    )

    scrapecreators_api_key: str = ""
    transcript_cache_ttl_days: int | None = None
    gemini_api_key: str = ""
    gemini_extraction_model: str = "gemini-3.1-flash-lite"
    gemini_audio_evidence_model: str = "gemini-3.1-flash-lite"
    gemini_text_selection_model: str = "gemini-3.1-flash-lite"
    semantic_search_enabled: bool = True
    gemini_embedding_model: str = "gemini-embedding-2"
    gemini_embedding_dimensions: int = 768
    embedding_document_version: str = "v2"
    semantic_search_similarity_cutoff: float = 0.55
    semantic_search_max_results: int = 20
    embedding_worker_batch_size: int = 3
    embedding_retry_cap: int = 6
    embedding_retry_base_seconds: int = 5
    taxonomy_backfill_enabled: bool = True
    embedding_hnsw_m: int = 16
    embedding_hnsw_ef_construction: int = 64
    sentry_dsn: str = ""
    sentry_environment: str = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    mixpanel_token: str = ""
    renderer_url: str = "http://renderer:8080"
    renderer_timeout_seconds: float = 28
    outbound_proxy_url: str = ""
    residential_proxy_url: str = ""  # fallback egress after a bot challenge, e.g. socks5h://host.docker.internal:40002
    residential_renderer_url: str = ""  # renderer using the residential egress, e.g. http://renderer-residential:8080
    health_probe_interval_seconds: int = 300
    allowed_origins: str = "http://localhost:5173"
    public_web_url: str = "http://localhost:5173"
    trusted_proxies: str = ""  # comma-separated IPs/CIDRs allowed to set X-Forwarded-For; empty = loopback + the container's default gateway
    database_url: str = "postgresql+asyncpg://platekeeper:platekeeper@localhost:5432/platekeeper"
    secret: str = DEFAULT_SECRET

    # APNs credentials (optional — pushes are skipped when not configured)
    apns_key_p8: str = ""       # Contents of the .p8 file (PEM)
    apns_key_id: str = ""       # 10-char key ID from Apple Developer
    apns_team_id: str = ""      # 10-char team ID
    apns_bundle_id: str = "com.kulesza.carrot"
    apns_sandbox: bool = True   # False for production

    @field_validator("log_level", mode="before")
    @classmethod
    def _normalize_log_level(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip().upper() or "INFO"
        return value

    def validate_secret(self) -> None:
        """Fail fast when a deployed (non-dev/test) environment has a weak or default SECRET."""
        if self.sentry_environment.lower() in _INSECURE_SECRET_ALLOWED_ENVIRONMENTS:
            return
        if not self.secret or self.secret == DEFAULT_SECRET or len(self.secret) < MIN_SECRET_LENGTH:
            raise RuntimeError(
                f"SECRET env var is missing, the default placeholder, or shorter than {MIN_SECRET_LENGTH} "
                f"characters (SENTRY_ENVIRONMENT={self.sentry_environment!r}). Set it to a long random "
                "value, e.g. `openssl rand -hex 32`."
            )

    @property
    def is_development(self) -> bool:
        """Local dev/test run (SENTRY_ENVIRONMENT is the only environment signal; prod sets "production")."""
        return self.sentry_environment.lower() in _INSECURE_SECRET_ALLOWED_ENVIRONMENTS

    # Auth cookie Secure flag. Unset = Secure everywhere except local dev/test (plain HTTP on a LAN IP).
    cookie_secure: bool | None = None

    @property
    def auth_cookie_secure(self) -> bool:
        return self.cookie_secure if self.cookie_secure is not None else not self.is_development

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",")]

    # R2 image storage (optional — uploads skipped when not configured)
    r2_endpoint_url: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket_name: str = ""
    r2_public_url: str = ""

    @property
    def apns_configured(self) -> bool:
        return bool(self.apns_key_p8 and self.apns_key_id and self.apns_team_id)

    @property
    def r2_configured(self) -> bool:
        return bool(self.r2_endpoint_url and self.r2_access_key_id and self.r2_bucket_name)

    # Email (Resend — optional; the console fallback only runs in development/test)
    resend_api_key: str = ""
    email_from: str = ""

    @property
    def email_configured(self) -> bool:
        return bool(self.resend_api_key and self.email_from)

    # Google Sign-In — client IDs used to verify Google ID tokens
    google_ios_client_id: str = ""
    # Dev defaults are intentionally non-empty: the Carrot Dev app signs in against the
    # prod API, so prod must accept its Google/Apple tokens too.
    google_ios_dev_client_id: str = "596430855267-4dps2d9illdb0hfa3dd1i5dd1u6aheiq.apps.googleusercontent.com"
    google_android_client_id: str = ""
    google_web_client_id: str = ""

    apple_bundle_id: str = "com.kulesza.carrot"
    apple_dev_bundle_id: str = "com.kulesza.carrot.dev"
    apple_team_id: str = ""
    apple_key_id: str = ""
    apple_private_key: str = ""

    @property
    def apple_revocation_configured(self) -> bool:
        return bool(self.apple_team_id and self.apple_key_id and self.apple_private_key)


settings = Settings()  # type: ignore[call-arg]
