"""End-to-end async processing job orchestrator for video -> 4 vertical reels."""

from __future__ import annotations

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
from services.silence_detector import compute_speech_segments, detect_silence_ranges_pydub
from services.stt import get_stt_provider
from services.video_editor import (
    extract_audio_wav,
    managed_temp_dir,
    render_vertical_reel,
)

logger = logging.getLogger("voxareel.pipeline")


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
    """Execute the full autonomous editing pipeline inside an isolated temp dir."""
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
            raw_bytes = await supabase.download_private_object(
                bucket=str(asset["storage_bucket"]),
                object_path=str(asset["storage_path"]),
            )
            suffix = Path(str(asset["storage_path"])).suffix or ".webm"
            input_video = tmp / f"input{suffix}"
            input_video.write_bytes(raw_bytes)

            # 2. Extract 16kHz mono PCM WAV
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.EXTRACTING_AUDIO, progress_percent=22,
            )
            audio_wav = tmp / "audio.wav"
            extract_audio_wav(input_video, audio_wav)

            # 3. Transcribe speech with word-level timestamps
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.TRANSCRIBING, progress_percent=38,
            )
            transcript = await stt.transcribe(audio_wav)

            # 4. Detect silence ranges
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.DETECTING_SILENCE, progress_percent=52,
            )
            duration_sec, silent_ranges = detect_silence_ranges_pydub(audio_wav)
            speech_segments = compute_speech_segments(duration_sec, silent_ranges)

            # 5. Select highlights across all 4 reel styles
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.SELECTING_HIGHLIGHTS, progress_percent=64,
            )
            plans = generate_all_reel_plans(speech_segments, transcript.words, duration_sec)

            # 6. Generate per-style captions & 7. Render all 4 vertical MP4s
            rendered_items: list[tuple[object, Path]] = []
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.GENERATING_CAPTIONS, progress_percent=72,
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

                await _update_job(
                    supabase, job_id, user_id,
                    status=JobStatus.RUNNING,
                    stage=ProcessingStage.RENDERING,
                    progress_percent=75 + idx * 4,
                )
                out_mp4 = tmp / f"{plan.style.value}.mp4"
                render_opts = replace(plan.render_options, caption_ass_path=ass_path)
                render_vertical_reel(input_video, out_mp4, plan.segments, render_opts)
                rendered_items.append((plan, out_mp4))

            # 8. Upload rendered reels to private bucket & record rows
            await _update_job(
                supabase, job_id, user_id,
                status=JobStatus.RUNNING, stage=ProcessingStage.UPLOADING_REELS, progress_percent=93,
            )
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
