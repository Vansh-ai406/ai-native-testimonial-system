"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type RecordingState =
  | "idle"
  | "requesting"
  | "ready"
  | "recording"
  | "paused"
  | "stopped"
  | "error";

export interface RecordedClip {
  blob: Blob;
  url: string;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
}

const MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4",
];

function pickSupportedMimeType(): string {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return "";
  }
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export function useMediaRecorder() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const [state, setState] = useState<RecordingState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [mimeType, setMimeType] = useState("");
  const [recordedClip, setRecordedClip] = useState<RecordedClip | null>(null);

  const elapsedRef = useRef(0);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const startAudioMeter = useCallback((stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          sum += data[i];
        }
        const avg = sum / data.length;
        setAudioLevel(Math.min(1, avg / 90));
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Audio meter is progressive enhancement; never block recording.
    }
  }, []);

  const releaseCamera = useCallback(() => {
    stopTimer();
    stopAudioMeter();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, [stopAudioMeter, stopTimer]);

  const enableCamera = useCallback(async () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError(
        "Camera recording requires a secure context (HTTPS or localhost) and a browser with MediaDevices support."
      );
      setState("error");
      return false;
    }

    if (typeof MediaRecorder === "undefined") {
      setError("This browser does not support MediaRecorder video capture.");
      setState("error");
      return false;
    }

    setState("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }

      setMimeType(pickSupportedMimeType());
      startAudioMeter(stream);
      setState("ready");
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError("Camera or microphone permission was denied. Allow access in browser settings and retry.");
      } else if (name === "NotFoundError") {
        setError("No camera or microphone was detected on this device.");
      } else {
        setError("Unable to access camera and microphone. Ensure no other app is locking them.");
      }
      setState("error");
      return false;
    }
  }, [startAudioMeter]);

  const startRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) {
      setError("Enable your camera and microphone before starting the recording.");
      return;
    }

    chunksRef.current = [];
    setElapsedSec(0);
    elapsedRef.current = 0;
    setError(null);

    const chosenMime = pickSupportedMimeType();
    try {
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = chosenMime || chunksRef.current[0]?.type || "video/webm";
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const url = URL.createObjectURL(blob);
        setRecordedClip({
          blob,
          url,
          mimeType: finalMime,
          durationSec: elapsedRef.current,
          sizeBytes: blob.size,
        });
        setState("stopped");
      };

      recorderRef.current = recorder;
      recorder.start(1000);
      setMimeType(chosenMime || "video/webm");
      setState("recording");

      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSec(elapsedRef.current);
      }, 1000);
    } catch {
      setError("Failed to start recording with the browser's available codecs.");
      setState("error");
    }
  }, []);

  const pauseRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "recording" && typeof recorder.pause === "function") {
      recorder.pause();
      stopTimer();
      setState("paused");
    }
  }, [stopTimer]);

  const resumeRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "paused" && typeof recorder.resume === "function") {
      recorder.resume();
      setState("recording");
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSec(elapsedRef.current);
      }, 1000);
    }
  }, []);

  const stopRecording = useCallback(() => {
    stopTimer();
    const recorder = recorderRef.current;
    if (recorder && (recorder.state === "recording" || recorder.state === "paused")) {
      recorder.stop();
    }
  }, [stopTimer]);

  const resetClip = useCallback(() => {
    if (recordedClip?.url) {
      URL.revokeObjectURL(recordedClip.url);
    }
    setRecordedClip(null);
    setElapsedSec(0);
    elapsedRef.current = 0;
    setState(streamRef.current ? "ready" : "idle");
  }, [recordedClip]);

  useEffect(() => {
    return () => {
      releaseCamera();
    };
  }, [releaseCamera]);

  return {
    videoRef,
    state,
    error,
    elapsedSec,
    audioLevel,
    mimeType,
    recordedClip,
    enableCamera,
    releaseCamera,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    resetClip,
  };
}
