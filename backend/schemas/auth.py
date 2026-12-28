"""Authentication API schemas."""

from pydantic import BaseModel


class AuthenticatedUserResponse(BaseModel):
    id: str
    email: str | None = None


class ProviderReadinessResponse(BaseModel):
    supabase_configured: bool
    gemini_configured: bool
    stt_provider: str
    stt_configured: bool
    tts_provider: str
