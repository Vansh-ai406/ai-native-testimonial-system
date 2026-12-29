"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";

interface AiAvatarProps {
  mode: "idle" | "speaking" | "listening" | "thinking";
  /** Real-time normalized AI TTS loudness (0..1) driving lip-sync & hand gestures. */
  audioLevel?: number;
  label?: string;
}

/**
 * Sleek futuristic AI Robot Interviewer with real-time animation:
 * - Articulated arms & hands (welcoming wave when ready, expressive explaining
 *   gestures while speaking, calm attentive posture while listening, hand-to-chin
 *   pose while thinking).
 * - Expressive glowing visor eyes (natural blinking, subtle eye glances, happy
 *   crescent eyes on speech bursts, scanning dots while thinking).
 * - Real-time lip-sync LED mouth driven by live Edge TTS `audioLevel` (with a
 *   smooth synthetic syllable fallback so it still animates if browser TTS runs).
 * - Smooth breathing float, head tilt & listening nods.
 */
export function AiAvatar({
  mode,
  audioLevel = 0,
  label = "Nova · AI Host",
}: AiAvatarProps) {
  const [paused, setPaused] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const [phase, setPhase] = useState(0);

  // Smooth ~30fps animation driver for breathing, hand gestures, glances & fallback lip-sync
  useEffect(() => {
    if (paused) return;
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setPhase((now - start) / 1000);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [paused]);

  // Natural irregular eye blinking
  useEffect(() => {
    if (paused) return;
    let timeoutId: number;
    const scheduleBlink = () => {
      const waitMs = 2400 + Math.random() * 2900;
      timeoutId = window.setTimeout(() => {
        setBlinking(true);
        window.setTimeout(() => setBlinking(false), 145);
        scheduleBlink();
      }, waitMs);
    };
    scheduleBlink();
    return () => window.clearTimeout(timeoutId);
  }, [paused]);

  // Use real Edge TTS audio amplitude when available, else natural syllable cadence
  const syntheticSpeechWave =
    0.22 +
    0.34 * Math.abs(Math.sin(phase * 7.8)) +
    0.26 * Math.abs(Math.sin(phase * 13.1 + 1.1)) +
    0.18 * Math.max(0, Math.sin(phase * 3.4));

  const talkEnergy =
    paused || mode !== "speaking"
      ? 0
      : audioLevel > 0.05
        ? Math.min(1, audioLevel * 1.35)
        : syntheticSpeechWave;

  // Body & Head motion (smooth, natural, never jittery)
  const floatY = paused ? 0 : Math.sin(phase * 1.9) * (mode === "speaking" ? 4.5 : 3.2);
  const headRotate = paused
    ? 0
    : mode === "speaking"
      ? Math.sin(phase * 2.8) * 3.8 + Math.sin(phase * 5.2) * (talkEnergy * 2.2)
      : mode === "listening"
        ? 4.2 + Math.sin(phase * 2.1) * 2.8 // Attentive listening tilt + gentle nod
        : mode === "thinking"
          ? -5.5 + Math.sin(phase * 1.6) * 2.0
          : Math.sin(phase * 1.1) * 2.5;
  const headNodY = paused
    ? 0
    : mode === "listening"
      ? Math.max(0, Math.sin(phase * 2.4)) * 3.8
      : mode === "speaking"
        ? talkEnergy * -2.8
        : 0;

  // Eye glance X/Y
  const eyeShiftX = paused
    ? 0
    : mode === "thinking"
      ? 4.5 + Math.sin(phase * 3.5) * 2.2
      : mode === "speaking"
        ? Math.sin(phase * 1.4) * 2.2
        : Math.sin(phase * 0.9) * 1.4;
  const eyeShiftY = paused ? 0 : mode === "thinking" ? -3 : mode === "listening" ? -0.5 : 0;

  // Articulated arm & hand gestures (angles in degrees!)
  const leftUpperArmAngle = paused
    ? 8
    : mode === "speaking"
      ? -18 + Math.sin(phase * 3.6) * 14 - talkEnergy * 10
      : mode === "listening"
        ? 6 + Math.sin(phase * 1.5) * 3
        : mode === "thinking"
          ? -24 + Math.sin(phase * 1.4) * 4
          : 10 + Math.sin(phase * 1.6) * 4;

  const leftForearmAngle = paused
    ? -12
    : mode === "speaking"
      ? -34 + Math.sin(phase * 4.4 + 0.8) * 18 - talkEnergy * 14
      : mode === "listening"
        ? -24 + Math.sin(phase * 1.7) * 4
        : mode === "thinking"
          ? -62 + Math.sin(phase * 2.2) * 5 // Hand thoughtfully raised near chin
          : -16 + Math.sin(phase * 1.6) * 5;

  const rightUpperArmAngle = paused
    ? -8
    : mode === "idle"
      ? -44 + Math.sin(phase * 2.2) * 5 // Friendly raised welcoming arm
      : mode === "speaking"
        ? 16 - Math.sin(phase * 3.2 + 1.2) * 15 + talkEnergy * 11
        : mode === "listening"
          ? -6 - Math.sin(phase * 1.5) * 3
          : -10 + Math.sin(phase * 1.3) * 3;

  const rightForearmAngle = paused
    ? 12
    : mode === "idle"
      ? -38 + Math.sin(phase * 6.5) * 16 // Warm friendly hand wave!
      : mode === "speaking"
        ? 36 - Math.sin(phase * 4.1 + 0.4) * 20 + talkEnergy * 14
        : mode === "listening"
          ? 24 - Math.sin(phase * 1.7) * 4
          : 16 - Math.sin(phase * 1.3) * 4;

  const statusMeta =
    mode === "speaking"
      ? {
          text: "Speaking",
          color: "#38bdf8",
          dot: "bg-sky-400",
          ring: "ring-sky-400/55",
          glow: "rgba(56, 189, 248, 0.35)",
        }
      : mode === "listening"
        ? {
            text: "Listening",
            color: "#34d399",
            dot: "bg-emerald-400",
            ring: "ring-emerald-400/50",
            glow: "rgba(52, 211, 153, 0.28)",
          }
        : mode === "thinking"
          ? {
              text: "Thinking…",
              color: "#a78bfa",
              dot: "bg-violet-400",
              ring: "ring-violet-400/50",
              glow: "rgba(167, 139, 250, 0.3)",
            }
          : {
              text: "Ready",
              color: "#60a5fa",
              dot: "bg-blue-400",
              ring: "ring-white/15",
              glow: "rgba(96, 165, 250, 0.2)",
            };

  // Lip-sync equalizer bar heights (5 articulated LED bars inside the visor mouth)
  const mouthBars = [0.55, 0.9, 1.0, 0.85, 0.55].map((weight, idx) => {
    const ripple = 0.65 + 0.35 * Math.abs(Math.sin(phase * 11 + idx * 1.15));
    return Math.max(3, Math.round(talkEnergy * 19 * weight * ripple));
  });

  return (
    <div
      className={`glass-panel relative overflow-hidden rounded-2xl ring-2 transition-shadow duration-200 ${statusMeta.ring}`}
      style={{
        boxShadow: `0 0 ${18 + talkEnergy * 30}px ${statusMeta.glow}`,
      }}
    >
      {/* Top-left subtle studio badge */}
      <div className="absolute left-3 top-3 z-20 rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-200 backdrop-blur-md">
        Interactive AI Host
      </div>

      {/* Top-right Pause Button */}
      <button
        type="button"
        onClick={() => setPaused((prev) => !prev)}
        aria-label={paused ? "Resume avatar animation" : "Pause avatar animation"}
        className="absolute right-3 top-3 z-20 inline-flex items-center gap-1 rounded-lg border border-white/20 bg-black/50 px-2.5 py-1 text-[11px] font-medium text-slate-100 backdrop-blur-md transition hover:bg-black/70"
      >
        {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
        {paused ? "Play" : "Pause"}
      </button>

      {/* High-tech studio stage */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-b from-[#0b1328] via-[#091022] to-[#060913]">
        {/* Ambient studio stage lighting */}
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1/3 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-colors duration-300"
          style={{ backgroundColor: statusMeta.glow, opacity: 0.45 + talkEnergy * 0.35 }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-20 bg-[radial-gradient(ellipse_at_50%_100%,rgba(59,130,246,0.18),transparent_70%)]"
        />

        {/* Subtle floor grid reflection */}
        <svg
          viewBox="0 0 400 300"
          className="relative z-10 h-full w-full"
          role="img"
          aria-label={`${label}, currently ${statusMeta.text}`}
        >
          <defs>
            <linearGradient id="botShell" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="48%" stopColor="#dbe4f2" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
            <linearGradient id="botShellDark" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id="visorBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="55%" stopColor="#060b19" />
              <stop offset="100%" stopColor="#0c1a33" />
            </linearGradient>
            <linearGradient id="visorGlass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="40%" stopColor="#ffffff" stopOpacity="0.03" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <filter id="opticGlow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Soft hovering pedestal shadow */}
          <ellipse
            cx="200"
            cy="264"
            rx={62 - floatY * 1.8}
            ry={8.5 - floatY * 0.25}
            fill={statusMeta.color}
            opacity={0.18 + talkEnergy * 0.14}
          />

          {/* Floating Robot Assembly */}
          <g transform={`translate(0, ${floatY.toFixed(2)})`}>
            {/* === LEFT ARM (Articulated Shoulder -> Forearm -> Hand) === */}
            <g transform={`translate(142, 186) rotate(${leftUpperArmAngle.toFixed(2)})`}>
              {/* Shoulder joint */}
              <circle cx="0" cy="0" r="12" fill="url(#botShellDark)" />
              <circle cx="0" cy="0" r="6" fill={statusMeta.color} opacity="0.85" filter="url(#opticGlow)" />
              {/* Upper arm */}
              <rect x="-9" y="4" width="18" height="36" rx="9" fill="url(#botShell)" />
              {/* Elbow pivot + Forearm + Hand */}
              <g transform={`translate(0, 38) rotate(${leftForearmAngle.toFixed(2)})`}>
                <circle cx="0" cy="0" r="8" fill="url(#botShellDark)" />
                <rect x="-8" y="3" width="16" height="32" rx="8" fill="url(#botShell)" />
                {/* Sleek articulated palm & thumb */}
                <g transform="translate(0, 36)">
                  <rect x="-10" y="-2" width="20" height="17" rx="8" fill="url(#botShell)" />
                  <rect x="-12" y="1" width="6" height="11" rx="3" fill="#cbd5e1" transform="rotate(-18 -9 6)" />
                  <circle cx="0" cy="6" r="3" fill={statusMeta.color} opacity="0.9" />
                </g>
              </g>
            </g>

            {/* === RIGHT ARM (Articulated Shoulder -> Forearm -> Hand) === */}
            <g transform={`translate(258, 186) rotate(${rightUpperArmAngle.toFixed(2)})`}>
              <circle cx="0" cy="0" r="12" fill="url(#botShellDark)" />
              <circle cx="0" cy="0" r="6" fill={statusMeta.color} opacity="0.85" filter="url(#opticGlow)" />
              <rect x="-9" y="4" width="18" height="36" rx="9" fill="url(#botShell)" />
              <g transform={`translate(0, 38) rotate(${rightForearmAngle.toFixed(2)})`}>
                <circle cx="0" cy="0" r="8" fill="url(#botShellDark)" />
                <rect x="-8" y="3" width="16" height="32" rx="8" fill="url(#botShell)" />
                {/* Palm with expressive waving fingers */}
                <g transform="translate(0, 36)">
                  <rect x="-10" y="-2" width="20" height="17" rx="8" fill="url(#botShell)" />
                  <rect x="6" y="1" width="6" height="11" rx="3" fill="#cbd5e1" transform="rotate(18 9 6)" />
                  {mode === "idle" && (
                    <>
                      <rect x="-8" y="11" width="3.5" height="9" rx="1.7" fill="#e2e8f0" />
                      <rect x="-3" y="12" width="3.5" height="10" rx="1.7" fill="#e2e8f0" />
                      <rect x="2" y="11" width="3.5" height="9.5" rx="1.7" fill="#e2e8f0" />
                    </>
                  )}
                  <circle cx="0" cy="6" r="3" fill={statusMeta.color} opacity="0.9" />
                </g>
              </g>
            </g>

            {/* === TORSO === */}
            <path
              d="M148 182 C148 164, 252 164, 252 182 L244 232 C240 248, 160 248, 156 232 Z"
              fill="url(#botShell)"
            />
            {/* Chest dark collar & core reactor ring */}
            <ellipse cx="200" cy="176" rx="32" ry="9" fill="url(#botShellDark)" />
            <circle cx="200" cy="208" r="16" fill="url(#botShellDark)" />
            <circle
              cx="200"
              cy="208"
              r={9 + talkEnergy * 3}
              fill="none"
              stroke={statusMeta.color}
              strokeWidth="3"
              filter="url(#opticGlow)"
              opacity={0.7 + talkEnergy * 0.3}
            />
            <circle
              cx="200"
              cy="208"
              r={4 + talkEnergy * 1.8}
              fill={statusMeta.color}
              filter="url(#opticGlow)"
            />
            {/* Subtle chest accent panels */}
            <path d="M162 204 L176 204" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M224 204 L238 204" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />

            {/* === NECK === */}
            <rect x="188" y="152" width="24" height="24" rx="7" fill="url(#botShellDark)" />
            <line x1="188" y1="160" x2="212" y2="160" stroke="#475569" strokeWidth="2" />
            <line x1="188" y1="167" x2="212" y2="167" stroke="#475569" strokeWidth="2" />

            {/* === HEAD ASSEMBLY (Tilts & Nods smoothly!) === */}
            <g transform={`translate(200, 114) rotate(${headRotate.toFixed(2)}) translate(-200, ${(-114 + headNodY).toFixed(2)})`}>
              {/* Top signal antenna */}
              <line x1="200" y1="54" x2="200" y2="38" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
              <circle
                cx="200"
                cy="34"
                r={mode === "speaking" ? 6 + talkEnergy * 2.5 : 5.5}
                fill={statusMeta.color}
                filter="url(#opticGlow)"
              />

              {/* Ear headphone pods (pulse with voice!) */}
              <rect x="122" y="92" width="16" height="36" rx="8" fill="url(#botShellDark)" />
              <rect
                x="119"
                y="101"
                width="5"
                height="18"
                rx="2.5"
                fill={statusMeta.color}
                filter="url(#opticGlow)"
                opacity={mode === "speaking" ? 0.65 + talkEnergy * 0.35 : 0.75}
              />
              <rect x="262" y="92" width="16" height="36" rx="8" fill="url(#botShellDark)" />
              <rect
                x="276"
                y="101"
                width="5"
                height="18"
                rx="2.5"
                fill={statusMeta.color}
                filter="url(#opticGlow)"
                opacity={mode === "speaking" ? 0.65 + talkEnergy * 0.35 : 0.75}
              />

              {/* Main rounded porcelain-white robot head shell */}
              <rect x="134" y="54" width="132" height="104" rx="44" fill="url(#botShell)" />
              {/* Top specular rim highlight */}
              <path
                d="M168 62 Q200 56 232 62"
                stroke="#ffffff"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
                opacity="0.85"
              />

              {/* Recessed glossy dark visor face screen */}
              <rect x="148" y="68" width="104" height="76" rx="30" fill="url(#visorBg)" />
              <rect
                x="148"
                y="68"
                width="104"
                height="76"
                rx="30"
                fill="none"
                stroke={statusMeta.color}
                strokeWidth="1.6"
                opacity="0.5"
              />

              {/* === EXPRESSIVE GLOWING EYES (Blinking + Glancing + Moods) === */}
              <g
                transform={`translate(${eyeShiftX.toFixed(2)}, ${eyeShiftY.toFixed(2)})`}
                filter="url(#opticGlow)"
              >
                {blinking ? (
                  <>
                    <line x1="168" y1="101" x2="188" y2="101" stroke={statusMeta.color} strokeWidth="3.5" strokeLinecap="round" />
                    <line x1="212" y1="101" x2="232" y2="101" stroke={statusMeta.color} strokeWidth="3.5" strokeLinecap="round" />
                  </>
                ) : mode === "speaking" && talkEnergy > 0.62 ? (
                  /* Warm happy smiling crescent eyes on upbeat emphasis */
                  <>
                    <path d="M168 103 Q178 90 188 103" stroke={statusMeta.color} strokeWidth="4.2" fill="none" strokeLinecap="round" />
                    <path d="M212 103 Q222 90 232 103" stroke={statusMeta.color} strokeWidth="4.2" fill="none" strokeLinecap="round" />
                  </>
                ) : (
                  <>
                    <rect
                      x="169"
                      y="90"
                      width="18"
                      height={mode === "listening" ? 21 : 19}
                      rx="9"
                      fill={statusMeta.color}
                    />
                    <circle cx="174" cy="95" r="3.2" fill="#ffffff" opacity="0.9" />
                    <rect
                      x="213"
                      y="90"
                      width="18"
                      height={mode === "listening" ? 21 : 19}
                      rx="9"
                      fill={statusMeta.color}
                    />
                    <circle cx="218" cy="95" r="3.2" fill="#ffffff" opacity="0.9" />
                  </>
                )}
              </g>

              {/* Soft rosy digital cheek glints */}
              <ellipse cx="163" cy="117" rx="6" ry="3" fill={statusMeta.color} opacity="0.24" />
              <ellipse cx="237" cy="117" rx="6" ry="3" fill={statusMeta.color} opacity="0.24" />

              {/* === REAL-TIME LIP-SYNC MOUTH === */}
              {mode === "speaking" ? (
                <g filter="url(#opticGlow)">
                  {mouthBars.map((h, i) => (
                    <rect
                      key={i}
                      x={182 + i * 8}
                      y={124 - h / 2}
                      width="5"
                      height={h}
                      rx="2.5"
                      fill={statusMeta.color}
                    />
                  ))}
                </g>
              ) : mode === "thinking" ? (
                <g filter="url(#opticGlow)">
                  {[0, 1, 2].map((i) => {
                    const pulse = Math.sin(phase * 6 - i * 1.1) > 0 ? 1 : 0.35;
                    return (
                      <circle
                        key={i}
                        cx={188 + i * 12}
                        cy="125"
                        r="3.2"
                        fill={statusMeta.color}
                        opacity={pulse}
                      />
                    );
                  })}
                </g>
              ) : (
                <path
                  d={
                    mode === "listening"
                      ? "M186 123 Q200 132 214 123"
                      : "M184 122 Q200 133 216 122"
                  }
                  stroke={statusMeta.color}
                  strokeWidth="3.6"
                  fill="none"
                  strokeLinecap="round"
                  filter="url(#opticGlow)"
                />
              )}

              {/* Glossy curved glass reflection over visor */}
              <path
                d="M158 84 Q195 72 242 84 Q205 94 158 84 Z"
                fill="url(#visorGlass)"
              />
            </g>
          </g>
        </svg>

        {/* Bottom nameplate + status pill */}
        <div className="absolute inset-x-3 bottom-3 z-20 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 backdrop-blur-md">
            <span
              className={`h-2 w-2 rounded-full ${statusMeta.dot} ${
                !paused && (mode === "speaking" || mode === "listening" || mode === "thinking")
                  ? "animate-pulse"
                  : ""
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-white">{label}</span>
            <span className="text-[11px] text-slate-300">· {statusMeta.text}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
