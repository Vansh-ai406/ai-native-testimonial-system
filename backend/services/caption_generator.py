"""SRT and styled ASS subtitle generator aligned to edited video timelines."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from services.silence_detector import TimeRange
from services.stt import WordTimestamp


@dataclass(frozen=True)
class CaptionChunk:
    text: str
    start_sec: float
    end_sec: float


def format_srt_timestamp(seconds: float) -> str:
    """Format seconds as HH:MM:SS,mmm."""
    safe = max(0.0, seconds)
    total_ms = int(round(safe * 1000))
    hours, rem = divmod(total_ms, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    secs, ms = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"


def format_ass_timestamp(seconds: float) -> str:
    """Format seconds as H:MM:SS.cc (centiseconds)."""
    safe = max(0.0, seconds)
    total_cs = int(round(safe * 100))
    hours, rem = divmod(total_cs, 360_000)
    minutes, rem = divmod(rem, 6_000)
    secs, cs = divmod(rem, 100)
    return f"{hours}:{minutes:02d}:{secs:02d}.{cs:02d}"


def remap_words_to_edited_timeline(
    words: list[WordTimestamp],
    kept_segments: list[TimeRange],
) -> list[WordTimestamp]:
    """Map word timestamps from the raw recording onto the trimmed output timeline."""
    remapped: list[WordTimestamp] = []
    output_offset = 0.0
    for seg in kept_segments:
        for w in words:
            if w.end_sec <= seg.start_sec or w.start_sec >= seg.end_sec:
                continue
            clipped_start = max(w.start_sec, seg.start_sec)
            clipped_end = min(w.end_sec, seg.end_sec)
            remapped.append(
                WordTimestamp(
                    word=w.word,
                    start_sec=output_offset + (clipped_start - seg.start_sec),
                    end_sec=output_offset + (clipped_end - seg.start_sec),
                    confidence=w.confidence,
                    speaker=w.speaker,
                )
            )
        output_offset += seg.duration_sec
    return remapped


def group_words_into_captions(
    words: list[WordTimestamp],
    *,
    max_words: int = 5,
    max_chars: int = 34,
) -> list[CaptionChunk]:
    """Group word timestamps into concise, vertical-reel-friendly subtitle chunks."""
    if not words:
        return []
    chunks: list[CaptionChunk] = []
    bucket: list[WordTimestamp] = []
    char_count = 0

    def flush() -> None:
        nonlocal bucket, char_count
        if not bucket:
            return
        chunks.append(
            CaptionChunk(
                text=" ".join(item.word for item in bucket),
                start_sec=bucket[0].start_sec,
                end_sec=max(bucket[-1].end_sec, bucket[0].start_sec + 0.15),
            )
        )
        bucket = []
        char_count = 0

    for item in words:
        projected = char_count + len(item.word) + (1 if bucket else 0)
        if bucket and (len(bucket) >= max_words or projected > max_chars):
            flush()
        bucket.append(item)
        char_count += len(item.word) + (1 if len(bucket) > 1 else 0)
        if item.word.endswith((".", "?", "!")):
            flush()

    flush()
    return chunks


def render_srt(chunks: list[CaptionChunk]) -> str:
    """Serialize caption chunks into valid SRT text."""
    blocks: list[str] = []
    for idx, chunk in enumerate(chunks, start=1):
        blocks.append(
            f"{idx}\n"
            f"{format_srt_timestamp(chunk.start_sec)} --> {format_srt_timestamp(chunk.end_sec)}\n"
            f"{chunk.text}\n"
        )
    return "\n".join(blocks)


def render_ass(
    chunks: list[CaptionChunk],
    *,
    width: int = 1080,
    height: int = 1920,
    font_size: int = 64,
    margin_v: int = 340,
    primary_color: str = "&H00FFFFFF",
    outline_color: str = "&H000A0A14",
) -> str:
    """Serialize caption chunks into styled ASS subtitles safe for 9:16 Reels UI."""
    header = (
        "[Script Info]\n"
        "ScriptType: v4.00+\n"
        f"PlayResX: {width}\n"
        f"PlayResY: {height}\n"
        "ScaledBorderAndShadow: yes\n\n"
        "[V4+ Styles]\n"
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, "
        "OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, "
        "ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, "
        "MarginR, MarginV, Encoding\n"
        f"Style: ReelCaption,Arial,{font_size},{primary_color},&H0060A5FA,"
        f"{outline_color},&H80000000,1,0,0,0,100,100,0,0,1,5,2,2,80,80,{margin_v},1\n\n"
        "[Events]\n"
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    )
    events: list[str] = []
    for chunk in chunks:
        # Sanitize ASS control braces from transcript text.
        safe_text = chunk.text.replace("{", "(").replace("}", ")").replace("\n", " ")
        events.append(
            f"Dialogue: 0,{format_ass_timestamp(chunk.start_sec)},"
            f"{format_ass_timestamp(chunk.end_sec)},ReelCaption,,0,0,0,,{safe_text}"
        )
    return header + "\n".join(events) + "\n"


def write_caption_files(
    chunks: list[CaptionChunk],
    srt_path: Path,
    ass_path: Path,
    *,
    font_size: int = 64,
    margin_v: int = 340,
) -> tuple[Path, Path]:
    """Write SRT and ASS caption files safely to disk."""
    srt_path.write_text(render_srt(chunks), encoding="utf-8")
    ass_path.write_text(
        render_ass(chunks, font_size=font_size, margin_v=margin_v),
        encoding="utf-8",
    )
    return srt_path, ass_path
