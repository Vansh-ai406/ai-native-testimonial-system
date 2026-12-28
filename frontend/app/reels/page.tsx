"use client";

import { AlertCircle, CheckCircle2, Clock, Download, Loader2, Share2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { ReelCard } from "@/components/ReelCard";
import { useAuth } from "@/hooks/useAuth";
import {
  getReelDownloadUrl,
  listSessionReels,
  type BackendGeneratedReel,
} from "@/lib/api";
import { DEMO_REELS } from "@/lib/demo-data";
import { loadActiveIds } from "@/lib/session-store";
import type { ReelStyle } from "@/types";

interface HydratedReel extends BackendGeneratedReel {
  signedUrl: string;
}

const FILTERS: { value: "all" | ReelStyle; label: string }[] = [
  { value: "all", label: "All Styles (4)" },
  { value: "hook", label: "The Hook" },
  { value: "story", label: "The Story" },
  { value: "montage", label: "The Montage" },
  { value: "testimonial", label: "The Testimonial" },
];

function ReelsContent() {
  const params = useSearchParams();
  const auth = useAuth();
  const [filter, setFilter] = useState<"all" | ReelStyle>("all");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [liveReels, setLiveReels] = useState<HydratedReel[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const stored = loadActiveIds();
    setSessionId(params.get("sessionId") ?? stored.sessionId);
  }, [params]);

  useEffect(() => {
    if (!auth.accessToken || !sessionId) {
      setLiveReels(null);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const items = await listSessionReels(auth.accessToken as string, sessionId);
        if (!active) return;
        if (items.length === 0) {
          setLiveReels([]);
          return;
        }
        const hydrated = await Promise.all(
          items.map(async (reel) => {
            const signed = await getReelDownloadUrl(auth.accessToken as string, reel.id);
            return { ...reel, signedUrl: signed.signed_url };
          })
        );
        if (active) setLiveReels(hydrated);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load generated reels.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [auth.accessToken, sessionId]);

  const showingReal = Boolean(liveReels && liveReels.length > 0);
  const visibleDemo =
    filter === "all" ? DEMO_REELS : DEMO_REELS.filter((r) => r.style === filter);
  const visibleLive = (liveReels ?? []).filter((r) => filter === "all" || r.style === filter);

  const handleCopyLink = async (url: string, title: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setNotice(`Copied short-lived signed link for "${title}".`);
    } catch {
      setNotice("Could not copy automatically — right-click the video to copy its URL.");
    }
  };

  return (
    <AppShell
      title="Final Reels"
      subtitle="Four distinct 9:16 vertical editing styles generated from a single interview recording."
    >
      {!showingReal && !loading && (
        <DemoBanner message="Showing preview cards because no rendered reels exist for the active session yet. Complete a live interview & upload to play real 9:16 MP4 videos here." />
      )}

      <div className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((item) => {
          const active = filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                active
                  ? "border-blue-400/50 bg-blue-500/20 text-white"
                  : "border-white/15 bg-white/[0.03] text-slate-300 hover:border-white/30 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="mb-5 flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {notice && (
        <div role="status" className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-100">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
          {notice}
        </div>
      )}

      {loading ? (
        <div className="glass-panel flex items-center justify-center gap-2 rounded-2xl p-12 text-sm text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-blue-300" aria-hidden="true" />
          Loading your private reels & signed URLs...
        </div>
      ) : showingReal ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {visibleLive.map((reel) => (
            <article key={reel.id} className="glass-panel flex flex-col overflow-hidden rounded-2xl">
              <div className="relative aspect-[9/16] bg-black">
                <video
                  src={reel.signedUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-white">{reel.title}</h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px] text-slate-200">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {reel.duration_sec ? `${Math.round(reel.duration_sec)}s` : "9:16"}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate-400">
                  {reel.width} × {reel.height} · MP4
                </p>
                <div className="mt-4 flex gap-2">
                  <a
                    href={reel.signedUrl}
                    download={`${reel.style}.mp4`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink(reel.signedUrl, reel.title)}
                    aria-label={`Copy signed link for ${reel.title}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-slate-200 hover:bg-white/10"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {visibleDemo.map((reel) => (
            <ReelCard key={reel.id} reel={reel} onAction={setNotice} />
          ))}
        </div>
      )}
    </AppShell>
  );
}

export default function ReelsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-300">
          Loading reels gallery...
        </div>
      }
    >
      <ReelsContent />
    </Suspense>
  );
}
