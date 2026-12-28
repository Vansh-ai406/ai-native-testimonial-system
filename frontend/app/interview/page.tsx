"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  Circle,
  Mic,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AiAvatar } from "@/components/AiAvatar";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";
import { useSilenceDetection } from "@/hooks/useSilenceDetection";
import { DEMO_INTERVIEW_QUESTIONS } from "@/lib/demo-data";
import {
  loadBusinessContext,
  saveBusinessContext,
  saveRecordingMeta,
} from "@/lib/session-store";
import type { BusinessContext } from "@/types";

const DEFAULT_CONTEXT: BusinessContext = {
  businessName: "",
  category: "B2B SaaS",
  description: "",
  targetAudience: "",
  tone: "Conversational",
  language: "English",
};

const CATEGORIES = [
  "B2B SaaS",
  "E-Commerce",
  "Healthcare",
  "Education",
  "Fitness & Wellness",
  "Agency / Services",
  "Consumer App",
  "Other",
];

const TONES: BusinessContext["tone"][] = [
  "Conversational",
  "Executive",
  "Energetic",
  "Warm & Authentic",
];

const LANGUAGES = ["English", "Spanish", "French", "German", "Hindi"];

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export default function InterviewPage() {
  const router = useRouter();
  const [step, setStep] = useState<"context" | "studio">("context");
  const [context, setContext] = useState<BusinessContext>(DEFAULT_CONTEXT);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [avatarMode, setAvatarMode] = useState<"idle" | "speaking" | "listening">("idle");
  const [formNotice, setFormNotice] = useState<string | null>(null);

  const recorder = useMediaRecorder();

  const handleNextQuestionRef = () => {
    setQuestionIndex((prev) => {
      const nextIdx = Math.min(prev + 1, DEMO_INTERVIEW_QUESTIONS.length - 1);
      if (nextIdx !== prev) {
        const nextText = DEMO_INTERVIEW_QUESTIONS[nextIdx];
        setAvatarMode("speaking");
        if (voiceEnabled && typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(nextText);
          utterance.onend = () => setAvatarMode("listening");
          window.speechSynthesis.speak(utterance);
        }
      }
      return nextIdx;
    });
  };

  const silence = useSilenceDetection({
    enabled: autoAdvance && recorder.state === "recording",
    audioLevel: recorder.audioLevel,
    onSilenceDetected: handleNextQuestionRef,
  });

  useEffect(() => {
    const saved = loadBusinessContext();
    if (saved) {
      setContext(saved);
    }
  }, []);

  // When a clip finishes stopping, save session metadata and navigate to /review
  useEffect(() => {
    if (recorder.state === "stopped" && recorder.recordedClip) {
      saveRecordingMeta({
        mimeType: recorder.recordedClip.mimeType,
        sizeBytes: recorder.recordedClip.sizeBytes,
        durationSec: recorder.recordedClip.durationSec,
        recordedAt: new Date().toISOString(),
        objectUrl: recorder.recordedClip.url,
      });
      router.push("/review");
    }
  }, [recorder.recordedClip, recorder.state, router]);

  const currentQuestion = DEMO_INTERVIEW_QUESTIONS[questionIndex];
  const progressPct = Math.round(
    ((questionIndex + 1) / DEMO_INTERVIEW_QUESTIONS.length) * 100
  );

  const handleContextSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      setFormNotice("Please complete the required fields highlighted above.");
      return;
    }
    setFormNotice(null);
    saveBusinessContext(context);
    setStep("studio");
    setAvatarMode("speaking");
  };

  const speakPreview = (text: string) => {
    if (!voiceEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.onstart = () => setAvatarMode("speaking");
    utterance.onend = () =>
      setAvatarMode(recorder.state === "recording" ? "listening" : "idle");
    window.speechSynthesis.speak(utterance);
  };

  const handleNextQuestion = () => {
    const nextIdx = Math.min(questionIndex + 1, DEMO_INTERVIEW_QUESTIONS.length - 1);
    setQuestionIndex(nextIdx);
    const nextText = DEMO_INTERVIEW_QUESTIONS[nextIdx];
    setAvatarMode("speaking");
    speakPreview(nextText);
  };

  const handleStartRecording = () => {
    recorder.startRecording();
    setAvatarMode("listening");
    speakPreview(currentQuestion);
  };

  return (
    <AppShell
      title={step === "context" ? "Business Context" : "AI Interview Studio"}
      subtitle={
        step === "context"
          ? "Configure context so the AI interviewer asks relevant, tailored follow-up questions."
          : `Interviewing for ${context.businessName || "your project"} · ${context.tone} tone · ${context.language}`
      }
      actions={
        step === "studio" ? (
          <button
            type="button"
            onClick={() => setStep("context")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/5"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Edit Context
          </button>
        ) : undefined
      }
    >
      {/* Step indicator */}
      <div className="mb-6 flex items-center gap-3 text-xs font-medium">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
            step === "context"
              ? "border-blue-400/40 bg-blue-500/15 text-blue-200"
              : "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          {step === "studio" && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
          1. Business Context
        </span>
        <span className="h-px w-6 bg-white/20" aria-hidden="true" />
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
            step === "studio"
              ? "border-blue-400/40 bg-blue-500/15 text-blue-200"
              : "border-white/15 bg-white/5 text-slate-400"
          }`}
        >
          2. Interview Recording
        </span>
      </div>

      {step === "context" ? (
        <form
          onSubmit={handleContextSubmit}
          className="glass-panel mx-auto max-w-3xl rounded-2xl p-6 sm:p-8"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="businessName" className="block text-sm font-medium text-white">
                Business name <span className="text-red-400">*</span>
              </label>
              <span id="businessName-hint" className="mt-1 mb-2 block text-xs text-slate-400">
                Displayed in interviewer prompts and summaries.
              </span>
              <input
                id="businessName"
                name="businessName"
                type="text"
                required
                minLength={2}
                placeholder="e.g. Northstar Analytics"
                aria-describedby="businessName-hint"
                value={context.businessName}
                onChange={(e) => setContext({ ...context, businessName: e.target.value })}
                className="field-control"
              />
              <p className="field-error">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Enter at least 2 characters for the business name.
              </p>
            </div>

            <div>
              <label htmlFor="category" className="block text-sm font-medium text-white">
                Business category <span className="text-red-400">*</span>
              </label>
              <span id="category-hint" className="mt-1 mb-2 block text-xs text-slate-400">
                Helps tailor industry terminology.
              </span>
              <select
                id="category"
                name="category"
                required
                aria-describedby="category-hint"
                value={context.category}
                onChange={(e) => setContext({ ...context, category: e.target.value })}
                className="field-control"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-slate-950 text-white">
                    {cat}
                  </option>
                ))}
              </select>
              <p className="field-error">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Select a business category.
              </p>
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor="description" className="block text-sm font-medium text-white">
              Product or service description <span className="text-red-400">*</span>
            </label>
            <span id="description-hint" className="mt-1 mb-2 block text-xs text-slate-400">
              Minimum 20 characters explaining what you offer and the problem it solves.
            </span>
            <textarea
              id="description"
              name="description"
              required
              minLength={20}
              rows={4}
              placeholder="Briefly describe your product, core value proposition, and typical customer outcome..."
              aria-describedby="description-hint"
              value={context.description}
              onChange={(e) => setContext({ ...context, description: e.target.value })}
              className="field-control resize-y"
            />
            <p className="field-error">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Please enter at least 20 characters describing your product or service.
            </p>
          </div>

          <div className="mt-5">
            <label htmlFor="targetAudience" className="block text-sm font-medium text-white">
              Target audience <span className="text-red-400">*</span>
            </label>
            <span id="audience-hint" className="mt-1 mb-2 block text-xs text-slate-400">
              Who will watch the finished testimonial reels?
            </span>
            <input
              id="targetAudience"
              name="targetAudience"
              type="text"
              required
              minLength={3}
              placeholder="e.g. SaaS founders, marketing leads, busy parents"
              aria-describedby="audience-hint"
              value={context.targetAudience}
              onChange={(e) => setContext({ ...context, targetAudience: e.target.value })}
              className="field-control"
            />
            <p className="field-error">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Enter your target audience (at least 3 characters).
            </p>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="tone" className="block text-sm font-medium text-white">
                Desired testimonial tone
              </label>
              <span className="mt-1 mb-2 block text-xs text-slate-400">
                Guides interviewer phrasing and pacing.
              </span>
              <select
                id="tone"
                name="tone"
                value={context.tone}
                onChange={(e) =>
                  setContext({ ...context, tone: e.target.value as BusinessContext["tone"] })
                }
                className="field-control"
              >
                {TONES.map((tone) => (
                  <option key={tone} value={tone} className="bg-slate-950 text-white">
                    {tone}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="language" className="block text-sm font-medium text-white">
                Interview language
              </label>
              <span className="mt-1 mb-2 block text-xs text-slate-400">
                Used for Gemini questions, TTS, and STT.
              </span>
              <select
                id="language"
                name="language"
                value={context.language}
                onChange={(e) => setContext({ ...context, language: e.target.value })}
                className="field-control"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang} className="bg-slate-950 text-white">
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {formNotice && (
            <p role="alert" className="mt-4 flex items-center gap-2 text-sm text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {formNotice}
            </p>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
            <p className="text-xs text-slate-400">
              Saved locally in your browser session. Syncs to Supabase in Phase 3.
            </p>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500"
            >
              Continue to Studio
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-5">
          <DemoBanner
            title="Live Camera + Preview Questions"
            message="Webcam & microphone recording uses your real browser MediaRecorder locally. Interview prompts are preview questions until Gemini Flash and Edge TTS connect in Phase 4."
          />

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left: AI Avatar & Active Question */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              <AiAvatar mode={avatarMode} />

              <div className="glass-panel rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-blue-300">
                    Question {questionIndex + 1} of {DEMO_INTERVIEW_QUESTIONS.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVoiceEnabled((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-slate-200 transition hover:bg-white/5"
                  >
                    {voiceEnabled ? (
                      <Volume2 className="h-3.5 w-3.5 text-blue-300" aria-hidden="true" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    )}
                    {voiceEnabled ? "Voice On" : "Voice Off"}
                  </button>
                </div>

                {/* Progress Bar */}
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <p className="mt-4 text-base font-medium leading-relaxed text-white">
                  {currentQuestion}
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakPreview(currentQuestion)}
                      disabled={!voiceEnabled}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Replay Audio
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoAdvance((prev) => !prev)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        autoAdvance
                          ? "border-violet-400/40 bg-violet-500/15 text-violet-200"
                          : "border-white/15 text-slate-300 hover:bg-white/5"
                      }`}
                    >
                      {autoAdvance ? "Smart Silence: On" : "Smart Silence: Off"}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    disabled={questionIndex >= DEMO_INTERVIEW_QUESTIONS.length - 1}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Next Question
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {autoAdvance && recorder.state === "recording" && (
                  <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>
                        {silence.isSpeaking
                          ? "Speech detected..."
                          : silence.silenceProgress > 0
                            ? "Silence detected — advancing soon"
                            : "Waiting for answer"}
                      </span>
                      <span className="font-mono text-violet-300">
                        {Math.round(silence.silenceProgress * 100)}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-violet-400 transition-all duration-100"
                        style={{ width: `${Math.round(silence.silenceProgress * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Live Webcam Preview & Recording Controls */}
            <div className="glass-panel flex flex-col overflow-hidden rounded-2xl lg:col-span-7">
              <div className="relative aspect-video w-full bg-slate-950">
                <video
                  ref={recorder.videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full -scale-x-100 object-cover"
                />

                {/* Overlay Badges */}
                <div className="absolute left-3 top-3 flex items-center gap-2">
                  {recorder.state === "recording" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-600/80 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                      <Circle className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      REC {formatTimer(recorder.elapsedSec)}
                    </span>
                  ) : recorder.state === "paused" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/80 px-3 py-1 text-xs font-semibold text-slate-950 backdrop-blur">
                      PAUSED {formatTimer(recorder.elapsedSec)}
                    </span>
                  ) : (
                    <span className="rounded-full border border-white/15 bg-black/55 px-3 py-1 text-xs text-slate-200 backdrop-blur">
                      {recorder.state === "ready" ? "Camera Ready" : "Camera Off"}
                    </span>
                  )}
                </div>

                {/* Idle / Error Overlay */}
                {(recorder.state === "idle" || recorder.state === "error") && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#060913]/90 p-6 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/5">
                      <CameraOff className="h-6 w-6 text-slate-300" aria-hidden="true" />
                    </div>
                    <p className="mt-4 text-sm font-medium text-white">
                      {recorder.state === "error"
                        ? "Camera / Microphone Error"
                        : "Enable your camera and microphone"}
                    </p>
                    <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
                      {recorder.error ??
                        "Recording stays strictly in your browser until upload is enabled in Phase 5."}
                    </p>
                    <button
                      type="button"
                      onClick={() => void recorder.enableCamera()}
                      className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      Allow Camera & Mic
                    </button>
                  </div>
                )}
              </div>

              {/* Bottom Controls Bar */}
              <div className="flex flex-col gap-4 border-t border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                {/* Mic Meter */}
                <div className="flex items-center gap-3">
                  <Mic className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
                  <div className="w-28">
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-75"
                        style={{ width: `${Math.round(recorder.audioLevel * 100)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {recorder.mimeType ? recorder.mimeType.split(";")[0] : "No stream yet"}
                    </p>
                  </div>
                </div>

                {/* Primary Controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  {recorder.state === "ready" && (
                    <button
                      type="button"
                      onClick={handleStartRecording}
                      className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500"
                    >
                      <Circle className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      Start Recording
                    </button>
                  )}

                  {recorder.state === "recording" && (
                    <>
                      <button
                        type="button"
                        onClick={recorder.pauseRecording}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-white/10"
                      >
                        <Pause className="h-4 w-4" aria-hidden="true" />
                        Pause
                      </button>
                      <button
                        type="button"
                        onClick={recorder.stopRecording}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        Finish & Review
                      </button>
                    </>
                  )}

                  {recorder.state === "paused" && (
                    <>
                      <button
                        type="button"
                        onClick={recorder.resumeRecording}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500"
                      >
                        <Play className="h-4 w-4" aria-hidden="true" />
                        Resume
                      </button>
                      <button
                        type="button"
                        onClick={recorder.stopRecording}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        Finish & Review
                      </button>
                    </>
                  )}

                  {(recorder.state === "idle" || recorder.state === "error") && (
                    <button
                      type="button"
                      onClick={() => router.push("/review")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
                    >
                      Skip to Review UI
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
