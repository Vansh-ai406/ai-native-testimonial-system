"""Pydantic schemas for video uploads, processing jobs, and generated reels."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from schemas.common import JobStatus, ProcessingStage, ReelStyle


class VideoAssetResponse(BaseModel):
    id: UUID
    user_id: UUID
    session_id: UUID
    storage_bucket: str
    storage_path: str
    mime_type: str
    file_size_bytes: int
    duration_sec: float | None = None
    created_at: datetime


class ProcessingJobResponse(BaseModel):
    id: UUID
    user_id: UUID
    session_id: UUID
    status: JobStatus
    stage: ProcessingStage
    progress_percent: int
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime


class GeneratedReelResponse(BaseModel):
    id: UUID
    user_id: UUID
    session_id: UUID
    style: ReelStyle
    title: str
    storage_bucket: str
    storage_path: str
    duration_sec: float | None = None
    width: int = 1080
    height: int = 1920
    created_at: datetime


class SignedUrlResponse(BaseModel):
    signed_url: str
    expires_in_sec: int
