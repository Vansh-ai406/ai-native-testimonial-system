"""Royalty-free procedural background music bed generator using FFmpeg.

Generates warm, pleasant, seamless-loop stereo MP3 beds tailored to each reel
style with zero external downloads, zero copyright risk, and zero repo bloat:
- hook:        Upbeat warm major-7th chord bed with gentle rhythmic pulse
- story:       Soft emotional ambient pad (slow gentle swells)
- montage:     Bright energetic pulsing synth groove
- testimonial: Calm, understated warm corporate chord bed
"""

from __future__ import annotations

from pathlib import Path

from schemas.common import ReelStyle
from services.video_editor import ensure_ffmpeg_available, run_media_command

# Warm musical chord expressions built with soft sine harmonics + gentle amplitude envelopes
_STYLE_EXPRESSIONS: dict[ReelStyle, tuple[str, str, str]] = {
    # (left_channel, right_channel, filter_chain)
    ReelStyle.HOOK: (
        "0.22*sin(2*PI*220*t)*(0.55+0.45*sin(2*PI*2.2*t))"
        "+0.18*sin(2*PI*277.18*t)*(0.55+0.45*sin(2*PI*2.2*t))"
        "+0.16*sin(2*PI*329.63*t)"
        "+0.12*sin(2*PI*440*t)*(0.5+0.5*sin(2*PI*4.4*t))",
        "0.22*sin(2*PI*220.4*t)*(0.55+0.45*sin(2*PI*2.2*t))"
        "+0.18*sin(2*PI*277.18*t)*(0.55+0.45*sin(2*PI*2.2*t))"
        "+0.16*sin(2*PI*330.2*t)"
        "+0.12*sin(2*PI*440*t)*(0.5+0.5*sin(2*PI*4.4*t))",
        "lowpass=f=1400,highpass=f=90,aecho=0.8:0.75:120:0.28",
    ),
    ReelStyle.STORY: (
        "0.24*sin(2*PI*174.61*t)*(0.65+0.35*sin(2*PI*0.35*t))"
        "+0.19*sin(2*PI*220*t)*(0.65+0.35*sin(2*PI*0.25*t))"
        "+0.16*sin(2*PI*261.63*t)"
        "+0.11*sin(2*PI*349.23*t)*(0.6+0.4*sin(2*PI*0.2*t))",
        "0.24*sin(2*PI*175.0*t)*(0.65+0.35*sin(2*PI*0.35*t))"
        "+0.19*sin(2*PI*220.4*t)*(0.65+0.35*sin(2*PI*0.25*t))"
        "+0.16*sin(2*PI*262.1*t)"
        "+0.11*sin(2*PI*349.6*t)*(0.6+0.4*sin(2*PI*0.2*t))",
        "lowpass=f=950,highpass=f=80,aecho=0.8:0.85:260:0.35",
    ),
    ReelStyle.MONTAGE: (
        "0.20*sin(2*PI*246.94*t)*(0.45+0.55*abs(sin(2*PI*2.8*t)))"
        "+0.17*sin(2*PI*293.66*t)*(0.45+0.55*abs(sin(2*PI*2.8*t)))"
        "+0.16*sin(2*PI*369.99*t)"
        "+0.13*sin(2*PI*493.88*t)*(0.5+0.5*sin(2*PI*5.6*t))",
        "0.20*sin(2*PI*247.3*t)*(0.45+0.55*abs(sin(2*PI*2.8*t)))"
        "+0.17*sin(2*PI*294.0*t)*(0.45+0.55*abs(sin(2*PI*2.8*t)))"
        "+0.16*sin(2*PI*370.5*t)"
        "+0.13*sin(2*PI*494.2*t)*(0.5+0.5*sin(2*PI*5.6*t))",
        "lowpass=f=1600,highpass=f=95,aecho=0.8:0.7:110:0.25",
    ),
    ReelStyle.TESTIMONIAL: (
        "0.22*sin(2*PI*196.0*t)*(0.7+0.3*sin(2*PI*0.3*t))"
        "+0.18*sin(2*PI*246.94*t)*(0.7+0.3*sin(2*PI*0.25*t))"
        "+0.16*sin(2*PI*293.66*t)"
        "+0.12*sin(2*PI*392.0*t)*(0.65+0.35*sin(2*PI*0.2*t))",
        "0.22*sin(2*PI*196.4*t)*(0.7+0.3*sin(2*PI*0.3*t))"
        "+0.18*sin(2*PI*247.3*t)*(0.7+0.3*sin(2*PI*0.25*t))"
        "+0.16*sin(2*PI*294.1*t)"
        "+0.12*sin(2*PI*392.4*t)*(0.65+0.35*sin(2*PI*0.2*t))",
        "lowpass=f=1100,highpass=f=85,aecho=0.8:0.8:200:0.30",
    ),
}


def build_generate_music_cmd(
    style: ReelStyle,
    output_mp3: Path,
    *,
    duration_sec: float = 20.0,
    ffmpeg_bin: str = "ffmpeg",
) -> list[str]:
    """Build a safe FFmpeg command creating a soft stereo ambient music loop."""
    left_expr, right_expr, filter_chain = _STYLE_EXPRESSIONS[style]
    safe_duration = max(5.0, min(120.0, duration_sec))
    src = f"aevalsrc={left_expr}|{right_expr}:s=44100:d={safe_duration:.1f}"
    return [
        ffmpeg_bin,
        "-y",
        "-f",
        "lavfi",
        "-i",
        src,
        "-af",
        f"{filter_chain},afade=t=in:st=0:d=1.2,afade=t=out:st={max(1.0, safe_duration - 1.5):.1f}:d=1.5",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "128k",
        str(output_mp3),
    ]


def generate_music_bed(
    style: ReelStyle,
    output_mp3: Path,
    *,
    duration_sec: float = 24.0,
) -> Path:
    """Synthesize a royalty-free background music bed for the requested reel style."""
    ffmpeg_bin, _ = ensure_ffmpeg_available()
    cmd = build_generate_music_cmd(
        style,
        output_mp3,
        duration_sec=duration_sec,
        ffmpeg_bin=ffmpeg_bin,
    )
    run_media_command(cmd, timeout_sec=60)
    return output_mp3
