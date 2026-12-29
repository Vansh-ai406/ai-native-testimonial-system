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
import { useCallback, useEffect, useRef, useState } from "react";
import { AiAvatar } from "@/components/AiAvatar";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { useAuth } from "@/hooks/useAuth";
import { useMediaRecorder } from "@/hooks/useMediaRecorder";
import { useSilenceDetection } from "@/hooks/useSilenceDetection";
import { useSpeechToText } from "@/hooks/useSpeechToText";
import {
  createBusinessProfile,
  endLiveAvatarSession,
  startInterview,
  startLiveAvatarSession,
  submitAnswerAndGetNext,
  synthesizeSpeech,
  transcribeAnswerClip,
} from "@/lib/api";
import { DEMO_INTERVIEW_QUESTIONS } from "@/lib/demo-data";
import { setRecordedBlob } from "@/lib/recording-buffer";
import {
  loadBusinessContext,
  saveActiveIds,
  saveBusinessContext,
  saveInterviewTranscript,
  saveRecordingMeta,
} from "@/lib/session-store";
import type { BusinessContext, TranscriptEntry } from "@/types";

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

const NATURAL_VOICES = [
  { id: "en-US-AvaMultilingualNeural", label: "Ava (Warm & Natural)" },
  { id: "en-US-EmmaMultilingualNeural", label: "Emma (Friendly & Crisp)" },
  { id: "en-US-AndrewMultilingualNeural", label: "Andrew (Warm Male)" },
  { id: "en-US-BrianMultilingualNeural", label: "Brian (Studio Male)" },
];

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export default function InterviewPage() {
  const router = useRouter();
  const auth = useAuth();
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const submittingTurnRef = useRef(false);
  const finishingRef = useRef(false);

  const [step, setStep] = useState<"context" | "studio">("context");
  const [context, setContext] = useState<BusinessContext>(DEFAULT_CONTEXT);
  const [liveSessionId, setLiveSessionId] = useState<string | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<string>(DEMO_INTERVIEW_QUESTIONS[0]);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [interviewEnded, setInterviewEnded] = useState(false);

  const [startingLive, setStartingLive] = useState(false);
  const [processingTurn, setProcessingTurn] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [selectedVoice, setSelectedVoice] = useState(NATURAL_VOICES[0].id);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [avatarMode, setAvatarMode] = useState<"idle" | "speaking" | "listening" | "thinking">("idle");
  const [tavusSession, setTavusSession] = useState<{
    conversation_id: string;
    conversation_url: string;
  } | null>(null);
  const [startingTavus, setStartingTavus] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorder = useMediaRecorder();
  const stt = useSpeechToText(context.language);
  const isLiveMode = Boolean(auth.accessToken && liveSessionId);

  useEffect(() => {
    const saved = loadBusinessContext();
    if (saved) setContext(saved);
  }, []);

  // When recording stops, persist the real Blob into IndexedDB ONCE before navigating to /review.
  useEffect(() => {
    if (recorder.state !== "stopped" || !recorder.recordedClip || finishingRef.current) {
      return;
    }
    finishingRef.current = true;
    const clip = recorder.recordedClip;
    stt.stop();

    void (async () => {
      const objectUrl = await setRecordedBlob(clip.blob, clip.mimeType);
      saveRecordingMeta({
        mimeType: clip.mimeType,
        sizeBytes: clip.sizeBytes,
        durationSec: clip.durationSec,
        recordedAt: new Date().toISOString(),
        objectUrl,
      });
      saveInterviewTranscript(transcriptRef.current);
      if (liveSessionId) {
        saveActiveIds({ sessionId: liveSessionId });
      }
      router.push("/review");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.state, recorder.recordedClip, liveSessionId]);

  const appendTranscript = (speaker: TranscriptEntry["speaker"], text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const entry: TranscriptEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      speaker,
      timestamp: formatTimer(recorder.elapsedSec),
      text: clean,
    };
    transcriptRef.current = [...transcriptRef.current, entry];
    saveInterviewTranscript(transcriptRef.current);
  };

  /**
   * Speaks the AI question via Edge TTS, ROUTING the audio through Web Audio
   * so it plays in speakers AND is recorded directly inside the interview video!
   * Pauses live SpeechRecognition while Maya speaks so her voice isn't transcribed as the user's answer.
   */
  const speakQuestionAndListen = useCallback(
    async (text: string, autoStartMicAfter = false) => {
      if (!voiceEnabled) {
        if (autoStartMicAfter) {
          setAvatarMode("listening");
          stt.reset();
          stt.start();
          recorder.startAnswerCapture();
        }
        return;
      }

      stt.stop();
      setAvatarMode("speaking");
      setStatusMessage("Maya is asking a question…");

      const afterSpeech = () => {
        setStatusMessage("");
        if (autoStartMicAfter || recorder.state === "recording") {
          setAvatarMode("listening");
          stt.reset();
          stt.start();
          recorder.startAnswerCapture();
        } else {
          setAvatarMode("idle");
        }
      };

      if (auth.accessToken) {
        try {
          const mp3Blob = await synthesizeSpeech(auth.accessToken, text, selectedVoice);
          await recorder.playAiAudioBlob(mp3Blob, afterSpeech);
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
        utterance.onend = afterSpeech;
        window.speechSynthesis.speak(utterance);
      } else {
        afterSpeech();
      }
    },
    [auth.accessToken, recorder, selectedVoice, stt, voiceEnabled]
  );

  const handleContextSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.checkValidity()) {
      setErrorMsg("Please complete the required fields highlighted above.");
      return;
    }
    setErrorMsg(null);
    saveBusinessContext(context);
    transcriptRef.current = [];
    saveInterviewTranscript([]);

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
        appendTranscript("AI Interviewer", questionObj.question_text);
        setStep("studio");
        setAvatarMode("idle");
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to start live Gemini interview."
        );
      } finally {
        setStartingLive(false);
      }
      return;
    }

    setLiveSessionId(null);
    setCurrentQuestion(DEMO_INTERVIEW_QUESTIONS[0]);
    setQuestionNumber(1);
    appendTranscript("AI Interviewer", DEMO_INTERVIEW_QUESTIONS[0]);
    setStep("studio");
  };

  /**
   * Hands-free turn completion:
   * 1. Stops live browser SpeechRecognition & per-answer mic clip.
   * 2. Uses live speech text immediately, OR falls back to backend Groq Whisper STT!
   * 3. Sends the spoken answer automatically to Gemini 3.1 Flash Lite.
   * 4. Records the next question & speaks it right into the mixed video recording!
   */
  const handleSubmitSpokenAnswer = useCallback(async () => {
    if (submittingTurnRef.current || interviewEnded) return;
    submittingTurnRef.current = true;
    setErrorMsg(null);
    setProcessingTurn(true);
    setAvatarMode("thinking");
    // Auto-pause video recording while AI transcribes & thinks so dead air isn't stored!
    const wasRecording = recorder.state === "recording";
    if (wasRecording) {
      recorder.pauseRecording();
    }

    try {
      const browserText = stt.combinedTranscript;
      stt.stop();
      const answerBlob = await recorder.stopAnswerCapture();

      let spokenText = browserText;

      // Automatic Groq Whisper fallback if browser STT returned empty/short text
      if (isLiveMode && auth.accessToken && spokenText.length < 4 && answerBlob) {
        setStatusMessage("Transcribing your answer with Groq Whisper…");
        try {
          const tx = await transcribeAnswerClip(auth.accessToken, answerBlob, context.language);
          spokenText = tx.text.trim();
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? `Auto-transcription failed: ${err.message}`
              : "Auto-transcription failed."
          );
        }
      }

      if (isLiveMode && auth.accessToken && liveSessionId) {
        if (!spokenText) {
          setErrorMsg("No speech was detected yet. Speak your answer clearly, then try again.");
          if (wasRecording) recorder.resumeRecording();
          setAvatarMode("listening");
          stt.reset();
          stt.start();
          recorder.startAnswerCapture();
          return;
        }

        appendTranscript("Customer", spokenText);
        setStatusMessage("Nova is preparing the next question…");

        const nextRes = await submitAnswerAndGetNext(
          auth.accessToken,
          liveSessionId,
          spokenText
        );
        stt.reset();

        if (nextRes.should_end) {
          const closing = String(
            nextRes.closing_message ?? "Thank you so much for sharing your story!"
          );
          setCurrentQuestion(closing);
          setInterviewEnded(true);
          appendTranscript("AI Interviewer", closing);
          if (wasRecording) recorder.resumeRecording();
          await speakQuestionAndListen(closing, false);
        } else {
          const qObj = nextRes.question as { question_text: string; sequence_number?: number };
          setCurrentQuestion(qObj.question_text);
          setQuestionNumber((prev) => qObj.sequence_number ?? prev + 1);
          appendTranscript("AI Interviewer", qObj.question_text);
          if (wasRecording) recorder.resumeRecording();
          await speakQuestionAndListen(qObj.question_text, true);
        }
        return;
      }

      // Signed-out preview flow
      if (spokenText) appendTranscript("Customer", spokenText);
      const nextIdx = Math.min(questionNumber, DEMO_INTERVIEW_QUESTIONS.length - 1);
      const nextText = DEMO_INTERVIEW_QUESTIONS[nextIdx];
      setQuestionNumber(nextIdx + 1);
      setCurrentQuestion(nextText);
      appendTranscript("AI Interviewer", nextText);
      stt.reset();
      if (wasRecording) recorder.resumeRecording();
      await speakQuestionAndListen(nextText, true);
    } catch (err) {
      if (wasRecording) recorder.resumeRecording();
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to advance to the next question."
      );
      setAvatarMode("listening");
    } finally {
      setProcessingTurn(false);
      setStatusMessage("");
      submittingTurnRef.current = false;
    }
  }, [
    auth.accessToken,
    context.language,
    interviewEnded,
    isLiveMode,
    liveSessionId,
    questionNumber,
    recorder,
    speakQuestionAndListen,
    stt,
  ]);

  // Smart silence auto-advances hands-free while Maya is listening!
  const silence = useSilenceDetection({
    enabled:
      autoAdvance &&
      recorder.state === "recording" &&
      avatarMode === "listening" &&
      !processingTurn &&
      !interviewEnded,
    audioLevel: recorder.audioLevel,
    silenceDurationMs: 2600,
    minSpeechMs: 1100,
    onSilenceDetected: () => {
      void handleSubmitSpokenAnswer();
    },
  });

  const handleStartRecording = () => {
    setErrorMsg(null);
    recorder.startRecording();
    // Maya immediately speaks Question 1 INSIDE the recording, then turns on live STT!
    void speakQuestionAndListen(currentQuestion, true);
  };

  const handleToggleTavus = async () => {
    setErrorMsg(null);
    if (tavusSession) {
      if (auth.accessToken) {
        await endLiveAvatarSession(auth.accessToken, tavusSession.conversation_id).catch(
          () => undefined
        );
      }
      setTavusSession(null);
      return;
    }

    if (!auth.accessToken) {
      setErrorMsg("Sign in first to launch the free Tavus live video host.");
      return;
    }

    setStartingTavus(true);
    try {
      const created = await startLiveAvatarSession(auth.accessToken, context);
      setTavusSession({
        conversation_id: created.conversation_id,
        conversation_url: created.conversation_url,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Tavus live video host is not configured yet."
      );
    } finally {
      setStartingTavus(false);
    }
  };

  const progressPct = Math.round((Math.min(questionNumber, MAX_QUESTIONS) / MAX_QUESTIONS) * 100);

  return (
    <AppShell
      title={step === "context" ? "Business Context" : "AI Interview Studio"}
      subtitle={
        step === "context"
          ? "Configure context so Maya asks warm, tailored follow-up questions."
          : `${isLiveMode ? "LIVE Gemini + Edge TTS + Auto STT" : "Preview Mode"} · ${context.businessName || "Project"}`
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
            Sign in to activate live <strong>Gemini</strong> questions, <strong>Edge TTS</strong>,
            and automatic <strong>Groq Whisper</strong> transcription.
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
                placeholder="e.g. Myntra"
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
            <input
              id="targetAudience"
              type="text"
              required
              minLength={3}
              placeholder="e.g. Fashion shoppers, SaaS founders"
              value={context.targetAudience}
              onChange={(e) => setContext({ ...context, targetAudience: e.target.value })}
              className="field-control mt-2"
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
                ? "Fully hands-free: Maya speaks, listens, transcribes your speech, and records both voices."
                : "Sign in for live Gemini & Groq Whisper."}
            </p>
            <button
              type="submit"
              disabled={startingLive}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-60"
            >
              {startingLive ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Starting Maya…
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
                <strong>Hands-Free Live Call:</strong> Maya&apos;s voice & your camera/mic are{" "}
                <strong>both recorded together</strong>. Your speech is transcribed automatically — no typing required.
              </span>
            </div>
          ) : (
            <DemoBanner
              title="Preview Questions"
              message="Camera & mixed-audio recording are real locally. Sign in to activate live Gemini questions and automatic Groq Whisper transcription."
            />
          )}

          {/* Virtual Camera Warning (catches DroidCam black screen immediately!) */}
          {recorder.virtualCamWarning && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-xs text-amber-100">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span>{recorder.virtualCamWarning}</span>
            </div>
          )}

          {/* Sticky Top Action Bar — Done Answering, Pause, Finish ALWAYS visible without scrolling! */}
          {(recorder.state === "recording" || recorder.state === "paused" || recorder.state === "ready") && (
            <div className="glass-panel sticky top-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-blue-400/30 px-4 py-2.5 shadow-xl shadow-black/40">
              <div className="flex items-center gap-3 text-xs">
                {recorder.state === "recording" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-600/85 px-2.5 py-1 font-semibold text-white">
                    <Circle className="h-2 w-2 fill-current" aria-hidden="true" />
                    REC {formatTimer(recorder.elapsedSec)}
                  </span>
                ) : recorder.state === "paused" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/85 px-2.5 py-1 font-semibold text-slate-950">
                    {processingTurn ? "PAUSED (AI thinking)" : `PAUSED ${formatTimer(recorder.elapsedSec)}`}
                  </span>
                ) : (
                  <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 font-medium text-emerald-200">
                    Ready · Q{questionNumber}/{MAX_QUESTIONS}
                  </span>
                )}
                <span className="hidden text-slate-300 sm:inline">
                  {processingTurn
                    ? statusMessage || "Thinking — recording auto-paused to save space"
                    : recorder.state === "recording"
                      ? `Q${questionNumber}/${MAX_QUESTIONS} · Auto-pauses while AI thinks`
                      : recorder.state === "paused"
                        ? "Recording paused — click Resume or Finish & Review"
                        : "Click Start to begin recording"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {recorder.state === "ready" && (
                  <button
                    type="button"
                    onClick={handleStartRecording}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                  >
                    <Circle className="h-3 w-3 fill-current" aria-hidden="true" />
                    Start Interview & Record
                  </button>
                )}

                {!interviewEnded && (recorder.state === "recording" || (recorder.state === "paused" && processingTurn)) && (
                  <button
                    type="button"
                    onClick={() => void handleSubmitSpokenAnswer()}
                    disabled={processingTurn}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-blue-600 px-4 py-1.5 text-xs font-semibold text-white shadow-md transition hover:from-emerald-500 hover:to-blue-500 disabled:opacity-60"
                  >
                    {processingTurn ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Done Answering
                  </button>
                )}

                {recorder.state === "recording" && (
                  <button
                    type="button"
                    onClick={recorder.pauseRecording}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    Pause
                  </button>
                )}

                {recorder.state === "paused" && !processingTurn && (
                  <button
                    type="button"
                    onClick={recorder.resumeRecording}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Resume
                  </button>
                )}

                {(recorder.state === "recording" || recorder.state === "paused") && (
                  <button
                    type="button"
                    onClick={recorder.stopRecording}
                    className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-violet-500"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    Finish & Review
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left: Photorealistic AI Host OR Live Moving Tavus Video Call + Question */}
            <div className="flex flex-col gap-4 lg:col-span-5">
              {tavusSession ? (
                <div className="glass-panel relative overflow-hidden rounded-2xl ring-2 ring-emerald-400/50">
                  <div className="flex items-center justify-between border-b border-white/10 bg-black/50 px-3 py-2 text-xs">
                    <span className="font-semibold text-emerald-300">
                      ● Live Video Host (Tavus CVI)
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleToggleTavus()}
                      className="rounded-lg border border-red-400/40 bg-red-500/20 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-red-500/30"
                    >
                      End Live Host
                    </button>
                  </div>
                  <iframe
                    src={tavusSession.conversation_url}
                    title="Live Tavus AI Interviewer"
                    allow="camera; microphone; autoplay; display-capture; fullscreen"
                    className="aspect-[4/3] w-full bg-black"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <AiAvatar mode={avatarMode} audioLevel={recorder.aiAudioLevel} label="Nova · AI Host" />
                  <button
                    type="button"
                    onClick={() => void handleToggleTavus()}
                    disabled={startingTavus}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-xs font-medium text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-50"
                  >
                    {startingTavus ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        Connecting Live Moving Host…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        Switch to Live Moving Video Host (Tavus Free Tier · 25 min/mo)
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="glass-panel rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold uppercase tracking-wider text-blue-300">
                    {interviewEnded
                      ? "Interview Complete"
                      : `Question ${questionNumber} of ${MAX_QUESTIONS}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="AI interviewer voice"
                      value={selectedVoice}
                      onChange={(e) => setSelectedVoice(e.target.value)}
                      className="rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                    >
                      {NATURAL_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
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
                      {voiceEnabled ? "On" : "Off"}
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <p className="mt-4 text-[15px] font-medium leading-relaxed text-white">
                  {currentQuestion}
                </p>

                {/* Live Automatic Speech-to-Text Box (Read-Only Live Transcript!) */}
                {recorder.state === "recording" && !interviewEnded && (
                  <div className="mt-4 rounded-xl border border-white/10 bg-black/35 p-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
                        <Mic className="h-3 w-3" aria-hidden="true" />
                        {statusMessage || (stt.listening ? "Live transcript (auto)" : "Mic listening…")}
                      </span>
                      {autoAdvance && silence.silenceProgress > 0 && (
                        <span className="font-mono text-violet-300">
                          Next in {Math.max(1, Math.ceil((1 - silence.silenceProgress) * 2.6))}s
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 min-h-[2.5rem] text-xs leading-relaxed text-slate-200">
                      {stt.combinedTranscript || (
                        <span className="italic text-slate-400">
                          Start speaking your answer — words appear here automatically (or transcribed via Groq Whisper when you finish).
                        </span>
                      )}
                    </p>
                    {autoAdvance && silence.silenceProgress > 0 && (
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-violet-400 transition-all duration-100"
                          style={{ width: `${Math.round(silence.silenceProgress * 100)}%` }}
                        />
                      </div>
                    )}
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
                      onClick={() => void speakQuestionAndListen(currentQuestion, recorder.state === "recording")}
                      disabled={!voiceEnabled || processingTurn}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/5 disabled:opacity-45"
                    >
                      Replay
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
                      {autoAdvance ? "Auto-Next: On" : "Auto-Next: Off"}
                    </button>
                  </div>

                  {!interviewEnded && recorder.state === "recording" && (
                    <button
                      type="button"
                      onClick={() => void handleSubmitSpokenAnswer()}
                      disabled={processingTurn}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                    >
                      {processingTurn ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Done Answering
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Live User Camera Feed + Device Picker + Recording Controls */}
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
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-600/85 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                      <Circle className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      REC {formatTimer(recorder.elapsedSec)} · You + Maya
                    </span>
                  ) : recorder.state === "paused" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/85 px-3 py-1 text-xs font-semibold text-slate-950 backdrop-blur">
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
                      {recorder.error ??
                        "We automatically skip virtual cameras like DroidCam and pick your real webcam when available."}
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

              {/* Camera & Microphone Device Pickers (fixes DroidCam easily!) */}
              {recorder.state === "ready" &&
                (recorder.videoDevices.length > 0 || recorder.audioDevices.length > 0) && (
                  <div className="grid gap-3 border-t border-white/10 bg-black/25 px-4 py-3 sm:grid-cols-2">
                    <label className="block text-[11px] text-slate-300">
                      <span className="mb-1 block font-medium text-slate-400">Camera</span>
                      <select
                        value={recorder.selectedVideoId}
                        onChange={(e) => void recorder.switchCamera(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        {recorder.videoDevices.map((d) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-[11px] text-slate-300">
                      <span className="mb-1 block font-medium text-slate-400">Microphone</span>
                      <select
                        value={recorder.selectedAudioId}
                        onChange={(e) => void recorder.switchMicrophone(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        {recorder.audioDevices.map((d) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

              <div className="flex flex-col gap-4 border-t border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <Mic className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
                  <div className="w-32">
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-75"
                        style={{ width: `${Math.round(recorder.audioLevel * 100)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {recorder.mimeType ? `${recorder.mimeType.split(";")[0]} · Mixed audio` : "No stream yet"}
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
                      Start Interview & Record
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
