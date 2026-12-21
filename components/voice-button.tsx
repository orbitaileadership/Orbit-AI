"use client";

import { useEffect, useRef, useState } from "react";
import { VOICE } from "@/config/voice";
import { transcribeAudio } from "@/lib/voice/client";
import { createDictation } from "@/lib/voice/recorder";

// Mic button in the message box: tap to record, tap again to stop. The recording is transcribed and the text is put
// in the message box so the student can check it before sending. Stops by itself after VOICE.maxSeconds.
type State = { kind: "idle" } | { kind: "recording"; started: number } | { kind: "working" };

function pickType(): string {
  const options = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return options.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

/**
 * #146 PR 9b: the button sizes. "large" (Orbit only) makes the mic, cancel and done buttons 44px tap targets; the
 * default is the four chats' 36px mic and 32px cancel, unchanged. Pure.
 */
export function voiceButtonSizes(size: "default" | "large" = "default") {
  // Orbit's size also respects reduced motion for the recording dot and the spinner.
  return size === "large" ? { main: "h-11 w-11", cancel: "h-11 w-11", pulse: "motion-safe:animate-pulse", spin: "motion-safe:animate-spin" }
    : { main: "h-9 w-9", cancel: "h-8 w-8", pulse: "animate-pulse", spin: "animate-spin" };
}

/**
 * #146 PR 9b fix round 2: a button whose screen is hidden (Orbit and the four chats stay mounted while the other is
 * shown) cancels its dictation: the recording stops, the microphone is released, and nothing is transcribed. A start
 * still waiting for the browser's microphone prompt is aborted too. A transcript already being made still arrives.
 */
export function cancelIfInactive(active: boolean, control: { stop(cancel?: boolean): void } | null) {
  if (!active) control?.stop(true);
}

export function VoiceButton({ onText, onError, hint, disabled, className = "", size = "default", label = "Ask by voice", describedBy, onState, active = true }: {
  onText: (text: string) => void;
  onError: (message: string) => void;
  hint?: string; // course name etc., helps with technical words
  disabled?: boolean;
  className?: string;
  // #146 PR 9b, optional and used only by Orbit; without them the button is exactly as before.
  size?: "default" | "large";
  label?: string; // the button's name, e.g. "Dictate a message"
  describedBy?: string; // id of the line that says where the audio goes
  onState?: (state: "idle" | "recording" | "working") => void;
  active?: boolean; // false while the button's screen is hidden: any dictation is cancelled (fix round 2)
}) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [now, setNow] = useState(0);
  const [supported, setSupported] = useState(false);
  const control = useRef<ReturnType<typeof createDictation> | null>(null);
  const stopButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined");
    return () => control.current?.dispose();
  }, []);

  useEffect(() => cancelIfInactive(active, control.current), [active]);

  const onStateRef = useRef(onState);
  useEffect(() => {
    onStateRef.current = onState;
  });
  useEffect(() => {
    onStateRef.current?.(state.kind);
  }, [state.kind]);

  // #146 PR 9b fix round 1: in Orbit's 44px size, focus moves to Stop when recording starts (the mic button is gone).
  useEffect(() => {
    if (state.kind === "recording" && size === "large") stopButton.current?.focus();
  }, [state.kind, size]);

  useEffect(() => {
    if (state.kind !== "recording") return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [state.kind]);

  // #146 PR 9b fix round 1: one recording at a time (lib/voice/recorder.ts). A double tap opens the microphone once; a
  // stream that arrives after Stop, Cancel or unmount is released at once; each time limit belongs to its own recording.
  function dictation() {
    if (!control.current) {
      const type = pickType();
      control.current = createDictation({
        getUserMedia: () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }),
        createRecorder: (stream) => new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: VOICE.bitsPerSecond }),
        maxMs: VOICE.maxSeconds * 1000,
      });
    }
    return control.current;
  }

  async function start() {
    const type = pickType();
    const result = await dictation().start(
      (started) => { setNow(started); setState({ kind: "recording", started }); },
      async (end) => {
        if (end.cancelled) return setState({ kind: "idle" });
        const blob = new Blob(end.chunks, { type: (end.mimeType || type || "audio/webm").split(";")[0] });
        if (end.seconds < 0.6 || blob.size < 1000) {
          setState({ kind: "idle" });
          return onError("That was too short. Tap the mic, speak, then tap it again.");
        }
        setState({ kind: "working" });
        const out = await transcribeAudio(blob, end.seconds, hint);
        setState({ kind: "idle" });
        if ("error" in out) return onError(out.error);
        const { text } = out;
        if (text) onText(text);
        else onError("Didn't catch anything. Try speaking a little closer to the mic.");
      },
    );
    if (result === "blocked") onError("Microphone access was blocked. Allow it in your browser's site settings to talk to the AI.");
  }

  function stop(cancel = false) {
    control.current?.stop(cancel);
  }

  if (!supported) return null;
  const sizes = voiceButtonSizes(size);
  const base = `grid ${sizes.main} shrink-0 place-items-center rounded-full transition disabled:opacity-40 ${className}`;

  if (state.kind === "recording") {
    const secs = Math.max(0, Math.floor((now - state.started) / 1000));
    return (
      <div className="flex shrink-0 items-center gap-1">
        <button type="button" onClick={() => stop(true)} aria-label="Cancel recording" title="Cancel"
          className={`grid ${sizes.cancel} place-items-center rounded-full text-ink-muted hover:bg-surface-300 hover:text-ink`}>
          <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
        <span className="flex items-center gap-1.5 text-xs tabular-nums text-ink-muted" aria-live="polite">
          <span aria-hidden className={`h-2 w-2 ${sizes.pulse} rounded-full bg-danger`} />
          {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
        </span>
        <button ref={stopButton} type="button" onClick={() => stop()} aria-label="Stop recording and transcribe" title="Done"
          className={`${base} bg-danger text-surface-000 hover:opacity-90`}>
          <span className="h-3 w-3 rounded-[2px] bg-current" />
        </button>
      </div>
    );
  }
  return (
    <button type="button" onClick={start} disabled={disabled || state.kind === "working"}
      aria-label={state.kind === "working" ? "Transcribing…" : label} title={state.kind === "working" ? "Transcribing…" : label} aria-describedby={describedBy}
      className={`${base} text-ink-muted hover:bg-surface-300 hover:text-ink`}>
      {state.kind === "working" ? (
        <span aria-hidden className={`h-4 w-4 ${sizes.spin} rounded-full border-2 border-current border-t-transparent`} />
      ) : (
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden>
          <rect x="7.25" y="2.75" width="5.5" height="9.5" rx="2.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )}
    </button>
  );
}
