"use client";

import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { ReelCard } from "@/components/ReelCard";
import { DEMO_REELS } from "@/lib/demo-data";
import type { ReelStyle } from "@/types";

const FILTERS: { value: "all" | ReelStyle; label: string }[] = [
  { value: "all", label: "All Styles (4)" },
  { value: "hook", label: "The Hook" },
  { value: "story", label: "The Story" },
  { value: "montage", label: "The Montage" },
  { value: "testimonial", label: "The Testimonial" },
];

export default function ReelsPage() {
  const [filter, setFilter] = useState<"all" | ReelStyle>("all");
  const [notice, setNotice] = useState<string | null>(null);

  const visibleReels =
    filter === "all"
      ? DEMO_REELS
      : DEMO_REELS.filter((reel) => reel.style === filter);

  return (
    <AppShell
      title="Final Reels"
      subtitle="Four distinct 9:16 vertical editing styles generated from a single interview recording."
    >
      <DemoBanner message="These cards preview the four reel editing strategies. Real FFmpeg MP4 renders and signed download links arrive in Phase 6." />

      {/* Filter Pills */}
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

      {notice && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-100"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
          {notice}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {visibleReels.map((reel) => (
          <ReelCard key={reel.id} reel={reel} onAction={setNotice} />
        ))}
      </div>
    </AppShell>
  );
}
