# Architecture Overview

## System Diagram

```mermaid
flowchart LR
    U[User Browser] -->|HTTPS / MediaRecorder| FE[Next.js Frontend]
    FE -->|REST API + JWT| BE[FastAPI Backend]
    BE --> GEM[Google Gemini Flash]
    BE --> TTS[Edge TTS / ElevenLabs]
    BE --> STT[Groq / Deepgram STT]
    BE --> FF[FFmpeg Video Pipeline]
    BE --> SB[(Supabase Postgres + Private Storage + Auth)]
    FE -->|Supabase Auth & Signed URLs| SB
```

## Design Principles

1. **Monorepo Separation**
   - `frontend/` owns UI, client state, MediaRecorder webcam capture, and user-facing flows.
   - `backend/` owns AI orchestration, media processing, security validation, and privileged database/storage operations.
2. **Secret Isolation**
   - Provider API keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `DEEPGRAM_API_KEY`, `ELEVENLABS_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) live only in backend environment variables.
3. **Replaceable Providers**
   - Speech-to-Text (`services/stt.py`) abstracts Groq and Deepgram behind one interface.
   - Text-to-Speech (`services/tts.py`) abstracts Edge TTS and optional ElevenLabs.
   - Rendering (`services/video_editor.py`) uses FFmpeg as primary engine, with MoviePy reserved as optional fallback.
4. **Honest Async Processing**
   - Video editing runs as tracked backend jobs (`processing_jobs` table) with real status stages polled by the frontend.
5. **Private-by-Default Media**
   - Raw recordings and generated reels are stored in private Supabase Storage buckets and accessed through short-lived signed URLs.

## Planned Data Model (Phase 3)

- `users` (linked to Supabase Auth `auth.users`)
- `business_profiles`
- `interview_sessions`
- `interview_questions`
- `interview_responses`
- `video_assets`
- `processing_jobs`
- `generated_reels`

Every table will use foreign keys, timestamps, indexes, and Row Level Security (RLS) policies enforcing per-user isolation.
