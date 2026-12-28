"""Tests for auth enforcement, config errors, rate limiting, and Phase 3 routers."""

from unittest.mock import patch

from fastapi.testclient import TestClient
import pytest

from core.config import Settings
from core.exceptions import RateLimitExceededError
from core.security import AuthenticatedUser, SlidingWindowRateLimiter, get_current_user, get_supabase_client
from core.supabase_client import SupabaseClient
from main import app

client = TestClient(app)


def test_protected_endpoint_rejects_missing_bearer_token() -> None:
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"


def test_protected_endpoint_returns_503_when_supabase_unconfigured() -> None:
    app.dependency_overrides[get_supabase_client] = lambda: SupabaseClient(
        settings=Settings(
            supabase_url="",
            supabase_anon_key="",
            supabase_service_role_key="",
        )
    )
    try:
        response = client.get(
            "/api/v1/auth/me",
            headers={"Authorization": "Bearer fake-token-for-config-check"},
        )
        assert response.status_code == 503
        body = response.json()
        assert body["error"]["code"] == "service_not_configured"
        assert "SUPABASE_URL" in body["error"]["details"]["missing_env_vars"]
    finally:
        app.dependency_overrides.clear()


def test_providers_endpoint_exposes_only_booleans() -> None:
    response = client.get("/api/v1/auth/providers")
    assert response.status_code == 200
    payload = response.json()
    assert isinstance(payload["supabase_configured"], bool)
    assert isinstance(payload["gemini_configured"], bool)
    assert isinstance(payload["stt_configured"], bool)


def test_process_route_returns_503_when_ffmpeg_or_stt_missing() -> None:
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        user_id="00000000-0000-0000-0000-000000000001",
        email="tester@example.com",
    )
    try:
        with patch("services.video_editor.shutil.which", return_value=None):
            r_process = client.post("/api/v1/process/00000000-0000-0000-0000-000000000003")
        assert r_process.status_code == 503
        assert r_process.json()["error"]["code"] == "service_not_configured"
    finally:
        app.dependency_overrides.clear()


def test_business_profile_validation_rejects_short_description() -> None:
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        user_id="00000000-0000-0000-0000-000000000001",
        email="tester@example.com",
    )
    try:
        response = client.post(
            "/api/v1/interviews/business-profiles",
            json={
                "business_name": "Acme",
                "category": "SaaS",
                "description": "Too short",
                "target_audience": "Founders",
            },
        )
        assert response.status_code == 422
    finally:
        app.dependency_overrides.clear()


def test_sliding_window_rate_limiter_enforces_limit() -> None:
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    limiter.check("127.0.0.1")
    limiter.check("127.0.0.1")
    with pytest.raises(RateLimitExceededError):
        limiter.check("127.0.0.1")


def test_openapi_registers_all_phase3_routes() -> None:
    schema = client.get("/openapi.json").json()
    paths = set(schema["paths"].keys())
    expected = {
        "/health",
        "/api/v1/auth/me",
        "/api/v1/auth/providers",
        "/api/v1/interviews/business-profiles",
        "/api/v1/interviews/sessions",
        "/api/v1/interviews/start",
        "/api/v1/interviews/{session_id}/next",
        "/api/v1/interviews/tts",
        "/api/v1/uploads/video",
        "/api/v1/process/{session_id}",
        "/api/v1/process/jobs/{job_id}",
        "/api/v1/reels/{session_id}",
        "/api/v1/reels/item/{reel_id}/download",
    }
    assert expected.issubset(paths)
