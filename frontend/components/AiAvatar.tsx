"use client";

import { Pause, Play } from "lucide-react";
import { useState } from "react";

interface AiAvatarProps {
  mode: "idle" | "speaking" | "listening" | "thinking";
  /** Real-time normalized AI TTS loudness (0..1) driving subtle halo & equalizer. */
  audioLevel?: number;
  label?: string;
}

/**
 * Photorealistic video-call interviewer tile powered by /ai-interviewer.jpg.
 * Subtle studio breathing, vignette lighting, and real-time audio-reactive
 * equalizer bars create a natural, executive, comfortable interview experience.
 */
export function AiAvatar({
  mode,
  audioLevel = 0,
  label = "Maya · AI Host",
}: AiAvatarProps) {
  const [paused, setPaused] = useState(false);

  const effectiveLevel = paused ? 0 : mode === "speaking" ? Math.max(0.16, audioLevel) : 0;
  const glowOpacity =
    mode === "speaking"
      ? 0.25 + effectiveLevel * 0.5
      : mode === "listening"
        ? 0.24
        : 0.08;

  const statusMeta =
    mode === "speaking"
      ? { text: "Speaking", dot: "bg-blue-400", ring: "ring-blue-400/60" }
      : mode === "listening"
        ? { text: "Listening", dot: "bg-emerald-400", ring: "ring-emerald-400/50" }
        : mode === "thinking"
          ? { text: "Thinking…", dot: "bg-violet-400", ring: "ring-violet-400/50" }
          : { text: "Ready", dot: "bg-slate-300", ring: "ring-white/15" };

  return (
    <div
      className={`glass-panel relative overflow-hidden rounded-2xl ring-2 transition-all duration-200 ${statusMeta.ring}`}
      style={{
        boxShadow:
          mode === "speaking"
            ? `0 0 ${20 + effectiveLevel * 36}px rgba(96, 165, 250, ${glowOpacity})`
            : mode === "listening"
              ? `0 0 24px rgba(52, 211, 153, ${glowOpacity})`
              : undefined,
      }}
    >
      {/* Top-right pause button for motion accessibility */}
      <button
        type="button"
        onClick={() => setPaused((prev) => !prev)}
        aria-label={paused ? "Resume subtle motion" : "Pause subtle motion"}
        className="absolute right-3 top-3 z-20 inline-flex items-center gap-1 rounded-lg border border-white/20 bg-black/50 px-2.5 py-1 text-[11px] font-medium text-slate-100 backdrop-blur-md transition hover:bg-black/70"
      >
        {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
        {paused ? "Play" : "Pause"}
      </button>

      {/* Top-left subtle AI disclosure pill */}
      <div className="absolute left-3 top-3 z-20 rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-200 backdrop-blur-md">
        Studio Host
      </div>

      {/* Photorealistic Host Frame */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0c111d]">
        <img
          src="/ai-interviewer.jpg"
          alt={`${label}, ${statusMeta.text}`}
          className={`h-full w-full object-cover object-top transition-transform duration-500 ease-out ${
            !paused && mode === "speaking"
              ? "scale-[1.03]"
              : !paused && mode === "listening"
                ? "scale-[1.015]"
                : "scale-100"
          }`}
          style={{
            transform:
              !paused && mode === "speaking"
                ? `scale(${(1.018 + effectiveLevel * 0.025).toFixed(3)})`
                : undefined,
          }}
        />

        {/* Soft cinematic studio gradient vignette for crisp text readability */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25"
        />

        {/* Bottom nameplate + live audio equalizer */}
        <div className="absolute inset-x-3 bottom-3 z-20 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/60 px-3 py-1.5 backdrop-blur-md">
            <span
              className={`h-2 w-2 rounded-full ${statusMeta.dot} ${
                !paused && (mode === "speaking" || mode === "listening") ? "animate-pulse" : ""
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-white">{label}</span>
            <span className="text-[11px] text-slate-300">· {statusMeta.text}</span>
          </div>

          {mode === "speaking" && !paused && (
            <div
              className="flex h-7 items-center gap-1 rounded-full border border-white/15 bg-black/60 px-3 backdrop-blur-md"
              aria-hidden="true"
            >
              {[0.5, 0.9, 1.0, 0.72, 0.85, 0.55].map((mult, idx) => (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-blue-300 transition-all duration-75"
                  style={{ height: `${Math.max(4, Math.round(effectiveLevel * 18 * mult))}px` }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
