"""Safe FFmpeg video rendering engine for 9:16 vertical testimonial reels.

Security guarantees:
- Always invokes subprocess with an explicit argument list (shell=False).
- Validates inputs and escapes subtitle filter paths cleanly for Windows/POSIX.
- Raises explicit ConfigurationError (503) if FFmpeg/FFprobe is missing.
"""

from __future__ import annotations

import shutil
import subprocess
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator

from core.exceptions import AppError, ConfigurationError, ValidationDomainError
from services.silence_detector import TimeRange


@dataclass(frozen=True)
class RenderOptions:
    width: int = 1080
    height: int = 1920
    fps: int = 30
    blur_strength: int = 24
    ken_burns_zoom: float = 1.04
    normalize_audio: bool = True
    music_path: Path | None = None
    music_volume_db: float = -22.0
    caption_ass_path: Path | None = None
    crf: int = 22
    preset: str = "medium"


def ensure_ffmpeg_available() -> tuple[str, str]:
    """Locate ffmpeg and ffprobe or raise an explicit 503 ConfigurationError."""
    ffmpeg_bin = shutil.which("ffmpeg")
    ffprobe_bin = shutil.which("ffprobe")
    if not ffmpeg_bin or not ffprobe_bin:
        raise ConfigurationError(
            message=(
                "FFmpeg / FFprobe is not installed or not on PATH. "
                "Install it on Windows with: winget install Gyan.FFmpeg "
                "(then restart your terminal)."
            ),
            missing_vars=["FFMPEG_BINARY"],
        )
    return ffmpeg_bin, ffprobe_bin


def escape_ffmpeg_filter_path(path: Path) -> str:
    """Escape a filesystem path safely for FFmpeg filter strings (Windows & POSIX)."""
    resolved = path.resolve().as_posix()
    return resolved.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")


def build_extract_audio_cmd(
    input_video: Path,
    output_wav: Path,
    *,
    ffmpeg_bin: str = "ffmpeg",
) -> list[str]:
    """Build safe FFmpeg command to extract 16kHz mono PCM WAV for STT & silence analysis."""
    return [
        ffmpeg_bin,
        "-y",
        "-i",
        str(input_video),
        "-vn",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        str(output_wav),
    ]


def build_shortened_master_cmd(
    input_video: Path,
    output_mp4: Path,
    segments: list[TimeRange],
    *,
    crf: int = 23,
    preset: str = "fast",
    ffmpeg_bin: str = "ffmpeg",
) -> list[str]:
    """Create a compact, silence-trimmed master MP4 before generating the 4 reels.

    Removes long dead air & thinking pauses once so all 4 downstream reels render
    faster and raw bloated footage does not need to stay in storage.
    """
    if not segments:
        raise ValidationDomainError("At least one speech segment is required to shorten video.")

    filters: list[str] = []
    if len(segments) == 1:
        seg = segments[0]
        filters.append(
            f"[0:v]trim=start={seg.start_sec:.3f}:end={seg.end_sec:.3f},"
            f"setpts=PTS-STARTPTS[vout]"
        )
        filters.append(
            f"[0:a]atrim=start={seg.start_sec:.3f}:end={seg.end_sec:.3f},"
            f"asetpts=PTS-STARTPTS[aout]"
        )
    else:
        concat_inputs: list[str] = []
        for idx, seg in enumerate(segments):
            filters.append(
                f"[0:v]trim=start={seg.start_sec:.3f}:end={seg.end_sec:.3f},"
                f"setpts=PTS-STARTPTS[v{idx}]"
            )
            filters.append(
                f"[0:a]atrim=start={seg.start_sec:.3f}:end={seg.end_sec:.3f},"
                f"asetpts=PTS-STARTPTS[a{idx}]"
            )
            concat_inputs.append(f"[v{idx}][a{idx}]")
        filters.append(
            f"{''.join(concat_inputs)}concat=n={len(segments)}:v=1:a=1[vout][aout]"
        )

    return [
        ffmpeg_bin,
        "-y",
        "-i",
        str(input_video),
        "-filter_complex",
        ";".join(filters),
        "-map",
        "[vout]",
        "-map",
        "[aout]",
        "-c:v",
        "libx264",
        "-preset",
        preset,
        "-crf",
        str(crf),
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        str(output_mp4),
    ]


def build_render_reel_cmd(
    input_video: Path,
    output_mp4: Path,
    segments: list[TimeRange],
    options: RenderOptions | None = None,
    *,
    ffmpeg_bin: str = "ffmpeg",
) -> list[str]:
    """Construct a safe FFmpeg command producing a 9:16 vertical reel MP4."""
    opts = options or RenderOptions()
    if not segments:
        raise ValidationDomainError("At least one video segment is required to render a reel.")

    cmd: list[str] = [ffmpeg_bin, "-y", "-i", str(input_video)]
    has_music = opts.music_path is not None
    if has_music and opts.music_path is not None:
        cmd.extend(["-stream_loop", "-1", "-i", str(opts.music_path)])

    filters: list[str] = []

    # 1. Trim & concatenate requested segments (video + audio)
    if len(segments) == 1:
        seg = segments[0]
        filters.append(
            f"[0:v]trim=start={seg.start_sec:.3f}:end={seg.end_sec:.3f},"
            f"setpts=PTS-STARTPTS[vtrim]"
        )
        filters.append(
            f"[0:a]atrim=start={seg.start_sec:.3f}:end={seg.end_sec:.3f},"
            f"asetpts=PTS-STARTPTS[atrim]"
        )
    else:
        concat_inputs: list[str] = []
        for idx, seg in enumerate(segments):
            filters.append(
                f"[0:v]trim=start={seg.start_sec:.3f}:end={seg.end_sec:.3f},"
                f"setpts=PTS-STARTPTS[v{idx}]"
            )
            filters.append(
                f"[0:a]atrim=start={seg.start_sec:.3f}:end={seg.end_sec:.3f},"
                f"asetpts=PTS-STARTPTS[a{idx}]"
            )
            concat_inputs.append(f"[v{idx}][a{idx}]")
        filters.append(
            f"{''.join(concat_inputs)}concat=n={len(segments)}:v=1:a=1[vtrim][atrim]"
        )

    # 2. Vertical 9:16 layout: blurred background fill + centered sharp speaker
    w, h = opts.width, opts.height
    zoom_w = int(round(w * max(1.0, opts.ken_burns_zoom)))
    filters.append("[vtrim]split=2[bg_src][fg_src]")
    filters.append(
        f"[bg_src]scale={w}:{h}:force_original_aspect_ratio=increase,"
        f"crop={w}:{h},boxblur={opts.blur_strength}:2[bg]"
    )
    filters.append(
        f"[fg_src]scale={zoom_w}:-2:force_original_aspect_ratio=decrease,"
        f"crop=min(iw\\,{w}):min(ih\\,ih)[fg]"
    )
    filters.append("[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[vcomp]")

    current_v = "vcomp"

    # 3. Optional burned-in ASS subtitles
    if opts.caption_ass_path is not None:
        escaped_ass = escape_ffmpeg_filter_path(opts.caption_ass_path)
        filters.append(f"[{current_v}]ass='{escaped_ass}'[vsub]")
        current_v = "vsub"

    # Subtle polished fade-in & fade-out on video so endings feel smooth
    total_out_sec = sum(seg.duration_sec for seg in segments)
    if total_out_sec >= 2.0:
        fade_out_start = max(0.5, total_out_sec - 0.65)
        filters.append(
            f"[{current_v}]fade=t=in:st=0:d=0.35,fade=t=out:st={fade_out_start:.3f}:d=0.65[vfade]"
        )
        current_v = "vfade"

    # 4. Audio normalization, optional background music mix & smooth fade-out
    current_a = "atrim"
    if opts.normalize_audio:
        filters.append(f"[{current_a}]loudnorm=I=-16:TP=-1.5:LRA=11[anorm]")
        current_a = "anorm"

    if has_music:
        filters.append(f"[1:a]volume={opts.music_volume_db:.1f}dB[music]")
        filters.append(
            f"[{current_a}][music]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[amixed]"
        )
        current_a = "amixed"

    if total_out_sec >= 2.0:
        fade_out_start = max(0.5, total_out_sec - 0.75)
        filters.append(
            f"[{current_a}]afade=t=in:st=0:d=0.25,afade=t=out:st={fade_out_start:.3f}:d=0.75[aout]"
        )
        current_a = "aout"

    cmd.extend(
        [
            "-filter_complex",
            ";".join(filters),
            "-map",
            f"[{current_v}]",
            "-map",
            f"[{current_a}]",
            "-r",
            str(opts.fps),
            "-c:v",
            "libx264",
            "-preset",
            opts.preset,
            "-crf",
            str(opts.crf),
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-movflags",
            "+faststart",
            str(output_mp4),
        ]
    )
    return cmd


def run_media_command(args: list[str], *, timeout_sec: int = 300) -> subprocess.CompletedProcess[str]:
    """Execute FFmpeg/FFprobe safely without invoking a shell."""
    try:
        result = subprocess.run(
            args,
            shell=False,
            capture_output=True,
            text=True,
            timeout=timeout_sec,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise AppError(
            message="Video processing command timed out.",
            status_code=504,
            error_code="media_timeout",
        ) from exc

    if result.returncode != 0:
        # Return concise tail without dumping huge logs or host secrets.
        tail = (result.stderr or "").strip().splitlines()[-3:]
        detail = " | ".join(tail)[:300]
        raise AppError(
            message=f"FFmpeg processing failed: {detail or 'unknown error'}",
            status_code=500,
            error_code="ffmpeg_error",
        )
    return result


def extract_audio_wav(input_video: Path, output_wav: Path) -> Path:
    """Extract clean 16kHz mono WAV from a recorded video."""
    ffmpeg_bin, _ = ensure_ffmpeg_available()
    cmd = build_extract_audio_cmd(input_video, output_wav, ffmpeg_bin=ffmpeg_bin)
    run_media_command(cmd, timeout_sec=120)
    return output_wav


def render_shortened_master(
    input_video: Path,
    output_mp4: Path,
    segments: list[TimeRange],
) -> Path:
    """Trim dead air and long pauses into a compact master MP4 via FFmpeg."""
    ffmpeg_bin, _ = ensure_ffmpeg_available()
    cmd = build_shortened_master_cmd(
        input_video,
        output_mp4,
        segments,
        ffmpeg_bin=ffmpeg_bin,
    )
    run_media_command(cmd, timeout_sec=240)
    return output_mp4


def render_vertical_reel(
    input_video: Path,
    output_mp4: Path,
    segments: list[TimeRange],
    options: RenderOptions | None = None,
) -> Path:
    """Render a vertical 9:16 MP4 reel via FFmpeg."""
    ffmpeg_bin, _ = ensure_ffmpeg_available()
    cmd = build_render_reel_cmd(
        input_video,
        output_mp4,
        segments,
        options,
        ffmpeg_bin=ffmpeg_bin,
    )
    run_media_command(cmd, timeout_sec=300)
    return output_mp4


@contextmanager
def managed_temp_dir(base_dir: Path) -> Iterator[Path]:
    """Create an isolated temporary working directory and clean it up automatically."""
    base_dir.mkdir(parents=True, exist_ok=True)
    try:
        yield base_dir
    finally:
        shutil.rmtree(base_dir, ignore_errors=True)
