"""Unit tests for optional Tavus CVI real-time moving avatar integration."""

import asyncio
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
import httpx
import pytest

from api.interview import get_tavus_service
from core.config import Settings
from core.exceptions import ConfigurationError
from core.security import AuthenticatedUser, get_current_user
from main import app
from services.tavus_avatar import TavusAvatarService

client = TestClient(app)


def test_tavus_missing_env_raises_clear_503() -> None:
    svc = TavusAvatarService(settings=Settings(tavus_api_key=""))
    with pytest.raises(ConfigurationError) as exc_info:
        svc.ensure_configured()
    assert exc_info.value.status_code == 503
    assert "TAVUS_API_KEY" in exc_info.value.details["missing_env_vars"]


def test_tavus_creates_conversation_without_leaking_key() -> None:
    svc = TavusAvatarService(
        settings=Settings(
            tavus_api_key="secret-tavus-key",
            tavus_replica_id="r123456",
        )
    )
    fake_response = httpx.Response(
        status_code=200,
        json={
            "conversation_id": "conv-abc",
            "conversation_url": "https://tavus.daily.co/conv-abc",
            "status": "active",
        },
    )
    with patch("services.tavus_avatar.httpx.AsyncClient.post", new_callable=AsyncMock) as mock_post:
        mock_post.return_value = fake_response
        result = asyncio.run(
            svc.create_conversation(
                {
                    "business_name": "Northstar",
                    "category": "SaaS",
                    "description": "Automated testimonial video system.",
                }
            )
        )
    assert result["conversation_id"] == "conv-abc"
    assert result["conversation_url"].startswith("https://")
    assert "secret-tavus-key" not in str(result)


def test_avatar_session_endpoint_returns_503_when_unconfigured() -> None:
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        user_id="00000000-0000-0000-0000-000000000001",
        email="tester@example.com",
    )
    app.dependency_overrides[get_tavus_service] = lambda: TavusAvatarService(
        settings=Settings(tavus_api_key="", tavus_replica_id="", tavus_pal_id="")
    )
    try:
        response = client.post(
            "/api/v1/interviews/avatar/session",
            json={
                "business_name": "Northstar",
                "category": "B2B SaaS",
                "description": "Automated AI testimonial interview and video reel builder.",
                "target_audience": "Founders",
            },
        )
        assert response.status_code == 503
        assert "TAVUS_API_KEY" in response.json()["error"]["details"]["missing_env_vars"]
    finally:
        app.dependency_overrides.clear()
