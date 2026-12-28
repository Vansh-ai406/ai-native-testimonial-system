import type {
  ProcessingStageItem,
  ProjectSummary,
  ReelItem,
  TranscriptEntry,
} from "@/types";

/**
 * DEMO PREVIEW FIXTURES (Phase 2 UI only).
 * None of this represents live AI output or database state.
 * Real Supabase records, Gemini questions, transcripts, FFmpeg jobs,
 * and MP4 reels replace these fixtures in Phases 3–6.
 */

export const DEMO_PROJECTS: ProjectSummary[] = [
  {
    id: "demo-1",
    businessName: "Northstar Analytics",
    category: "B2B SaaS",
    status: "completed",
    reelCount: 4,
    createdAt: "Demo sample",
    durationSec: 168,
  },
  {
    id: "demo-2",
    businessName: "Aura Dental Studio",
    category: "Healthcare",
    status: "processing",
    reelCount: 0,
    createdAt: "Demo sample",
    durationSec: 142,
  },
  {
    id: "demo-3",
    businessName: "PeakFit Coaching",
    category: "Fitness & Wellness",
    status: "completed",
    reelCount: 4,
    createdAt: "Demo sample",
    durationSec: 194,
  },
];

export const DEMO_REELS: ReelItem[] = [
  {
    id: "reel-hook",
    style: "hook",
    title: "The Hook",
    tagline: "Scroll-stopping opener in under 20 seconds",
    strategy:
      "Opens with the boldest outcome statement, removes lead-in pauses, and adds punchy dynamic captions with subtle zoom-ins.",
    durationLabel: "0:18",
    aspectRatio: "9:16",
    resolution: "1080 × 1920",
    sampleCaption: "“We cut our weekly reporting time from 9 hours down to 20 minutes.”",
    editingNotes: [
      "Highest-impact quote first",
      "Aggressive silence trimming (>350ms)",
      "Fast Ken Burns zoom (1.00 → 1.08)",
      "High-energy background bed (-22 dB)",
    ],
    accentClass: "from-cyan-500/30 via-blue-600/20 to-slate-950",
    badgeClass: "border-cyan-400/30 bg-cyan-500/10 text-cyan-200",
  },
  {
    id: "reel-story",
    style: "story",
    title: "The Story",
    tagline: "Problem → Solution → Transformation arc",
    strategy:
      "Preserves natural conversational pacing chronologically so viewers follow the customer's full before-and-after journey.",
    durationLabel: "0:54",
    aspectRatio: "9:16",
    resolution: "1080 × 1920",
    sampleCaption: "“Before switching, every team had a different spreadsheet. Now everything clicks.”",
    editingNotes: [
      "Chronological narrative segments",
      "Natural pause preservation (600–800ms)",
      "Soft blurred background fill",
      "Warm ambient music ducked under speech",
    ],
    accentClass: "from-violet-500/30 via-indigo-600/20 to-slate-950",
    badgeClass: "border-violet-400/30 bg-violet-500/10 text-violet-200",
  },
  {
    id: "reel-montage",
    style: "montage",
    title: "The Montage",
    tagline: "Rapid-fire highlights built for Reels & Shorts",
    strategy:
      "Stitches crisp, energetic proof phrases from across the entire interview into a rhythmic highlight cut.",
    durationLabel: "0:32",
    aspectRatio: "9:16",
    resolution: "1080 × 1920",
    sampleCaption: "“Fast onboarding. Zero guesswork. Real ROI in week one.”",
    editingNotes: [
      "Multi-clip highlight jumps",
      "Beat-aligned caption pops",
      "Alternating crop framing",
      "Upbeat instrumental track (-19 dB)",
    ],
    accentClass: "from-blue-500/30 via-purple-600/25 to-slate-950",
    badgeClass: "border-blue-400/30 bg-blue-500/10 text-blue-200",
  },
  {
    id: "reel-testimonial",
    style: "testimonial",
    title: "The Testimonial",
    tagline: "Executive trust cut for landing pages & ads",
    strategy:
      "A clean, measured presentation emphasizing credibility, customer experience, and concrete results with broadcast-safe audio.",
    durationLabel: "0:46",
    aspectRatio: "9:16",
    resolution: "1080 × 1920",
    sampleCaption: "“I would recommend this to any operations lead trying to scale cleanly.”",
    editingNotes: [
      "Balanced LUFS loudness normalization",
      "Subtle lower-third & clean captions",
      "Gentle slow zoom (1.00 → 1.04)",
      "Minimal background score (-26 dB)",
    ],
    accentClass: "from-emerald-500/20 via-blue-600/20 to-slate-950",
    badgeClass: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
  },
];

export const DEMO_INTERVIEW_QUESTIONS: string[] = [
  "To start, could you briefly introduce yourself and describe the challenge you were facing before trying the product?",
  "What made you decide to give it a shot over other options you had looked at?",
  "Walk me through a specific moment when you realized it was actually making a difference for your team.",
  "If you had to share one measurable result or outcome, what stands out most?",
  "What would you tell someone who is currently on the fence about getting started?",
];

export const DEMO_TRANSCRIPT: TranscriptEntry[] = [
  {
    id: "t1",
    speaker: "AI Interviewer",
    timestamp: "00:00",
    text: "To start, could you briefly introduce yourself and describe the challenge you were facing before trying the product?",
  },
  {
    id: "t2",
    speaker: "Customer",
    timestamp: "00:08",
    text: "Sure! Before this, collecting customer stories meant chasing people for weeks and spending hours editing clips manually.",
  },
  {
    id: "t3",
    speaker: "AI Interviewer",
    timestamp: "00:26",
    text: "What changed once you switched to the guided workflow?",
  },
  {
    id: "t4",
    speaker: "Customer",
    timestamp: "00:32",
    text: "Our customers just open a link, answer a few thoughtful questions, and we get vertical reels ready for Instagram.",
  },
];

export const PROCESSING_STAGES: ProcessingStageItem[] = [
  {
    id: "uploading",
    label: "Uploading video",
    description: "Transferring validated webcam recording into a private Supabase bucket.",
    phaseNote: "Phase 5",
  },
  {
    id: "extracting_audio",
    label: "Extracting audio",
    description: "Separating clean mono PCM audio track via FFmpeg for analysis.",
    phaseNote: "Phase 5",
  },
  {
    id: "transcribing",
    label: "Transcribing speech",
    description: "Generating word-level timestamps via Groq or Deepgram STT.",
    phaseNote: "Phase 5",
  },
  {
    id: "detecting_silence",
    label: "Detecting silence",
    description: "Analyzing pause thresholds with Pydub while protecting natural speech boundaries.",
    phaseNote: "Phase 5",
  },
  {
    id: "selecting_highlights",
    label: "Selecting highlights",
    description: "Mapping transcript moments to Hook, Story, Montage, and Testimonial cuts.",
    phaseNote: "Phase 6",
  },
  {
    id: "generating_captions",
    label: "Generating captions",
    description: "Building styled SRT/ASS subtitle files aligned to edited segments.",
    phaseNote: "Phase 5",
  },
  {
    id: "rendering",
    label: "Rendering video",
    description: "Reframing 9:16 vertical MP4s with blurred fill, zoom, captions, and mixed music.",
    phaseNote: "Phase 5–6",
  },
  {
    id: "uploading_reels",
    label: "Uploading final reels",
    description: "Storing outputs securely and generating short-lived signed preview/download URLs.",
    phaseNote: "Phase 6",
  },
];
