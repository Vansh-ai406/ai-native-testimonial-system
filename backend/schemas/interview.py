"""Pydantic schemas for business profiles, interviews, questions, and answers."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from schemas.common import SessionStatus

InterviewTone = Literal["Conversational", "Executive", "Energetic", "Warm & Authentic"]


class BusinessProfileCreate(BaseModel):
    business_name: str = Field(..., min_length=2, max_length=120)
    category: str = Field(..., min_length=2, max_length=80)
    description: str = Field(..., min_length=20, max_length=2000)
    target_audience: str = Field(..., min_length=3, max_length=250)
    tone: InterviewTone = "Conversational"
    language: str = Field(default="English", min_length=2, max_length=40)


class BusinessProfileResponse(BusinessProfileCreate):
    id: UUID
    user_id: UUID
    created_at: datetime
    updated_at: datetime


class InterviewSessionCreate(BaseModel):
    business_profile_id: UUID
    max_questions: int = Field(default=6, ge=2, le=12)


class InterviewSessionResponse(BaseModel):
    id: UUID
    user_id: UUID
    business_profile_id: UUID
    status: SessionStatus
    current_question_index: int = 0
    max_questions: int
    created_at: datetime
    updated_at: datetime


class NextQuestionRequest(BaseModel):
    answer_transcript: str = Field(..., min_length=1, max_length=5000)


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)
    voice: str | None = Field(default=None, max_length=100)
