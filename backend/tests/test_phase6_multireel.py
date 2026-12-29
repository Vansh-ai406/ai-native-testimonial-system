"""Unit tests for Phase 6 multi-reel generation and job queuing."""

from unittest.mock import patch

from fastapi.testclient import TestClient

from core.config import Settings
from core.security import AuthenticatedUser, get_current_user, get_supabase_client
from main import app
from schemas.common import ReelStyle
from services.multi_reel_generator import (
    generate_all_reel_plans,
    score_sentence_impact,
    split_words_into_sentences,
)
from services.silence_detector import TimeRange
from services.stt import WordTimestamp

client = TestClient(app)


def _sample_words() -> list[WordTimestamp]:
    """Synthetic transcript spanning 4 distinct sentences with timestamps."""
    sentences = [
        (0.0, "Before switching we spent hours building reports every single week."),
        (10.0, "We evaluated several tools and chose this one for its simple setup."),
        (22.0, "In week one we saved 80% of our reporting time and cut errors."),
        (36.0, "I definitely recommend this to any team trying to grow faster!"),
    ]
    words: list[WordTimestamp] = []
    for start, text in sentences:
        cursor = start
        for token in text.split():
            words.append(WordTimestamp(word=token, start_sec=cursor, end_sec=cursor + 0.35))
            cursor += 0.42
    return words


def test_sentence_scoring_prefers_numeric_and_result_proof() -> None:
    bland = score_sentence_impact("Okay then we started using it on Monday.")
    strong = score_sentence_impact("We saved 80% of our time and cut 10 hours weekly!")
    assert strong > bland


def test_all_four_reel_styles_produce_genuinely_distinct_plans() -> None:
    words = _sample_words()
    speech_segments = [TimeRange(0.0, 44.0)]
    plans = generate_all_reel_plans(speech_segments, words, total_duration_sec=44.0)
    by_style = {plan.style: plan for plan in plans}

    assert set(by_style.keys()) == {
        ReelStyle.HOOK,
        ReelStyle.STORY,
        ReelStyle.MONTAGE,
        ReelStyle.TESTIMONIAL,
    }
    # Distinct zoom levels, caption sizes, and music volumes
    zooms = {p.render_options.ken_burns_zoom for p in plans}
    font_sizes = {p.caption_font_size for p in plans}
    music_levels = {p.render_options.music_volume_db for p in plans}
    assert len(zooms) == 4
    assert len(font_sizes) == 4
    assert len(music_levels) == 4

    # Hook opens on the highest-scoring impact sentence (around t=22s, not t=0s)
    assert by_style[ReelStyle.HOOK].segments[0].start_sec >= 20.0
    # Story starts chronologically from the beginning
    assert by_style[ReelStyle.STORY].segments[0].start_sec == 0.0
    # Hook is shorter than Story
    assert (
        by_style[ReelStyle.HOOK].estimated_duration_sec
        < by_style[ReelStyle.STORY].estimated_duration_sec
    )


def test_sparse_transcript_falls_back_to_preserving_original_speech() -> None:
    plans = generate_all_reel_plans(
        speech_segments=[TimeRange(0.0, 18.0)],
        words=[],
        total_duration_sec=18.0,
    )
    for plan in plans:
        assert len(plan.segments) == 1
        assert plan.segments[0] == TimeRange(0.0, 18.0)
        assert "Preserved original" in plan.selection_reason


def test_split_words_into_sentences_preserves_exact_words() -> None:
    words = _sample_words()
    sentences = split_words_into_sentences(words)
    assert len(sentences) == 4
    assert "80%" in sentences[2].text


def test_questions_ending_in_question_mark_are_penalized() -> None:
    question_score = score_sentence_impact("What challenge did you face before switching?")
    answer_score = score_sentence_impact("We saved 8 hours every week after switching.")
    assert question_score < 0
    assert answer_score > question_score


class _FakeSupabase:
    def __init__(self) -> None:
        self.updated_jobs: list[dict] = []

    async def select(self, table: str, **_kwargs):
        if table == "interview_sessions":
            return [{"id": "00000000-0000-0000-0000-000000000003", "status": "recorded"}]
        if table == "video_assets":
            return [
                {
                    "id": "asset-1",
                    "storage_bucket": "raw-recordings",
                    "storage_path": "u1/s1/clip.webm",
                }
            ]
        return []

    async def insert(self, table: str, payload: dict):
        if table == "processing_jobs":
            return {"id": "00000000-0000-0000-0000-000000000099", **payload}
        return payload

    async def update(self, _table: str, **_kwargs):
        self.updated_jobs.append(_kwargs)
        return None


def test_process_endpoint_queues_202_job_when_dependencies_ready() -> None:
    fake_sb = _FakeSupabase()
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        user_id="00000000-0000-0000-0000-000000000001",
        email="tester@example.com",
    )
    app.dependency_overrides[get_supabase_client] = lambda: fake_sb
    try:
        with (
            patch("api.process.ensure_ffmpeg_available", return_value=("ffmpeg", "ffprobe")),
            patch(
                "api.process.get_settings",
                return_value=Settings(stt_provider="groq", groq_api_key="real-test-key"),
            ),
            patch("api.process.run_pipeline_job", return_value=None),
        ):
            response = client.post("/api/v1/process/00000000-0000-0000-0000-000000000003")
        assert response.status_code == 202
        body = response.json()
        assert body["status"] == "queued"
        assert body["id"] == "00000000-0000-0000-0000-000000000099"
    finally:
        app.dependency_overrides.clear()
