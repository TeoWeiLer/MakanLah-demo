"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, Sparkles, Square } from "lucide-react";

const MAX_RECORD_SECONDS = 15;
const MAX_AUDIO_BLOB_BYTES = 1_250_000; // 1.25 MB safety cap before base64 encoding

const DEFAULT_DEMO_VOICE_TRANSCRIPT =
  "Eh guys, voice note here — must be MUIS certified halal ah! Craving something spicy near Bugis under $25, with veg options if possible.";

export interface VoiceNoteTranscriptMeta {
  viaVoice: true;
  summary?: string;
  detectedHalal?: boolean;
  detectedVeg?: boolean;
  detectedBudgetSgd?: number | null;
  detectedLocation?: string | null;
}

export interface VoiceNoteButtonProps {
  onTranscript: (
    text: string,
    meta?: VoiceNoteTranscriptMeta
  ) => void | Promise<void>;
  disabled?: boolean;
  senderName?: string;
  /** Optional 1-tap demo voice note trigger pill beside the mic button */
  showDemoTrigger?: boolean;
  /** Custom Singlish demo transcript used when demo trigger is tapped */
  demoTranscript?: string;
  /** Optional status callback for parent composer bars */
  onStatusChange?: (status: {
    isRecording: boolean;
    isTranscribing: boolean;
    seconds: number;
    hint: string | null;
  }) => void;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

interface VoiceNoteApiResponse {
  transcript?: string;
  summary?: string;
  detectedHalal?: boolean;
  detectedVeg?: boolean;
  detectedBudgetSgd?: number | null;
  detectedLocation?: string | null;
  error?: string;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read audio blob"));
    reader.readAsDataURL(blob);
  });
}

export function VoiceNoteButton({
  onTranscript,
  disabled = false,
  senderName = "Guest",
  showDemoTrigger = false,
  demoTranscript = DEFAULT_DEMO_VOICE_TRANSCRIPT,
  onStatusChange,
}: VoiceNoteButtonProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeechFallback, setIsSpeechFallback] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [hint, setHint] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secondsRef = useRef<number>(0);
  const hintTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showTransientHint = useCallback((message: string | null, ttlMs = 4200) => {
    if (hintTimeoutRef.current) {
      clearTimeout(hintTimeoutRef.current);
      hintTimeoutRef.current = null;
    }
    setHint(message);
    if (message && ttlMs > 0) {
      hintTimeoutRef.current = setTimeout(() => {
        setHint(null);
      }, ttlMs);
    }
  }, []);

  useEffect(() => {
    onStatusChange?.({
      isRecording,
      isTranscribing,
      seconds: recordSeconds,
      hint,
    });
  }, [isRecording, isTranscribing, recordSeconds, hint, onStatusChange]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (hintTimeoutRef.current) clearTimeout(hintTimeoutRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // ignore abort errors on unmount
      }
    };
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const submitToVoiceApi = useCallback(
    async (payload: {
      audioBase64?: string;
      mimeType?: string;
      demoTranscript?: string;
    }) => {
      setIsTranscribing(true);
      showTransientHint("Transcribing Singlish voice note…", 0);

      try {
        const res = await fetch("/api/voice-note", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            senderName,
          }),
        });

        const data = (await res.json()) as VoiceNoteApiResponse;

        if (!res.ok || !data.transcript?.trim()) {
          if (payload.demoTranscript?.trim()) {
            showTransientHint(null);
            await onTranscript(payload.demoTranscript.trim(), {
              viaVoice: true,
            });
            return;
          }
          showTransientHint(
            data.error || "Could not transcribe voice note — please try again."
          );
          return;
        }

        showTransientHint(null);
        await onTranscript(data.transcript.trim(), {
          viaVoice: true,
          summary: data.summary,
          detectedHalal: data.detectedHalal,
          detectedVeg: data.detectedVeg,
          detectedBudgetSgd: data.detectedBudgetSgd,
          detectedLocation: data.detectedLocation,
        });
      } catch {
        if (payload.demoTranscript?.trim()) {
          showTransientHint(null);
          await onTranscript(payload.demoTranscript.trim(), {
            viaVoice: true,
          });
        } else {
          showTransientHint("Voice upload failed — check connection and retry.");
        }
      } finally {
        setIsTranscribing(false);
      }
    },
    [onTranscript, senderName, showTransientHint]
  );

  const stopRecording = useCallback(() => {
    clearTimer();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }

    setIsRecording(false);
    setIsSpeechFallback(false);
    secondsRef.current = 0;
    setRecordSeconds(0);
  }, [clearTimer]);

  const startCountdownTimer = useCallback(() => {
    clearTimer();
    secondsRef.current = 0;
    setRecordSeconds(0);
    timerRef.current = setInterval(() => {
      secondsRef.current += 1;
      if (secondsRef.current >= MAX_RECORD_SECONDS) {
        stopRecording();
        return;
      }
      setRecordSeconds(secondsRef.current);
    }, 1000);
  }, [clearTimer, stopRecording]);

  const startSpeechRecognitionFallback = useCallback((): boolean => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return false;

    try {
      const recognition = new Ctor();
      recognition.lang = "en-SG";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      setIsRecording(true);
      setIsSpeechFallback(true);
      showTransientHint("Listening (en-SG speech)…", 0);
      startCountdownTimer();

      recognition.onresult = async (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript?.trim();
        clearTimer();
        recognitionRef.current = null;
        setIsRecording(false);
        setIsSpeechFallback(false);
        setRecordSeconds(0);

        if (spoken) {
          await submitToVoiceApi({ demoTranscript: spoken });
        } else {
          showTransientHint("Didn't catch that — try speaking a bit louder.");
        }
      };

      recognition.onerror = () => {
        clearTimer();
        recognitionRef.current = null;
        setIsRecording(false);
        setIsSpeechFallback(false);
        setRecordSeconds(0);
        showTransientHint(
          "Mic unavailable — allow microphone access or type your cravings."
        );
      };

      recognition.onend = () => {
        clearTimer();
        recognitionRef.current = null;
        setIsRecording(false);
        setIsSpeechFallback(false);
        setRecordSeconds(0);
      };

      recognition.start();
      return true;
    } catch {
      return false;
    }
  }, [clearTimer, showTransientHint, startCountdownTimer, submitToVoiceApi]);

  const startRecording = useCallback(async () => {
    if (disabled || isRecording || isTranscribing) return;
    showTransientHint(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      if (!startSpeechRecognitionFallback()) {
        showTransientHint(
          "Voice recording isn't supported in this browser."
        );
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported(
        "audio/webm;codecs=opus"
      )
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";

      const recorder = preferredMime
        ? new MediaRecorder(stream, {
            mimeType: preferredMime,
            audioBitsPerSecond: 32000,
          })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;

        const rawMime = recorder.mimeType || "audio/webm";
        const baseMime =
          rawMime.split(";")[0]?.trim().toLowerCase() || "audio/webm";
        const cleanMime =
          baseMime === "audio/webm" ||
          baseMime === "audio/mp4" ||
          baseMime === "audio/mpeg" ||
          baseMime === "audio/ogg" ||
          baseMime === "audio/wav"
            ? baseMime
            : "audio/webm";
        const blob = new Blob(chunksRef.current, { type: cleanMime });
        chunksRef.current = [];

        if (blob.size < 200) {
          showTransientHint(
            "Voice note too short — speak for at least 1 second."
          );
          return;
        }

        if (blob.size > MAX_AUDIO_BLOB_BYTES) {
          showTransientHint(
            "Voice note over 1.25 MB — keep clips under 15 seconds."
          );
          return;
        }

        try {
          const audioBase64 = await blobToBase64(blob);
          await submitToVoiceApi({ audioBase64, mimeType: cleanMime });
        } catch {
          showTransientHint("Could not encode voice note — please retry.");
        }
      };

      recorder.start();
      setIsRecording(true);
      setIsSpeechFallback(false);
      startCountdownTimer();
    } catch {
      if (!startSpeechRecognitionFallback()) {
        showTransientHint(
          "Mic access denied — allow microphone permission to record."
        );
      }
    }
  }, [
    disabled,
    isRecording,
    isTranscribing,
    showTransientHint,
    startCountdownTimer,
    startSpeechRecognitionFallback,
    submitToVoiceApi,
  ]);

  const handleDemoTrigger = useCallback(async () => {
    if (disabled || isRecording || isTranscribing) return;
    await submitToVoiceApi({ demoTranscript });
  }, [disabled, isRecording, isTranscribing, submitToVoiceApi, demoTranscript]);

  const formattedTimer = `0:${String(recordSeconds).padStart(2, "0")}`;

  return (
    <div className="relative flex shrink-0 items-center gap-1.5">
      {/* Floating compact status pill above the composer button */}
      {(isRecording || hint) && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none absolute bottom-full right-0 z-30 mb-2 flex max-w-[260px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-[0_6px_18px_rgba(31,26,23,0.12)] ${
            isRecording
              ? "border-[#FAD7C8] bg-[#FFF2EC] text-[#C63D19]"
              : "border-[#E8DFD1] bg-white text-[#6E6259]"
          }`}
        >
          {isRecording ? (
            <>
              <span className="h-2 w-2 shrink-0 animate-ping rounded-full bg-[#E04F26]" />
              <span className="truncate tabular-nums">
                {isSpeechFallback ? "Listening (en-SG)" : "Recording"} ·{" "}
                {formattedTimer} / 0:{MAX_RECORD_SECONDS}
              </span>
            </>
          ) : (
            <span className="truncate">{hint}</span>
          )}
        </div>
      )}

      {/* Optional 1-tap Demo Voice Note trigger */}
      {showDemoTrigger && !isRecording && (
        <button
          type="button"
          onClick={handleDemoTrigger}
          disabled={disabled || isTranscribing}
          title="Try a 1-tap Singlish voice note demo"
          aria-label="Try Singlish voice note demo"
          className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full border border-[#FAD7C8] bg-[#FFF2EC] px-2.5 text-[11px] font-bold text-[#E04F26] transition hover:bg-[#FFE4D6] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Demo Voice</span>
        </button>
      )}

      {/* Primary Mic / Stop-Recording Button */}
      <button
        type="button"
        onClick={isRecording ? stopRecording : startRecording}
        disabled={disabled || isTranscribing}
        title={
          isRecording
            ? "Stop recording & transcribe"
            : isTranscribing
              ? "Transcribing voice note..."
              : "Record Singlish voice note (Gemini Audio)"
        }
        aria-label={
          isRecording
            ? "Stop recording and send voice note"
            : isTranscribing
              ? "Transcribing voice note"
              : "Record Singlish voice note"
        }
        className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${
          isRecording
            ? "bg-[#E04F26] px-3 text-white shadow-[0_4px_14px_rgba(224,79,38,0.35)] hover:bg-[#C63D19]"
            : isTranscribing
              ? "w-10 border border-[#FAD7C8] bg-[#FFF2EC] text-[#E04F26]"
              : "w-10 border border-[#EDE4D8] bg-[#FAF6F0] text-[#6E6259] hover:border-[#FAD7C8] hover:bg-[#FFF2EC] hover:text-[#E04F26]"
        }`}
      >
        {isTranscribing ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : isRecording ? (
          <>
            <Square className="h-3 w-3 fill-current" />
            <span className="tabular-nums">{formattedTimer}</span>
          </>
        ) : (
          <Mic className="h-4 w-4" strokeWidth={2} />
        )}
      </button>
    </div>
  );
}

export default VoiceNoteButton;
