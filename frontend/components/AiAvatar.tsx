"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";

interface AiAvatarProps {
  mode: "idle" | "speaking" | "listening" | "thinking";
  /** Real-time normalized AI TTS loudness (0..1) driving natural lip sync & glow. */
  audioLevel?: number;
  label?: string;
}

/**
 * Friendly, human-centered video-call host tile ("Maya · AI Interviewer").
 * Features natural blinking, subtle listening nod, and real-time audio-reactive
 * lip movement synced to Edge TTS playback so interviews feel comfortable and warm.
 */
export function AiAvatar({
  mode,
  audioLevel = 0,
  label = "Maya · AI Host",
}: AiAvatarProps) {
  const [paused, setPaused] = useState(false);
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    if (paused) return;
    let timeoutId: number;
    const scheduleBlink = () => {
      const waitMs = 2600 + Math.random() * 2800;
      timeoutId = window.setTimeout(() => {
        setBlinking(true);
        window.setTimeout(() => setBlinking(false), 140);
        scheduleBlink();
      }, waitMs);
    };
    scheduleBlink();
    return () => window.clearTimeout(timeoutId);
  }, [paused]);

  const effectiveLevel = paused ? 0 : mode === "speaking" ? Math.max(0.18, audioLevel) : 0;
  const mouthOpen = mode === "speaking" ? Math.min(1, effectiveLevel * 1.45) : 0;
  const glowOpacity = mode === "speaking" ? 0.28 + effectiveLevel * 0.45 : mode === "listening" ? 0.22 : 0.08;

  const statusMeta =
    mode === "speaking"
      ? { text: "Speaking", dot: "bg-blue-400", ring: "ring-blue-400/50" }
      : mode === "listening"
        ? { text: "Listening to you", dot: "bg-emerald-400", ring: "ring-emerald-400/45" }
        : mode === "thinking"
          ? { text: "Thinking next question…", dot: "bg-violet-400", ring: "ring-violet-400/45" }
          : { text: "Ready to chat", dot: "bg-slate-400", ring: "ring-white/10" };

  return (
    <div
      className={`glass-panel relative overflow-hidden rounded-2xl ring-2 transition-shadow duration-200 ${statusMeta.ring}`}
      style={{
        boxShadow:
          mode === "speaking"
            ? `0 0 ${24 + effectiveLevel * 32}px rgba(96, 165, 250, ${glowOpacity})`
            : mode === "listening"
              ? `0 0 22px rgba(52, 211, 153, ${glowOpacity})`
              : undefined,
      }}
    >
      {/* Top-right Pause Animation Control */}
      <button
        type="button"
        onClick={() => setPaused((prev) => !prev)}
        aria-label={paused ? "Resume avatar animation" : "Pause avatar animation"}
        className="absolute right-3 top-3 z-20 inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/45 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur transition hover:bg-black/65"
      >
        {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
        {paused ? "Play" : "Pause"}
      </button>

      {/* Cozy studio host video tile */}
      <div className="relative aspect-[16/11] w-full overflow-hidden bg-gradient-to-br from-[#131c36] via-[#10182b] to-[#1a1530]">
        {/* Soft studio bokeh lights */}
        <div
          aria-hidden="true"
          className="absolute -left-10 -top-10 h-44 w-44 rounded-full bg-blue-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -right-8 top-4 h-40 w-40 rounded-full bg-violet-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-6 left-1/4 h-24 w-48 rounded-full bg-amber-300/10 blur-3xl"
        />

        {/* Illustrated Human Host ("Maya") */}
        <svg
          viewBox="0 0 360 250"
          className="relative z-10 h-full w-full"
          role="img"
          aria-label={`${label}, currently ${statusMeta.text}`}
        >
          <defs>
            <linearGradient id="skinGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f7cfb2" />
              <stop offset="100%" stopColor="#e5ad89" />
            </linearGradient>
            <linearGradient id="hairGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2c2233" />
              <stop offset="60%" stopColor="#1e1726" />
              <stop offset="100%" stopColor="#14101d" />
            </linearGradient>
            <linearGradient id="blazerGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#233252" />
              <stop offset="100%" stopColor="#141d33" />
            </linearGradient>
            <linearGradient id="shirtGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
            <radialGradient id="cheekGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f08c7a" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#f08c7a" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Back hair layer */}
          <g
            style={{
              transformOrigin: "180px 140px",
              transform:
                !paused && mode === "listening"
                  ? "rotate(1.6deg) translateY(2px)"
                  : !paused && mode === "speaking"
                    ? `translateY(${-effectiveLevel * 2}px)`
                    : "none",
              transition: "transform 280ms ease",
            }}
          >
            <path
              d="M116 112 C110 56, 250 56, 244 112 L252 192 C230 202, 130 202, 108 192 Z"
              fill="url(#hairGrad)"
            />

            {/* Shoulders & tailored blazer */}
            <path
              d="M78 250 C88 198, 128 182, 180 182 C232 182, 272 198, 282 250 Z"
              fill="url(#blazerGrad)"
            />
            {/* Inner soft white crew tee */}
            <path
              d="M150 184 Q180 208 210 184 L204 250 L156 250 Z"
              fill="url(#shirtGrad)"
            />
            {/* Blazer lapels */}
            <path d="M148 184 L164 250 L142 250 L132 194 Z" fill="#1a2640" />
            <path d="M212 184 L196 250 L218 250 L228 194 Z" fill="#1a2640" />

            {/* Neck */}
            <rect x="163" y="154" width="34" height="36" rx="14" fill="#df9f7b" />
            <path d="M163 162 Q180 176 197 162 L197 154 L163 154 Z" fill="#c7825f" opacity="0.55" />

            {/* Ears & subtle pearl earrings */}
            <ellipse cx="127" cy="118" rx="9" ry="13" fill="#e6ac88" />
            <ellipse cx="233" cy="118" rx="9" ry="13" fill="#e6ac88" />
            <circle cx="126" cy="131" r="3" fill="#f8fafc" opacity="0.9" />
            <circle cx="234" cy="131" r="3" fill="#f8fafc" opacity="0.9" />

            {/* Face */}
            <path
              d="M128 106 C128 66, 232 66, 232 106 C232 146, 210 172, 180 172 C150 172, 128 146, 128 106 Z"
              fill="url(#skinGrad)"
            />

            {/* Soft warm blush */}
            <ellipse cx="147" cy="129" rx="14" ry="8" fill="url(#cheekGrad)" />
            <ellipse cx="213" cy="129" rx="14" ry="8" fill="url(#cheekGrad)" />

            {/* Side-swept natural bangs */}
            <path
              d="M124 108 C124 58, 236 56, 236 108 C222 86, 198 78, 174 84 C150 90, 134 94, 124 108 Z"
              fill="url(#hairGrad)"
            />
            <path
              d="M124 104 C132 76, 160 66, 184 74 C160 80, 140 94, 128 118 Z"
              fill="#33273d"
              opacity="0.7"
            />

            {/* Eyebrows (expressive raise slightly when speaking) */}
            <g
              style={{
                transform:
                  mode === "speaking"
                    ? `translateY(${-effectiveLevel * 2.2}px)`
                    : mode === "thinking"
                      ? "translateY(-1.5px)"
                      : "none",
                transition: "transform 160ms ease",
              }}
            >
              <path
                d="M144 99 Q156 93 168 98"
                stroke="#2c2233"
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M192 98 Q204 93 216 99"
                stroke="#2c2233"
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
              />
            </g>

            {/* Eyes with natural blink */}
            <g
              style={{
                transformOrigin: "180px 113px",
                transform: blinking ? "scaleY(0.12)" : "scaleY(1)",
                transition: "transform 90ms ease",
              }}
            >
              {/* Left eye */}
              <ellipse cx="156" cy="113" rx="9" ry="7" fill="#ffffff" />
              <circle cx="156" cy="113" r="4.6" fill="#3a2a24" />
              <circle cx="156" cy="113" r="2.2" fill="#111118" />
              <circle cx="157.8" cy="111.2" r="1.4" fill="#ffffff" />
              <path
                d="M146 111 Q156 104 166 111"
                stroke="#1d1624"
                strokeWidth="2.4"
                fill="none"
                strokeLinecap="round"
              />

              {/* Right eye */}
              <ellipse cx="204" cy="113" rx="9" ry="7" fill="#ffffff" />
              <circle cx="204" cy="113" r="4.6" fill="#3a2a24" />
              <circle cx="204" cy="113" r="2.2" fill="#111118" />
              <circle cx="205.8" cy="111.2" r="1.4" fill="#ffffff" />
              <path
                d="M194 111 Q204 104 214 111"
                stroke="#1d1624"
                strokeWidth="2.4"
                fill="none"
                strokeLinecap="round"
              />
            </g>

            {/* Soft nose bridge */}
            <path
              d="M180 116 Q177 128 175 132 Q180 135 185 132"
              stroke="#c98967"
              strokeWidth="2"
              fill="none"
              strokeLinecap="round"
            />

            {/* Mouth: warm smile when idle/listening, smooth audio-reactive lip sync when speaking */}
            {mouthOpen > 0.08 ? (
              <g>
                <ellipse
                  cx="180"
                  cy={148 + mouthOpen * 1.5}
                  rx={12 + mouthOpen * 3}
                  ry={3 + mouthOpen * 6.5}
                  fill="#8c3b3b"
                />
                {/* Upper teeth glint */}
                <rect
                  x={171}
                  y={145.5}
                  width={18}
                  height={2.6}
                  rx={1.2}
                  fill="#fff7f5"
                  opacity={0.92}
                />
                {/* Tongue hint */}
                <ellipse
                  cx="180"
                  cy={150 + mouthOpen * 4.2}
                  rx={7}
                  ry={2.2 + mouthOpen * 1.5}
                  fill="#cf6b6b"
                />
              </g>
            ) : (
              <path
                d="M166 146 Q180 156 194 146"
                stroke="#9f4a45"
                strokeWidth="2.8"
                strokeLinecap="round"
                fill="none"
              />
            )}
          </g>
        </svg>

        {/* Bottom-left Host Nameplate + Live Audio Bars */}
        <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2.5 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 backdrop-blur-md">
          <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} aria-hidden="true" />
          <span className="text-xs font-semibold text-white">{label}</span>
          <span className="text-[11px] text-slate-300">· {statusMeta.text}</span>
          {mode === "speaking" && !paused && (
            <span className="flex h-3 items-end gap-0.5 pl-0.5" aria-hidden="true">
              {[0.55, 1, 0.72, 0.9].map((mult, idx) => (
                <span
                  key={idx}
                  className="w-0.5 rounded-full bg-blue-300 transition-all duration-75"
                  style={{ height: `${Math.max(3, Math.round(effectiveLevel * 12 * mult))}px` }}
                />
              ))}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
