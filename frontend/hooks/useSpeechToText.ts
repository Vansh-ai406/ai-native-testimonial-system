"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const LANGUAGE_TO_BCP47: Record<string, string> = {
  English: "en-US",
  Spanish: "es-ES",
  French: "fr-FR",
  German: "de-DE",
  Hindi: "hi-IN",
};

/**
 * Live hands-free speech-to-text hook using the browser Web Speech API
 * (Chrome/Edge). Captures both final and interim transcript as the user speaks
 * so Gemini can generate tailored follow-up questions without manual typing.
 */
export function useSpeechToText(language = "English") {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const keepAliveRef = useRef(false);
  const finalBufferRef = useRef("");

  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    setSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  const start = useCallback(() => {
    if (typeof window === "undefined") return false;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setSupported(false);
      return false;
    }

    keepAliveRef.current = true;
    try {
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = LANGUAGE_TO_BCP47[language] ?? "en-US";

      recognition.onresult = (event) => {
        let interim = "";
        let finalized = finalBufferRef.current;
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? "";
          if (result.isFinal) {
            finalized = `${finalized} ${text}`.replace(/\s+/g, " ").trim();
          } else {
            interim += text;
          }
        }
        finalBufferRef.current = finalized;
        setFinalTranscript(finalized);
        setInterimTranscript(interim.trim());
      };

      recognition.onerror = (event) => {
        // Ignore harmless "no-speech" pauses so recognition stays running smoothly.
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          keepAliveRef.current = false;
          setListening(false);
        }
      };

      recognition.onend = () => {
        if (keepAliveRef.current) {
          try {
            recognition.start();
          } catch {
            setListening(false);
          }
        } else {
          setListening(false);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
      return true;
    } catch {
      setListening(false);
      return false;
    }
  }, [language]);

  const stop = useCallback(() => {
    keepAliveRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore double-stop
      }
      recognitionRef.current = null;
    }
    setListening(false);
    setInterimTranscript("");
  }, []);

  const reset = useCallback(() => {
    finalBufferRef.current = "";
    setFinalTranscript("");
    setInterimTranscript("");
  }, []);

  useEffect(() => {
    return () => {
      keepAliveRef.current = false;
      recognitionRef.current?.stop();
    };
  }, []);

  const combinedTranscript = `${finalTranscript} ${interimTranscript}`.replace(/\s+/g, " ").trim();

  return {
    supported,
    listening,
    finalTranscript,
    interimTranscript,
    combinedTranscript,
    start,
    stop,
    reset,
  };
}
