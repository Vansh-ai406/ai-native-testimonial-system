"""Video processing job routes."""

from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends

from core.config import get_settings
from core.exceptions import ConfigurationError, ResourceNotFoundError
from core.security import (
    AuthenticatedUser,
    enforce_ai_rate_limit,
    get_current_user,
    get_supabase_client,
)
from core.supabase_client import SupabaseClient
from services.pipeline_runner import run_pipeline_job
from services.video_editor import ensure_ffmpeg_available

router = APIRouter(prefix="/api/v1/process", tags=["processing"])


@router.post(
    "/{session_id}",
    status_code=202,
    dependencies=[Depends(enforce_ai_rate_limit)],
)
async def start_processing_job(
    session_id: UUID,
    background_tasks: BackgroundTasks,
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> dict[str, object]:
    """Validate dependencies, queue a real processing job, and return HTTP 202."""
    settings = get_settings()

    # Fail fast with explicit 503 before creating a doomed background job.
    ensure_ffmpeg_available()
    if not settings.stt_configured:
        env_var = "DEEPGRAM_API_KEY" if settings.stt_provider.lower() == "deepgram" else "GROQ_API_KEY"
        raise ConfigurationError(
            message=f"Speech-to-text provider '{settings.stt_provider}' is not configured.",
            missing_vars=[env_var],
        )

    sessions = await supabase.select(
        "interview_sessions",
        filters={"id": f"eq.{session_id}", "user_id": f"eq.{current_user.id}"},
        limit=1,
    )
    if not sessions:
        raise ResourceNotFoundError("Interview session not found for this user.")

    assets = await supabase.select(
        "video_assets",
        filters={"session_id": f"eq.{session_id}", "user_id": f"eq.{current_user.id}"},
        order="created_at.desc",
        limit=1,
    )
    if not assets:
        raise ResourceNotFoundError("No uploaded video recording found for this session.")

    job = await supabase.insert(
        "processing_jobs",
        {
            "user_id": current_user.id,
            "session_id": str(session_id),
            "status": "queued",
            "stage": "uploading",
            "progress_percent": 0,
        },
    )
    await supabase.update(
        "interview_sessions",
        filters={"id": f"eq.{session_id}", "user_id": f"eq.{current_user.id}"},
        payload={"status": "processing"},
    )

    background_tasks.add_task(
        run_pipeline_job,
        job_id=str(job["id"]),
        user_id=current_user.id,
        session_id=str(session_id),
        asset=assets[0],
        supabase=supabase,
    )
    return job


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
