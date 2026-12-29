"""Unit tests for Phase 5 STT, silence detection, captions, and FFmpeg editor."""

from pathlib import Path
from unittest.mock import patch

import pytest

from core.config import Settings
from core.exceptions import ConfigurationError, ValidationDomainError
from services.caption_generator import (
    format_ass_timestamp,
    format_srt_timestamp,
    group_words_into_captions,
    remap_words_to_edited_timeline,
    render_ass,
    render_srt,
)
from services.silence_detector import (
    SilenceConfig,
    TimeRange,
    compute_speech_segments,
    find_filler_word_ranges,
    merge_ranges,
)
from services.stt import (
    DeepgramSTTProvider,
    GroqSTTProvider,
    WordTimestamp,
    get_stt_provider,
)
from services.video_editor import (
    RenderOptions,
    build_extract_audio_cmd,
    build_render_reel_cmd,
    build_shortened_master_cmd,
    ensure_ffmpeg_available,
    managed_temp_dir,
)


def test_stt_factory_and_groq_parser() -> None:
    provider = get_stt_provider(Settings(stt_provider="groq", groq_api_key="test"))
    assert isinstance(provider, GroqSTTProvider)

    parsed = provider.parse_response(
        {
            "text": "Hello world.",
            "language": "en",
            "words": [
                {"word": "Hello", "start": 0.1, "end": 0.4},
                {"word": "world.", "start": 0.5, "end": 0.9},
            ],
        }
    )
    assert parsed.provider == "groq"
    assert len(parsed.words) == 2
    assert parsed.words[1].end_sec == 0.9


def test_deepgram_parser_extracts_confidence_and_speakers() -> None:
    provider = DeepgramSTTProvider(api_key="test")
    parsed = provider.parse_response(
        {
            "results": {
                "channels": [
                    {
                        "detected_language": "en",
                        "alternatives": [
                            {
                                "transcript": "Great product.",
                                "confidence": 0.98,
                                "words": [
                                    {
                                        "word": "great",
                                        "punctuated_word": "Great",
                                        "start": 0.0,
                                        "end": 0.3,
                                        "confidence": 0.99,
                                        "speaker": 0,
                                    }
                                ],
                            }
                        ],
                    }
                ]
            }
        }
    )
    assert parsed.provider == "deepgram"
    assert parsed.confidence == 0.98
    assert parsed.words[0].speaker == "speaker_0"
    assert parsed.words[0].word == "Great"


def test_merge_and_speech_segments_protect_word_boundaries() -> None:
    merged = merge_ranges([TimeRange(1.0, 3.0), TimeRange(2.5, 4.0)])
    assert merged == [TimeRange(1.0, 4.0)]

    # 2.0s silence at [3.0, 5.0] with 0.2s padding removes only [3.2, 4.8]
    segments = compute_speech_segments(
        total_duration_sec=8.0,
        silent_ranges=[TimeRange(3.0, 5.0), TimeRange(6.0, 6.4)],  # 0.4s ignored!
        config=SilenceConfig(min_silence_ms=750, pad_ms=200),
    )
    assert len(segments) == 2
    assert segments[0].start_sec == pytest.approx(0.0)
    assert segments[0].end_sec == pytest.approx(3.2)
    assert segments[1].start_sec == pytest.approx(4.8)
    assert segments[1].end_sec == pytest.approx(8.0)


def test_filler_detection_matches_standalone_tokens_only() -> None:
    words = [
        WordTimestamp(word="Um,", start_sec=0.0, end_sec=0.3),
        WordTimestamp(word="umbrella", start_sec=0.4, end_sec=0.8),
        WordTimestamp(word="uh", start_sec=1.0, end_sec=1.2),
        WordTimestamp(word="works!", start_sec=1.3, end_sec=1.7),
    ]
    fillers = find_filler_word_ranges(words)
    assert fillers == [TimeRange(0.0, 0.3), TimeRange(1.0, 1.2)]


def test_caption_remapping_and_srt_ass_rendering() -> None:
    words = [
        WordTimestamp(word="We", start_sec=0.5, end_sec=0.7),
        WordTimestamp(word="saved", start_sec=0.8, end_sec=1.1),
        WordTimestamp(word="hours.", start_sec=4.0, end_sec=4.4),
    ]
    # Keep [0, 2] and [3.5, 5.0] -> offset shift of 1.5s on second segment
    remapped = remap_words_to_edited_timeline(
        words,
        [TimeRange(0.0, 2.0), TimeRange(3.5, 5.0)],
    )
    assert remapped[2].start_sec == pytest.approx(2.5)
    assert remapped[2].end_sec == pytest.approx(2.9)

    chunks = group_words_into_captions(remapped, max_words=5)
    assert len(chunks) == 1
    assert format_srt_timestamp(2.5) == "00:00:02,500"
    assert format_ass_timestamp(2.5) == "0:00:02.50"

    srt = render_srt(chunks)
    ass = render_ass(chunks)
    assert "00:00:00,500 --> 00:00:02,900" in srt
    assert "PlayResY: 1920" in ass
    assert "We saved hours." in ass


def test_ffmpeg_commands_are_safe_and_vertical_9x16(tmp_path: Path) -> None:
    extract_cmd = build_extract_audio_cmd(tmp_path / "in.webm", tmp_path / "out.wav")
    assert extract_cmd[0] == "ffmpeg"
    assert "pcm_s16le" in extract_cmd

    ass_file = tmp_path / "captions.ass"
    music_file = tmp_path / "bed.mp3"
    render_cmd = build_render_reel_cmd(
        tmp_path / "in.webm",
        tmp_path / "reel.mp4",
        [TimeRange(0.0, 2.5), TimeRange(4.0, 8.0)],
        RenderOptions(caption_ass_path=ass_file, music_path=music_file),
    )
    filter_idx = render_cmd.index("-filter_complex")
    graph = render_cmd[filter_idx + 1]
    assert "concat=n=2:v=1:a=1" in graph
    assert "boxblur=" in graph
    assert "loudnorm=" in graph
    assert "amix=inputs=2" in graph
    assert "ass=" in graph
    assert "libx264" in render_cmd
    assert "+faststart" in render_cmd


def test_build_render_cmd_rejects_empty_segments(tmp_path: Path) -> None:
    with pytest.raises(ValidationDomainError):
        build_render_reel_cmd(tmp_path / "in.webm", tmp_path / "out.mp4", [])


def test_ensure_ffmpeg_raises_clear_503_when_missing() -> None:
    with patch("services.video_editor.shutil.which", return_value=None):
        with pytest.raises(ConfigurationError) as exc_info:
            ensure_ffmpeg_available()
    assert exc_info.value.status_code == 503
    assert "FFMPEG_BINARY" in exc_info.value.details["missing_env_vars"]


def test_managed_temp_dir_cleans_up_files(tmp_path: Path) -> None:
    work = tmp_path / "job-work"
    with managed_temp_dir(work) as created:
        (created / "temp.wav").write_bytes(b"123")
        assert (created / "temp.wav").exists()
    assert not work.exists()


def test_build_shortened_master_cmd_trims_and_concats_compact_mp4(tmp_path: Path) -> None:
    cmd = build_shortened_master_cmd(
        tmp_path / "raw.webm",
        tmp_path / "shortened_master.mp4",
        [TimeRange(0.0, 4.0), TimeRange(8.5, 14.0)],
    )
    assert cmd[0] == "ffmpeg"
    graph = cmd[cmd.index("-filter_complex") + 1]
    assert "concat=n=2:v=1:a=1" in graph
    assert "libx264" in cmd
    assert "+faststart" in cmd
    assert "128k" in cmd
