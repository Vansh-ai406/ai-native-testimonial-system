"""Application configuration loaded from environment variables."""

from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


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
    app_version: str = "0.1.0"

    # Comma-separated list of allowed origins for CORS
    cors_origins: str = "http://localhost:3000"

    # External AI providers (used in Phases 4–5)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"

    stt_provider: str = "groq"
    groq_api_key: str = ""
    deepgram_api_key: str = ""

    tts_provider: str = "edge_tts"
    edge_tts_voice: str = "en-US-AriaNeural"
    elevenlabs_api_key: str = ""

    # Supabase (used in Phase 3+)
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""

    # Media handling limits (used in Phase 5+)
    max_upload_size_mb: int = 250
    temp_storage_dir: str = "./tmp"

    @property
    def cors_origin_list(self) -> List[str]:
        """Parse comma-separated CORS origins safely."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
