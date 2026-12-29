"use client";

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileVideo2,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { useAuth } from "@/hooks/useAuth";
import { startProcessingJob, uploadInterviewVideo } from "@/lib/api";
import { DEMO_TRANSCRIPT } from "@/lib/demo-data";
import { clearRecordedBlob, getRecordedBlobAsync } from "@/lib/recording-buffer";
import {
  clearRecordingMeta,
  loadActiveIds,
  loadBusinessContext,
  loadInterviewTranscript,
  loadRecordingMeta,
  saveActiveIds,
  type RecordingMeta,
} from "@/lib/session-store";
import type { BusinessContext, TranscriptEntry } from "@/types";

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ReviewPage() {
  const router = useRouter();
  const auth = useAuth();
  const [recording, setRecording] = useState<RecordingMeta | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [context, setContext] = useState<BusinessContext | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [loadingVideo, setLoadingVideo] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    setRecording(loadRecordingMeta());
    setContext(loadBusinessContext());
    setSessionId(loadActiveIds().sessionId);
    setTranscript(loadInterviewTranscript());

    let active = true;
    void getRecordedBlobAsync()
      .then((buf) => {
        if (active && buf) {
          setPreviewUrl(buf.objectUrl);
        }
      })
      .finally(() => {
        if (active) setLoadingVideo(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleReRecord = () => {
    clearRecordingMeta();
    clearRecordedBlob();
  };

  const handleApproveAndProcess = async () => {
    setUploadError(null);
    const buf = await getRecordedBlobAsync();

    if (!auth.accessToken || !sessionId || !buf) {
      setUploadError(
        !auth.accessToken
          ? "Please sign in first to upload and render your video."
          : !buf
            ? "Record a webcam clip in this tab before uploading."
            : "Start a live interview session first so the recording links to your project."
      );
      return;
    }

    setUploading(true);
    try {
      await uploadInterviewVideo(auth.accessToken, sessionId, buf.blob, buf.filename);
      const job = await startProcessingJob(auth.accessToken, sessionId);
      saveActiveIds({ jobId: job.id, sessionId });
      router.push(`/processing?jobId=${encodeURIComponent(job.id)}&sessionId=${encodeURIComponent(sessionId)}`);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Upload or processing start failed."
      );
    } finally {
      setUploading(false);
    }
  };

  const canUploadLive = Boolean(auth.accessToken && sessionId && previewUrl);

  return (
    <AppShell
      title="Review Recording"
      subtitle="Preview your interview footage and send it to the FFmpeg + Groq Whisper pipeline to render 4 vertical reels."
      actions={
        <Link
          href="/interview"
          onClick={handleReRecord}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/5"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Re-record Interview
        </Link>
      }
    >
      {!canUploadLive && (
        <DemoBanner message="Your recorded clip plays locally on the left. Real upload & FFmpeg 4-reel generation activates when signed in with an active interview session and recording." />
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="glass-panel flex flex-col overflow-hidden rounded-2xl lg:col-span-7">
          <div className="relative aspect-video bg-slate-950">
            {loadingVideo ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-slate-300">
                <Loader2 className="h-5 w-5 animate-spin text-blue-300" aria-hidden="true" />
                Loading your recorded video…
              </div>
            ) : previewUrl ? (
              <video src={previewUrl} controls playsInline className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/5">
                  <FileVideo2 className="h-6 w-6 text-slate-300" aria-hidden="true" />
                </div>
                <p className="mt-4 text-sm font-medium text-white">
                  No local recording found in this session
                </p>
                <p className="mt-1.5 max-w-sm text-xs text-slate-400">
                  Record a clip on the AI Interview page to preview and upload it here.
                </p>
                <Link
                  href="/interview"
                  className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Go to Interview Studio
                </Link>
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-white/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                <span>
                  Project:{" "}
                  <strong className="text-white">{context?.businessName || "Session"}</strong>
                </span>
                <span>
                  Format:{" "}
                  <strong className="font-mono text-white">
                    {recording?.mimeType.split(";")[0] || "video/webm"}
                  </strong>
                </span>
                {recording && (
                  <>
                    <span>
                      Duration:{" "}
                      <strong className="font-mono text-white">{recording.durationSec}s</strong>
                    </span>
                    <span>
                      Size:{" "}
                      <strong className="font-mono text-white">
                        {formatBytes(recording.sizeBytes)}
                      </strong>
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleApproveAndProcess()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-60"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Uploading & Queuing...
                  </>
                ) : (
                  <>
                    {canUploadLive ? (
                      <Upload className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    Upload & Render 4 Reels
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>

            {uploadError && (
              <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {uploadError}
              </p>
            )}
          </div>
        </section>

        <section className="glass-panel flex flex-col rounded-2xl p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="text-base font-semibold text-white">
              {transcript.length > 0 ? "Interview Transcript" : "What Happens Next"}
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-medium text-violet-200">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {transcript.length > 0 ? "Recorded Q&A" : "Automated Pipeline"}
            </span>
          </div>
          {transcript.length > 0 ? (
            <div className="mt-4 max-h-96 space-y-2.5 overflow-y-auto pr-1">
              {transcript.map((entry) => (
                <div key={entry.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={`font-semibold ${
                        entry.speaker === "AI Interviewer" ? "text-blue-300" : "text-emerald-300"
                      }`}
                    >
                      {entry.speaker === "AI Interviewer" ? "Maya · AI Host" : "You"}
                    </span>
                    <span className="font-mono text-slate-400">{entry.timestamp}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-200">{entry.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                Once uploaded, our backend automatically runs FFmpeg audio extraction, Groq
                Whisper word-level transcription, silence trimming, highlight selection, ASS
                caption generation, and renders 4 distinct 9:16 MP4 reels into private storage.
              </p>
              <div className="mt-4 space-y-2.5">
                {DEMO_TRANSCRIPT.slice(0, 2).map((entry) => (
                  <div key={entry.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-blue-300">{entry.speaker} (sample)</span>
                      <span className="font-mono text-slate-400">{entry.timestamp}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">{entry.text}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
