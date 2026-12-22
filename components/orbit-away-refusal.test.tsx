// #146 PR 8c, tester round 3 (R3-1): a retry, Edit or message refused after the student opened another chat is kept for
// the chat it was sent in and shown there when it is open again, with the edit's words back in the edit box. The
// repository has no DOM test environment, so this checks the pure helpers, the static render and the wiring in
// components/orbit-chat.tsx. Synthetic data only.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EditQuestion } from "./orbit-study-mode";
import { awayRefusal, RETRY_TEXT, takeAwayRefusal, type AwayRefusal } from "@/lib/orbit/retry";

const noop = () => {};
const source = () => readFileSync("components/orbit-chat.tsx", "utf8");

describe("a refusal for a chat that is no longer open (R3-1)", () => {
  it("is kept with a line saying it came while the student was away, and the edit's words", () => {
    const kept = awayRefusal({ text: "Your remaining allowance could not cover the next step.", usage: true, edit: "Synthetic edited question" });
    expect(kept).toEqual({ text: `${RETRY_TEXT.away} Your remaining allowance could not cover the next step.`, usage: true, edit: "Synthetic edited question" });
    expect(awayRefusal({ text: "Synthetic refusal.", usage: false, draft: "Synthetic follow-up" })).toEqual({ text: `${RETRY_TEXT.away} Synthetic refusal.`, usage: false, draft: "Synthetic follow-up" });
    expect(awayRefusal({ text: "Synthetic refusal.", usage: false })).not.toHaveProperty("edit");
  });
  it("is shown once, only for the chat it was sent in", () => {
    const store = new Map<string, AwayRefusal>([["chat-a", awayRefusal({ text: "Synthetic refusal.", usage: false })]]);
    expect(takeAwayRefusal(store, "chat-b")).toBeNull();
    expect(takeAwayRefusal(store, "chat-a")?.text).toContain("Synthetic refusal.");
    expect(takeAwayRefusal(store, "chat-a")).toBeNull();
  });
  it("reopens the edit box with the typed words", () => {
    const html = renderToStaticMarkup(createElement(EditQuestion, { text: "Synthetic old question", maxChars: 15_000, disabled: false, onSave: noop, restore: { text: "Synthetic edited question", key: 1 } }));
    expect(html).toContain(`aria-label="${RETRY_TEXT.box}"`);
    expect(html).toContain("Synthetic edited question");
    expect(html).not.toContain("Synthetic old question");
    expect(html).toContain(RETRY_TEXT.save);
  });
  it("without a restore, Edit stays a closed button", () => {
    const html = renderToStaticMarkup(createElement(EditQuestion, { text: "Synthetic old question", maxChars: 15_000, disabled: false, onSave: noop }));
    expect(html).toContain(">Edit</button>");
    expect(html).not.toContain("<textarea");
  });
  it("the screen keeps it instead of changing the other chat, and shows it when the chat is open again", () => {
    const s = source();
    // The send remembers where it was sent from; a later chat switch (view.current) means it is away.
    expect(s).toMatch(/const sentView=view\.current,sentChat=active;/);
    expect(s).toMatch(/const away=\(\)=>!voice&&sentChat!==null&&view\.current!==sentView;/);
    // A refused retry's stream error: kept and nothing else, before the old screen would be put back.
    expect(s).toMatch(/if\(away\(\)\)\{keepAway\(text\);return;\}setMessages\(before\);/);
    // A refused request (any kind): kept, and no message, draft, chips or alert is put on the other chat.
    expect(s).toMatch(/const leftChat=!accepted&&away\(\);[^\n]*\n\s*if\(leftChat\)keepAway\(/);
    expect(s).toMatch(/if\(!leftChat&&\(accepted\|\|refused\|\|!newChat\|\|!sentFiles\.length\)\)showError\(/);
    // Shown when that chat is open and loaded, once; the edit box reopens with its words.
    expect(s).toMatch(/const kept=takeAwayRefusal\(awayRefusals\.current,active\);/);
    expect(s).toMatch(/<EditQuestion[^\n]*restore=\{restoredEdit\?\.chat===active\?restoredEdit:undefined\}/);
  });
});
