"""Optional Tavus CVI real-time conversational video avatar integration.

Provides genuine human lip-sync, eye blinking, nodding, facial expressions,
and hand gestures via WebRTC streaming (Tavus Free Tier: 25 free min/month).
Keeps TAVUS_API_KEY strictly on the backend.
"""

from __future__ import annotations

from typing import Any

import httpx

from core.config import Settings, get_settings, is_configured
from core.exceptions import AppError, ConfigurationError

TAVUS_API_BASE = "https://tavusapi.com/v2"


class TavusAvatarService:
    """Creates and ends real-time Tavus CVI video interview sessions."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def ensure_configured(self) -> None:
        missing: list[str] = []
        if not is_configured(self.settings.tavus_api_key):
            missing.append("TAVUS_API_KEY")
        if not is_configured(self.settings.tavus_replica_id) and not is_configured(
            self.settings.tavus_pal_id
        ):
            missing.append("TAVUS_REPLICA_ID (or TAVUS_PAL_ID)")
        if missing:
            raise ConfigurationError(
                message=(
                    "Tavus CVI real-time avatar is not configured. Sign up free at "
                    "https://www.tavus.io (25 free min/month) and add the required variables "
                    "to backend/.env."
                ),
                missing_vars=missing,
            )

    async def create_conversation(self, business_context: dict[str, Any]) -> dict[str, str]:
        """Start a live WebRTC video conversation tailored to the business context."""
        self.ensure_configured()

        business_name = business_context.get("business_name") or "our product"
        category = business_context.get("category") or "Business"
        description = business_context.get("description") or ""
        audience = business_context.get("target_audience") or "prospective customers"
        tone = business_context.get("tone") or "Conversational"
        language = business_context.get("language") or "English"

        conversational_context = (
            f"You are Maya, a warm, natural, friendly video interviewer recording a "
            f"customer testimonial for {business_name} ({category}). "
            f"About the product: {description}. "
            f"Target audience: {audience}. Tone: {tone}. Language: {language}. "
            "Ask concise, empathetic follow-up questions one at a time covering: "
            "their challenge before using the product, why they chose it, a memorable "
            "turning point, concrete results/numbers, and who they would recommend it to. "
            "Keep each question under 25 words and respond warmly like a real human host."
        )
        custom_greeting = (
            f"Hi! Thanks so much for chatting with me today about {business_name}. "
            "To start, what challenge were you hoping to solve before you tried it?"
        )

        payload: dict[str, Any] = {
            "conversational_context": conversational_context,
            "custom_greeting": custom_greeting,
            "conversation_name": f"Testimonial — {business_name}"[:100],
        }
        if is_configured(self.settings.tavus_pal_id):
            payload["pal_id"] = self.settings.tavus_pal_id.strip()
        if is_configured(self.settings.tavus_replica_id):
            payload["replica_id"] = self.settings.tavus_replica_id.strip()

        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(
                f"{TAVUS_API_BASE}/conversations",
                headers={
                    "Content-Type": "application/json",
                    "x-api-key": self.settings.tavus_api_key,
                },
                json=payload,
            )

        if response.status_code in (401, 403):
            raise AppError(
                message="Tavus rejected the configured TAVUS_API_KEY.",
                status_code=502,
                error_code="avatar_auth_failed",
            )
        if response.status_code >= 400:
            raise AppError(
                message="Tavus failed to create a live avatar conversation.",
                status_code=502,
                error_code="avatar_provider_error",
            )

        data = response.json()
        conversation_id = str(data.get("conversation_id", ""))
        conversation_url = str(data.get("conversation_url", ""))
        if not conversation_id or not conversation_url:
            raise AppError(
                message="Tavus returned an incomplete conversation payload.",
                status_code=502,
                error_code="avatar_malformed_response",
            )

        return {
            "conversation_id": conversation_id,
            "conversation_url": conversation_url,
            "status": str(data.get("status", "active")),
        }

    async def end_conversation(self, conversation_id: str) -> None:
        """End a live Tavus conversation immediately to save free minutes."""
        self.ensure_configured()
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                f"{TAVUS_API_BASE}/conversations/{conversation_id}/end",
                headers={"x-api-key": self.settings.tavus_api_key},
            )
        if response.status_code >= 400 and response.status_code != 404:
            raise AppError(
                message="Failed to end the live Tavus conversation.",
                status_code=502,
                error_code="avatar_provider_error",
            )
