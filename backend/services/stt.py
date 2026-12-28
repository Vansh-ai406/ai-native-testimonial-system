"""Replaceable Speech-to-Text (STT) service supporting Groq and Deepgram."""

from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any

import httpx
from pydantic import BaseModel, Field

from core.config import Settings, get_settings, is_configured
from core.exceptions import AppError, ConfigurationError, ValidationDomainError


class WordTimestamp(BaseModel):
    word: str
    start_sec: float = Field(..., ge=0.0)
    end_sec: float = Field(..., ge=0.0)
    confidence: float | None = None
    speaker: str | None = None


class SpeakerSegment(BaseModel):
    speaker: str
    start_sec: float
    end_sec: float
    text: str


class TranscriptResult(BaseModel):
    text: str
    words: list[WordTimestamp] = Field(default_factory=list)
    speaker_segments: list[SpeakerSegment] = Field(default_factory=list)
    confidence: float | None = None
    language: str | None = None
    provider: str


class STTProvider(ABC):
    """Abstract interface so STT providers can be swapped without changing pipeline code."""

    @abstractmethod
    async def transcribe(self, audio_path: Path, language: str | None = None) -> TranscriptResult:
        """Transcribe an audio file and return structured transcript + word timestamps."""


class GroqSTTProvider(STTProvider):
    """Groq Whisper API (fast, free tier, returns word-level timestamps)."""

    def __init__(self, api_key: str, model: str = "whisper-large-v3-turbo") -> None:
        self.api_key = api_key
        self.model = model

    def parse_response(self, data: dict[str, Any]) -> TranscriptResult:
        words: list[WordTimestamp] = []
        for item in data.get("words") or []:
            token = str(item.get("word", "")).strip()
            if not token:
                continue
            words.append(
                WordTimestamp(
                    word=token,
                    start_sec=float(item.get("start", 0.0)),
                    end_sec=float(item.get("end", 0.0)),
                )
            )
        return TranscriptResult(
            text=str(data.get("text", "")).strip(),
            words=words,
            speaker_segments=[],
            confidence=None,
            language=data.get("language"),
            provider="groq",
        )

    async def transcribe(self, audio_path: Path, language: str | None = None) -> TranscriptResult:
        if not is_configured(self.api_key):
            raise ConfigurationError(
                message=(
                    "Groq STT is selected but GROQ_API_KEY is missing. "
                    "Create a free key at https://console.groq.com and set GROQ_API_KEY in backend/.env."
                ),
                missing_vars=["GROQ_API_KEY"],
            )
        if not audio_path.exists():
            raise ValidationDomainError("Audio file for transcription does not exist.")

        form_data: dict[str, Any] = {
            "model": self.model,
            "response_format": "verbose_json",
            "timestamp_granularities[]": ["word"],
        }
        if language:
            form_data["language"] = language[:2].lower()

        async with httpx.AsyncClient(timeout=120.0) as client:
            with audio_path.open("rb") as fh:
                response = await client.post(
                    "https://api.groq.com/openai/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    data=form_data,
                    files={"file": (audio_path.name, fh, "audio/wav")},
                )

        if response.status_code == 429:
            raise AppError("Groq STT rate limit exceeded.", status_code=429, error_code="stt_rate_limited")
        if response.status_code >= 400:
            raise AppError("Groq STT failed to transcribe audio.", status_code=502, error_code="stt_provider_error")

        return self.parse_response(response.json())


class DeepgramSTTProvider(STTProvider):
    """Deepgram Nova-2 API (word timestamps, confidence scores, speaker diarization)."""

    def __init__(self, api_key: str, model: str = "nova-2") -> None:
        self.api_key = api_key
        self.model = model

    def parse_response(self, data: dict[str, Any]) -> TranscriptResult:
        channels = data.get("results", {}).get("channels", [])
        alt = (channels[0].get("alternatives", [{}])[0]) if channels else {}
        words: list[WordTimestamp] = []
        for item in alt.get("words") or []:
            token = str(item.get("punctuated_word") or item.get("word") or "").strip()
            if not token:
                continue
            speaker_num = item.get("speaker")
            words.append(
                WordTimestamp(
                    word=token,
                    start_sec=float(item.get("start", 0.0)),
                    end_sec=float(item.get("end", 0.0)),
                    confidence=float(item["confidence"]) if item.get("confidence") is not None else None,
                    speaker=f"speaker_{speaker_num}" if speaker_num is not None else None,
                )
            )
        return TranscriptResult(
            text=str(alt.get("transcript", "")).strip(),
            words=words,
            speaker_segments=[],
            confidence=float(alt["confidence"]) if alt.get("confidence") is not None else None,
            language=channels[0].get("detected_language") if channels else None,
            provider="deepgram",
        )

    async def transcribe(self, audio_path: Path, language: str | None = None) -> TranscriptResult:
        if not is_configured(self.api_key):
            raise ConfigurationError(
                message=(
                    "Deepgram STT is selected but DEEPGRAM_API_KEY is missing. "
                    "Set DEEPGRAM_API_KEY in backend/.env or switch STT_PROVIDER=groq."
                ),
                missing_vars=["DEEPGRAM_API_KEY"],
            )
        if not audio_path.exists():
            raise ValidationDomainError("Audio file for transcription does not exist.")

        params: dict[str, str] = {
            "model": self.model,
            "smart_format": "true",
            "punctuate": "true",
            "diarize": "true",
        }
        if language:
            params["language"] = language[:2].lower()

        audio_bytes = audio_path.read_bytes()
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                "https://api.deepgram.com/v1/listen",
                params=params,
                headers={
                    "Authorization": f"Token {self.api_key}",
                    "Content-Type": "audio/wav",
                },
                content=audio_bytes,
            )

        if response.status_code == 429:
            raise AppError("Deepgram STT rate limit exceeded.", status_code=429, error_code="stt_rate_limited")
        if response.status_code >= 400:
            raise AppError("Deepgram STT failed to transcribe audio.", status_code=502, error_code="stt_provider_error")

        return self.parse_response(response.json())


def get_stt_provider(settings: Settings | None = None) -> STTProvider:
    """Factory returning the configured STT provider."""
    cfg = settings or get_settings()
    if cfg.stt_provider.strip().lower() == "deepgram":
        return DeepgramSTTProvider(api_key=cfg.deepgram_api_key)
    return GroqSTTProvider(api_key=cfg.groq_api_key)
