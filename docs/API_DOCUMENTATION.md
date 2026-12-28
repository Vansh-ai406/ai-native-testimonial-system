# API Documentation

Interactive OpenAPI documentation is automatically served by FastAPI when the backend is running:

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

## Implemented Endpoints (Phase 1)

### `GET /health`
Returns service health and environment readiness metadata (without exposing secrets).

Example response:
```json
{
  "status": "ok",
  "service": "ai-native-testimonial-system-api",
  "version": "0.1.0",
  "environment": "development"
}
```

### `GET /`
Basic API metadata and link to docs.

## Planned Endpoints (Phases 3–6)

| Method | Endpoint | Phase | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/auth/me` | Phase 3 | Verify authenticated Supabase user |
| `POST` | `/api/v1/interviews/start` | Phase 4 | Create interview session and generate opening question |
| `POST` | `/api/v1/interviews/{session_id}/next` | Phase 4 | Submit answer transcript and generate follow-up question |
| `POST` | `/api/v1/interviews/tts` | Phase 4 | Synthesize interviewer question speech |
| `POST` | `/api/v1/uploads/video` | Phase 5 | Validate and store raw webcam recording |
| `POST` | `/api/v1/process/{session_id}` | Phase 5 | Start async transcription + video editing job |
| `GET` | `/api/v1/process/jobs/{job_id}` | Phase 5 | Poll real processing stage and progress |
| `GET` | `/api/v1/reels/{session_id}` | Phase 6 | List generated Hook, Story, Montage, and Testimonial reels |
| `GET` | `/api/v1/reels/item/{reel_id}/download` | Phase 6 | Get short-lived signed download URL |
