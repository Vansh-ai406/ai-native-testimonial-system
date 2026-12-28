"use client";

import {
  ArrowRight,
  CheckCircle2,
  CircleDashed,
  Loader2,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { PROCESSING_STAGES } from "@/lib/demo-data";

export default function ProcessingPage() {
  // -1 means idle waiting for Phase 5 backend job polling.
  // Users can manually step through UI states to inspect the design.
  const [previewIndex, setPreviewIndex] = useState<number>(-1);

  const completedCount =
    previewIndex < 0 ? 0 : Math.min(previewIndex, PROCESSING_STAGES.length);
  const progressPct = Math.round(
    (completedCount / PROCESSING_STAGES.length) * 100
  );

  const handleStepPreview = () => {
    setPreviewIndex((prev) =>
      prev >= PROCESSING_STAGES.length ? 0 : prev + 1
    );
  };

  return (
    <AppShell
      title="Video Processing Pipeline"
      subtitle="Live backend job status will stream here in Phase 5. No fake background timer runs automatically."
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleStepPreview}
            className="rounded-xl border border-blue-400/35 bg-blue-500/15 px-3.5 py-2 text-xs font-semibold text-blue-200 transition hover:bg-blue-500/25"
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/5"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      }
    >
      <DemoBanner
        title="Honest Job Status"
        message="Real FFmpeg extraction, transcription, silence detection, and multi-reel rendering connect via /api/v1/process in Phases 5–6. Use 'Preview UI States' above only to inspect the stage UI."
      />

      {/* Overall Progress Card */}
      <section className="glass-panel mb-6 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-white">
            {previewIndex < 0
              ? "Waiting for backend job (Phase 5)"
              : previewIndex >= PROCESSING_STAGES.length
                ? "UI Preview Complete — all 8 stages inspected"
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

      {/* 8 Pipeline Stages */}
      <section className="grid gap-3 md:grid-cols-2">
        {PROCESSING_STAGES.map((stage, idx) => {
          const isDone = previewIndex > idx;
          const isActive = previewIndex === idx;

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
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-white">
                    {idx + 1}. {stage.label}
                  </h2>
                  <span className="shrink-0 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                    {stage.phaseNote}
                  </span>
                </div>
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
          href="/reels"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500"
        >
          Preview Final Reels Gallery
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </AppShell>
  );
}
