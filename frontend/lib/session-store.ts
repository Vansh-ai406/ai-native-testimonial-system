"use client";

import type { BusinessContext, TranscriptEntry } from "@/types";

const BUSINESS_CONTEXT_KEY = "voxareel_business_context";
const RECORDING_META_KEY = "voxareel_recording_meta";
const ACTIVE_SESSION_KEY = "voxareel_active_session_id";
const ACTIVE_JOB_KEY = "voxareel_active_job_id";
const ACTIVE_PROFILE_KEY = "voxareel_active_profile_id";
const TRANSCRIPT_KEY = "voxareel_live_transcript";

export interface RecordingMeta {
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  recordedAt: string;
  objectUrl?: string;
}

export function saveBusinessContext(ctx: BusinessContext): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(BUSINESS_CONTEXT_KEY, JSON.stringify(ctx));
}

export function loadBusinessContext(): BusinessContext | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(BUSINESS_CONTEXT_KEY);
    return raw ? (JSON.parse(raw) as BusinessContext) : null;
  } catch {
    return null;
  }
}

export function saveRecordingMeta(meta: RecordingMeta): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(RECORDING_META_KEY, JSON.stringify(meta));
}

export function loadRecordingMeta(): RecordingMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(RECORDING_META_KEY);
    return raw ? (JSON.parse(raw) as RecordingMeta) : null;
  } catch {
    return null;
  }
}

export function clearRecordingMeta(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(RECORDING_META_KEY);
}

export function saveActiveIds(ids: {
  sessionId?: string | null;
  jobId?: string | null;
  businessProfileId?: string | null;
}): void {
  if (typeof window === "undefined") return;
  if (ids.sessionId !== undefined) {
    if (ids.sessionId) window.sessionStorage.setItem(ACTIVE_SESSION_KEY, ids.sessionId);
    else window.sessionStorage.removeItem(ACTIVE_SESSION_KEY);
  }
  if (ids.jobId !== undefined) {
    if (ids.jobId) window.sessionStorage.setItem(ACTIVE_JOB_KEY, ids.jobId);
    else window.sessionStorage.removeItem(ACTIVE_JOB_KEY);
  }
  if (ids.businessProfileId !== undefined) {
    if (ids.businessProfileId) {
      window.sessionStorage.setItem(ACTIVE_PROFILE_KEY, ids.businessProfileId);
    } else {
      window.sessionStorage.removeItem(ACTIVE_PROFILE_KEY);
    }
  }
}

export function loadActiveIds(): {
  sessionId: string | null;
  jobId: string | null;
  businessProfileId: string | null;
} {
  if (typeof window === "undefined") {
    return { sessionId: null, jobId: null, businessProfileId: null };
  }
  return {
    sessionId: window.sessionStorage.getItem(ACTIVE_SESSION_KEY),
    jobId: window.sessionStorage.getItem(ACTIVE_JOB_KEY),
    businessProfileId: window.sessionStorage.getItem(ACTIVE_PROFILE_KEY),
  };
}

export function saveInterviewTranscript(entries: TranscriptEntry[]): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(TRANSCRIPT_KEY, JSON.stringify(entries));
}

export function loadInterviewTranscript(): TranscriptEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(TRANSCRIPT_KEY);
    return raw ? (JSON.parse(raw) as TranscriptEntry[]) : [];
  } catch {
    return [];
  }
}
