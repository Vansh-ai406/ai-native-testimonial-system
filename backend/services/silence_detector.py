"""Configurable silence and filler-word detection protecting natural speech."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from services.stt import WordTimestamp

DEFAULT_FILLER_WORDS = frozenset({"um", "uh", "erm", "uhm", "hmm", "ah"})
_STRIP_PUNCT_RE = re.compile(r"^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$")


@dataclass(frozen=True)
class TimeRange:
    start_sec: float
    end_sec: float

    @property
    def duration_sec(self) -> float:
        return max(0.0, self.end_sec - self.start_sec)


@dataclass(frozen=True)
class SilenceConfig:
    """All thresholds remain configurable so natural pacing is preserved."""

    min_silence_ms: int = 750
    silence_thresh_db: float = -38.0
    pad_ms: int = 160
    min_segment_sec: float = 0.25


def merge_ranges(ranges: list[TimeRange]) -> list[TimeRange]:
    """Sort and merge overlapping or touching time intervals."""
    valid = [r for r in ranges if r.end_sec > r.start_sec]
    if not valid:
        return []
    ordered = sorted(valid, key=lambda r: (r.start_sec, r.end_sec))
    merged: list[TimeRange] = [ordered[0]]
    for current in ordered[1:]:
        last = merged[-1]
        if current.start_sec <= last.end_sec:
            merged[-1] = TimeRange(last.start_sec, max(last.end_sec, current.end_sec))
        else:
            merged.append(current)
    return merged


def subtract_ranges(total_duration_sec: float, removed: list[TimeRange]) -> list[TimeRange]:
    """Return kept intervals inside [0, total_duration_sec] after subtracting removed ranges."""
    if total_duration_sec <= 0:
        return []
    merged_removed = merge_ranges(removed)
    kept: list[TimeRange] = []
    cursor = 0.0
    for gap in merged_removed:
        start = max(0.0, min(total_duration_sec, gap.start_sec))
        end = max(0.0, min(total_duration_sec, gap.end_sec))
        if start > cursor:
            kept.append(TimeRange(cursor, start))
        cursor = max(cursor, end)
    if cursor < total_duration_sec:
        kept.append(TimeRange(cursor, total_duration_sec))
    return kept


def compute_speech_segments(
    total_duration_sec: float,
    silent_ranges: list[TimeRange],
    config: SilenceConfig | None = None,
) -> list[TimeRange]:
    """Convert detected silence ranges into padded speech segments safe to concatenate.

    - Ignores silences shorter than `min_silence_ms`.
    - Shrinks each removed silence inward by `pad_ms` on both ends so words are never clipped.
    - Preserves full original video if aggressive settings would erase everything.
    """
    cfg = config or SilenceConfig()
    if total_duration_sec <= 0:
        return []

    min_silence_sec = cfg.min_silence_ms / 1000.0
    pad_sec = cfg.pad_ms / 1000.0

    trimmable: list[TimeRange] = []
    for sil in silent_ranges:
        if sil.duration_sec < min_silence_sec:
            continue
        inner_start = sil.start_sec + pad_sec
        inner_end = sil.end_sec - pad_sec
        if inner_end > inner_start:
            trimmable.append(TimeRange(inner_start, inner_end))

    kept = subtract_ranges(total_duration_sec, trimmable)
    filtered = [seg for seg in kept if seg.duration_sec >= cfg.min_segment_sec]
    if not filtered:
        return [TimeRange(0.0, total_duration_sec)]
    return merge_ranges(filtered)


def find_filler_word_ranges(
    words: list[WordTimestamp],
    filler_words: frozenset[str] = DEFAULT_FILLER_WORDS,
) -> list[TimeRange]:
    """Detect standalone vocal filler tokens ('um', 'uh', etc.) from word timestamps."""
    ranges: list[TimeRange] = []
    for item in words:
        normalized = _STRIP_PUNCT_RE.sub("", item.word).lower()
        if normalized in filler_words and item.end_sec > item.start_sec:
            ranges.append(TimeRange(item.start_sec, item.end_sec))
    return merge_ranges(ranges)


def detect_silence_ranges_pydub(
    audio_path: Path,
    config: SilenceConfig | None = None,
) -> tuple[float, list[TimeRange]]:
    """Analyze a WAV/audio file using Pydub and return (duration_sec, silent_ranges)."""
    from pydub import AudioSegment
    from pydub.silence import detect_silence

    cfg = config or SilenceConfig()
    audio = AudioSegment.from_file(str(audio_path))
    duration_sec = len(audio) / 1000.0
    raw_silences = detect_silence(
        audio,
        min_silence_len=cfg.min_silence_ms,
        silence_thresh=cfg.silence_thresh_db,
    )
    ranges = [TimeRange(start_ms / 1000.0, end_ms / 1000.0) for start_ms, end_ms in raw_silences]
    return duration_sec, ranges
