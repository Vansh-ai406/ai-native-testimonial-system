"""Business profiles and autonomous AI interview routes."""

from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile

from core.config import get_settings
from core.exceptions import ResourceNotFoundError, ValidationDomainError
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
from services.question_engine import ConversationTurn, GeminiQuestionEngine
from services.stt import STTProvider, get_stt_provider
from services.tavus_avatar import TavusAvatarService
from services.tts import TTSProvider, get_tts_provider
from services.video_editor import extract_audio_wav

router = APIRouter(prefix="/api/v1/interviews", tags=["interviews"])


def get_question_engine() -> GeminiQuestionEngine:
    """Dependency provider for GeminiQuestionEngine (overridable in tests)."""
    return GeminiQuestionEngine()


def get_tts_service() -> TTSProvider:
    """Dependency provider for TTSProvider (overridable in tests)."""
    return get_tts_provider()


def get_stt_service() -> STTProvider:
    """Dependency provider for STTProvider (overridable in tests)."""
    return get_stt_provider()


def get_tavus_service() -> TavusAvatarService:
    """Dependency provider for TavusAvatarService (overridable in tests)."""
    return TavusAvatarService()


@router.post("/business-profiles", status_code=201)
async def create_business_profile(
    payload: BusinessProfileCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> dict[str, object]:
    """Create a validated business profile owned by the current user."""
    await supabase.upsert_user(current_user.id, current_user.email)
    return await supabase.insert(
        "business_profiles",
        {
            "user_id": current_user.id,
            **payload.model_dump(),
        },
    )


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


@router.post("/start", dependencies=[Depends(enforce_ai_rate_limit)], status_code=201)
async def start_ai_interview(
    payload: InterviewSessionCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
    engine: GeminiQuestionEngine = Depends(get_question_engine),
) -> dict[str, object]:
    """Create an interview session and generate the opening Gemini question."""
    # Check Gemini configuration upfront so callers receive a clear 503 if missing.
    engine.ensure_configured()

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

    profile = profiles[0]
    generated = await engine.generate_opening_question(profile)

    session = await supabase.insert(
        "interview_sessions",
        {
            "user_id": current_user.id,
            "business_profile_id": str(payload.business_profile_id),
            "status": "in_progress",
            "current_question_index": 1,
            "max_questions": payload.max_questions,
        },
    )

    question_row = await supabase.insert(
        "interview_questions",
        {
            "user_id": current_user.id,
            "session_id": session["id"],
            "sequence_number": 1,
            "question_text": generated.question,
            "rationale": generated.rationale,
        },
    )

    return {
        "session": session,
        "question": question_row,
        "stage": generated.stage,
        "should_end": False,
    }


@router.post("/{session_id}/next", dependencies=[Depends(enforce_ai_rate_limit)])
async def next_ai_question(
    session_id: UUID,
    payload: NextQuestionRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    supabase: SupabaseClient = Depends(get_supabase_client),
    engine: GeminiQuestionEngine = Depends(get_question_engine),
) -> dict[str, object]:
    """Persist the user's answer and generate the next context-aware question."""
    engine.ensure_configured()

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
    session = sessions[0]

    profiles = await supabase.select(
        "business_profiles",
        filters={
            "id": f"eq.{session['business_profile_id']}",
            "user_id": f"eq.{current_user.id}",
        },
        limit=1,
    )
    if not profiles:
        raise ResourceNotFoundError("Associated business profile not found.")
    profile = profiles[0]

    questions = await supabase.select(
        "interview_questions",
        filters={
            "session_id": f"eq.{session_id}",
            "user_id": f"eq.{current_user.id}",
        },
        order="sequence_number.asc",
    )
    responses = await supabase.select(
        "interview_responses",
        filters={
            "session_id": f"eq.{session_id}",
            "user_id": f"eq.{current_user.id}",
        },
        order="created_at.asc",
    )

    if questions:
        latest_question = questions[-1]
        await supabase.insert(
            "interview_responses",
            {
                "user_id": current_user.id,
                "session_id": str(session_id),
                "question_id": latest_question["id"],
                "transcript_text": payload.answer_transcript,
            },
        )

    response_by_q = {r["question_id"]: r["transcript_text"] for r in responses}
    history = [
        ConversationTurn(
            question=q["question_text"],
            answer=response_by_q.get(q["id"], ""),
        )
        for q in questions
        if q["id"] in response_by_q
    ]

    current_index = int(session.get("current_question_index", len(questions)))
    max_questions = int(session.get("max_questions", 6))

    generated = await engine.generate_next_question(
        business_context=profile,
        history=history,
        latest_answer=payload.answer_transcript,
        current_index=current_index,
        max_questions=max_questions,
    )

    if generated.should_end:
        await supabase.update(
            "interview_sessions",
            filters={"id": f"eq.{session_id}", "user_id": f"eq.{current_user.id}"},
            payload={"status": "recorded"},
        )
        return {
            "question": None,
            "closing_message": generated.question,
            "rationale": generated.rationale,
            "stage": generated.stage,
            "should_end": True,
        }

    next_seq = current_index + 1
    next_row = await supabase.insert(
        "interview_questions",
        {
            "user_id": current_user.id,
            "session_id": str(session_id),
            "sequence_number": next_seq,
            "question_text": generated.question,
            "rationale": generated.rationale,
        },
    )
    await supabase.update(
        "interview_sessions",
        filters={"id": f"eq.{session_id}", "user_id": f"eq.{current_user.id}"},
        payload={"current_question_index": next_seq},
    )

    return {
        "question": next_row,
        "stage": generated.stage,
        "should_end": False,
    }


@router.post("/tts", dependencies=[Depends(enforce_ai_rate_limit)])
async def synthesize_question_speech(
    payload: TTSRequest,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    tts: TTSProvider = Depends(get_tts_service),
) -> Response:
    """Synthesize AI interviewer speech and return MP3 audio bytes."""
    audio_bytes, media_type, voice_used = await tts.synthesize(
        text=payload.text,
        voice=payload.voice,
    )
    return Response(
        content=audio_bytes,
        media_type=media_type,
        headers={
            "X-TTS-Voice": voice_used,
            "Cache-Control": "no-store",
        },
    )


@router.post("/transcribe", dependencies=[Depends(enforce_ai_rate_limit)])
async def transcribe_answer_clip(
    file: UploadFile = File(...),
    language: str | None = Form(default=None),
    _current_user: AuthenticatedUser = Depends(get_current_user),
    stt: STTProvider = Depends(get_stt_service),
) -> dict[str, object]:
    """Transcribe a short spoken answer clip via Groq/Deepgram STT for Gemini follow-ups."""
    settings = get_settings()
    max_bytes = min(settings.max_upload_size_bytes, 25 * 1024 * 1024)
    content = await file.read(max_bytes + 1)
    if not content:
        raise ValidationDomainError("Uploaded audio clip is empty.")
    if len(content) > max_bytes:
        raise ValidationDomainError("Audio clip exceeds the 25 MB transcription limit.")

    raw_suffix = Path(file.filename or "answer.webm").suffix.lower()
    suffix = raw_suffix if raw_suffix in {".webm", ".wav", ".mp3", ".m4a", ".ogg", ".mp4"} else ".webm"

    with TemporaryDirectory() as tmp:
        raw_path = Path(tmp) / f"answer{suffix}"
        wav_path = Path(tmp) / "answer.wav"
        raw_path.write_bytes(content)
        # Convert non-WAV browser clips to clean 16kHz mono PCM for reliable Whisper STT.
        target_audio = raw_path if suffix == ".wav" else extract_audio_wav(raw_path, wav_path)
        result = await stt.transcribe(target_audio, language=language)

    return {
        "text": result.text,
        "language": result.language,
        "provider": result.provider,
    }


@router.post("/avatar/session", dependencies=[Depends(enforce_ai_rate_limit)])
async def start_live_avatar_session(
    payload: BusinessProfileCreate,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    tavus: TavusAvatarService = Depends(get_tavus_service),
) -> dict[str, str]:
    """Create a real-time moving Tavus CVI WebRTC interviewer session (optional free tier)."""
    return await tavus.create_conversation(payload.model_dump())


@router.post("/avatar/{conversation_id}/end")
async def end_live_avatar_session(
    conversation_id: str,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    tavus: TavusAvatarService = Depends(get_tavus_service),
) -> dict[str, str]:
    """End a live Tavus CVI session immediately to preserve free minutes."""
    await tavus.end_conversation(conversation_id)
    return {"status": "ended", "conversation_id": conversation_id}
