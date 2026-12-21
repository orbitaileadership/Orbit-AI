// Student test round 3 (#146 PR 9b): the composer's line after a voice refusal, read once the voice screen is closed.
// Pure functions only; no microphone, network or paid call.
import { describe, expect, it } from "vitest";
import { voiceComposerText } from "./orbit-chat";

describe("composer wording after closing voice (tester round 3)", () => {
  it.each(["orbit_busy", "voice_quiz_chat", "not_configured", "timeout", "weird_code", "budget", "orbit_turn_budget"])(
    "%s: no voice-screen directions once the circle is gone (any letter case)",
    code => {
      for (const searchOn of [false, true]) {
        const text = voiceComposerText(code, { searchOn });
        expect(text).not.toMatch(/tap the circle/i);
        expect(text).not.toMatch(/close voice/i);
      }
    },
  );
});
