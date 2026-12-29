"""Multi-reel generator creating 4 genuinely distinct 9:16 editing strategies.

Styles:
1. Hook        — Short, high-energy opener led by the boldest outcome statement.
2. Story       — Chronological before -> turning point -> outcome narrative arc.
3. Montage     — Fast-paced highlight cuts from non-adjacent moments.
4. Testimonial — Measured, executive trust cut focused on results & recommendation.

Never invents or rewrites customer words; falls back to preserving real speech
segments whenever transcript scoring is sparse or uncertain.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from schemas.common import ReelStyle
from services.silence_detector import SilenceConfig, TimeRange, merge_ranges
from services.stt import WordTimestamp
from services.video_editor import RenderOptions

_RESULT_KEYWORDS = frozenset(
    {
        "saved", "save", "faster", "hours", "minutes", "days", "weeks", "roi",
        "revenue", "growth", "increased", "reduced", "cut", "doubled", "tripled",
        "results", "result", "outcome", "recommend", "best", "love", "amazing",
        "easy", "simple", "switched", "before", "after", "finally", "team",
    }
)
_NUMBER_RE = re.compile(r"\b\d+(?:\.\d+)?%?\b")


@dataclass(frozen=True)
class ReelStyleConfig:
    style: ReelStyle
    title: str
    target_max_sec: float
    silence: SilenceConfig
    blur_strength: int
    ken_burns_zoom: float
    music_volume_db: float
    caption_font_size: int
    caption_margin_v: int
    caption_max_words: int


REEL_STYLE_CONFIGS: dict[ReelStyle, ReelStyleConfig] = {
    ReelStyle.HOOK: ReelStyleConfig(
        style=ReelStyle.HOOK,
        title="The Hook",
        target_max_sec=20.0,
        silence=SilenceConfig(min_silence_ms=400, silence_thresh_db=-37.0, pad_ms=110),
        blur_strength=28,
        ken_burns_zoom=1.08,
        music_volume_db=-20.0,
        caption_font_size=70,
        caption_margin_v=380,
        caption_max_words=4,
    ),
    ReelStyle.STORY: ReelStyleConfig(
        style=ReelStyle.STORY,
        title="The Story",
        target_max_sec=60.0,
        silence=SilenceConfig(min_silence_ms=800, silence_thresh_db=-39.0, pad_ms=180),
        blur_strength=30,
        ken_burns_zoom=1.03,
        music_volume_db=-25.0,
        caption_font_size=62,
        caption_margin_v=330,
        caption_max_words=6,
    ),
    ReelStyle.MONTAGE: ReelStyleConfig(
        style=ReelStyle.MONTAGE,
        title="The Montage",
        target_max_sec=35.0,
        silence=SilenceConfig(min_silence_ms=350, silence_thresh_db=-36.0, pad_ms=100),
        blur_strength=24,
        ken_burns_zoom=1.07,
        music_volume_db=-19.0,
        caption_font_size=68,
        caption_margin_v=370,
        caption_max_words=3,
    ),
    ReelStyle.TESTIMONIAL: ReelStyleConfig(
        style=ReelStyle.TESTIMONIAL,
        title="The Testimonial",
        target_max_sec=48.0,
        silence=SilenceConfig(min_silence_ms=700, silence_thresh_db=-38.0, pad_ms=160),
        blur_strength=26,
        ken_burns_zoom=1.02,
        music_volume_db=-27.0,
        caption_font_size=60,
        caption_margin_v=320,
        caption_max_words=6,
    ),
}


@dataclass(frozen=True)
class ScoredSentence:
    text: str
    start_sec: float
    end_sec: float
    score: float

    @property
    def time_range(self) -> TimeRange:
        return TimeRange(self.start_sec, self.end_sec)

    @property
    def duration_sec(self) -> float:
        return max(0.0, self.end_sec - self.start_sec)


@dataclass(frozen=True)
class ReelPlan:
    style: ReelStyle
    title: str
    segments: list[TimeRange]
    render_options: RenderOptions
    caption_font_size: int
    caption_margin_v: int
    caption_max_words: int
    selection_reason: str
    estimated_duration_sec: float


def score_sentence_impact(text: str) -> float:
    """Score a spoken sentence using transparent keyword & numeric proof cues.

    Strongly favors complete customer answer statements over AI interviewer questions
    (sentences ending with '?').
    """
    cleaned = text.strip()
    tokens = [t.strip(".,!?;:\"'()").lower() for t in cleaned.split()]
    if not tokens:
        return 0.0
    if cleaned.endswith("?"):
        # Avoid selecting the AI interviewer's question as a standalone highlight clip.
        return -5.0
    score = 0.0
    for token in tokens:
        if token in _RESULT_KEYWORDS:
            score += 2.0
    if _NUMBER_RE.search(cleaned):
        score += 3.0
    if "!" in cleaned:
        score += 0.8
    # Favor first-person customer testimonial phrasing
    first_person = sum(1 for t in tokens if t in {"i", "my", "we", "our", "me"})
    if first_person:
        score += min(2.0, first_person * 0.7)
    # Favor concise, punchy complete thoughts (6–24 words)
    if 6 <= len(tokens) <= 24:
        score += 1.5
    elif len(tokens) < 4:
        score -= 1.0
    return score


def split_words_into_sentences(words: list[WordTimestamp]) -> list[ScoredSentence]:
    """Group word timestamps into real spoken sentences without modifying words."""
    if not words:
        return []
    sentences: list[ScoredSentence] = []
    bucket: list[WordTimestamp] = []

    def flush() -> None:
        nonlocal bucket
        if not bucket:
            return
        text = " ".join(w.word for w in bucket).strip()
        start = bucket[0].start_sec
        end = max(bucket[-1].end_sec, start + 0.4)
        sentences.append(
            ScoredSentence(
                text=text,
                start_sec=start,
                end_sec=end,
                score=score_sentence_impact(text),
            )
        )
        bucket = []

    for idx, word in enumerate(words):
        bucket.append(word)
        ends_sentence = word.word.endswith((".", "?", "!"))
        big_gap = (
            idx + 1 < len(words) and (words[idx + 1].start_sec - word.end_sec) >= 1.2
        )
        if ends_sentence or big_gap or len(bucket) >= 28:
            flush()
    flush()
    return sentences


def _cap_segments_chronologically(segments: list[TimeRange], max_sec: float) -> list[TimeRange]:
    selected: list[TimeRange] = []
    total = 0.0
    for seg in segments:
        if total >= max_sec:
            break
        remaining = max_sec - total
        if seg.duration_sec <= remaining:
            selected.append(seg)
            total += seg.duration_sec
        elif remaining >= 1.5:
            selected.append(TimeRange(seg.start_sec, seg.start_sec + remaining))
            total += remaining
    return selected or segments[:1]


def select_segments_for_style(
    style: ReelStyle,
    speech_segments: list[TimeRange],
    words: list[WordTimestamp],
    total_duration_sec: float,
) -> tuple[list[TimeRange], str]:
    """Select distinct real video ranges for each reel editing style."""
    cfg = REEL_STYLE_CONFIGS[style]
    base_segments = speech_segments or ([TimeRange(0.0, total_duration_sec)] if total_duration_sec > 0 else [])
    if not base_segments:
        return [], "No media segments available."

    sentences = split_words_into_sentences(words)

    # Uncertain / sparse transcript fallback: preserve original speech segments.
    if len(sentences) < 2 or max((s.score for s in sentences), default=0.0) <= 0.0:
        capped = _cap_segments_chronologically(base_segments, cfg.target_max_sec)
        return capped, "Preserved original speech segments (insufficient highlight cues)."

    # Prefer actual customer statements (not AI interviewer questions ending in '?')
    answer_sentences = [s for s in sentences if not s.text.strip().endswith("?")]
    usable = answer_sentences if answer_sentences else sentences

    if style == ReelStyle.HOOK:
        best = max(usable, key=lambda s: s.score)
        chosen = [TimeRange(max(0.0, best.start_sec - 0.14), min(total_duration_sec, best.end_sec + 0.25))]
        # Append one complete follow-up answer sentence only if it fits cleanly (never mid-sentence!)
        if chosen[0].duration_sec < cfg.target_max_sec - 4.0:
            after = [s for s in usable if s.start_sec > best.end_sec + 0.2]
            if after and chosen[0].duration_sec + after[0].duration_sec <= cfg.target_max_sec:
                nxt = after[0]
                chosen.append(
                    TimeRange(max(0.0, nxt.start_sec - 0.1), min(total_duration_sec, nxt.end_sec + 0.25))
                )
        return merge_ranges(chosen), "Selected highest-impact complete answer statement first."

    if style == ReelStyle.STORY:
        # Snap strictly to complete sentence boundaries — never cut mid-answer!
        chosen_story: list[TimeRange] = []
        running = 0.0
        for sent in sentences:
            # Skip leaving a dangling AI question right at the very end of the reel!
            if sent.text.strip().endswith("?") and running >= 15.0:
                if running + sent.duration_sec > cfg.target_max_sec - 6.0:
                    break
            if running + sent.duration_sec > cfg.target_max_sec and chosen_story:
                break
            chosen_story.append(
                TimeRange(max(0.0, sent.start_sec - 0.08), min(total_duration_sec, sent.end_sec + 0.2))
            )
            running += sent.duration_sec
        if chosen_story:
            return merge_ranges(chosen_story), "Chronological story ending on a complete answer."
        capped = _cap_segments_chronologically(base_segments, cfg.target_max_sec)
        return capped, "Preserved chronological storytelling arc with natural pauses."

    if style == ReelStyle.MONTAGE:
        ranked = sorted(usable, key=lambda s: s.score, reverse=True)
        picked: list[ScoredSentence] = []
        total = 0.0
        for candidate in ranked:
            if len(picked) >= 4 or total >= cfg.target_max_sec:
                break
            if any(abs(candidate.start_sec - p.start_sec) < 0.8 for p in picked):
                continue
            if total + candidate.duration_sec > cfg.target_max_sec and picked:
                continue
            picked.append(candidate)
            total += candidate.duration_sec
        picked.sort(key=lambda s: s.start_sec)
        ranges = [
            TimeRange(max(0.0, p.start_sec - 0.1), min(total_duration_sec, p.end_sec + 0.22))
            for p in picked
        ]
        return merge_ranges(ranges), f"Assembled {len(picked)} complete highlight answer moments."

    # TESTIMONIAL: clean opening answer + strongest proof answers + closing recommendation (no trailing questions!)
    first = usable[0]
    last = usable[-1]
    middle_ranked = sorted(usable[1:-1], key=lambda s: s.score, reverse=True)
    chosen_sentences: list[ScoredSentence] = [first]
    running = first.duration_sec
    for mid in middle_ranked:
        if running + mid.duration_sec + last.duration_sec <= cfg.target_max_sec:
            chosen_sentences.append(mid)
            running += mid.duration_sec
    if last is not first and running + last.duration_sec <= cfg.target_max_sec:
        chosen_sentences.append(last)
    chosen_sentences.sort(key=lambda s: s.start_sec)
    ranges = merge_ranges(
        [
            TimeRange(max(0.0, s.start_sec - 0.12), min(total_duration_sec, s.end_sec + 0.25))
            for s in chosen_sentences
        ]
    )
    return ranges, "Complete problem, proof, and recommendation answer segments."


def build_reel_plan(
    style: ReelStyle,
    speech_segments: list[TimeRange],
    words: list[WordTimestamp],
    total_duration_sec: float,
    *,
    music_path: Path | None = None,
    caption_ass_path: Path | None = None,
) -> ReelPlan:
    """Build a complete rendering plan for a single reel style."""
    cfg = REEL_STYLE_CONFIGS[style]
    segments, reason = select_segments_for_style(style, speech_segments, words, total_duration_sec)
    est_duration = sum(seg.duration_sec for seg in segments)
    render_opts = RenderOptions(
        blur_strength=cfg.blur_strength,
        ken_burns_zoom=cfg.ken_burns_zoom,
        normalize_audio=True,
        music_path=music_path,
        music_volume_db=cfg.music_volume_db,
        caption_ass_path=caption_ass_path,
    )
    return ReelPlan(
        style=style,
        title=cfg.title,
        segments=segments,
        render_options=render_opts,
        caption_font_size=cfg.caption_font_size,
        caption_margin_v=cfg.caption_margin_v,
        caption_max_words=cfg.caption_max_words,
        selection_reason=reason,
        estimated_duration_sec=round(est_duration, 2),
    )


def generate_all_reel_plans(
    speech_segments: list[TimeRange],
    words: list[WordTimestamp],
    total_duration_sec: float,
    *,
    music_path: Path | None = None,
) -> list[ReelPlan]:
    """Generate distinct plans for all four styles: Hook, Story, Montage, Testimonial."""
    return [
        build_reel_plan(
            style,
            speech_segments,
            words,
            total_duration_sec,
            music_path=music_path,
        )
        for style in (
            ReelStyle.HOOK,
            ReelStyle.STORY,
            ReelStyle.MONTAGE,
            ReelStyle.TESTIMONIAL,
        )
    ]
