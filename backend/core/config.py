"""Application configuration loaded from environment variables."""

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

_PLACEHOLDER_MARKERS = (
    "your_",
    "your-project-id",
    "placeholder",
    "changeme",
)


def is_configured(value: str) -> bool:
    """Return True only when an env value is non-empty and not a placeholder."""
    cleaned = value.strip()
    if not cleaned:
        return False
    lowered = cleaned.lower()
    return not any(marker in lowered for marker in _PLACEHOLDER_MARKERS)


class Settings(BaseSettings):
    """Centralized, typed backend configuration.

    Secrets are read strictly from environment variables / backend/.env
    and never hardcoded or returned in public responses.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "AI-Native Autonomous Testimonial System API"
    app_env: str = "development"
    app_debug: bool = True
    app_version: str = "0.2.0"

    # Comma-separated list of allowed origins for CORS
    cors_origins: str = "http://localhost:3000"

    # External AI providers (Phases 4–5)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.1-flash-lite"
    max_questions_per_interview: int = 6

    stt_provider: str = "groq"
    groq_api_key: str = ""
    deepgram_api_key: str = ""

    tts_provider: str = "edge_tts"
    edge_tts_voice: str = "en-US-AvaMultilingualNeural"
    elevenlabs_api_key: str = ""

    # Optional real-time talking video avatar (Tavus CVI free tier: 25 min/mo)
    tavus_api_key: str = ""
    tavus_replica_id: str = ""
    tavus_pal_id: str = ""

    # Supabase (Phase 3+)
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_raw_bucket: str = "raw-recordings"
    supabase_reels_bucket: str = "generated-reels"
    signed_url_expires_sec: int = 900

    # Security & media handling limits
    max_upload_size_mb: int = 250
    rate_limit_ai_per_minute: int = 20
    temp_storage_dir: str = "./tmp"

    @property
    def cors_origin_list(self) -> List[str]:
        """Parse comma-separated CORS origins safely."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def supabase_configured(self) -> bool:
        return (
            is_configured(self.supabase_url)
            and is_configured(self.supabase_anon_key)
            and is_configured(self.supabase_service_role_key)
        )

    @property
    def gemini_configured(self) -> bool:
        return is_configured(self.gemini_api_key)

    @property
    def stt_configured(self) -> bool:
        provider = self.stt_provider.lower().strip()
        if provider == "deepgram":
            return is_configured(self.deepgram_api_key)
        return is_configured(self.groq_api_key)

    @property
    def tavus_configured(self) -> bool:
        return is_configured(self.tavus_api_key) and (
            is_configured(self.tavus_replica_id) or is_configured(self.tavus_pal_id)
        )


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
