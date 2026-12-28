"""Shared Pydantic enums and base response schemas."""

from enum import Enum

from pydantic import BaseModel


class ReelStyle(str, Enum):
    HOOK = "hook"
    STORY = "story"
    MONTAGE = "montage"
    TESTIMONIAL = "testimonial"


class SessionStatus(str, Enum):
    DRAFT = "draft"
    IN_PROGRESS = "in_progress"
    RECORDED = "recorded"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class JobStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class ProcessingStage(str, Enum):
    UPLOADING = "uploading"
    EXTRACTING_AUDIO = "extracting_audio"
    TRANSCRIBING = "transcribing"
    DETECTING_SILENCE = "detecting_silence"
    SELECTING_HIGHLIGHTS = "selecting_highlights"
    GENERATING_CAPTIONS = "generating_captions"
    RENDERING = "rendering"
    UPLOADING_REELS = "uploading_reels"
    COMPLETED = "completed"
    FAILED = "failed"


class MessageResponse(BaseModel):
    message: str
