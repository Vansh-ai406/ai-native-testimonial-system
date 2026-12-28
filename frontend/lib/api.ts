/**
 * Central typed API client for communicating with the FastAPI backend.
 * Matches the backend's structured error envelope:
 *   { error: { code, message, details } }
 */

import type { BusinessContext, ProcessingStageId, ReelStyle } from "@/types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code = "api_error",
    details: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  providers?: ProviderReadiness;
}

export interface ProviderReadiness {
  supabase_configured: boolean;
  gemini_configured: boolean;
  stt_provider: string;
  stt_configured: boolean;
  tts_provider: string;
}

export interface BackendBusinessProfile {
  id: string;
  user_id: string;
  business_name: string;
  category: string;
  description: string;
  target_audience: string;
  tone: BusinessContext["tone"];
  language: string;
  created_at: string;
}

export interface BackendProcessingJob {
  id: string;
  user_id: string;
  session_id: string;
  status: "queued" | "running" | "completed" | "failed";
  stage: ProcessingStageId | "completed" | "failed";
  progress_percent: number;
  error_message: string | null;
}

export interface BackendGeneratedReel {
  id: string;
  session_id: string;
  style: ReelStyle;
  title: string;
  storage_path: string;
  duration_sec: number | null;
  width: number;
  height: number;
}

async function requestJson<T>(
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  const finalHeaders = new Headers(headers);
  if (token) {
    finalHeaders.set("Authorization", `Bearer ${token}`);
  }
  if (rest.body && !(rest.body instanceof FormData) && !finalHeaders.has("Content-Type")) {
    finalHeaders.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: finalHeaders,
    cache: "no-store",
  });

  if (!response.ok) {
    let code = "api_error";
    let message = `Request failed with status ${response.status}`;
    let details: Record<string, unknown> = {};
    try {
      const payload = (await response.json()) as {
        error?: { code?: string; message?: string; details?: Record<string, unknown> };
      };
      if (payload.error) {
        code = payload.error.code ?? code;
        message = payload.error.message ?? message;
        details = payload.error.details ?? details;
      }
    } catch {
      // Fallback to HTTP status message when response isn't JSON
    }
    throw new ApiError(message, response.status, code, details);
  }

  return (await response.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health");
}

export function fetchProviders(): Promise<ProviderReadiness> {
  return requestJson<ProviderReadiness>("/api/v1/auth/providers");
}

export function fetchMe(token: string): Promise<{ id: string; email: string | null }> {
  return requestJson("/api/v1/auth/me", { token });
}

export function createBusinessProfile(
  token: string,
  ctx: BusinessContext
): Promise<BackendBusinessProfile> {
  return requestJson<BackendBusinessProfile>("/api/v1/interviews/business-profiles", {
    method: "POST",
    token,
    body: JSON.stringify({
      business_name: ctx.businessName,
      category: ctx.category,
      description: ctx.description,
      target_audience: ctx.targetAudience,
      tone: ctx.tone,
      language: ctx.language,
    }),
  });
}

export function listBusinessProfiles(token: string): Promise<BackendBusinessProfile[]> {
  return requestJson<BackendBusinessProfile[]>("/api/v1/interviews/business-profiles", {
    token,
  });
}

export interface BackendInterviewSession {
  id: string;
  user_id: string;
  business_profile_id: string;
  status: "draft" | "in_progress" | "recorded" | "processing" | "completed" | "failed";
  current_question_index: number;
  max_questions: number;
  created_at: string;
}

export function listInterviewSessions(token: string): Promise<BackendInterviewSession[]> {
  return requestJson<BackendInterviewSession[]>("/api/v1/interviews/sessions", { token });
}

export function startInterview(
  token: string,
  businessProfileId: string,
  maxQuestions = 6
): Promise<Record<string, unknown>> {
  return requestJson("/api/v1/interviews/start", {
    method: "POST",
    token,
    body: JSON.stringify({
      business_profile_id: businessProfileId,
      max_questions: maxQuestions,
    }),
  });
}

export function submitAnswerAndGetNext(
  token: string,
  sessionId: string,
  answerTranscript: string
): Promise<Record<string, unknown>> {
  return requestJson(`/api/v1/interviews/${sessionId}/next`, {
    method: "POST",
    token,
    body: JSON.stringify({ answer_transcript: answerTranscript }),
  });
}

export async function synthesizeSpeech(
  token: string,
  text: string,
  voice?: string
): Promise<Blob> {
  const response = await fetch(`${API_BASE_URL}/api/v1/interviews/tts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text, voice }),
  });
  if (!response.ok) {
    throw new ApiError(`TTS synthesis failed (${response.status})`, response.status);
  }
  return response.blob();
}

export function transcribeAnswerClip(
  token: string,
  audioBlob: Blob,
  language?: string
): Promise<{ text: string; language: string | null; provider: string }> {
  const formData = new FormData();
  const ext = audioBlob.type.includes("wav") ? "wav" : audioBlob.type.includes("mp4") ? "mp4" : "webm";
  formData.append("file", audioBlob, `answer.${ext}`);
  if (language) {
    formData.append("language", language);
  }
  return requestJson("/api/v1/interviews/transcribe", {
    method: "POST",
    token,
    body: formData,
  });
}

export function startLiveAvatarSession(
  token: string,
  ctx: BusinessContext
): Promise<{ conversation_id: string; conversation_url: string; status: string }> {
  return requestJson("/api/v1/interviews/avatar/session", {
    method: "POST",
    token,
    body: JSON.stringify({
      business_name: ctx.businessName,
      category: ctx.category,
      description: ctx.description,
      target_audience: ctx.targetAudience,
      tone: ctx.tone,
      language: ctx.language,
    }),
  });
}

export function endLiveAvatarSession(
  token: string,
  conversationId: string
): Promise<{ status: string; conversation_id: string }> {
  return requestJson(`/api/v1/interviews/avatar/${encodeURIComponent(conversationId)}/end`, {
    method: "POST",
    token,
  });
}

export function uploadInterviewVideo(
  token: string,
  sessionId: string,
  file: Blob,
  filename = "interview.webm"
): Promise<Record<string, unknown>> {
  const formData = new FormData();
  formData.append("session_id", sessionId);
  formData.append("file", file, filename);
  return requestJson("/api/v1/uploads/video", {
    method: "POST",
    token,
    body: formData,
  });
}

export function startProcessingJob(
  token: string,
  sessionId: string
): Promise<BackendProcessingJob> {
  return requestJson<BackendProcessingJob>(`/api/v1/process/${sessionId}`, {
    method: "POST",
    token,
  });
}

export function getProcessingJob(
  token: string,
  jobId: string
): Promise<BackendProcessingJob> {
  return requestJson<BackendProcessingJob>(`/api/v1/process/jobs/${jobId}`, { token });
}

export function listSessionReels(
  token: string,
  sessionId: string
): Promise<BackendGeneratedReel[]> {
  return requestJson<BackendGeneratedReel[]>(`/api/v1/reels/${sessionId}`, { token });
}

export function getReelDownloadUrl(
  token: string,
  reelId: string
): Promise<{ signed_url: string; expires_in_sec: number }> {
  return requestJson(`/api/v1/reels/item/${reelId}/download`, { token });
}

export { API_BASE_URL };
