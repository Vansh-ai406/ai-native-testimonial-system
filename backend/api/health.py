"""Health and readiness endpoints."""

from fastapi import APIRouter

from core.config import get_settings

router = APIRouter(tags=["health"])


@router.get("/health")
async def health_check() -> dict[str, str]:
    """Return basic service health status without exposing secrets."""
    settings = get_settings()
    return {
        "status": "ok",
        "service": "ai-native-testimonial-system-api",
        "version": settings.app_version,
        "environment": settings.app_env,
    }
