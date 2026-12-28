"""Business profiles and autonomous AI interview routes."""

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
from schemas.interview import (
    BusinessProfileCreate,
    InterviewSessionCreate,
    NextQuestionRequest,
    TTSRequest,
)

router = APIRouter(prefix="/api/v1/interviews", tags=["interviews"])


@router.post("/business-profiles", status_code=201)
async def create_business_profile(
    payload: BusinessProfileCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> dict[str, object]:
    """Create a validated business profile owned by the current user."""
    row = await supabase.insert(
        "business_profiles",
        {
            "user_id": current_user.id,
            **payload.model_dump(),
        },
    )
    return row


@router.get("/business-profiles")
async def list_business_profiles(
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> list[dict[str, object]]:
    """List business profiles belonging strictly to the current user."""
    return await supabase.select(
        "business_profiles",
        filters={"user_id": f"eq.{current_user.id}"},
        order="created_at.desc",
    )


@router.post("/sessions", status_code=201)
async def create_interview_session(
    payload: InterviewSessionCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> dict[str, object]:
    """Create a new interview session after verifying profile ownership."""
    profiles = await supabase.select(
        "business_profiles",
        filters={
            "id": f"eq.{payload.business_profile_id}",
            "user_id": f"eq.{current_user.id}",
        },
        limit=1,
    )
    if not profiles:
        raise ResourceNotFoundError("Business profile not found for this user.")

    return await supabase.insert(
        "interview_sessions",
        {
            "user_id": current_user.id,
            "business_profile_id": str(payload.business_profile_id),
            "status": "draft",
            "max_questions": payload.max_questions,
        },
    )


@router.get("/sessions")
async def list_interview_sessions(
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> list[dict[str, object]]:
    """List interview sessions owned strictly by the current user."""
    return await supabase.select(
        "interview_sessions",
        filters={"user_id": f"eq.{current_user.id}"},
        order="created_at.desc",
    )


@router.post("/start", dependencies=[Depends(enforce_ai_rate_limit)])
async def start_ai_interview(
    _payload: InterviewSessionCreate,
    _current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, object]:
    """Generate the opening question via Gemini Flash (scheduled for Phase 4)."""
    raise NotImplementedPhaseError(
        "Dynamic Gemini opening question generation will be implemented in Phase 4.",
        phase="Phase 4",
    )


@router.post("/{session_id}/next", dependencies=[Depends(enforce_ai_rate_limit)])
async def next_ai_question(
    session_id: UUID,
    _payload: NextQuestionRequest,
    _current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, object]:
    """Generate the next context-aware follow-up question (scheduled for Phase 4)."""
    _ = session_id
    raise NotImplementedPhaseError(
        "Dynamic Gemini follow-up questioning will be implemented in Phase 4.",
        phase="Phase 4",
    )


@router.post("/tts", dependencies=[Depends(enforce_ai_rate_limit)])
async def synthesize_question_speech(
    _payload: TTSRequest,
    _current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, object]:
    """Synthesize AI interviewer speech via Edge TTS (scheduled for Phase 4)."""
    raise NotImplementedPhaseError(
        "Interviewer speech synthesis (Edge TTS) will be implemented in Phase 4.",
        phase="Phase 4",
    )
