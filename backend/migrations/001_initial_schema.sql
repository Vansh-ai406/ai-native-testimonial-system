-- ============================================================================
-- AI-Native Autonomous Testimonial System — Phase 3 Initial Schema
-- Run this migration inside your Supabase SQL Editor (Project -> SQL Editor).
--
-- Security guarantees:
--   1. Every table enforces Row Level Security (RLS) scoped to auth.uid().
--   2. Raw recordings & generated reels use PRIVATE storage buckets.
--   3. Storage objects are isolated per user via top-level folder <auth.uid()>.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Helper trigger to keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. Users (mirrors auth.users)
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 2. Business profiles
create table if not exists public.business_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  business_name text not null check (char_length(business_name) between 2 and 120),
  category text not null check (char_length(category) between 2 and 80),
  description text not null check (char_length(description) >= 20),
  target_audience text not null check (char_length(target_audience) >= 3),
  tone text not null default 'Conversational'
    check (tone in ('Conversational', 'Executive', 'Energetic', 'Warm & Authentic')),
  language text not null default 'English',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 3. Interview sessions
create table if not exists public.interview_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  business_profile_id uuid not null references public.business_profiles (id) on delete cascade,
  status text not null default 'draft'
    check (status in ('draft', 'in_progress', 'recorded', 'processing', 'completed', 'failed')),
  current_question_index integer not null default 0 check (current_question_index >= 0),
  max_questions integer not null default 6 check (max_questions between 2 and 12),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 4. Interview questions
create table if not exists public.interview_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  session_id uuid not null references public.interview_sessions (id) on delete cascade,
  sequence_number integer not null check (sequence_number >= 1),
  question_text text not null,
  rationale text,
  tts_audio_path text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (session_id, sequence_number)
);

-- 5. Interview responses
create table if not exists public.interview_responses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  session_id uuid not null references public.interview_sessions (id) on delete cascade,
  question_id uuid not null references public.interview_questions (id) on delete cascade,
  transcript_text text not null,
  word_timestamps jsonb,
  confidence_score double precision,
  created_at timestamptz not null default timezone('utc', now())
);

-- 6. Video assets (raw uploaded webcam footage)
create table if not exists public.video_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  session_id uuid not null references public.interview_sessions (id) on delete cascade,
  storage_bucket text not null default 'raw-recordings',
  storage_path text not null unique,
  mime_type text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0),
  duration_sec double precision,
  created_at timestamptz not null default timezone('utc', now())
);

-- 7. Processing jobs (tracks real async FFmpeg/AI pipeline stages)
create table if not exists public.processing_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  session_id uuid not null references public.interview_sessions (id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'completed', 'failed')),
  stage text not null default 'uploading'
    check (stage in (
      'uploading', 'extracting_audio', 'transcribing', 'detecting_silence',
      'selecting_highlights', 'generating_captions', 'rendering',
      'uploading_reels', 'completed', 'failed'
    )),
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 8. Generated reels (Hook, Story, Montage, Testimonial)
create table if not exists public.generated_reels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  session_id uuid not null references public.interview_sessions (id) on delete cascade,
  processing_job_id uuid references public.processing_jobs (id) on delete set null,
  style text not null check (style in ('hook', 'story', 'montage', 'testimonial')),
  title text not null,
  storage_bucket text not null default 'generated-reels',
  storage_path text not null unique,
  duration_sec double precision,
  width integer not null default 1080,
  height integer not null default 1920,
  editing_metadata jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  unique (session_id, style)
);

-- Indexes for common user-scoped queries
create index if not exists idx_business_profiles_user on public.business_profiles (user_id);
create index if not exists idx_interview_sessions_user on public.interview_sessions (user_id, created_at desc);
create index if not exists idx_interview_questions_session on public.interview_questions (session_id, sequence_number);
create index if not exists idx_interview_responses_session on public.interview_responses (session_id);
create index if not exists idx_video_assets_session on public.video_assets (session_id);
create index if not exists idx_processing_jobs_user_status on public.processing_jobs (user_id, status);
create index if not exists idx_generated_reels_session on public.generated_reels (session_id);

-- updated_at triggers
drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists trg_business_profiles_updated_at on public.business_profiles;
create trigger trg_business_profiles_updated_at before update on public.business_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_interview_sessions_updated_at on public.interview_sessions;
create trigger trg_interview_sessions_updated_at before update on public.interview_sessions
  for each row execute function public.set_updated_at();

drop trigger if exists trg_processing_jobs_updated_at on public.processing_jobs;
create trigger trg_processing_jobs_updated_at before update on public.processing_jobs
  for each row execute function public.set_updated_at();

-- Enable Row Level Security on every table
alter table public.users enable row level security;
alter table public.business_profiles enable row level security;
alter table public.interview_sessions enable row level security;
alter table public.interview_questions enable row level security;
alter table public.interview_responses enable row level security;
alter table public.video_assets enable row level security;
alter table public.processing_jobs enable row level security;
alter table public.generated_reels enable row level security;

-- Per-user RLS policies
create policy "Users can view own profile" on public.users
  for select using (auth.uid() = id);
create policy "Users can update own profile" on public.users
  for update using (auth.uid() = id);

create policy "Users manage own business profiles" on public.business_profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own interview sessions" on public.interview_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own interview questions" on public.interview_questions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own interview responses" on public.interview_responses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own video assets" on public.video_assets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users view own processing jobs" on public.processing_jobs
  for select using (auth.uid() = user_id);

create policy "Users view own generated reels" on public.generated_reels
  for select using (auth.uid() = user_id);

-- Private Storage Buckets (never public!)
insert into storage.buckets (id, name, public)
values ('raw-recordings', 'raw-recordings', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('generated-reels', 'generated-reels', false)
on conflict (id) do nothing;

-- Storage RLS: users can only read/write inside their own <auth.uid()>/ prefix
create policy "Users access own raw recordings" on storage.objects
  for all
  using (bucket_id = 'raw-recordings' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'raw-recordings' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users read own generated reels" on storage.objects
  for select
  using (bucket_id = 'generated-reels' and (storage.foldername(name))[1] = auth.uid()::text);
