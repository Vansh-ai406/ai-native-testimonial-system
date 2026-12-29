"use client";

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CircleDashed,
  Loader2,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { useAuth } from "@/hooks/useAuth";
import { getProcessingJob, type BackendProcessingJob } from "@/lib/api";
import { PROCESSING_STAGES } from "@/lib/demo-data";
import { loadActiveIds } from "@/lib/session-store";

function ProcessingContent() {
  const params = useSearchParams();
  const auth = useAuth();
  const [jobId, setJobId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [liveJob, setLiveJob] = useState<BackendProcessingJob | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);

  // Manual UI-only preview cursor when no live backend job is active.
  const [previewIndex, setPreviewIndex] = useState<number>(-1);

  useEffect(() => {
    const stored = loadActiveIds();
    setJobId(params.get("jobId") ?? stored.jobId);
    setSessionId(params.get("sessionId") ?? stored.sessionId);
  }, [params]);

  useEffect(() => {
    if (!auth.accessToken || !jobId) return;
    let active = true;
    let timer: number | undefined;
    let consecutiveErrors = 0;

    const poll = async () => {
      try {
        const job = await getProcessingJob(auth.accessToken as string, jobId);
        if (!active) return;
        consecutiveErrors = 0;
        setLiveJob(job);
        setPollError(null);
        if (job.status === "queued" || job.status === "running") {
          timer = window.setTimeout(() => void poll(), 2000);
        }
      } catch (err) {
        if (!active) return;
        consecutiveErrors += 1;
        setPollError(
          consecutiveErrors < 6
            ? "Temporary connection hiccup while FFmpeg renders — retrying automatically…"
            : err instanceof Error
              ? err.message
              : "Failed to poll job status."
        );
        // Keep polling gracefully on transient hiccups so active renders aren't abandoned!
        if (consecutiveErrors < 10) {
          timer = window.setTimeout(() => void poll(), Math.min(8000, 2000 * consecutiveErrors));
        }
      }
    };

    void poll();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [auth.accessToken, jobId]);

  const isLivePolling = Boolean(auth.accessToken && jobId);
  const activeStageIdx = liveJob
    ? liveJob.stage === "completed"
      ? PROCESSING_STAGES.length
      : PROCESSING_STAGES.findIndex((s) => s.id === liveJob.stage)
    : previewIndex;

  const progressPct = liveJob
    ? liveJob.progress_percent
    : previewIndex < 0
      ? 0
      : Math.round((Math.min(previewIndex, PROCESSING_STAGES.length) / PROCESSING_STAGES.length) * 100);

  return (
    <AppShell
      title="Video Processing Pipeline"
      subtitle={
        isLivePolling
          ? `Live status polling for job ${jobId?.slice(0, 8)}… from Supabase & FFmpeg.`
          : "Real backend job status streams here once you upload a recording."
      }
      actions={
        !isLivePolling ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setPreviewIndex((prev) =>
                  prev >= PROCESSING_STAGES.length ? 0 : prev + 1
                )
              }
              className="rounded-xl border border-blue-400/35 bg-blue-500/15 px-3.5 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-500/25"
            >
              {previewIndex < 0
                ? "Preview UI States"
                : previewIndex >= PROCESSING_STAGES.length
                  ? "Restart UI Preview"
                  : `Advance Stage (${previewIndex + 1}/${PROCESSING_STAGES.length})`}
            </button>
            {previewIndex >= 0 && (
              <button
                type="button"
                onClick={() => setPreviewIndex(-1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs text-slate-300 hover:bg-white/5"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      {!isLivePolling && (
        <DemoBanner
          title="No Active Job"
          message="Upload a recorded interview on the Review page to trigger real FFmpeg + Groq Whisper processing. No fake timer runs automatically."
        />
      )}

      {pollError && (
        <p role="alert" className="mb-5 flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {pollError}
        </p>
      )}

      {liveJob?.status === "failed" && (
        <p role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>Processing failed:</strong>{" "}
            {liveJob.error_message || "Check backend logs for details."}
          </span>
        </p>
      )}

      <section className="glass-panel mb-6 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-white">
            {liveJob
              ? liveJob.status === "completed"
                ? "All 4 vertical reels are ready!"
                : liveJob.status === "failed"
                  ? "Job stopped with an error"
                  : `Running stage: ${liveJob.stage.replaceAll("_", " ")}`
              : previewIndex < 0
                ? "Waiting for a real processing job"
                : previewIndex >= PROCESSING_STAGES.length
                  ? "UI Preview complete"
                  : `Inspecting stage ${previewIndex + 1} of ${PROCESSING_STAGES.length}`}
          </span>
          <span className="font-mono text-xs text-blue-300">{progressPct}%</span>
        </div>

        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        {PROCESSING_STAGES.map((stage, idx) => {
          const isDone = activeStageIdx > idx;
          const isActive =
            liveJob?.status === "running" || liveJob?.status === "queued"
              ? activeStageIdx === idx
              : !liveJob && previewIndex === idx;

          return (
            <div
              key={stage.id}
              className={`glass-panel flex items-start gap-3.5 rounded-2xl p-4 transition ${
                isActive
                  ? "border-blue-400/50 bg-blue-500/10"
                  : isDone
                    ? "border-emerald-400/35"
                    : ""
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isDone ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                ) : isActive ? (
                  <Loader2 className="h-5 w-5 animate-spin text-blue-300" aria-hidden="true" />
                ) : (
                  <CircleDashed className="h-5 w-5 text-slate-500" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-white">
                  {idx + 1}. {stage.label}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {stage.description}
                </p>
              </div>
            </div>
          );
        })}
      </section>

      <div className="mt-6 flex justify-end">
        <Link
          href={sessionId ? `/reels?sessionId=${encodeURIComponent(sessionId)}` : "/reels"}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500"
        >
          {liveJob?.status === "completed" ? "Open Your 4 Reels" : "Open Reels Gallery"}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </AppShell>
  );
}

export default function ProcessingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-300">
          Loading pipeline status...
        </div>
      }
    >
      <ProcessingContent />
    </Suspense>
  );
}
