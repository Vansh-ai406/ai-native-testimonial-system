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

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
}

const MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4",
];

// Virtual camera placeholder apps (e.g., DroidCam shows a black screen when disconnected).
const VIRTUAL_CAM_PATTERNS = [
  "droidcam",
  "obs virtual",
  "manycam",
  "snap camera",
  "splitcam",
  "camo",
  "iriun",
  "epoccam",
];

function isVirtualCamera(label: string): boolean {
  const lower = label.toLowerCase();
  return VIRTUAL_CAM_PATTERNS.some((pattern) => lower.includes(pattern));
}

function pickSupportedMimeType(): string {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return "";
  }
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

function pickAudioMimeType(): string {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return "";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

/**
 * Studio-grade webcam & mixed-audio recorder hook:
 * - Enumerates cameras & mics and automatically prefers real physical webcams
 *   over virtual placeholders like DroidCam.
 * - Mixes BOTH the user's microphone AND the AI interviewer's TTS audio into
 *   one unified recorded video track via Web Audio MediaStreamDestinationNode.
 * - Exposes live `micLevel` and `aiAudioLevel` (0..1) for natural UI feedback.
 * - Provides per-answer audio capture (`startAnswerCapture`/`stopAnswerCapture`)
 *   for reliable Groq Whisper STT fallback.
 */
export function useMediaRecorder() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rawStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const answerRecorderRef = useRef<MediaRecorder | null>(null);
  const answerChunksRef = useRef<Blob[]>([]);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const mixedDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const aiAnalyserRef = useRef<AnalyserNode | null>(null);
  const aiAudioElRef = useRef<HTMLAudioElement | null>(null);
  const aiSourceConnectedRef = useRef(false);
  const aiBlobUrlRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);

  const [state, setState] = useState<RecordingState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [aiAudioLevel, setAiAudioLevel] = useState(0);
  const [mimeType, setMimeType] = useState("");
  const [recordedClip, setRecordedClip] = useState<RecordedClip | null>(null);

  const [videoDevices, setVideoDevices] = useState<MediaDeviceOption[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceOption[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>("");
  const [selectedAudioId, setSelectedAudioId] = useState<string>("");
  const [virtualCamWarning, setVirtualCamWarning] = useState<string | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopMeters = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setAudioLevel(0);
    setAiAudioLevel(0);
  }, []);

  const ensureAudioGraph = useCallback(() => {
    if (audioCtxRef.current && mixedDestRef.current) {
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
      return {
        audioCtx: audioCtxRef.current,
        mixedDest: mixedDestRef.current,
      };
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const audioCtx = new AudioCtx();
    const mixedDest = audioCtx.createMediaStreamDestination();
    const micAnalyser = audioCtx.createAnalyser();
    micAnalyser.fftSize = 256;
    const aiAnalyser = audioCtx.createAnalyser();
    aiAnalyser.fftSize = 256;

    audioCtxRef.current = audioCtx;
    mixedDestRef.current = mixedDest;
    micAnalyserRef.current = micAnalyser;
    aiAnalyserRef.current = aiAnalyser;

    // Start unified animation loop reading both mic & AI audio levels.
    const micData = new Uint8Array(micAnalyser.frequencyBinCount);
    const aiData = new Uint8Array(aiAnalyser.frequencyBinCount);
    const tick = () => {
      micAnalyser.getByteFrequencyData(micData);
      aiAnalyser.getByteFrequencyData(aiData);
      let micSum = 0;
      let aiSum = 0;
      for (let i = 0; i < micData.length; i += 1) {
        micSum += micData[i];
        aiSum += aiData[i];
      }
      setAudioLevel(Math.min(1, micSum / micData.length / 85));
      setAiAudioLevel(Math.min(1, aiSum / aiData.length / 75));
      rafRef.current = window.requestAnimationFrame(tick);
    };
    stopMeters();
    rafRef.current = window.requestAnimationFrame(tick);

    return { audioCtx, mixedDest };
  }, [stopMeters]);

  const attachMicToMixer = useCallback(
    (stream: MediaStream) => {
      try {
        const { audioCtx, mixedDest } = ensureAudioGraph();
        if (micSourceRef.current) {
          micSourceRef.current.disconnect();
          micSourceRef.current = null;
        }
        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length === 0) return;

        const micOnlyStream = new MediaStream(audioTracks);
        const micSource = audioCtx.createMediaStreamSource(micOnlyStream);
        micSource.connect(mixedDest);
        if (micAnalyserRef.current) {
          micSource.connect(micAnalyserRef.current);
        }
        micSourceRef.current = micSource;
      } catch {
        // Never block camera preview if AudioContext fails.
      }
    },
    [ensureAudioGraph]
  );

  /**
   * Plays an AI TTS MP3 Blob through the user's speakers AND routes it straight
   * into the MediaRecorder's mixed audio track so the finished video contains
   * BOTH the AI asking every question AND the user's answer!
   */
  const playAiAudioBlob = useCallback(
    async (blob: Blob, onEnded?: () => void): Promise<void> => {
      if (aiBlobUrlRef.current) {
        URL.revokeObjectURL(aiBlobUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      aiBlobUrlRef.current = url;

      let el = aiAudioElRef.current;
      if (!el) {
        el = new Audio();
        el.preload = "auto";
        aiAudioElRef.current = el;
      }
      el.pause();
      el.src = url;
      el.onended = () => {
        onEnded?.();
      };

      try {
        const { audioCtx, mixedDest } = ensureAudioGraph();
        if (!aiSourceConnectedRef.current) {
          const elSource = audioCtx.createMediaElementSource(el);
          // Hear in speakers/headphones AND record into video track!
          elSource.connect(audioCtx.destination);
          elSource.connect(mixedDest);
          if (aiAnalyserRef.current) {
            elSource.connect(aiAnalyserRef.current);
          }
          aiSourceConnectedRef.current = true;
        }
        if (audioCtx.state === "suspended") {
          await audioCtx.resume();
        }
      } catch {
        // Fallback: still play audio normally if routing fails.
      }

      await el.play();
    },
    [ensureAudioGraph]
  );

  const stopAiAudio = useCallback(() => {
    if (aiAudioElRef.current) {
      aiAudioElRef.current.pause();
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    const all = await navigator.mediaDevices.enumerateDevices();
    const cams = all
      .filter((d) => d.kind === "videoinput")
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Camera ${idx + 1}`,
      }));
    const mics = all
      .filter((d) => d.kind === "audioinput")
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${idx + 1}`,
      }));
    setVideoDevices(cams);
    setAudioDevices(mics);
    return { cams, mics };
  }, []);

  const openStream = useCallback(
    async (videoDeviceId?: string, audioDeviceId?: string) => {
      if (rawStreamRef.current) {
        rawStreamRef.current.getTracks().forEach((t) => t.stop());
        rawStreamRef.current = null;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoDeviceId
          ? { deviceId: { exact: videoDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: audioDeviceId
          ? { deviceId: { exact: audioDeviceId }, echoCancellation: true, noiseSuppression: true }
          : { echoCancellation: true, noiseSuppression: true },
      });

      rawStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }

      attachMicToMixer(stream);

      const videoTrack = stream.getVideoTracks()[0];
      const audioTrack = stream.getAudioTracks()[0];
      const activeCamLabel = videoTrack?.label || "";
      setVirtualCamWarning(
        isVirtualCamera(activeCamLabel)
          ? `Currently using virtual camera "${activeCamLabel}". Switch to your real webcam in the camera dropdown if you see a black/placeholder screen.`
          : null
      );
      if (videoTrack) {
        setSelectedVideoId(videoTrack.getSettings().deviceId ?? videoDeviceId ?? "");
      }
      if (audioTrack) {
        setSelectedAudioId(audioTrack.getSettings().deviceId ?? audioDeviceId ?? "");
      }

      return stream;
    },
    [attachMicToMixer]
  );

  const enableCamera = useCallback(async () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError(
        "Camera recording requires a secure context (HTTPS or localhost) and MediaDevices support."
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
      // First request permission so device labels become readable.
      const initialStream = await openStream();
      const listed = await refreshDevices();
      const activeLabel = initialStream.getVideoTracks()[0]?.label || "";

      // If the browser defaulted to DroidCam / OBS Virtual, auto-switch to a real camera!
      if (isVirtualCamera(activeLabel) && listed && listed.cams.length > 1) {
        const realCam = listed.cams.find((cam) => !isVirtualCamera(cam.label));
        if (realCam) {
          const currentMicId = initialStream.getAudioTracks()[0]?.getSettings().deviceId;
          await openStream(realCam.deviceId, currentMicId);
        }
      }

      setMimeType(pickSupportedMimeType());
      setState("ready");
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError("Camera or microphone permission was denied. Allow access and retry.");
      } else if (name === "NotFoundError") {
        setError("No camera or microphone was detected on this device.");
      } else {
        setError("Unable to access camera and microphone. Check that no other app is locking them.");
      }
      setState("error");
      return false;
    }
  }, [openStream, refreshDevices]);

  const switchCamera = useCallback(
    async (deviceId: string) => {
      if (state === "recording" || state === "paused") return;
      try {
        await openStream(deviceId, selectedAudioId || undefined);
      } catch {
        setError("Could not switch to the selected camera.");
      }
    },
    [openStream, selectedAudioId, state]
  );

  const switchMicrophone = useCallback(
    async (deviceId: string) => {
      if (state === "recording" || state === "paused") return;
      try {
        await openStream(selectedVideoId || undefined, deviceId);
      } catch {
        setError("Could not switch to the selected microphone.");
      }
    },
    [openStream, selectedVideoId, state]
  );

  const startRecording = useCallback(() => {
    const rawStream = rawStreamRef.current;
    if (!rawStream) {
      setError("Enable your camera and microphone before starting.");
      return;
    }

    chunksRef.current = [];
    setElapsedSec(0);
    elapsedRef.current = 0;
    setError(null);

    // Combine real camera video track + MIXED audio track (Mic + AI Interviewer TTS!).
    const videoTracks = rawStream.getVideoTracks();
    const mixedAudioTracks = mixedDestRef.current?.stream.getAudioTracks() ?? [];
    const fallbackAudioTracks = rawStream.getAudioTracks();
    const recordingStream = new MediaStream([
      ...videoTracks,
      ...(mixedAudioTracks.length > 0 ? mixedAudioTracks : fallbackAudioTracks),
    ]);

    const chosenMime = pickSupportedMimeType();
    try {
      const recorder = chosenMime
        ? new MediaRecorder(recordingStream, { mimeType: chosenMime })
        : new MediaRecorder(recordingStream);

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
      setError("Failed to start recording with available codecs.");
      setState("error");
    }
  }, []);

  /**
   * Captures ONLY the user's microphone for one answer turn so Groq Whisper
   * can transcribe it cleanly if browser SpeechRecognition misses words.
   */
  const startAnswerCapture = useCallback(() => {
    const rawStream = rawStreamRef.current;
    if (!rawStream) return;
    const audioTracks = rawStream.getAudioTracks();
    if (audioTracks.length === 0) return;

    answerChunksRef.current = [];
    const mime = pickAudioMimeType();
    try {
      const rec = mime
        ? new MediaRecorder(new MediaStream(audioTracks), { mimeType: mime })
        : new MediaRecorder(new MediaStream(audioTracks));
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) answerChunksRef.current.push(e.data);
      };
      rec.start(500);
      answerRecorderRef.current = rec;
    } catch {
      answerRecorderRef.current = null;
    }
  }, []);

  const stopAnswerCapture = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const rec = answerRecorderRef.current;
      if (!rec || rec.state === "inactive") {
        resolve(null);
        return;
      }
      rec.onstop = () => {
        const mime = rec.mimeType || "audio/webm";
        const blob = new Blob(answerChunksRef.current, { type: mime });
        answerChunksRef.current = [];
        answerRecorderRef.current = null;
        resolve(blob.size > 0 ? blob : null);
      };
      rec.stop();
    });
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
    stopAiAudio();
    if (answerRecorderRef.current && answerRecorderRef.current.state !== "inactive") {
      answerRecorderRef.current.stop();
    }
    const recorder = recorderRef.current;
    if (recorder && (recorder.state === "recording" || recorder.state === "paused")) {
      recorder.stop();
    }
  }, [stopAiAudio, stopTimer]);

  const releaseCamera = useCallback(() => {
    stopTimer();
    stopMeters();
    stopAiAudio();
    if (rawStreamRef.current) {
      rawStreamRef.current.getTracks().forEach((track) => track.stop());
      rawStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
      mixedDestRef.current = null;
      aiSourceConnectedRef.current = false;
    }
    if (aiBlobUrlRef.current) {
      URL.revokeObjectURL(aiBlobUrlRef.current);
      aiBlobUrlRef.current = null;
    }
  }, [stopAiAudio, stopMeters, stopTimer]);

  const resetClip = useCallback(() => {
    if (recordedClip?.url) URL.revokeObjectURL(recordedClip.url);
    setRecordedClip(null);
    setElapsedSec(0);
    elapsedRef.current = 0;
    setState(rawStreamRef.current ? "ready" : "idle");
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
    aiAudioLevel,
    mimeType,
    recordedClip,
    videoDevices,
    audioDevices,
    selectedVideoId,
    selectedAudioId,
    virtualCamWarning,
    enableCamera,
    switchCamera,
    switchMicrophone,
    playAiAudioBlob,
    stopAiAudio,
    startAnswerCapture,
    stopAnswerCapture,
    releaseCamera,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    resetClip,
  };
}
