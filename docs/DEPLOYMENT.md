# Deployment Guide (Planned — Phase 8)

This guide will be completed and verified during Phase 8.

## Target Production Topology

- **Frontend (`frontend/`):** Deployed on **Vercel**
  - Configure `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
  - Never expose `SUPABASE_SERVICE_ROLE_KEY` or AI keys in Vercel public variables.
- **Backend (`backend/`):** Deployed on **Railway** or **Render** (Docker image with FFmpeg installed)
  - Configure `CORS_ORIGINS` strictly to your Vercel production domain.
  - Configure `GEMINI_API_KEY`, STT key, and Supabase server credentials.
  - Configure health check path: `/health`.
- **Database & Storage:** **Supabase**
  - Run SQL schema and RLS migrations.
  - Create private storage buckets for raw recordings and rendered reels.
