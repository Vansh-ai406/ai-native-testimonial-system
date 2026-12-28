# Development Guide

## Local Environment Requirements

- **Git** 2.40+
- **Node.js** 20+ and npm
- **Python** 3.11+ (Note: on Python 3.13+, `audioop-lts` is installed automatically for `pydub` compatibility)
- **FFmpeg & FFprobe** (required starting in Phase 5 for audio extraction, silence detection, and 9:16 video rendering)

### Installing FFmpeg on Windows (for Phase 5)
```powershell
winget install Gyan.FFmpeg
```
Restart your terminal after installation and verify with `ffmpeg -version` and `ffprobe -version`.

### Installing GitHub CLI (Optional, for terminal repo management)
```powershell
winget install GitHub.cli
gh auth login
```

## Running the Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn main:app --reload --port 8000
```

Run backend tests:
```powershell
cd backend
.\.venv\Scripts\pytest
```

## Running the Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Type-check and build frontend:
```powershell
cd frontend
npm run typecheck
npm run build
```

## External Services (Needed in Later Phases)

| Service | Phase | Env Variable | Free Tier |
| --- | --- | --- | --- |
| Google Gemini API | Phase 4 | `GEMINI_API_KEY` | Yes (Google AI Studio) |
| Groq or Deepgram STT | Phase 5 | `GROQ_API_KEY` / `DEEPGRAM_API_KEY` | Yes (free tier / starter credits) |
| Edge TTS | Phase 4 | None (default) | Free |
| ElevenLabs (optional) | Future | `ELEVENLABS_API_KEY` | Limited free tier |
| Supabase | Phase 3 | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Yes |
