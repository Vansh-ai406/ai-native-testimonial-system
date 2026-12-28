# AI-Native Autonomous Testimonial System

An AI-powered autonomous testimonial generation platform that conducts intelligent video interviews and transforms raw webcam recordings into polished, Instagram-ready 9:16 vertical social media reels.

> **Status:** Codebase complete through Phases 1–8 (monorepo, Next.js UI, FastAPI + Supabase RLS, Gemini Flash, Edge TTS, STT, silence/filler detection, captions, FFmpeg 9:16 engine, 4-style multi-reel orchestrator, Dockerfiles, deployment guide). Ready for your API keys, FFmpeg install, and live E2E verification.

---

## Key Capabilities

1. **Autonomous AI Interviewer**
   - Context-aware follow-up questions powered by Google Gemini Flash
   - Conversational interview UI with animated AI avatar and natural voice (Edge TTS, optional ElevenLabs)
   - Smart silence detection to detect when the speaker finishes answering
2. **Intelligent Video Pipeline (Python + FFmpeg)**
   - Automated silence removal and filler-word trimming (where feasible)
   - Landscape-to-9:16 vertical reframing with blurred background fills
   - Optional Ken Burns zoom effects, burned-in captions, and balanced background music
3. **Multi-Reel Generation**
   - **The Hook** — Short, high-energy, attention-grabbing cut
   - **The Story** — Chronological storytelling arc
   - **The Montage** — Fast-paced, energetic highlights
   - **The Testimonial** — Professional cut focused on customer experience and results
4. **Modern Full-Stack Architecture**
   - **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, Lucide React
   - **Backend:** Python 3.11+, FastAPI, Pydantic, FFmpeg, Pydub, OpenCV, MoviePy (fallback)
   - **Database & Storage:** Supabase (PostgreSQL with RLS, private Storage buckets, Auth)

---

## Monorepo Structure

```text
ai-native-testimonial-system/
├── frontend/                  # Next.js App Router web application
│   ├── app/                   # Pages: Landing, Dashboard, Interview, Review, Processing, Reels, Settings
│   ├── components/            # Reusable UI components
│   ├── hooks/                 # Custom React hooks (recording, interview state, polling)
│   ├── lib/                   # API client and utilities
│   ├── types/                 # Shared TypeScript interfaces
│   └── .env.example
├── backend/                   # FastAPI Python API & video pipeline
│   ├── api/                   # REST route handlers (health, auth, interview, upload, process, reel)
│   ├── services/              # AI & media services (Gemini, STT, TTS, silence, captions, FFmpeg)
│   ├── core/                  # Settings and configuration
│   ├── models/                # Database / domain models
│   ├── schemas/               # Pydantic request/response schemas
│   ├── utils/                 # Safe subprocess, paths, cleanup helpers
│   ├── tests/                 # Automated pytest suite
│   ├── main.py
│   ├── requirements.txt
│   └── .env.example
├── docs/                      # Architecture, API, Development & Deployment guides
├── docker-compose.yml         # Local orchestration config
├── .env.example
└── .gitignore
```

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js** 20+ and npm
- **Python** 3.11+ (tested on Python 3.13)
- **FFmpeg** (required starting Phase 5 for audio/video processing)
- **Docker** (optional)

### 1. Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn main:app --reload --port 8000
```

- Health check: `http://localhost:8000/health`
- Interactive OpenAPI docs: `http://localhost:8000/docs`

### 2. Frontend (Next.js)

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

- Web app: `http://localhost:3000`

---

## Development Roadmap

- [x] **Phase 1:** Project Foundation (monorepo, docs, backend & frontend base, GitHub connected)
- [x] **Phase 2:** Frontend UI (Landing, Dashboard, Business Context, Interview with live MediaRecorder, Review, Processing, Reels, Settings)
- [x] **Phase 3:** Backend Foundation (FastAPI routers, Pydantic schemas, Supabase SQL migration & RLS, pytest suite)
- [x] **Phase 4:** AI Interview Engine (Gemini Flash structured JSON, Edge TTS / optional ElevenLabs, browser smart silence detection)
- [x] **Phase 5:** Video Processing Pipeline (Groq/Deepgram STT, silence/filler detection, SRT/ASS captions, safe FFmpeg 9:16 editor)
- [x] **Phase 6:** Multi-Reel Engine (distinct Hook, Story, Montage, Testimonial strategies + async job orchestrator)
- [x] **Phase 7:** Integration Scaffolding (typed frontend API client, automated unit/router tests — 39 backend tests passing; live-key E2E checklist documented)
- [x] **Phase 8:** Deployment Packaging (Dockerfiles w/ FFmpeg, `.dockerignore`, Vercel/Railway/Supabase guide in `docs/DEPLOYMENT.md`)

---

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Development Guide](docs/DEVELOPMENT.md)
- [Deployment Guide](docs/DEPLOYMENT.md)

---

## Security Notes

- Never commit `.env`, `.env.local`, API keys, Supabase service-role keys, or raw video recordings.
- All AI provider keys live exclusively on the backend.
- Raw recordings are stored in private Supabase Storage buckets and served via short-lived signed URLs.
