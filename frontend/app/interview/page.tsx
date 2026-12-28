"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  Circle,
  Loader2,
  Mic,
  Pause,
  Play,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AiAvatar } from "@/components/AiAvatar";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { useAuth } from "@/hooks/useAuth";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";
import { useSilenceDetection } from "@/hooks/useSilenceDetection";
import {
  createBusinessProfile,
  startInterview,
  submitAnswerAndGetNext,
  synthesizeSpeech,
} from "@/lib/api";
import { DEMO_INTERVIEW_QUESTIONS } from "@/lib/demo-data";
import { setRecordedBlob } from "@/lib/recording-buffer";
import {
  loadBusinessContext,
  saveActiveIds,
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
const MAX_QUESTIONS = 5;

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export default function InterviewPage() {
  const router = useRouter();
  const auth = useAuth();
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const ttsUrlRef = useRef<string | null>(null);

  const [step, setStep] = useState<"context" | "studio">("context");
  const [context, setContext] = useState<BusinessContext>(DEFAULT_CONTEXT);
  const [liveSessionId, setLiveSessionId] = useState<string | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<string>(DEMO_INTERVIEW_QUESTIONS[0]);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [answerDraft, setAnswerDraft] = useState("");
  const [interviewEnded, setInterviewEnded] = useState(false);

  const [startingLive, setStartingLive] = useState(false);
  const [loadingNext, setLoadingNext] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [avatarMode, setAvatarMode] = useState<"idle" | "speaking" | "listening">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorder = useMediaRecorder();
  const isLiveMode = Boolean(auth.accessToken && liveSessionId);

  useEffect(() => {
    const saved = loadBusinessContext();
    if (saved) setContext(saved);
    return () => {
      if (ttsUrlRef.current) URL.revokeObjectURL(ttsUrlRef.current);
    };
  }, []);

  // When a clip finishes stopping, stash the real Blob for upload on /review.
  useEffect(() => {
    if (recorder.state === "stopped" && recorder.recordedClip) {
      const objectUrl = setRecordedBlob(
        recorder.recordedClip.blob,
        recorder.recordedClip.mimeType
      );
      saveRecordingMeta({
        mimeType: recorder.recordedClip.mimeType,
        sizeBytes: recorder.recordedClip.sizeBytes,
        durationSec: recorder.recordedClip.durationSec,
        recordedAt: new Date().toISOString(),
        objectUrl,
      });
      if (liveSessionId) {
        saveActiveIds({ sessionId: liveSessionId });
      }
      router.push("/review");
    }
  }, [liveSessionId, recorder.recordedClip, recorder.state, router]);

  const playQuestionVoice = async (text: string) => {
    if (!voiceEnabled) return;
    setAvatarMode("speaking");

    if (auth.accessToken) {
      try {
        const mp3Blob = await synthesizeSpeech(auth.accessToken, text);
        if (ttsUrlRef.current) URL.revokeObjectURL(ttsUrlRef.current);
        const url = URL.createObjectURL(mp3Blob);
        ttsUrlRef.current = url;
        const audio = audioElRef.current ?? new Audio();
        audioElRef.current = audio;
        audio.src = url;
        audio.onended = () =>
          setAvatarMode(recorder.state === "recording" ? "listening" : "idle");
        await audio.play();
        return;
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Edge TTS playback failed: ${err.message}`
            : "Edge TTS playback failed."
        );
      }
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.onend = () =>
        setAvatarMode(recorder.state === "recording" ? "listening" : "idle");
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleContextSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.checkValidity()) {
      setErrorMsg("Please complete the required fields highlighted above.");
      return;
    }
    setErrorMsg(null);
    saveBusinessContext(context);

    if (auth.accessToken) {
      setStartingLive(true);
      try {
        const profile = await createBusinessProfile(auth.accessToken, context);
        const started = await startInterview(auth.accessToken, profile.id, MAX_QUESTIONS);
        const sessionObj = started.session as { id: string };
        const questionObj = started.question as { question_text: string };
        setLiveSessionId(sessionObj.id);
        saveActiveIds({
          businessProfileId: profile.id,
          sessionId: sessionObj.id,
          jobId: null,
        });
        setCurrentQuestion(questionObj.question_text);
        setQuestionNumber(1);
        setInterviewEnded(false);
        setStep("studio");
        void playQuestionVoice(questionObj.question_text);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to start live Gemini interview."
        );
      } finally {
        setStartingLive(false);
      }
      return;
    }

    // Signed-out preview mode (clearly labeled in UI)
    setLiveSessionId(null);
    setCurrentQuestion(DEMO_INTERVIEW_QUESTIONS[0]);
    setQuestionNumber(1);
    setStep("studio");
  };

  const handleNextQuestion = async () => {
    setErrorMsg(null);

    if (isLiveMode && auth.accessToken && liveSessionId) {
      if (!answerDraft.trim()) {
        setErrorMsg("Type a brief summary of your answer so Gemini can ask a tailored follow-up.");
        return;
      }
      setLoadingNext(true);
      try {
        const nextRes = await submitAnswerAndGetNext(
          auth.accessToken,
          liveSessionId,
          answerDraft.trim()
        );
        setAnswerDraft("");
        if (nextRes.should_end) {
          const closing = String(
            nextRes.closing_message ?? "Thank you for sharing your story!"
          );
          setCurrentQuestion(closing);
          setInterviewEnded(true);
          void playQuestionVoice(closing);
        } else {
          const qObj = nextRes.question as { question_text: string; sequence_number?: number };
          setCurrentQuestion(qObj.question_text);
          setQuestionNumber((prev) => qObj.sequence_number ?? prev + 1);
          void playQuestionVoice(qObj.question_text);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to generate next question."
        );
      } finally {
        setLoadingNext(false);
      }
      return;
    }

    // Signed-out preview deck
    const nextIdx = Math.min(questionNumber, DEMO_INTERVIEW_QUESTIONS.length - 1);
    const nextText = DEMO_INTERVIEW_QUESTIONS[nextIdx];
    setQuestionNumber(nextIdx + 1);
    setCurrentQuestion(nextText);
    void playQuestionVoice(nextText);
  };

  const silence = useSilenceDetection({
    enabled: autoAdvance && recorder.state === "recording" && !isLiveMode,
    audioLevel: recorder.audioLevel,
    onSilenceDetected: () => {
      void handleNextQuestion();
    },
  });

  const handleStartRecording = () => {
    recorder.startRecording();
    setAvatarMode("listening");
    void playQuestionVoice(currentQuestion);
  };

  const progressPct = Math.round((Math.min(questionNumber, MAX_QUESTIONS) / MAX_QUESTIONS) * 100);

  return (
    <AppShell
      title={step === "context" ? "Business Context" : "AI Interview Studio"}
      subtitle={
        step === "context"
          ? "Configure context so Gemini asks tailored, conversational follow-up questions."
          : `${isLiveMode ? "LIVE Gemini + Edge TTS" : "Preview Mode"} · ${context.businessName || "Project"}`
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
      {!auth.loading && !auth.user && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <span>
            Sign in to activate live <strong>Gemini 3.1 Flash Lite</strong> questions,{" "}
            <strong>Edge TTS</strong> audio, and real video uploads.
          </span>
          <Link
            href="/login"
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
          >
            Sign In / Sign Up
          </Link>
        </div>
      )}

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
              Please enter at least 20 characters.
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
              type="text"
              required
              minLength={3}
              placeholder="e.g. SaaS founders, marketing leads"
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
              <select
                id="tone"
                value={context.tone}
                onChange={(e) =>
                  setContext({ ...context, tone: e.target.value as BusinessContext["tone"] })
                }
                className="field-control mt-2"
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
              <select
                id="language"
                value={context.language}
                onChange={(e) => setContext({ ...context, language: e.target.value })}
                className="field-control mt-2"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang} className="bg-slate-950 text-white">
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="mt-4 flex items-center gap-2 text-sm text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {errorMsg}
            </p>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
            <p className="text-xs text-slate-400">
              {auth.user
                ? "Saves to Supabase & launches a live Gemini interview."
                : "Runs in local preview mode until signed in."}
            </p>
            <button
              type="submit"
              disabled={startingLive}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-60"
            >
              {startingLive ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Starting Gemini Interview...
                </>
              ) : (
                <>
                  {auth.user ? "Start Live AI Interview" : "Continue to Studio"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-5">
          {isLiveMode ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-100">
              <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              <span>
                <strong>Live AI Session Active:</strong> Questions come from Gemini 3.1 Flash Lite
                and voice comes from Edge TTS.
              </span>
            </div>
          ) : (
            <DemoBanner
              title="Preview Questions"
              message="Webcam recording is real locally. Sign in to activate live Gemini questions, Edge TTS, and FFmpeg rendering."
            />
          )}

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="flex flex-col gap-5 lg:col-span-5">
              <AiAvatar mode={avatarMode} />

              <div className="glass-panel rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wider text-blue-300">
                    {interviewEnded
                      ? "Interview Complete"
                      : `Question ${questionNumber} of ${MAX_QUESTIONS}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVoiceEnabled((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/5"
                  >
                    {voiceEnabled ? (
                      <Volume2 className="h-3.5 w-3.5 text-blue-300" aria-hidden="true" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    )}
                    {voiceEnabled ? "Voice On" : "Voice Off"}
                  </button>
                </div>

                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <p className="mt-4 text-base font-medium leading-relaxed text-white">
                  {currentQuestion}
                </p>

                {isLiveMode && !interviewEnded && (
                  <div className="mt-4">
                    <label htmlFor="answerDraft" className="block text-[11px] font-medium text-slate-300">
                      Quick note of what you answered (guides Gemini&apos;s next follow-up):
                    </label>
                    <textarea
                      id="answerDraft"
                      rows={2}
                      placeholder="e.g. Before this we spent 8 hours editing manually every week..."
                      value={answerDraft}
                      onChange={(e) => setAnswerDraft(e.target.value)}
                      className="field-control mt-1.5 text-xs"
                    />
                  </div>
                )}

                {errorMsg && (
                  <p role="alert" className="mt-3 flex items-start gap-1.5 text-xs text-red-300">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {errorMsg}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void playQuestionVoice(currentQuestion)}
                      disabled={!voiceEnabled}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/5 disabled:opacity-45"
                    >
                      Replay Voice
                    </button>
                    {!isLiveMode && (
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
                    )}
                  </div>

                  {!interviewEnded && (
                    <button
                      type="button"
                      onClick={() => void handleNextQuestion()}
                      disabled={loadingNext}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-50"
                    >
                      {loadingNext ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isLiveMode ? "Ask Follow-Up" : "Next Question"}
                    </button>
                  )}
                </div>

                {autoAdvance && recorder.state === "recording" && !isLiveMode && (
                  <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>{silence.isSpeaking ? "Speech detected..." : "Silence countdown"}</span>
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

            <div className="glass-panel flex flex-col overflow-hidden rounded-2xl lg:col-span-7">
              <div className="relative aspect-video w-full bg-slate-950">
                <video
                  ref={recorder.videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full -scale-x-100 object-cover"
                />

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
                    <p className="mt-1.5 max-w-sm text-xs text-slate-400">
                      {recorder.error ?? "Records locally, then uploads securely to your private Supabase bucket."}
                    </p>
                    <button
                      type="button"
                      onClick={() => void recorder.enableCamera()}
                      className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      Allow Camera & Mic
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-4 border-t border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between">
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

                <div className="flex flex-wrap items-center gap-2.5">
                  {recorder.state === "ready" && (
                    <button
                      type="button"
                      onClick={handleStartRecording}
                      className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500"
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
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-sm font-medium text-white hover:bg-white/10"
                      >
                        <Pause className="h-4 w-4" aria-hidden="true" />
                        Pause
                      </button>
                      <button
                        type="button"
                        onClick={recorder.stopRecording}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white hover:from-blue-500 hover:to-violet-500"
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
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
                      >
                        <Play className="h-4 w-4" aria-hidden="true" />
                        Resume
                      </button>
                      <button
                        type="button"
                        onClick={recorder.stopRecording}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white hover:from-blue-500 hover:to-violet-500"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        Finish & Review
                      </button>
                    </>
                  )}

                  {(recorder.state === "idle" || recorder.state === "error") && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Allow camera to start
                    </span>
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
