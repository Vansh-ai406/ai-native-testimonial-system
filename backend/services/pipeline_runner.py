"""End-to-end async processing job orchestrator for video -> shortened master -> 4 reels.

Storage-efficiency design:
1. Downloads raw uploaded interview video into an isolated temp directory.
2. Detects long pauses / dead air with Pydub and trims them into a compact
   `shortened_master.mp4` ONCE.
3. Re-extracts audio & transcribes the compact master (no wasted STT minutes!).
4. Generates all 4 distinct vertical 9:16 reels from the compact master.
5. Replaces the bloated raw file in private Supabase Storage with the compact
   shortened master and cleans up every temp file automatically.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import replace
from pathlib import Path
from uuid import uuid4

from core.config import get_settings
from core.exceptions import AppError
from core.supabase_client import SupabaseClient
from schemas.common import JobStatus, ProcessingStage
from services.caption_generator import (
    group_words_into_captions,
    remap_words_to_edited_timeline,
    write_caption_files,
)
from services.multi_reel_generator import generate_all_reel_plans
from services.music_generator import generate_music_bed
from services.silence_detector import (
    SilenceConfig,
    TimeRange,
    compute_speech_segments,
    detect_silence_ranges_pydub,
)
from services.stt import get_stt_provider
from services.video_editor import (
    extract_audio_wav,
    managed_temp_dir,
    render_shortened_master,
    render_vertical_reel,
)

logger = logging.getLogger("voxareel.pipeline")

MASTER_SILENCE_CONFIG = SilenceConfig(
    min_silence_ms=650,
    silence_thresh_db=-38.0,
    pad_ms=140,
    min_segment_sec=0.3,
)


async def _update_job(
    supabase: SupabaseClient,
    job_id: str,
    user_id: str,
    *,
    status: JobStatus,
    stage: ProcessingStage,
    progress_percent: int,
    error_message: str | None = None,
) -> None:
    await supabase.update(
        "processing_jobs",
        filters={"id": f"eq.{job_id}", "user_id": f"eq.{user_id}"},
        payload={
            "status": status.value,
            "stage": stage.value,
            "progress_percent": progress_percent,
            "error_message": error_message,
        },
    )


async def run_pipeline_job(
    *,
    job_id: str,
    user_id: str,
    session_id: str,
    asset: dict[str, object],
    supabase: SupabaseClient,
) -> None:
    """Execute the storage-efficient editing pipeline inside an isolated temp dir."""
    settings = get_settings()
    stt = get_stt_provider(settings)
    work_dir = Path(settings.temp_storage_dir) / f"{session_id}-{uuid4().hex[:8]}"

    try:
        with managed_temp_dir(work_dir) as tmp:
            # 1. Download raw video from private Supabase bucket
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.UPLOADING, progress_percent=10,
            )
            raw_bucket = str(asset["storage_bucket"])
            raw_path = str(asset["storage_path"])
            raw_bytes = await supabase.download_private_object(
                bucket=raw_bucket,
                object_path=raw_path,
            )
            suffix = Path(raw_path).suffix or ".webm"
            input_video = tmp / f"input{suffix}"
            input_video.write_bytes(raw_bytes)

            # 2. Extract audio from raw video (off event loop so polling stays instant!)
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.EXTRACTING_AUDIO, progress_percent=20,
            )
            raw_wav = tmp / "raw_audio.wav"
            await asyncio.to_thread(extract_audio_wav, input_video, raw_wav)

            # 3. Detect long pauses & build compact shortened master ONCE
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.DETECTING_SILENCE, progress_percent=32,
            )
            raw_duration, silent_ranges = await asyncio.to_thread(
                detect_silence_ranges_pydub, raw_wav, MASTER_SILENCE_CONFIG
            )
            speech_segments = compute_speech_segments(raw_duration, silent_ranges, MASTER_SILENCE_CONFIG)

            shortened_master = tmp / "shortened_master.mp4"
            await asyncio.to_thread(
                render_shortened_master, input_video, shortened_master, speech_segments
            )
            shortened_duration = sum(seg.duration_sec for seg in speech_segments) or raw_duration

            # Extract compact audio for fast, cheaper STT transcription
            master_wav = tmp / "master_audio.wav"
            await asyncio.to_thread(extract_audio_wav, shortened_master, master_wav)

            # 4. Transcribe the shortened master (no wasted silent audio sent to STT!)
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.TRANSCRIBING, progress_percent=48,
            )
            transcript = await stt.transcribe(master_wav)

            # 5. Select highlights across all 4 reel styles using the shortened master timeline
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.SELECTING_HIGHLIGHTS, progress_percent=60,
            )
            master_full_segment = [TimeRange(0.0, shortened_duration)]
            plans = generate_all_reel_plans(master_full_segment, transcript.words, shortened_duration)

            # 6. Generate per-style captions & 7. Render all 4 vertical MP4s from shortened master
            rendered_items: list[tuple[object, Path]] = []
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.GENERATING_CAPTIONS, progress_percent=68,
            )
            for idx, plan in enumerate(plans):
                remapped_words = remap_words_to_edited_timeline(transcript.words, plan.segments)
                chunks = group_words_into_captions(
                    remapped_words,
                    max_words=plan.caption_max_words,
                )
                srt_path = tmp / f"{plan.style.value}.srt"
                ass_path = tmp / f"{plan.style.value}.ass"
                write_caption_files(
                    chunks,
                    srt_path,
                    ass_path,
                    font_size=plan.caption_font_size,
                    margin_v=plan.caption_margin_v,
                )

                # Generate royalty-free style-matched ambient background music bed
                music_path = tmp / f"{plan.style.value}_music.mp3"
                await asyncio.to_thread(generate_music_bed, plan.style, music_path)

                await _update_job(
                    supabase, job_id, user_id,
                    status=JobStatus.RUNNING,
                    stage=ProcessingStage.RENDERING,
                    progress_percent=72 + idx * 5,
                )
                out_mp4 = tmp / f"{plan.style.value}.mp4"
                render_opts = replace(
                    plan.render_options,
                    caption_ass_path=ass_path,
                    music_path=music_path,
                )
                await asyncio.to_thread(
                    render_vertical_reel, shortened_master, out_mp4, plan.segments, render_opts
                )
                rendered_items.append((plan, out_mp4))

            # 8. Upload compact master + 4 reels, then delete bloated raw recording!
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.UPLOADING_REELS, progress_percent=93,
            )
            compact_path = f"{user_id}/{session_id}/shortened_master.mp4"
            compact_bytes = shortened_master.read_bytes()
            await supabase.upload_private_object(
                bucket=raw_bucket,
                object_path=compact_path,
                content=compact_bytes,
                content_type="video/mp4",
            )
            if asset.get("id"):
                await supabase.update(
                    "video_assets",
                    filters={"id": f"eq.{asset['id']}", "user_id": f"eq.{user_id}"},
                    payload={
                        "storage_path": compact_path,
                        "mime_type": "video/mp4",
                        "file_size_bytes": len(compact_bytes),
                        "duration_sec": round(shortened_duration, 2),
                    },
                )
            if raw_path != compact_path:
                await supabase.delete_private_object(raw_bucket, raw_path)

            for plan, mp4_path in rendered_items:
                storage_path = f"{user_id}/{session_id}/{plan.style.value}.mp4"
                await supabase.upload_private_object(
                    bucket=settings.supabase_reels_bucket,
                    object_path=storage_path,
                    content=mp4_path.read_bytes(),
                    content_type="video/mp4",
                )
                await supabase.insert(
                    "generated_reels",
                    {
                        "user_id": user_id,
                        "session_id": session_id,
                        "processing_job_id": job_id,
                        "style": plan.style.value,
                        "title": plan.title,
                        "storage_bucket": settings.supabase_reels_bucket,
                        "storage_path": storage_path,
                        "duration_sec": plan.estimated_duration_sec,
                        "editing_metadata": {
                            "selection_reason": plan.selection_reason,
                            "segment_count": len(plan.segments),
                            "raw_duration_sec": round(raw_duration, 2),
                            "shortened_duration_sec": round(shortened_duration, 2),
                            "zoom": plan.render_options.ken_burns_zoom,
                            "music_volume_db": plan.render_options.music_volume_db,
                        },
                    },
                )

            await supabase.update(
                "interview_sessions",
                filters={"id": f"eq.{session_id}", "user_id": f"eq.{user_id}"},
                payload={"status": "completed"},
            )
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.COMPLETED, stage=ProcessingStage.COMPLETED, progress_percent=100,
            )
    except AppError as exc:
        logger.warning("Pipeline job %s failed with %s: %s", job_id, exc.error_code, exc.message)
        await _update_job(
            supabase, job_id, user_id,
            status=JobStatus.FAILED,
            stage=ProcessingStage.FAILED,
            progress_percent=0,
            error_message=exc.message,
        )
        await supabase.update(
            "interview_sessions",
            filters={"id": f"eq.{session_id}", "user_id": f"eq.{user_id}"},
            payload={"status": "failed"},
        )
    except Exception as exc:
        logger.exception("Unexpected error in pipeline job %s: %s", job_id, type(exc).__name__)
        await _update_job(
            supabase, job_id, user_id,
            status=JobStatus.FAILED,
            stage=ProcessingStage.FAILED,
            progress_percent=0,
            error_message="Unexpected error during video processing.",
        )
        await supabase.update(
            "interview_sessions",
            filters={"id": f"eq.{session_id}", "user_id": f"eq.{user_id}"},
            payload={"status": "failed"},
        )
