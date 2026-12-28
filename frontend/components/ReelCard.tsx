"use client";

import { ArrowUpRight, Clock, Download, Share2, Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReelItem } from "@/types";

interface ReelCardProps {
  reel: ReelItem;
  onAction?: (message: string) => void;
}

export function ReelCard({ reel, onAction }: ReelCardProps) {
  return (
    <article className="glass-panel glass-panel-hover flex flex-col overflow-hidden rounded-2xl">
      {/* 9:16 Vertical Preview Frame */}
      <div
        className={`relative aspect-[9/14] w-full overflow-hidden bg-gradient-to-b ${reel.accentClass} p-4`}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(255,255,255,0.12),transparent_60%)]"
        />

        <div className="relative flex h-full flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${reel.badgeClass}`}
            >
              {reel.title}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[11px] text-slate-200 backdrop-blur">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {reel.durationLabel}
            </span>
          </div>

          {/* Mock vertical speaker silhouette + blurred backdrop feel */}
          <div className="my-auto flex flex-col items-center justify-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-white/10 backdrop-blur-md">
              <Sparkles className="h-6 w-6 text-white/90" aria-hidden="true" />
            </div>
            <p className="mt-3 text-[11px] uppercase tracking-widest text-slate-300">
              Preview Frame · {reel.aspectRatio}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-slate-400">
              {reel.resolution}
            </p>
          </div>

          {/* Sample burned-in caption bar */}
          <div className="rounded-xl border border-white/15 bg-black/60 p-3 backdrop-blur-md">
            <p className="text-center text-xs font-medium leading-snug text-white">
              {reel.sampleCaption}
            </p>
          </div>
        </div>
      </div>

      {/* Metadata & Actions */}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-base font-semibold text-white">{reel.title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">
          {reel.tagline}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2 pt-2">
          <Link
            href={`/reel?style=${reel.style}`}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-white transition hover:bg-white/15"
          >
            Inspect
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() =>
              onAction?.(
                `MP4 download for "${reel.title}" activates when FFmpeg rendering is wired in Phase 6.`
              )
            }
            aria-label={`Download ${reel.title} reel`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-slate-200 transition hover:border-blue-400/40 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() =>
              onAction?.(
                `Shareable signed link for "${reel.title}" activates with Supabase Storage in Phase 6.`
              )
            }
            aria-label={`Share ${reel.title} reel`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-slate-200 transition hover:border-violet-400/40 hover:text-white"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
