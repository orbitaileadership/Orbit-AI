// #146 PR 9b fix round 1: one dictation recording at a time, for the shared mic button (components/voice-button.tsx,
// used by Orbit and the four chats). The browser pieces (getUserMedia, MediaRecorder, timers) are passed in, so the
// node tests can use fakes. Guarantees:
// - a second start() while one is starting or recording does nothing (the microphone is opened once);
// - a stream that arrives after stop, cancel or dispose is released at once, and no recorder or timer is made;
// - each recording's time limit belongs to that recording and is cleared when it stops.

export type RecorderLike = {
  state: string;
  mimeType: string;
  ondataavailable: ((e: BlobEvent) => void) | null;
  onstop: ((e: Event) => void) | null;
  start(timeslice?: number): void;
  stop(): void;
};

export type DictationDeps = {
  getUserMedia: () => Promise<MediaStream>;
  createRecorder: (stream: MediaStream) => RecorderLike;
  maxMs: number;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
};

/** What a finished recording hands back. `cancelled` recordings are never transcribed. */
export type DictationEnd = { cancelled: true } | { cancelled: false; chunks: Blob[]; seconds: number; mimeType: string };
export type DictationStart = "started" | "busy" | "blocked" | "aborted";

export function createDictation(deps: DictationDeps) {
  const now = deps.now ?? (() => Date.now());
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((t: unknown) => clearTimeout(t as ReturnType<typeof setTimeout>));
  const release = (stream: MediaStream) => stream.getTracks().forEach((t) => t.stop());
  let starting = false;
  let generation = 0; // bumped by stop/dispose, so a start still waiting for the microphone knows it was stopped
  let active: { recorder: RecorderLike; stream: MediaStream; cancelled: boolean } | null = null;

  async function start(onStarted: (started: number) => void, onEnd: (end: DictationEnd) => void): Promise<DictationStart> {
    if (starting || active) return "busy";
    starting = true; // set before the await: a double tap can't open the microphone twice
    const ticket = generation;
    let stream: MediaStream;
    try {
      stream = await deps.getUserMedia();
    } catch {
      starting = false;
      return "blocked";
    }
    starting = false;
    if (ticket !== generation) {
      release(stream); // stopped, cancelled or unmounted while the browser was asking: never record
      return "aborted";
    }
    let recorder: RecorderLike;
    try {
      recorder = deps.createRecorder(stream);
    } catch {
      release(stream);
      return "blocked";
    }
    const chunks: Blob[] = [];
    const started = now();
    const session = { recorder, stream, cancelled: false };
    let timer: unknown = null;
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      if (timer !== null) clearTimer(timer);
      timer = null;
      release(stream);
      if (active === session) active = null;
      onEnd(session.cancelled ? { cancelled: true } : { cancelled: false, chunks, seconds: (now() - started) / 1000, mimeType: recorder.mimeType });
    };
    active = session;
    try {
      recorder.start(1000);
    } catch {
      active = null;
      release(stream);
      return "blocked";
    }
    timer = setTimer(() => { if (recorder.state === "recording") recorder.stop(); }, deps.maxMs);
    onStarted(started);
    return "started";
  }

  /** Stop the recording (transcribe it) or cancel it. Also aborts a start still waiting for the microphone. */
  function stop(cancel = false) {
    generation++;
    const session = active;
    if (!session) return;
    session.cancelled = cancel;
    if (session.recorder.state === "recording") return session.recorder.stop();
    // Not recording and no stop event to wait for: release the microphone here.
    active = null;
    release(session.stream);
  }

  return { start, stop, dispose: () => stop(true), isBusy: () => starting || active !== null };
}
