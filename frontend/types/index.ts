/**
 * Shared TypeScript domain types for the Testimonial System.
 */

export type ReelStyle = "hook" | "story" | "montage" | "testimonial";

export type ProcessingStage =
  | "uploading"
  | "extracting_audio"
  | "transcribing"
  | "detecting_silence"
  | "selecting_highlights"
  | "generating_captions"
  | "rendering"
  | "uploading_reels"
  | "completed"
  | "failed";

export interface BusinessContext {
  businessName: string;
  category: string;
  description: string;
  targetAudience: string;
  tone: string;
  language: string;
}
