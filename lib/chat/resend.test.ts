import { describe, expect, it } from "vitest";
import { lostConnectionText, refusalText, retryPlan, savedQuestionPlan } from "./resend";

// #145 CHAT-2: "Try again" after a lost connection must answer the question the student asked.
describe("retryPlan", () => {
  it("regenerates once the server accepted the turn (meta received), with or without done", () => {
    expect(retryPlan({ accepted: true, streamStarted: true, conversationId: "c1" })).toBe("regenerate");
    expect(retryPlan({ accepted: true, streamStarted: true, conversationId: null })).toBe("regenerate");
  });

  it("checks the saved chat first when the chat exists but the turn was never accepted", () => {
    // No response at all, in an open chat.
    expect(retryPlan({ accepted: false, streamStarted: false, conversationId: "c1" })).toBe("check");
    // A response but no meta (a broken stream, or an error that sent the chat id back).
    expect(retryPlan({ accepted: false, streamStarted: true, conversationId: "c1" })).toBe("check");
  });

  it("sends a brand-new chat's question again when nothing reached the server", () => {
    expect(retryPlan({ accepted: false, streamStarted: false })).toBe("resend");
    expect(retryPlan({ accepted: false, streamStarted: false, conversationId: null })).toBe("resend");
  });

  it("never resends blind when a new chat's stream broke before its id arrived", () => {
    expect(retryPlan({ accepted: false, streamStarted: true, conversationId: null })).toBe("unknown");
  });
});

describe("savedQuestionPlan", () => {
  const q1 = { role: "user", content: "Synthetic question one", status: "complete", attachments: [] };
  const a1 = { role: "assistant", content: "Synthetic answer one", status: "complete" };

  it("resends a question the server never saved, keeping the earlier answer", () => {
    expect(savedQuestionPlan([q1, a1], { content: "Synthetic question two", attachmentIds: ["f1"] })).toBe("resend");
  });

  it("regenerates a question the server saved without an answer", () => {
    const q2 = { role: "user", content: "Synthetic question two", status: "complete", attachments: [{ id: "f1" }] };
    expect(savedQuestionPlan([q1, a1, q2], { content: " Synthetic question two ", attachmentIds: ["f1"] })).toBe("regenerate");
    expect(savedQuestionPlan([q1, a1, q2, { role: "assistant", content: "Synthetic part", status: "error" }], { content: "Synthetic question two", attachmentIds: ["f1"] })).toBe("regenerate");
  });

  it("does not regenerate an identical earlier question that already has a complete answer", () => {
    expect(savedQuestionPlan([q1, a1], { content: "Synthetic question one", attachmentIds: [] })).toBe("resend");
  });

  it("treats different files as a different question", () => {
    const q2 = { role: "user", content: "Same text", status: "complete", attachments: [{ id: "f1" }] };
    expect(savedQuestionPlan([q2], { content: "Same text", attachmentIds: ["f2"] })).toBe("resend");
  });

  it("resends into an empty chat", () => {
    expect(savedQuestionPlan([], { content: "Synthetic question", attachmentIds: [] })).toBe("resend");
  });
});

describe("lostConnectionText", () => {
  it("never claims the chat is saved, or shows a raw browser error, before the server accepted the turn", () => {
    for (const state of [{ accepted: false, streamStarted: false }, { accepted: false, streamStarted: false, conversationId: "c1" }]) {
      const text = lostConnectionText(state);
      expect(text).toMatch(/wasn.t sent/);
      expect(text).not.toMatch(/chat is saved|Failed to fetch/i);
    }
  });

  it("says the message may be saved when it can't tell", () => {
    expect(lostConnectionText({ accepted: false, streamStarted: true })).toMatch(/may have been saved.*Chats list is being reloaded/);
    expect(lostConnectionText({ accepted: false, streamStarted: true, conversationId: "c1" })).toMatch(/may have been saved.*checks first/);
  });

  it("says the question is saved once the server accepted it", () => {
    expect(lostConnectionText({ accepted: true, streamStarted: true, conversationId: "c1" })).toMatch(/question is saved/);
  });
});

describe("refusalText", () => {
  const coded = (code: string) => `coded:${code}`;
  it("keeps the text of a coded refusal", () => {
    expect(refusalText("budget", { accepted: false }, coded)).toBe("coded:budget");
    expect(refusalText("paused", { accepted: false, conversationId: "c1" }, coded)).toBe("coded:paused");
  });
  it("makes no 'saved' claim for a refusal with no code before the server accepted the turn", () => {
    for (const conversationId of [null, "c1"]) {
      const text = refusalText(undefined, { accepted: false, conversationId }, coded);
      expect(text).toMatch(/may have been saved/);
      expect(text).not.toMatch(/coded:|chat is saved/);
    }
  });
  it("uses the ordinary unknown error once the question is saved (a later tool round)", () => {
    expect(refusalText(undefined, { accepted: true, conversationId: "c1" }, coded)).toBe("coded:unknown");
  });
});
