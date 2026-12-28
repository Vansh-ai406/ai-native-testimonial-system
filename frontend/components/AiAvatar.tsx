"use client";

import { Pause, Play } from "lucide-react";
import { useState } from "react";

interface AiAvatarProps {
  mode: "idle" | "speaking" | "listening";
  label?: string;
}

export function AiAvatar({ mode, label = "Voxa AI Interviewer" }: AiAvatarProps) {
  const [paused, setPaused] = useState(false);
  const pausedClass = paused ? "motion-paused" : "";

  const modeBadge =
    mode === "speaking"
      ? "Speaking question"
      : mode === "listening"
        ? "Listening to your answer"
        : "Ready to begin";

  return (
    <div className="glass-panel relative flex flex-col items-center justify-center rounded-2xl p-6 text-center">
      <button
        type="button"
        onClick={() => setPaused((prev) => !prev)}
        aria-label={paused ? "Resume avatar animation" : "Pause avatar animation"}
        className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
      >
        {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
        {paused ? "Play" : "Pause"}
      </button>

      <div className="relative flex h-32 w-32 items-center justify-center">
        {/* Outer rotating orbit ring */}
        <div
          aria-hidden="true"
          className={`animate-orbit-slow ${pausedClass} absolute inset-0 rounded-full border border-dashed ${
            mode === "speaking"
              ? "border-blue-400/60"
              : mode === "listening"
                ? "border-violet-400/60"
                : "border-slate-500/40"
          }`}
        />
        {/* Pulsing halo */}
        <div
          aria-hidden="true"
          className={`animate-pulse-ring ${pausedClass} absolute inset-3 rounded-full bg-gradient-to-br ${
            mode === "speaking"
              ? "from-blue-500/35 to-cyan-500/20"
              : mode === "listening"
                ? "from-violet-500/35 to-blue-500/20"
                : "from-slate-600/25 to-blue-600/15"
          } blur-md`}
        />
        {/* Core sphere */}
        <div className="relative flex h-20 w-20 items-center justify-center rounded-full border border-white/25 bg-gradient-to-br from-blue-600/80 via-indigo-600/80 to-violet-600/80 shadow-xl shadow-blue-900/50">
          <div className="flex h-8 items-end gap-1" aria-hidden="true">
            {[0, 0.18, 0.36, 0.12, 0.28].map((delay, i) => (
              <span
                key={i}
                style={{ animationDelay: `${delay}s` }}
                className={`w-1.5 rounded-full bg-white ${
                  mode === "idle"
                    ? "h-2 opacity-60"
                    : `h-7 animate-wave-bar ${pausedClass}`
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      <p className="mt-4 text-sm font-semibold text-white">{label}</p>
      <p className="mt-1 text-xs text-slate-300">{modeBadge}</p>
    </div>
  );
}
