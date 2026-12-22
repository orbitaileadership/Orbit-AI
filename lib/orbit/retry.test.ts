// #146 PR 8c: the pure parts of Try again, Regenerate and Edit (lib/orbit/retry.ts) and of study modes (lib/orbit/study.ts).
import { describe, expect, it } from "vitest";
import { MODE_PROMPTS, STUDY_MODES } from "@/lib/chat/context";
import { MODE_LABELS } from "@/components/tools-menu";
import { editProblem, orbitRetryBody, parseRetryRequest, retryLabel, retryOffered, retryTargetFor, RETRY_TEXT, savedId } from "./retry";
import { modeRefusal, parseStudyMode, plainModePrompt } from "./study";
import { lookupBoundMicros } from "./tool-budget";

const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b";

describe("parseRetryRequest", () => {
  it("is null without retry, and a request naming exactly one reply or question", () => {
    expect(parseRetryRequest({})).toBeNull();
    expect(parseRetryRequest({ retry: { replyId: A } })).toEqual({ target: { replyId: A }, edit: false });
    expect(parseRetryRequest({ retry: { questionId: A }, edit: true })).toEqual({ target: { questionId: A }, edit: true });
  });
  it("refuses anything malformed", () => {
    for (const body of [{ edit: true }, { edit: false }, { retry: A }, { retry: [A] }, { retry: null }, { retry: {} }, { retry: { replyId: "x" } }, { retry: { replyId: A, questionId: B } },
      { retry: { messageId: A } }, { retry: { replyId: A }, edit: "yes" }]) expect(parseRetryRequest(body)).toBe("bad");
  });
});

describe("what the screen names and offers", () => {
  const q = { id: "local-q", serverId: A, role: "user" as const, content: "Synthetic question" };
  const saved = (m: { id: string }) => m.id === B;
  it("the newest reply once the server saved it, else the saved question, else nothing", () => {
    expect(retryTargetFor([q, { id: B, role: "assistant", content: "x" }], saved)).toEqual({ replyId: B });
    expect(retryTargetFor([q, { id: "local-r", role: "assistant", content: "" }], saved)).toEqual({ questionId: A });
    expect(retryTargetFor([{ ...q, serverId: undefined, displayKey: "local-q" }, { id: "local-r", role: "assistant", content: "" }], saved)).toBeNull();
    expect(retryTargetFor([q], saved)).toEqual({ questionId: A });
    expect(retryTargetFor([], saved)).toBeNull();
    expect(savedId(q)).toBe(A);
    // A loaded question is a saved row; one this page sent waits for the server's ID.
    expect(retryTargetFor([{ id: A, role: "user", content: "Loaded" }], saved)).toEqual({ questionId: A });
    expect(retryTargetFor([{ id: "local-q", displayKey: "local-q", role: "user", content: "Sent" }], saved)).toBeNull();
  });
  it("only under the newest ended reply, never while busy, in a quiz chat, on an image or the study set's error", () => {
    const m = { id: B, role: "assistant" as const, content: "x", status: "complete" };
    const base = { message: m, last: true, quiz: false, busy: false, studyError: false };
    expect(retryOffered(base)).toBe(true);
    expect(retryOffered({ ...base, message: { ...m, status: "partial" } })).toBe(true);
    for (const change of [{ last: false }, { busy: true }, { quiz: true }, { studyError: true }, { message: { ...m, kind: "image" } }, { message: { ...m, status: "streaming" } }])
      expect(retryOffered({ ...base, ...change })).toBe(false);
    expect(retryLabel("complete")).toBe("Regenerate");
    expect(retryLabel("partial")).toBe("Try again");
    expect(retryLabel("error")).toBe("Try again");
  });
  it("an edit is checked like the message box: not empty, at most the limit", () => {
    expect(editProblem("  ", 10)).toBe("empty");
    expect(editProblem("x".repeat(11), 10)).toBe("too_long");
    expect(editProblem("fine", 10)).toBeNull();
    expect(RETRY_TEXT.tooLong(15_000)).toContain("15,000");
  });
  it("the request body carries only the target, the edit, the thinking level chosen now and the folder's name", () => {
    expect(orbitRetryBody({ conversationId: A, target: { replyId: B }, thinkingLevel: "auto" })).toEqual({ conversationId: A, retry: { replyId: B } });
    expect(orbitRetryBody({ conversationId: A, target: { replyId: B }, edit: "New words", thinkingLevel: "high", folder: "Synthetic notes" }))
      .toEqual({ conversationId: A, retry: { replyId: B }, edit: true, content: "New words", thinkingLevel: "high", folder: { name: "Synthetic notes" } });
  });
});

describe("study modes", () => {
  it("the screen's list (from the four chats' labels, since lib/chat/context.ts is server-only) matches STUDY_MODES", () => {
    expect(Object.keys(MODE_LABELS)).toEqual(STUDY_MODES);
  });
  it("parses only the four modes", () => {
    expect(parseStudyMode(undefined)).toBeUndefined();
    for (const mode of ["chat", "explain", "quiz", "hints"]) expect(parseStudyMode(mode)).toBe(mode);
    for (const mode of ["", "Quiz", 1, null, {}]) expect(parseStudyMode(mode)).toBeNull();
  });
  it("the plain path adds the fixed Explain or Hints only text, and nothing for Chat or Quiz me", () => {
    expect(plainModePrompt("explain")).toBe(MODE_PROMPTS.explain);
    expect(plainModePrompt("hints")).toBe(MODE_PROMPTS.hints);
    expect(plainModePrompt("chat")).toBe("");
    expect(plainModePrompt("quiz")).toBe("");
    expect(plainModePrompt(null)).toBe("");
  });
  it("Quiz me is refused where private content would reach every AI; a course quiz keeps its mode", () => {
    const none = { chatFiles: false, folderUsed: false, newFiles: false, courseOnly: undefined, tools: false, voice: false };
    const chat = { mode: "chat", study_config: null, course_only: false };
    expect(modeRefusal("quiz", chat, none)).toBeNull();
    expect(modeRefusal("quiz", null, none)).toBeNull();
    expect(modeRefusal("quiz", chat, { ...none, chatFiles: true })).toBe("orbit_quiz_private");
    expect(modeRefusal("quiz", chat, { ...none, folderUsed: true })).toBe("orbit_quiz_private");
    expect(modeRefusal("quiz", null, { ...none, newFiles: true })).toBe("orbit_quiz_private");
    expect(modeRefusal("quiz", { ...chat, course_only: true }, none)).toBe("orbit_quiz_private");
    expect(modeRefusal("quiz", { ...chat, course_only: true }, { ...none, courseOnly: false })).toBeNull();
    expect(modeRefusal("quiz", chat, { ...none, courseOnly: true })).toBe("course_only_quiz");
    expect(modeRefusal("quiz", chat, { ...none, tools: true })).toBe("tools_quiz_chat");
    expect(modeRefusal("quiz", chat, { ...none, voice: true })).toBe("voice_quiz_chat");
    expect(modeRefusal("explain", chat, { ...none, chatFiles: true })).toBeNull();
    const course = { mode: "quiz", study_config: { start_state: "used" }, course_only: false };
    expect(modeRefusal("chat", course, none)).toBe("orbit_mode_locked");
    expect(modeRefusal("quiz", course, none)).toBeNull();
  });
  it("the lookup's bound is a positive whole number of micros, well inside a turn", () => {
    const bound = lookupBoundMicros();
    expect(Number.isSafeInteger(bound)).toBe(true);
    expect(bound).toBeGreaterThan(0);
    expect(bound).toBeLessThan(10_000);
  });
});
