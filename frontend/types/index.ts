/**
 * Shared TypeScript domain types for the Testimonial System.
 */

export type ReelStyle = "hook" | "story" | "montage" | "testimonial";

export type ProcessingStageId =
  | "uploading"
  | "extracting_audio"
  | "transcribing"
  | "detecting_silence"
  | "selecting_highlights"
  | "generating_captions"
  | "rendering"
  | "uploading_reels";

export interface BusinessContext {
  businessName: string;
  category: string;
  description: string;
  targetAudience: string;
  tone: "Conversational" | "Executive" | "Energetic" | "Warm & Authentic";
  language: string;
}

export interface ProjectSummary {
  id: string;
  businessName: string;
  category: string;
  status: "completed" | "processing" | "draft";
  reelCount: number;
  createdAt: string;
  durationSec: number;
}

export interface ReelItem {
  id: string;
  style: ReelStyle;
  title: string;
  tagline: string;
  strategy: string;
  durationLabel: string;
  aspectRatio: "9:16";
  resolution: string;
  sampleCaption: string;
  editingNotes: string[];
  accentClass: string;
  badgeClass: string;
}

export interface TranscriptEntry {
  id: string;
  speaker: "AI Interviewer" | "Customer";
  timestamp: string;
  text: string;
}

export interface ProcessingStageItem {
  id: ProcessingStageId;
  label: string;
  description: string;
  phaseNote: string;
}
