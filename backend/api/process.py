"""Video processing job routes."""

from uuid import UUID

from fastapi import APIRouter, Depends

from core.exceptions import NotImplementedPhaseError, ResourceNotFoundError
from core.security import (
    AuthenticatedUser,
    enforce_ai_rate_limit,
    get_current_user,
    get_supabase_client,
)
from core.supabase_client import SupabaseClient

router = APIRouter(prefix="/api/v1/process", tags=["processing"])


@router.post("/{session_id}", dependencies=[Depends(enforce_ai_rate_limit)])
async def start_processing_job(
    session_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, object]:
    """Kick off autonomous FFmpeg video processing (scheduled for Phase 5)."""
    _ = session_id
    raise NotImplementedPhaseError(
        "Automated transcription, silence removal, and FFmpeg rendering will be implemented in Phase 5.",
        phase="Phase 5",
    )


@router.get("/jobs/{job_id}")
async def get_processing_job(
    job_id: UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> dict[str, object]:
    """Return real status of a processing job owned by the current user."""
    jobs = await supabase.select(
        "processing_jobs",
        filters={
            "id": f"eq.{job_id}",
            "user_id": f"eq.{current_user.id}",
        },
        limit=1,
    )
    if not jobs:
        raise ResourceNotFoundError("Processing job not found for this user.")
    return jobs[0]
