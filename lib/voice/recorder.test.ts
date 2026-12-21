// #146 PR 9b fix round 1: the shared dictation recorder with a fake microphone and MediaRecorder. No browser, no
// network, no paid call. "Transcribed" here means the recorder handed back a recording that wasn't cancelled.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDictation, type DictationEnd, type RecorderLike } from "./recorder";
import { cancelIfInactive } from "@/components/voice-button";

const MAX_MS = 5 * 60 * 1000;

function fakeTrack() {
  return { readyState: "live" as "live" | "ended", stop() { this.readyState = "ended"; } };
}

function setup() {
  const tracks: ReturnType<typeof fakeTrack>[] = [];
  const recorders: RecorderLike[] = [];
  const pending: ((s: MediaStream) => void)[] = [];
  const getUserMedia = vi.fn(() => new Promise<MediaStream>((resolve) => {
    pending.push((s) => resolve(s));
  }));
  const grant = () => {
    const track = fakeTrack();
    tracks.push(track);
    pending.shift()?.({ getTracks: () => [track] } as unknown as MediaStream);
  };
  const createRecorder = vi.fn((): RecorderLike => {
    const r: RecorderLike = {
      state: "inactive", mimeType: "audio/webm", ondataavailable: null, onstop: null,
      start() { r.state = "recording"; r.ondataavailable?.({ data: new Blob(["x".repeat(2000)]) } as BlobEvent); },
      stop() { r.state = "inactive"; r.onstop?.(new Event("stop")); },
    };
    recorders.push(r);
    return r;
  });
  const control = createDictation({ getUserMedia, createRecorder, maxMs: MAX_MS });
  const ends: DictationEnd[] = [];
  const started = vi.fn();
  const start = () => control.start(started, (e) => ends.push(e));
  const transcribed = () => ends.filter((e) => !e.cancelled).length;
  const live = () => tracks.filter((t) => t.readyState === "live").length;
  return { control, getUserMedia, createRecorder, grant, start, ends, started, recorders, transcribed, live };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("dictation recorder: one recording at a time", () => {
  it("a double tap opens the microphone once; after Stop no track is live and nothing more is transcribed", async () => {
    const t = setup();
    const first = t.start();
    const second = t.start(); // the second tap, while the browser is still asking for the microphone
    expect(await second).toBe("busy");
    t.grant();
    expect(await first).toBe("started");
    expect(t.getUserMedia).toHaveBeenCalledTimes(1);
    expect(t.createRecorder).toHaveBeenCalledTimes(1);
    expect(await t.start()).toBe("busy"); // a tap while recording does nothing either
    t.control.stop();
    expect(t.live()).toBe(0);
    expect(t.transcribed()).toBe(1);
    await vi.advanceTimersByTimeAsync(MAX_MS + 1000); // the old 5-minute limit has nothing left to stop
    expect(t.transcribed()).toBe(1);
    expect(t.ends).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("Cancel stops the microphone and nothing is transcribed", async () => {
    const t = setup();
    const p = t.start();
    t.grant();
    await p;
    t.control.stop(true);
    expect(t.live()).toBe(0);
    expect(t.ends).toEqual([{ cancelled: true }]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ["Stop", (c: ReturnType<typeof setup>["control"]) => c.stop()],
    ["Cancel", (c: ReturnType<typeof setup>["control"]) => c.stop(true)],
    ["unmount", (c: ReturnType<typeof setup>["control"]) => c.dispose()],
  ])("a microphone that arrives after %s is released at once: no recorder, no timer, nothing transcribed", async (_name, act) => {
    const t = setup();
    const p = t.start();
    act(t.control);
    t.grant();
    expect(await p).toBe("aborted");
    expect(t.live()).toBe(0);
    expect(t.createRecorder).not.toHaveBeenCalled();
    expect(t.started).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(MAX_MS + 1000);
    expect(t.ends).toHaveLength(0);
    expect(t.control.isBusy()).toBe(false);
  });

  it("the 5-minute limit stops its own recording once, and a new recording gets its own limit", async () => {
    const t = setup();
    let p = t.start();
    t.grant();
    await p;
    await vi.advanceTimersByTimeAsync(MAX_MS);
    expect(t.transcribed()).toBe(1);
    expect(t.live()).toBe(0);

    // A second recording, stopped early, then a third: the second's limit can't stop the third.
    p = t.start();
    t.grant();
    await p;
    await vi.advanceTimersByTimeAsync(60_000);
    t.control.stop();
    p = t.start();
    t.grant();
    await p;
    await vi.advanceTimersByTimeAsync(MAX_MS - 60_000 + 1000); // past where the second's limit would have fired
    expect(t.recorders[2].state).toBe("recording");
    expect(t.transcribed()).toBe(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(t.recorders[2].state).toBe("inactive");
    expect(t.transcribed()).toBe(3);
    expect(t.getUserMedia).toHaveBeenCalledTimes(3);
  });

  it("a refused microphone frees the button for another try", async () => {
    const getUserMedia = vi.fn().mockRejectedValueOnce(new Error("denied"));
    const control = createDictation({ getUserMedia, createRecorder: vi.fn(), maxMs: MAX_MS });
    expect(await control.start(vi.fn(), vi.fn())).toBe("blocked");
    expect(control.isBusy()).toBe(false);
  });
});

// Fix round 2 (tester round 2, major): Orbit and the four chats stay mounted while hidden. Switching away while
// dictating must not leave the microphone recording until the 5-minute limit and then transcribe (a paid call).
describe("dictation recorder: a hidden screen cancels its dictation (VoiceButton active={false})", () => {
  it("recording, then hidden: the microphone is released and nothing is transcribed, even after the 5-minute limit", async () => {
    const t = setup();
    const first = t.start();
    t.grant();
    expect(await first).toBe("started");
    expect(t.live()).toBe(1);
    cancelIfInactive(false, t.control);
    expect(t.live()).toBe(0);
    expect(t.ends).toEqual([{ cancelled: true }]);
    await vi.advanceTimersByTimeAsync(MAX_MS + 1000);
    expect(t.transcribed()).toBe(0);
    expect(t.control.isBusy()).toBe(false);
  });

  it("hidden while the browser is still asking for the microphone: the stream is released when it arrives, no recorder", async () => {
    const t = setup();
    const first = t.start();
    cancelIfInactive(false, t.control);
    t.grant();
    expect(await first).toBe("aborted");
    expect(t.live()).toBe(0);
    expect(t.createRecorder).not.toHaveBeenCalled();
    expect(t.transcribed()).toBe(0);
  });

  it("visible (active) leaves a recording alone; no control yet is fine", async () => {
    const t = setup();
    const first = t.start();
    t.grant();
    await first;
    cancelIfInactive(true, t.control);
    expect(t.live()).toBe(1);
    expect(() => cancelIfInactive(false, null)).not.toThrow();
    t.control.stop();
    expect(t.transcribed()).toBe(1);
  });
});
