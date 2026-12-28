"use client";

import { ArrowLeft, CheckCircle2, Clock, Download, Share2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { DEMO_REELS } from "@/lib/demo-data";

function ReelDetailContent() {
  const params = useSearchParams();
  const styleParam = params.get("style") ?? "hook";
  const reel = DEMO_REELS.find((item) => item.style === styleParam) ?? DEMO_REELS[0];
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <AppShell
      title={reel.title}
      subtitle={reel.tagline}
      actions={
        <Link
          href="/reels"
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/5"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Gallery
        </Link>
      }
    >
      <DemoBanner message="Focused reel detail view (UI preview). Real rendered MP4 playback connects in Phase 6." />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="flex justify-center lg:col-span-5">
          <div className="glass-panel w-full max-w-[300px] rounded-[2rem] p-3">
            <div
              className={`relative flex aspect-[9/16] flex-col justify-between overflow-hidden rounded-[1.5rem] bg-gradient-to-b ${reel.accentClass} p-5`}
            >
              <div className="flex items-center justify-between">
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${reel.badgeClass}`}>
                  {reel.title}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 font-mono text-[11px] text-slate-200">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {reel.durationLabel}
                </span>
              </div>

              <div className="my-auto text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-white/10">
                  <Sparkles className="h-7 w-7 text-white" aria-hidden="true" />
                </div>
                <p className="mt-3 text-xs uppercase tracking-widest text-slate-300">
                  {reel.aspectRatio} · {reel.resolution}
                </p>
              </div>

              <div className="rounded-xl border border-white/15 bg-black/65 p-3">
                <p className="text-center text-xs font-semibold text-white">
                  {reel.sampleCaption}
                </p>
              </div>
            </div>
          </div>
        </div>

        <section className="glass-panel flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
          <div>
            <h2 className="text-lg font-semibold text-white">Editing Strategy</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {reel.strategy}
            </p>

            <h3 className="mt-6 text-sm font-semibold text-white">
              FFmpeg Pipeline Configuration
            </h3>
            <ul className="mt-3 space-y-2.5">
              {reel.editingNotes.map((note) => (
                <li
                  key={note}
                  className="flex items-center gap-2.5 text-sm text-slate-200"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
                  {note}
                </li>
              ))}
            </ul>

            <h3 className="mt-6 text-sm font-semibold text-white">
              Switch Style Preview
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {DEMO_REELS.map((item) => (
                <Link
                  key={item.id}
                  href={`/reel?style=${item.style}`}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    item.style === reel.style
                      ? "border-blue-400/50 bg-blue-500/20 text-white"
                      : "border-white/15 text-slate-300 hover:bg-white/5"
                  }`}
                >
                  {item.title}
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-8 border-t border-white/10 pt-5">
            {notice && (
              <p role="status" className="mb-3 text-xs text-emerald-200">
                {notice}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  setNotice(
                    `MP4 download for "${reel.title}" will be enabled once Phase 6 FFmpeg rendering is connected.`
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download MP4
              </button>
              <button
                type="button"
                onClick={() =>
                  setNotice(
                    `Signed share links will be generated by Supabase Storage in Phase 6.`
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/5"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Copy Share Link
              </button>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default function ReelDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-300">
          Loading reel preview...
        </div>
      }
    >
      <ReelDetailContent />
    </Suspense>
  );
}
