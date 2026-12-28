"use client";

import {
  ArrowRight,
  CheckCircle2,
  FileVideo2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { DEMO_TRANSCRIPT } from "@/lib/demo-data";
import {
  clearRecordingMeta,
  loadBusinessContext,
  loadRecordingMeta,
  type RecordingMeta,
} from "@/lib/session-store";
import type { BusinessContext } from "@/types";

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ReviewPage() {
  const [recording, setRecording] = useState<RecordingMeta | null>(null);
  const [context, setContext] = useState<BusinessContext | null>(null);

  useEffect(() => {
    setRecording(loadRecordingMeta());
    setContext(loadBusinessContext());
  }, []);

  const handleReRecord = () => {
    clearRecordingMeta();
  };

  return (
    <AppShell
      title="Review Recording"
      subtitle="Preview your interview footage, review the transcript, and approve it for autonomous reel generation."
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
      <DemoBanner message="If you recorded in this tab, your real webcam clip plays on the left. Transcript text is a UI preview until Groq/Deepgram STT connects in Phase 5." />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Video Preview */}
        <section className="glass-panel flex flex-col overflow-hidden rounded-2xl lg:col-span-7">
          <div className="relative aspect-video bg-slate-950">
            {recording?.objectUrl ? (
              <video
                src={recording.objectUrl}
                controls
                playsInline
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/5">
                  <FileVideo2 className="h-6 w-6 text-slate-300" aria-hidden="true" />
                </div>
                <p className="mt-4 text-sm font-medium text-white">
                  No local recording found in this session
                </p>
                <p className="mt-1.5 max-w-sm text-xs text-slate-400">
                  Record a clip on the AI Interview page to preview your real webcam
                  video here.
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

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 p-4 text-xs text-slate-300">
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <span>
                Project:{" "}
                <strong className="text-white">
                  {context?.businessName || "Preview Session"}
                </strong>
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
                    <strong className="font-mono text-white">
                      {recording.durationSec}s
                    </strong>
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

            <Link
              href="/processing"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Approve for Processing
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* Transcript Preview */}
        <section className="glass-panel flex flex-col rounded-2xl p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="text-base font-semibold text-white">Transcript Preview</h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/30 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-medium text-violet-200">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Sample STT
            </span>
          </div>

          <div className="mt-4 space-y-3 overflow-y-auto pr-1">
            {DEMO_TRANSCRIPT.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span
                    className={`font-semibold ${
                      entry.speaker === "AI Interviewer"
                        ? "text-blue-300"
                        : "text-emerald-300"
                    }`}
                  >
                    {entry.speaker}
                  </span>
                  <span className="font-mono text-slate-400">{entry.timestamp}</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                  {entry.text}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
