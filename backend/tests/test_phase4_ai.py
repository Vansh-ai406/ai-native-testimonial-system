"""Unit and route tests for Phase 4 Gemini question engine and TTS service."""

import asyncio
import json
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
import httpx
import pytest

from api.interview import get_question_engine, get_stt_service, get_tts_service
from core.config import Settings
from core.exceptions import AppError, ConfigurationError, ValidationDomainError
from core.security import AuthenticatedUser, get_current_user
from main import app
from services.question_engine import ConversationTurn, GeminiQuestionEngine
from services.stt import STTProvider, TranscriptResult
from services.tts import (
    EdgeTTSProvider,
    ElevenLabsTTSProvider,
    TTSProvider,
    get_tts_provider,
    validate_voice_name,
)

client = TestClient(app)


def test_gemini_missing_key_raises_clear_503() -> None:
    engine = GeminiQuestionEngine(settings=Settings(gemini_api_key="your_gemini_api_key_here"))
    with pytest.raises(ConfigurationError) as exc_info:
        engine.ensure_configured()
    assert exc_info.value.status_code == 503
    assert "GEMINI_API_KEY" in exc_info.value.details["missing_env_vars"]


def test_interview_start_returns_503_when_gemini_key_missing() -> None:
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        user_id="00000000-0000-0000-0000-000000000001",
        email="tester@example.com",
    )
    app.dependency_overrides[get_question_engine] = lambda: GeminiQuestionEngine(
        settings=Settings(gemini_api_key="")
    )
    try:
        response = client.post(
            "/api/v1/interviews/start",
            json={
                "business_profile_id": "00000000-0000-0000-0000-000000000002",
                "max_questions": 5,
            },
        )
        assert response.status_code == 503
        assert "GEMINI_API_KEY" in response.json()["error"]["details"]["missing_env_vars"]
    finally:
        app.dependency_overrides.clear()


def test_gemini_opening_question_parses_structured_json() -> None:
    fake_gemini_response = httpx.Response(
        status_code=200,
        json={
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(
                                    {
                                        "question": "What reporting bottleneck pushed you to try Northstar?",
                                        "rationale": "Establishes the pre-product pain point.",
                                        "should_end": False,
                                        "stage": "intro_and_problem",
                                    }
                                )
                            }
                        ]
                    }
                }
            ]
        },
    )

    engine = GeminiQuestionEngine(settings=Settings(gemini_api_key="test-real-looking-key"))
    with patch("services.question_engine.httpx.AsyncClient.post", new_callable=AsyncMock) as mock_post:
        mock_post.return_value = fake_gemini_response
        result = asyncio.run(
            engine.generate_opening_question(
                {
                    "business_name": "Northstar",
                    "category": "SaaS",
                    "description": "Automated reporting dashboard for growing teams.",
                    "target_audience": "Ops leads",
                    "tone": "Conversational",
                    "language": "English",
                }
            )
        )
    assert "Northstar" in result.question
    assert result.should_end is False
    assert result.stage == "intro_and_problem"


def test_gemini_malformed_json_raises_502_not_fake_fallback() -> None:
    fake_response = httpx.Response(
        status_code=200,
        json={"candidates": [{"content": {"parts": [{"text": "not valid json"}]}}]},
    )
    engine = GeminiQuestionEngine(settings=Settings(gemini_api_key="test-key-123"))
    with patch("services.question_engine.httpx.AsyncClient.post", new_callable=AsyncMock) as mock_post:
        mock_post.return_value = fake_response
        with pytest.raises(AppError) as exc_info:
            asyncio.run(engine.generate_opening_question({"business_name": "Test"}))
    assert exc_info.value.status_code == 502
    assert exc_info.value.error_code == "ai_malformed_response"


def test_gemini_stops_cleanly_at_max_questions() -> None:
    engine = GeminiQuestionEngine(settings=Settings(gemini_api_key="test-key-123"))
    result = asyncio.run(
        engine.generate_next_question(
            business_context={"business_name": "Test"},
            history=[ConversationTurn(question="Q1?", answer="A1")],
            latest_answer="Final answer",
            current_index=5,
            max_questions=5,
        )
    )
    assert result.should_end is True
    assert result.stage == "completed"


def test_tts_voice_validation_blocks_injection() -> None:
    assert validate_voice_name("en-US-AriaNeural") == "en-US-AriaNeural"
    with pytest.raises(ValidationDomainError):
        validate_voice_name("en-US-Aria; rm -rf /")


def test_tts_factory_selects_edge_and_validates_elevenlabs_key() -> None:
    edge = get_tts_provider(Settings(tts_provider="edge_tts"))
    assert isinstance(edge, EdgeTTSProvider)

    eleven = get_tts_provider(Settings(tts_provider="elevenlabs", elevenlabs_api_key=""))
    assert isinstance(eleven, ElevenLabsTTSProvider)
    with pytest.raises(ConfigurationError) as exc_info:
        asyncio.run(eleven.synthesize("Hello world"))
    assert "ELEVENLABS_API_KEY" in exc_info.value.details["missing_env_vars"]


class _FakeTTS(TTSProvider):
    async def synthesize(self, text: str, voice: str | None = None) -> tuple[bytes, str, str]:
        return b"ID3-fake-mp3-bytes", "audio/mpeg", voice or "en-US-AriaNeural"


def test_tts_endpoint_streams_audio_bytes() -> None:
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        user_id="00000000-0000-0000-0000-000000000001",
        email="tester@example.com",
    )
    app.dependency_overrides[get_tts_service] = lambda: _FakeTTS()
    try:
        response = client.post(
            "/api/v1/interviews/tts",
            json={"text": "Tell me about your experience."},
        )
        assert response.status_code == 200
        assert response.headers["content-type"] == "audio/mpeg"
        assert response.headers["x-tts-voice"] == "en-US-AriaNeural"
        assert response.content == b"ID3-fake-mp3-bytes"
    finally:
        app.dependency_overrides.clear()


class _FakeSTT(STTProvider):
    async def transcribe(self, audio_path, language=None):
        return TranscriptResult(
            text="I loved how fast delivery was.",
            language="en",
            provider="groq",
        )


def test_transcribe_answer_endpoint_returns_transcript() -> None:
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        user_id="00000000-0000-0000-0000-000000000001",
        email="tester@example.com",
    )
    app.dependency_overrides[get_stt_service] = lambda: _FakeSTT()
    try:
        response = client.post(
            "/api/v1/interviews/transcribe",
            files={"file": ("answer.wav", b"RIFF-fake-wav", "audio/wav")},
            data={"language": "English"},
        )
        assert response.status_code == 200
        assert response.json()["text"] == "I loved how fast delivery was."
        assert response.json()["provider"] == "groq"
    finally:
        app.dependency_overrides.clear()
