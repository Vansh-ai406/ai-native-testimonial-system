# API Documentation

Interactive OpenAPI documentation is automatically served by FastAPI when the backend is running:

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

## Error Response Format

All application errors return structured JSON without leaking stack traces or secrets:

```json
{
  "error": {
    "code": "service_not_configured",
    "message": "Supabase is not configured yet...",
    "details": {
      "missing_env_vars": ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]
    }
  }
}
```

## Implemented Endpoints (Phase 3)

| Method | Endpoint | Auth | Status |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Service metadata |
| `GET` | `/health` | Public | Health + non-secret provider readiness flags |
| `GET` | `/api/v1/auth/providers` | Public | Boolean configuration flags only |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Returns verified Supabase user |
| `POST` | `/api/v1/interviews/business-profiles` | Bearer JWT | Create validated business profile |
| `GET` | `/api/v1/interviews/business-profiles` | Bearer JWT | List current user's business profiles |
| `POST` | `/api/v1/interviews/sessions` | Bearer JWT | Create interview session |
| `GET` | `/api/v1/interviews/sessions` | Bearer JWT | List current user's interview sessions |
| `POST` | `/api/v1/uploads/video` | Bearer JWT | Validate MIME/size & upload to private bucket |
| `GET` | `/api/v1/process/jobs/{job_id}` | Bearer JWT | Read real processing job status |
| `GET` | `/api/v1/reels/{session_id}` | Bearer JWT | List generated reels for session |
| `GET` | `/api/v1/reels/item/{reel_id}/download` | Bearer JWT | Issue short-lived signed URL |
| `POST` | `/api/v1/interviews/start` | Bearer JWT | Create session & generate Gemini opening question (rate-limited) |
| `POST` | `/api/v1/interviews/{session_id}/next` | Bearer JWT | Save answer & generate Gemini follow-up question (rate-limited) |
| `POST` | `/api/v1/interviews/tts` | Bearer JWT | Synthesize speech via Edge TTS / ElevenLabs (`audio/mpeg`, rate-limited) |

## Explicit Phase Placeholders (Return HTTP `501`)

| Method | Endpoint | Scheduled | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/v1/process/{session_id}` | Phase 5 | Trigger FFmpeg/STT pipeline job (rate-limited) |
