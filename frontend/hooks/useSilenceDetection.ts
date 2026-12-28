"use client";

import { useEffect, useRef, useState } from "react";

interface SilenceDetectionOptions {
  /** Normalized mic volume (0..1) above which counts as active speech. */
  speechThreshold?: number;
  /** Minimum continuous silence (ms) after speaking before firing callback. */
  silenceDurationMs?: number;
  /** Require at least this much detected speech (ms) before arming end detection. */
  minSpeechMs?: number;
  /** Only monitor while actively recording. */
  enabled: boolean;
  /** Live normalized mic level from useMediaRecorder. */
  audioLevel: number;
  /** Called once when the user finishes speaking and stays silent. */
  onSilenceDetected?: () => void;
}

/**
 * Smart silence detection hook for conversational interview turn-taking.
 * Avoids triggering before the user starts speaking and exposes a 0..1
 * silence progress bar so users always know when auto-advance will fire.
 */
export function useSilenceDetection({
  speechThreshold = 0.14,
  silenceDurationMs = 2200,
  minSpeechMs = 900,
  enabled,
  audioLevel,
  onSilenceDetected,
}: SilenceDetectionOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [silenceProgress, setSilenceProgress] = useState(0);

  const hasSpokenRef = useRef(false);
  const speechAccumMsRef = useRef(0);
  const silenceStartRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);
  const lastTickRef = useRef<number>(Date.now());
  const callbackRef = useRef(onSilenceDetected);

  callbackRef.current = onSilenceDetected;

  useEffect(() => {
    if (!enabled) {
      hasSpokenRef.current = false;
      speechAccumMsRef.current = 0;
      silenceStartRef.current = null;
      triggeredRef.current = false;
      setIsSpeaking(false);
      setSilenceProgress(0);
      return;
    }

    const now = Date.now();
    const dt = Math.min(250, Math.max(0, now - lastTickRef.current));
    lastTickRef.current = now;

    if (audioLevel >= speechThreshold) {
      setIsSpeaking(true);
      setSilenceProgress(0);
      silenceStartRef.current = null;
      triggeredRef.current = false;
      speechAccumMsRef.current += dt;
      if (speechAccumMsRef.current >= minSpeechMs) {
        hasSpokenRef.current = true;
      }
      return;
    }

    setIsSpeaking(false);
    if (!hasSpokenRef.current || triggeredRef.current) {
      return;
    }

    if (silenceStartRef.current === null) {
      silenceStartRef.current = now;
    }

    const silentFor = now - silenceStartRef.current;
    const progress = Math.min(1, silentFor / silenceDurationMs);
    setSilenceProgress(progress);

    if (silentFor >= silenceDurationMs) {
      triggeredRef.current = true;
      hasSpokenRef.current = false;
      speechAccumMsRef.current = 0;
      silenceStartRef.current = null;
      setSilenceProgress(0);
      callbackRef.current?.();
    }
  }, [audioLevel, enabled, minSpeechMs, silenceDurationMs, speechThreshold]);

  return {
    isSpeaking,
    silenceProgress,
  };
}
