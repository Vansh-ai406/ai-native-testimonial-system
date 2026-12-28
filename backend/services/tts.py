"""Modular Text-to-Speech service supporting Edge TTS (default) and ElevenLabs."""

from __future__ import annotations

import re
from abc import ABC, abstractmethod

import httpx

from core.config import Settings, get_settings, is_configured
from core.exceptions import AppError, ConfigurationError, ValidationDomainError

_SAFE_VOICE_PATTERN = re.compile(r"^[A-Za-z0-9_-]{3,80}$")


def validate_voice_name(voice: str) -> str:
    """Allow only safe alphanumeric/hyphen/underscore voice identifiers."""
    cleaned = voice.strip()
    if not _SAFE_VOICE_PATTERN.match(cleaned):
        raise ValidationDomainError(f"Invalid TTS voice identifier '{cleaned}'.")
    return cleaned


class TTSProvider(ABC):
    """Abstract base class so TTS providers can be swapped cleanly."""

    @abstractmethod
    async def synthesize(self, text: str, voice: str | None = None) -> tuple[bytes, str, str]:
        """Return (audio_bytes, media_type, voice_used)."""


class EdgeTTSProvider(TTSProvider):
    """Free neural TTS backed by Microsoft Edge Multilingual Neural voices.

    Defaults to en-US-AvaMultilingualNeural with slightly relaxed conversational
    prosody (rate='-5%', pitch='-1Hz') so questions sound warm and human.
    """

    def __init__(
        self,
        default_voice: str = "en-US-AvaMultilingualNeural",
        rate: str = "-5%",
        pitch: str = "-1Hz",
    ) -> None:
        self.default_voice = default_voice
        self.rate = rate
        self.pitch = pitch

    async def synthesize(self, text: str, voice: str | None = None) -> tuple[bytes, str, str]:
        selected_voice = validate_voice_name(voice or self.default_voice)
        try:
            import edge_tts
        except ImportError as exc:
            raise ConfigurationError(
                message="edge-tts package is not installed. Run: pip install edge-tts",
                missing_vars=[],
            ) from exc

        try:
            communicator = edge_tts.Communicate(
                text=text,
                voice=selected_voice,
                rate=self.rate,
                pitch=self.pitch,
            )
            chunks: list[bytes] = []
            async for chunk in communicator.stream():
                if chunk.get("type") == "audio" and chunk.get("data"):
                    chunks.append(chunk["data"])
            audio = b"".join(chunks)
        except Exception as exc:
            raise AppError(
                message="Edge TTS failed to synthesize audio.",
                status_code=502,
                error_code="tts_provider_error",
            ) from exc

        if not audio:
            raise AppError(
                message="Edge TTS returned empty audio.",
                status_code=502,
                error_code="tts_empty_audio",
            )
        return audio, "audio/mpeg", selected_voice


class ElevenLabsTTSProvider(TTSProvider):
    """Optional ElevenLabs TTS provider (requires ELEVENLABS_API_KEY)."""

    def __init__(self, api_key: str, default_voice_id: str = "21m00Tcm4TlvDq8ikWAM") -> None:
        self.api_key = api_key
        self.default_voice_id = default_voice_id

    async def synthesize(self, text: str, voice: str | None = None) -> tuple[bytes, str, str]:
        if not is_configured(self.api_key):
            raise ConfigurationError(
                message=(
                    "ElevenLabs TTS is selected but ELEVENLABS_API_KEY is missing. "
                    "Set ELEVENLABS_API_KEY in backend/.env or switch TTS_PROVIDER=edge_tts."
                ),
                missing_vars=["ELEVENLABS_API_KEY"],
            )

        voice_id = validate_voice_name(voice or self.default_voice_id)
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                url,
                json={"text": text, "model_id": "eleven_multilingual_v2"},
                headers={
                    "xi-api-key": self.api_key,
                    "Accept": "audio/mpeg",
                    "Content-Type": "application/json",
                },
            )
        if response.status_code >= 400:
            raise AppError(
                message="ElevenLabs API failed to synthesize audio.",
                status_code=502,
                error_code="tts_provider_error",
            )
        return response.content, "audio/mpeg", voice_id


def get_tts_provider(settings: Settings | None = None) -> TTSProvider:
    """Factory returning the configured TTS provider instance."""
    cfg = settings or get_settings()
    provider_name = cfg.tts_provider.strip().lower()
    if provider_name == "elevenlabs":
        return ElevenLabsTTSProvider(api_key=cfg.elevenlabs_api_key)
    return EdgeTTSProvider(default_voice=cfg.edge_tts_voice)
