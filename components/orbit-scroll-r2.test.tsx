// #146 PR 8b fix round 2 (tester R2-1): on a phone the write card's Send and Don't send were cut off when the message
// box grew just after the card appeared. Pure helper and source checks (vitest has no DOM). Synthetic numbers only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { endAfterShrink } from "./orbit-chat";

const orbit = readFileSync(new URL("./orbit-chat.tsx", import.meta.url), "utf8");

describe("R2-1: the transcript keeps its end in view when its box gets shorter", () => {
  it("at the end before the message box grew (the tester's 375x812 numbers): scrolls to the new end", () => {
    // Box 509px tall, scrolled to its end (138 of 138); the message box grows by 78px.
    expect(endAfterShrink({ scrollTop: 138, scrollHeight: 647, clientHeight: 431 }, 509)).toBe(216);
    expect(endAfterShrink({ scrollTop: 132, scrollHeight: 647, clientHeight: 431 }, 509)).toBe(216); // within 8px
  });
  it("a student who scrolled up isn't moved", () => {
    expect(endAfterShrink({ scrollTop: 20, scrollHeight: 938, clientHeight: 135 }, 255)).toBeNull();
    expect(endAfterShrink({ scrollTop: 100, scrollHeight: 647, clientHeight: 431 }, 509)).toBeNull();
  });
  it("Orbit's own smooth scroll to the end still running counts as at the end", () => {
    expect(endAfterShrink({ scrollTop: 13, scrollHeight: 647, clientHeight: 286 }, 364, true)).toBe(361);
  });
  it("a box that got taller, or kept its height, is left alone", () => {
    expect(endAfterShrink({ scrollTop: 138, scrollHeight: 647, clientHeight: 509 }, 431)).toBeNull();
    expect(endAfterShrink({ scrollTop: 138, scrollHeight: 647, clientHeight: 509 }, 509, true)).toBeNull();
  });
  it("Orbit's transcript box is watched, and the end scroll marks when it started (Orbit only, not the four chats)", () => {
    expect(orbit).toContain('<div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">');
    expect(orbit).toContain("endAfterShrink(area,before,Date.now()-endScroll.current<1000)");
    expect(orbit).toContain('bottom.current?.scrollIntoView({behavior:"smooth"});\n    endScroll.current=Date.now();');
    expect(readFileSync(new URL("./folder-activity.tsx", import.meta.url), "utf8")).not.toContain("endAfterShrink");
  });
});
