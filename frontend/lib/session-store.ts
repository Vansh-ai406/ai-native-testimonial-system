"use client";

import type { BusinessContext } from "@/types";

const BUSINESS_CONTEXT_KEY = "voxareel_business_context";
const RECORDING_META_KEY = "voxareel_recording_meta";

export interface RecordingMeta {
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  recordedAt: string;
  objectUrl?: string;
}

/**
 * Ephemeral browser session helpers for Phase 2 UI flow.
 * Note: blob object URLs live only in the current tab session and are
 * replaced with private Supabase Storage uploads in Phase 5.
 * Never store API keys or secrets here.
 */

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
