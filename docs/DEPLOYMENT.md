# Deployment Guide (Phase 8)

Target production topology:
- **Database, Auth & Private Storage:** Supabase
- **Backend API & FFmpeg Pipeline (`backend/`):** Railway or Render (Docker)
- **Frontend Web App (`frontend/`):** Vercel

---

## 1. Supabase Setup

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run `backend/migrations/001_initial_schema.sql`.
   - Creates all 8 tables with foreign keys, indexes, and `updated_at` triggers.
   - Enables Row Level Security (RLS) on every table.
   - Creates **private** buckets `raw-recordings` and `generated-reels` with per-user folder policies.
3. Under **Project Settings → API**, copy:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (public)
   - `SUPABASE_SERVICE_ROLE_KEY` (**backend only — NEVER put in frontend!**)

---

## 2. Backend Deployment (Railway / Render via Docker)

1. Connect the GitHub repo `Vansh-ai406/ai-native-testimonial-system`.
2. Set the service **Root Directory** to `backend` and use `backend/Dockerfile` (which bundles `ffmpeg` and runs as non-root `appuser`).
3. Configure environment variables:
   ```env
   APP_ENV=production
   APP_DEBUG=false
   CORS_ORIGINS=https://your-frontend.vercel.app
   GEMINI_API_KEY=...
   GEMINI_MODEL=gemini-3.1-flash-lite
   STT_PROVIDER=groq
   GROQ_API_KEY=...
   TTS_PROVIDER=edge_tts
   SUPABASE_URL=https://your-project-id.supabase.co
   SUPABASE_ANON_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...
   SUPABASE_RAW_BUCKET=raw-recordings
   SUPABASE_REELS_BUCKET=generated-reels
   SIGNED_URL_EXPIRES_SEC=900
   MAX_UPLOAD_SIZE_MB=250
   RATE_LIMIT_AI_PER_MINUTE=20
   ```
4. Set Health Check Path to `/health`.
5. After deploy, verify:
   - `GET https://<backend-domain>/health` returns `"status": "ok"` and boolean provider flags `true`.
   - `GET https://<backend-domain>/api/v1/auth/me` without a token returns `401`.

---

## 3. Frontend Deployment (Vercel)

1. Import the GitHub repo in Vercel.
2. Set **Root Directory** to `frontend`.
3. Configure environment variables (**public keys only**):
   ```env
   NEXT_PUBLIC_API_URL=https://<backend-domain>
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   ```
4. Deploy. Vercel automatically serves HTTPS, which is required for browser `getUserMedia` / `MediaRecorder` webcam capture.

---

## 4. End-to-End Smoke Checklist (After Keys Are Configured)

- [ ] Open `/settings` on the deployed frontend and confirm FastAPI reports `Online`.
- [ ] Sign in with Supabase Auth and confirm `GET /api/v1/auth/me` returns your user ID.
- [ ] Create a business profile & run `POST /api/v1/interviews/start` (verify Gemini JSON question).
- [ ] Synthesize interviewer voice via `POST /api/v1/interviews/tts` (verify MP3 playback).
- [ ] Record a short webcam clip, upload via `POST /api/v1/uploads/video`, and verify private storage bucket path `<user_id>/<session_id>/<uuid>.webm`.
- [ ] Trigger `POST /api/v1/process/{session_id}` and poll `GET /api/v1/process/jobs/{job_id}` until `completed`.
- [ ] Verify all 4 reels (`hook`, `story`, `montage`, `testimonial`) are listed and downloadable via short-lived signed URLs.
- [ ] Verify a second user account cannot access the first user's sessions, jobs, or reels.
