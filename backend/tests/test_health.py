"""Smoke tests for health and readiness endpoints."""

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_root_endpoint() -> None:
    response = client.get("/")
    assert response.status_code == 200
    payload = response.json()
    assert payload["docs"] == "/docs"
    assert payload["health"] == "/health"


def test_health_endpoint_reports_non_secret_readiness() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "ai-native-testimonial-system-api"
    assert "providers" in payload
    assert "supabase_configured" in payload["providers"]
    # Ensure no keys or secret names leak
    serialized = str(payload).lower()
    assert "api_key" not in serialized
    assert "service_role" not in serialized
