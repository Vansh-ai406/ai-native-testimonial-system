"""Health and readiness endpoints."""

from fastapi import APIRouter

from core.config import get_settings

router = APIRouter(tags=["health"])


@router.get("/health")
async def health_check() -> dict[str, object]:
    """Return service health and non-secret readiness flags."""
    settings = get_settings()
    return {
        "status": "ok",
        "service": "ai-native-testimonial-system-api",
        "version": settings.app_version,
        "environment": settings.app_env,
        "providers": {
            "supabase_configured": settings.supabase_configured,
            "gemini_configured": settings.gemini_configured,
            "stt_provider": settings.stt_provider,
            "stt_configured": settings.stt_configured,
            "tts_provider": settings.tts_provider,
            "tavus_configured": settings.tavus_configured,
        },
    }
