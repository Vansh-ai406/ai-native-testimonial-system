"""Generated reels listing and signed download URL routes."""

from uuid import UUID

from fastapi import APIRouter, Depends

from core.config import get_settings
from core.exceptions import ResourceNotFoundError
from core.security import AuthenticatedUser, get_current_user, get_supabase_client
from core.supabase_client import SupabaseClient
from schemas.media import SignedUrlResponse

router = APIRouter(prefix="/api/v1/reels", tags=["reels"])


@router.get("/{session_id}")
async def list_session_reels(
    session_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> list[dict[str, object]]:
    """List generated reels for a session owned by the current user."""
    return await supabase.select(
        "generated_reels",
        filters={
            "session_id": f"eq.{session_id}",
            "user_id": f"eq.{current_user.id}",
        },
        order="created_at.asc",
    )


@router.get("/item/{reel_id}/download", response_model=SignedUrlResponse)
async def get_reel_download_url(
    reel_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> SignedUrlResponse:
    """Issue a short-lived signed URL for an authorized user's private reel."""
    settings = get_settings()
    reels = await supabase.select(
        "generated_reels",
        filters={
            "id": f"eq.{reel_id}",
            "user_id": f"eq.{current_user.id}",
        },
        limit=1,
    )
    if not reels:
        raise ResourceNotFoundError("Reel not found for this user.")

    reel = reels[0]
    signed_url = await supabase.create_signed_url(
        bucket=reel["storage_bucket"],
        object_path=reel["storage_path"],
        expires_in_sec=settings.signed_url_expires_sec,
    )
    return SignedUrlResponse(
        signed_url=signed_url,
        expires_in_sec=settings.signed_url_expires_sec,
    )
