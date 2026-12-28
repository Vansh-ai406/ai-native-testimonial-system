"""Validated raw video upload routes."""

from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile

from core.config import get_settings
from core.exceptions import ResourceNotFoundError
from core.security import AuthenticatedUser, get_current_user, get_supabase_client
from core.supabase_client import SupabaseClient
from utils.file_validation import build_safe_storage_path, validate_video_upload

router = APIRouter(prefix="/api/v1/uploads", tags=["uploads"])


@router.post("/video", status_code=201)
async def upload_interview_video(
    session_id: UUID = Form(...),
    file: UploadFile = File(...),
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> dict[str, object]:
    """Validate and upload a recorded webcam video to private Supabase Storage."""
    settings = get_settings()

    # Verify the target session belongs to the authenticated user.
    sessions = await supabase.select(
        "interview_sessions",
        filters={
            "id": f"eq.{session_id}",
            "user_id": f"eq.{current_user.id}",
        },
        limit=1,
    )
    if not sessions:
        raise ResourceNotFoundError("Interview session not found for this user.")

    # Read up to max_upload_size_bytes + 1 so oversized payloads fail cleanly.
    content = await file.read(settings.max_upload_size_bytes + 1)
    normalized_mime, extension = validate_video_upload(
        filename=file.filename,
        content_type=file.content_type,
        size_bytes=len(content),
        max_size_bytes=settings.max_upload_size_bytes,
    )

    storage_path = build_safe_storage_path(
        user_id=current_user.id,
        session_id=str(session_id),
        extension=extension,
    )
    await supabase.upload_private_object(
        bucket=settings.supabase_raw_bucket,
        object_path=storage_path,
        content=content,
        content_type=normalized_mime,
    )

    asset = await supabase.insert(
        "video_assets",
        {
            "user_id": current_user.id,
            "session_id": str(session_id),
            "storage_bucket": settings.supabase_raw_bucket,
            "storage_path": storage_path,
            "mime_type": normalized_mime,
            "file_size_bytes": len(content),
        },
    )
    return asset
