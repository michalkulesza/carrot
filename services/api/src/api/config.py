from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

SERVICE_ROOT = Path(__file__).resolve().parents[2]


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
    mixpanel_token: str = ""
    renderer_url: str = "http://renderer:8080"
    renderer_timeout_seconds: float = 28
    outbound_proxy_url: str = ""
    residential_proxy_url: str = ""  # fallback egress after a bot challenge, e.g. socks5h://host.docker.internal:40002
    residential_renderer_url: str = ""  # renderer using the residential egress, e.g. http://renderer-residential:8080
    health_probe_interval_seconds: int = 300
    allowed_origins: str = "http://localhost:5173"
    public_web_url: str = "http://localhost:5173"
    database_url: str = "postgresql+asyncpg://platekeeper:platekeeper@localhost:5432/platekeeper"
    secret: str = "CHANGE-ME-IN-PRODUCTION-USE-LONG-RANDOM-STRING"

    # APNs credentials (optional — pushes are skipped when not configured)
    apns_key_p8: str = ""       # Contents of the .p8 file (PEM)
    apns_key_id: str = ""       # 10-char key ID from Apple Developer
    apns_team_id: str = ""      # 10-char team ID
    apns_bundle_id: str = "com.kulesza.carrot"
    apns_sandbox: bool = True   # False for production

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

    # Email (Resend — optional; console fallback when unset)
    resend_api_key: str = ""
    email_from: str = ""

    @property
    def email_configured(self) -> bool:
        return bool(self.resend_api_key and self.email_from)

    # Google Sign-In — client IDs used to verify Google ID tokens
    google_ios_client_id: str = ""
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
