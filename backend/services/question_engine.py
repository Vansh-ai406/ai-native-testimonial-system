"""Autonomous interview question engine powered by Google Gemini Flash.

Uses Gemini's REST generateContent endpoint directly via httpx for minimal
dependencies and transparent error handling. Never returns fabricated fallback
questions when the API key is missing or the upstream call fails.
"""

from __future__ import annotations

import json
import logging
from typing import Any

import httpx
from pydantic import BaseModel, Field, ValidationError

from core.config import Settings, get_settings, is_configured
from core.exceptions import AppError, ConfigurationError

logger = logging.getLogger("voxareel.gemini")

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
_FALLBACK_GEMINI_MODELS = ("gemini-3-flash-preview", "gemini-flash-lite-latest")

INTERVIEW_STAGES = (
    "intro_and_problem",
    "evaluation_and_choice",
    "turning_point_experience",
    "measurable_results",
    "recommendation_wrapup",
)


class GeneratedQuestion(BaseModel):
    """Structured JSON output guaranteed by Gemini responseSchema."""

    question: str = Field(..., min_length=8, max_length=400)
    rationale: str = Field(..., min_length=4, max_length=300)
    should_end: bool = False
    stage: str = "intro_and_problem"


class ConversationTurn(BaseModel):
    """Single Q&A exchange passed into Gemini for context continuity."""

    question: str
    answer: str


_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "question": {
            "type": "STRING",
            "description": "One natural, concise spoken interview question.",
        },
        "rationale": {
            "type": "STRING",
            "description": "Brief internal reason this question advances the testimonial story.",
        },
        "should_end": {
            "type": "BOOLEAN",
            "description": "True only when enough compelling testimonial material has been gathered.",
        },
        "stage": {
            "type": "STRING",
            "description": "Current storytelling stage.",
        },
    },
    "required": ["question", "rationale", "should_end", "stage"],
}


def _extract_json_object(raw_text: str) -> str:
    """Extract the first balanced top-level JSON object from model output."""
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`").removeprefix("json").strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        return cleaned[start : end + 1]
    return cleaned


class GeminiQuestionEngine:
    """Generates dynamic, non-repetitive interview questions using Gemini Flash."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def ensure_configured(self) -> None:
        if not is_configured(self.settings.gemini_api_key):
            raise ConfigurationError(
                message=(
                    "Google Gemini API key is missing or still a placeholder. "
                    "Obtain a free key from https://aistudio.google.com and set "
                    "GEMINI_API_KEY in backend/.env."
                ),
                missing_vars=["GEMINI_API_KEY"],
            )

    def _build_system_prompt(self, context: dict[str, Any]) -> str:
        return (
            "You are an empathetic, skilled documentary video interviewer conducting a "
            "short customer testimonial interview destined for 9:16 vertical social reels.\n"
            f"Business Name: {context.get('business_name', 'Unknown')}\n"
            f"Category: {context.get('category', 'General')}\n"
            f"Product/Service: {context.get('description', '')}\n"
            f"Target Audience: {context.get('target_audience', '')}\n"
            f"Tone: {context.get('tone', 'Conversational')}\n"
            f"Language: {context.get('language', 'English')}\n\n"
            "Rules:\n"
            "- Ask exactly ONE clear, conversational question (max 28 words).\n"
            "- Respond in the requested interview language.\n"
            "- Never repeat or paraphrase a question that has already been asked.\n"
            "- Reference concrete details from the customer's previous answer.\n"
            "- Guide naturally through: problem before -> why they switched -> turning point -> "
            "concrete results -> who they'd recommend it to.\n"
            "- Return strictly valid JSON matching the schema."
        )

    async def _call_gemini(self, system_prompt: str, user_prompt: str) -> GeneratedQuestion:
        self.ensure_configured()
        models_to_try: list[str] = [self.settings.gemini_model]
        for candidate in _FALLBACK_GEMINI_MODELS:
            if candidate not in models_to_try:
                models_to_try.append(candidate)

        payload: dict[str, Any] = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.65,
                "maxOutputTokens": 1536,
                "responseMimeType": "application/json",
                "responseSchema": _RESPONSE_SCHEMA,
            },
        }

        last_status: int | None = None
        last_error: AppError | None = None

        async with httpx.AsyncClient(timeout=20.0) as client:
            for model in models_to_try:
                url = f"{GEMINI_API_BASE}/{model}:generateContent"
                try:
                    resp = await client.post(
                        url,
                        params={"key": self.settings.gemini_api_key},
                        json=payload,
                    )
                except httpx.TimeoutException:
                    logger.warning("Gemini model %s timed out; trying fallback.", model)
                    last_error = AppError(
                        message="Gemini API timed out while generating the next question.",
                        status_code=504,
                        error_code="ai_provider_timeout",
                    )
                    continue
                except httpx.HTTPError as exc:
                    raise AppError(
                        message="Unable to reach the Google Gemini API.",
                        status_code=502,
                        error_code="ai_provider_unreachable",
                    ) from exc

                if resp.status_code == 429:
                    last_status = 429
                    last_error = AppError(
                        message="Gemini API rate limit or quota reached. Please try again shortly.",
                        status_code=429,
                        error_code="ai_rate_limited",
                    )
                    logger.warning("Gemini model %s rate-limited (429); trying fallback.", model)
                    continue

                if resp.status_code in (401, 403):
                    raise AppError(
                        message="Gemini API rejected the configured GEMINI_API_KEY.",
                        status_code=502,
                        error_code="ai_auth_failed",
                    )

                if resp.status_code in (404, 500, 502, 503, 504):
                    last_status = resp.status_code
                    logger.warning(
                        "Gemini model %s returned HTTP %s; trying fallback.",
                        model,
                        resp.status_code,
                    )
                    continue

                if resp.status_code != 200:
                    last_status = resp.status_code
                    break

                # Parse & validate structured JSON; retry next model if empty/malformed.
                data = resp.json()
                raw_text = (
                    data.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                ).strip()
                if not raw_text:
                    logger.warning("Gemini model %s returned empty text; trying fallback.", model)
                    last_error = AppError(
                        message="Gemini returned an empty response.",
                        status_code=502,
                        error_code="ai_empty_response",
                    )
                    continue

                try:
                    extracted = _extract_json_object(raw_text)
                    parsed = json.loads(extracted)
                    return GeneratedQuestion.model_validate(parsed)
                except (json.JSONDecodeError, ValidationError):
                    logger.warning(
                        "Gemini model %s returned malformed JSON; trying fallback.",
                        model,
                    )
                    last_error = AppError(
                        message="Gemini returned malformed structured JSON.",
                        status_code=502,
                        error_code="ai_malformed_response",
                    )
                    continue

        if last_error is not None and (last_status is None or last_status == 429):
            raise last_error
        detail = f" (HTTP {last_status})" if last_status else ""
        raise AppError(
            message=(
                f"Gemini API temporarily unavailable{detail}. "
                "Please click Done Answering again in a few seconds."
            ),
            status_code=502,
            error_code="ai_provider_error",
        )

    async def generate_opening_question(self, business_context: dict[str, Any]) -> GeneratedQuestion:
        """Generate a warm, context-aware opening question."""
        system_prompt = self._build_system_prompt(business_context)
        user_prompt = (
            "Generate the very first opening question for the interview. "
            "Make the guest comfortable and invite them to briefly share the challenge "
            "they faced before using the product or service. Set should_end to false "
            "and stage to 'intro_and_problem'."
        )
        result = await self._call_gemini(system_prompt, user_prompt)
        result.should_end = False
        result.stage = result.stage or INTERVIEW_STAGES[0]
        return result

    async def generate_next_question(
        self,
        *,
        business_context: dict[str, Any],
        history: list[ConversationTurn],
        latest_answer: str,
        current_index: int,
        max_questions: int,
    ) -> GeneratedQuestion:
        """Generate the next contextual follow-up question or end gracefully."""
        if current_index >= max_questions:
            return GeneratedQuestion(
                question="Thank you for sharing your story — that wraps up our interview!",
                rationale="Configured maximum question limit reached.",
                should_end=True,
                stage="completed",
            )

        history_lines = []
        for idx, turn in enumerate(history, start=1):
            history_lines.append(f"Q{idx}: {turn.question}\nA{idx}: {turn.answer}")
        history_block = "\n".join(history_lines) if history_lines else "(Opening answer only)"

        remaining = max_questions - current_index
        system_prompt = self._build_system_prompt(business_context)
        user_prompt = (
            f"Interview progress: {current_index}/{max_questions} questions asked "
            f"({remaining} remaining).\n\n"
            f"Previous conversation (DO NOT repeat these questions):\n{history_block}\n\n"
            f"Most recent customer answer:\n{latest_answer}\n\n"
            "Generate the next natural follow-up question, or set should_end to true "
            "if we already have problem, transformation, concrete result, and recommendation."
        )
        result = await self._call_gemini(system_prompt, user_prompt)

        # Guard against near-duplicate questions returned by the model.
        prior_questions = {t.question.strip().lower() for t in history}
        if result.question.strip().lower() in prior_questions:
            raise AppError(
                message="AI interviewer generated a duplicate question. Please retry.",
                status_code=502,
                error_code="ai_duplicate_question",
            )

        if current_index + 1 >= max_questions and not result.should_end:
            result.should_end = False  # Let this final question still be asked.
        return result
