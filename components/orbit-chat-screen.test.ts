import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { DISCLOSURE, FILE_NOT_TEXT_TEXT, FILE_STILL_READING_TEXT, NOT_ENABLED_TEXT, OFFLINE_TEXT, OrbitChat, OrbitSendError, SUBTITLE, USER_BUBBLE_CLASS, orbitFailureText, orbitRequestBody } from "./orbit-chat";

const state = { responded: false, accepted: false, completed: false, aborted: false };

describe("Orbit's simplified screen (#146 PR 3)", () => {
  const html = renderToStaticMarkup(createElement(OrbitChat, { userId: "00000000-0000-4000-8000-000000000001", onSelectProvider: () => {} }));

  it("has one message box, one Tools button and Send", () => {
    expect(html.match(/<textarea aria-label="Message Orbit"/g)).toHaveLength(1);
    expect(html.match(/>Tools<\/button>/g)).toHaveLength(1);
    // The composer, from the message box to the disclosure line: Tools and Send only, no dropdown.
    const composer = html.slice(html.indexOf('aria-label="Message Orbit"'), html.indexOf(DISCLOSURE));
    expect(composer.match(/<button/g)).toHaveLength(2);
    expect(composer).toContain('aria-label="Send"');
    expect(composer).not.toContain("<select");
    expect(html).not.toContain("Attach documents");
    expect(html).not.toContain("Orbit thinking level");
    expect(html).not.toContain("Orbit routing");
  });

  it("breaks a long unbroken word inside the student's message bubble", () => {
    expect(USER_BUBBLE_CLASS.split(" ")).toEqual(expect.arrayContaining(["wrap-anywhere", "min-w-0", "max-w-[85%]"]));
  });

  it("drops the long notes and keeps the short disclosure line word for word", () => {
    expect(DISCLOSURE).toBe("Orbit can make mistakes. Your message is shared with the AIs that answer it.");
    expect(html).toContain(DISCLOSURE);
    expect(html).not.toContain("Thinking policy");
    expect(html).not.toMatch(/title="[^"]*(routing|policy)/i);
  });

  it("uses short plain words on the empty screen and header", () => {
    expect(html).toContain(SUBTITLE);
    for (const word of [/routing/i, /participating/i, /legacy/i, /bounded/i, /Up to 4 AIs/]) expect(html).not.toMatch(word);
  });

  it("explains file and switched-off problems in plain words", () => {
    expect(FILE_NOT_TEXT_TEXT).toBe("Orbit can read text files like PDF or Word. For images or scanned pages, use ChatGPT, Claude, Gemini or Grok.");
    expect(FILE_STILL_READING_TEXT).toBe("A file is still being read. Send once it shows Ready.");
    for (const text of [FILE_NOT_TEXT_TEXT, FILE_STILL_READING_TEXT, NOT_ENABLED_TEXT]) {
      expect(text).not.toMatch(/index/i);
      expect(text).not.toMatch(/single-AI/i);
      expect(text).not.toMatch(/app menu/i);
    }
    expect(FILE_NOT_TEXT_TEXT).not.toMatch(/Orbit can read images/i);
    // The phone switcher is at the top; the computer rail is on the left.
    expect(NOT_ENABLED_TEXT).toContain("at the top of the screen on a phone");
    expect(NOT_ENABLED_TEXT).toContain("in the bar on the left on a computer");
  });
});

describe("Orbit request body", () => {
  const base = { content: "Synthetic question", startQuiz: false, attachmentIds: [] as string[], conversationId: null, projectId: undefined };
  it("starts at the configured default and sends it", () => {
    expect(DEFAULT_THINKING_LEVEL).toBe("medium");
    expect(orbitRequestBody({ ...base, thinkingLevel: DEFAULT_THINKING_LEVEL })).toEqual({ content: "Synthetic question", thinkingLevel: "medium", startQuiz: false, projectId: undefined });
  });
  it("omits thinkingLevel for Auto and keeps files, course and chat as before", () => {
    expect(orbitRequestBody({ ...base, thinkingLevel: "auto", attachmentIds: ["f1"], projectId: "c1" })).toEqual({ content: "Synthetic question", startQuiz: false, attachmentIds: ["f1"], projectId: "c1" });
    expect(orbitRequestBody({ ...base, thinkingLevel: "high", conversationId: "chat1", projectId: "c1" })).toEqual({ content: "Synthetic question", thinkingLevel: "high", startQuiz: false, conversationId: "chat1" });
  });
});

describe("Orbit send failures", () => {
  it("never shows a browser's raw network error", () => {
    for (const raw of ["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed"]) {
      const text = orbitFailureText(new TypeError(raw), state);
      expect(text).toBe(OFFLINE_TEXT);
      expect(text).not.toContain(raw);
    }
    expect(OFFLINE_TEXT).toBe("You’re offline or the connection dropped. Your message wasn’t sent. Try again.");
  });
  it("says a dropped answer is incomplete, not complete", () => {
    const text = orbitFailureText(new TypeError("network error"), { ...state, responded: true, accepted: true });
    expect(text).toContain("before Orbit finished");
    expect(text).not.toContain("complete and saved");
  });
  it("keeps Orbit's own messages, stop and completed states", () => {
    expect(orbitFailureText(new OrbitSendError("Plain message."), { ...state, responded: true })).toBe("Plain message.");
    expect(orbitFailureText(new TypeError("x"), { ...state, aborted: true })).toContain("Stopped locally");
    expect(orbitFailureText(new TypeError("x"), { ...state, accepted: true, completed: true })).toContain("complete and saved");
    expect(orbitFailureText(new SyntaxError("Unexpected token"), { ...state, responded: true })).toBe("Orbit could not start this turn. Your message was not sent; try again.");
    expect(orbitFailureText(new SyntaxError("Unexpected token"), { ...state, responded: true, accepted: true })).toBe("Orbit could not finish this turn. Completed calls may still use allowance.");
  });
});
