"""Authentication and provider readiness routes."""

from fastapi import APIRouter, Depends

from core.config import get_settings
from core.security import AuthenticatedUser, get_current_user, get_supabase_client
from core.supabase_client import SupabaseClient
from schemas.auth import AuthenticatedUserResponse, ProviderReadinessResponse

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.get("/me", response_model=AuthenticatedUserResponse)
async def get_me(
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> AuthenticatedUserResponse:
    """Return the authenticated Supabase user profile and ensure public.users row exists."""
    if settings_configured := get_settings().supabase_configured:
        _ = settings_configured
        await supabase.upsert_user(current_user.id, current_user.email)
    return AuthenticatedUserResponse(id=current_user.id, email=current_user.email)


@router.get("/providers", response_model=ProviderReadinessResponse)
async def get_provider_readiness() -> ProviderReadinessResponse:
    """Report which external providers are configured (boolean flags only, never keys)."""
    settings = get_settings()
    return ProviderReadinessResponse(
        supabase_configured=settings.supabase_configured,
        gemini_configured=settings.gemini_configured,
        stt_provider=settings.stt_provider,
        stt_configured=settings.stt_configured,
        tts_provider=settings.tts_provider,
    )
