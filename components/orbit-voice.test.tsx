// #146 PR 9b: voice in Orbit's screen (dictation, read aloud, voice conversation). Pure helpers and static renders,
// with a stubbed fetch for the transcription client. No microphone, no network, no paid call.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ORBIT } from "@/config/orbit";
import { imageModeAfterEdit } from "./orbit-image";
import {
  appendDictation, orbitRequestBody, replyAI, searchForSend, searchOnceAfterEdit, searchOnceAfterSend, searchPrivacyText, showListen,
  TOO_LONG_TEXT, TOOL_TEXT, toolErrorText, VOICE_TEXT, voiceAIText, voiceButtonState, voiceNotes, voiceReply, voiceSendResult,
} from "./orbit-chat";
import { sendRefusal, VoiceMode, voiceModeSizes } from "./voice-mode";
import { voiceButtonSizes } from "./voice-button";
import { TRANSCRIBE_OFFLINE, transcribeAudio } from "@/lib/voice/client";

afterEach(() => vi.unstubAllGlobals());

describe("A. dictation fills the box and is never sent", () => {
  it("adds the transcript after what is typed, with a space, or fills an empty box", () => {
    expect(appendDictation("Explain", "osmosis please")).toEqual({ text: "Explain osmosis please" });
    expect(appendDictation("Explain   ", " osmosis ")).toEqual({ text: "Explain osmosis" });
    expect(appendDictation("", "What is osmosis?")).toEqual({ text: "What is osmosis?" });
    expect(appendDictation("Typed text", "   ")).toEqual({ text: "Typed text" });
  });

  it("a transcript that would pass the 15,000-character limit is refused, never cut, and the typed text stays", () => {
    const typed = "a".repeat(ORBIT.messageChars - 5);
    expect(appendDictation(typed, "four")).toEqual({ text: `${typed} four` }); // exactly at the limit
    expect(appendDictation(typed, "too long now")).toEqual({ error: TOO_LONG_TEXT });
  });

  it("is an edit: image mode and a one-message search whose text still starts the box are kept", () => {
    const next = appendDictation("Latest synthetic news", "about the library");
    if (!("text" in next)) throw new Error("expected text");
    expect(searchOnceAfterEdit("Latest synthetic news", { text: next.text, replaced: false })).toBe("Latest synthetic news");
    expect(imageModeAfterEdit(true, { text: next.text, replaced: false })).toBe(true);
  });

  it("the 44px size is Orbit's only; the four chats keep 36px and 32px", () => {
    expect(voiceButtonSizes("large")).toMatchObject({ main: "h-11 w-11", cancel: "h-11 w-11", pulse: "motion-safe:animate-pulse" });
    expect(voiceButtonSizes()).toMatchObject({ main: "h-9 w-9", cancel: "h-8 w-8", pulse: "animate-pulse", spin: "animate-spin" });
  });

  it("names the control and where the audio goes", () => {
    expect(VOICE_TEXT.dictate).toBe("Dictate a message");
    expect(VOICE_TEXT.dictationPrivacy).toBe("Your voice is sent to OpenAI to turn into text.");
    expect(VOICE_TEXT.dictate).not.toBe(VOICE_TEXT.talk);
  });
});

describe("A. transcription errors are short and specific", () => {
  const blob = () => new Blob([new Uint8Array(2000)], { type: "audio/webm" });
  it.each([
    [401, "not_signed_in", "Please sign in again."],
    [503, "paused", "Voice is paused by the Orbit team right now. Try again later."],
    [503, "voice_demo", "Voice works once live answers are turned on."],
    [402, "budget", "Not enough budget left to transcribe this."],
    [429, "rate_limited", "Too many requests. Wait a moment and try again."],
    [413, "too_long", "That recording was too long. Keep it under 5 minutes."],
  ])("%s %s", async (status, error, text) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error }, { status })));
    expect(await transcribeAudio(blob(), 3)).toEqual({ error: text, code: error });
  });
  it("offline (no answer at all) says so, not the generic message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    expect(await transcribeAudio(blob(), 3)).toEqual({ error: TRANSCRIBE_OFFLINE, code: "offline" });
  });
});

describe("B. Listen (read aloud)", () => {
  it("shows only under a finished text answer with words", () => {
    expect(showListen({ status: "complete", content: "An answer." })).toBe(true);
    expect(showListen({ status: "partial", content: "Half an answer." })).toBe(true);
    expect(showListen({ status: "streaming", content: "Still writing" })).toBe(false);
    expect(showListen({ status: "error", content: "Failed" })).toBe(false);
    expect(showListen({ status: "complete", content: "  " })).toBe(false);
  });
});

describe("C. voice conversation in Orbit", () => {
  it("the request: what was heard, voice: true, no files, no thinking level, no quiz start; search only when asked", () => {
    const common = { content: "What is osmosis?", thinkingLevel: "medium" as const, startQuiz: true, attachmentIds: ["f1"], voice: true };
    expect(orbitRequestBody({ ...common, conversationId: "chat-1" })).toEqual({ content: "What is osmosis?", voice: true, conversationId: "chat-1" });
    expect(orbitRequestBody({ ...common, conversationId: null, projectId: "course-1", web: true })).toEqual({ content: "What is osmosis?", voice: true, projectId: "course-1", web: true });
  });

  it("search follows the standing Search the web only; a one-message search is neither used nor cleared", () => {
    // A voice send is sent on its own, like a Related question (related: true).
    expect(searchForSend({ searchOn: false, searchOnce: true, quizStart: false, continueReply: false, related: true })).toBe(false);
    expect(searchForSend({ searchOn: true, searchOnce: false, quizStart: false, continueReply: false, related: true })).toBe(true);
    expect(searchOnceAfterSend("Latest synthetic news", { carriedWeb: false, accepted: true })).toBe("Latest synthetic news");
  });

  it("the Talk with Orbit button: hidden where the browser can't record, disabled while busy and in quiz chats (with a reason)", () => {
    expect(voiceButtonState({ supported: false, busy: false, loading: false, quiz: false }).show).toBe(false);
    expect(voiceButtonState({ supported: true, busy: false, loading: false, quiz: false })).toEqual({ show: true, disabled: false, reason: null });
    expect(voiceButtonState({ supported: true, busy: true, loading: false, quiz: false }).disabled).toBe(true);
    expect(voiceButtonState({ supported: true, busy: false, loading: true, quiz: false }).disabled).toBe(true);
    expect(voiceButtonState({ supported: true, busy: false, loading: false, quiz: true })).toEqual({ show: true, disabled: true, reason: VOICE_TEXT.quiz });
  });

  it("names the AI truthfully: the server's choice before a reply, the AI that answered after one", () => {
    const haiku = replyAI("anthropic-haiku-5-5"), luna = replyAI("openai-luna");
    expect(haiku).toEqual({ label: "Claude Haiku 5.5", company: "Anthropic" });
    expect(voiceAIText(haiku, null)).toBe("One AI answers: Claude Haiku 5.5 (Anthropic).");
    // Haiku paused between the preview and the send: the screen says Luna answered.
    expect(voiceAIText(haiku, luna)).toBe("Answered by GPT-6 Luna (OpenAI).");
    expect(voiceAIText(null, null)).toBe(TOOL_TEXT.unavailable);
    expect(replyAI(undefined)).toBeNull();
  });

  it("says where the voice and the question go, that answers are short, and Tavily only with Search the web on", () => {
    const ai = { label: "Claude Haiku 5.5", company: "Anthropic" };
    expect(voiceNotes({ searchOn: false, ai })).toEqual([
      "Your voice is sent to OpenAI to turn into text. Orbit sends what it hears as your question.",
      "Voice gives short, quick answers. Turn on Search the web if you need recent facts.",
    ]);
    expect(voiceNotes({ searchOn: true, ai }).at(-1)).toBe(searchPrivacyText(ai));
    expect(searchPrivacyText(ai)).toContain("Tavily");
  });

  it("reads the newest text answer, never an image reply, without hidden markers or [W#] numbers", () => {
    const messages = [
      { id: "a1", role: "assistant" as const, content: "Osmosis moves water [W1].", status: "complete", model_id: "anthropic-haiku-5-5" },
      { id: "u2", role: "user" as const, content: "Draw a cell" },
      { id: "i1", role: "assistant" as const, content: "A synthetic cell", kind: "image", model_id: "openai-image", status: "complete" },
    ];
    expect(voiceReply(messages)).toEqual({ id: "a1", content: "Osmosis moves water.", status: "complete", error: undefined });
    expect(voiceReply([])).toBeNull();
  });

  it("decision 4: a refusal or an unfinished answer is reported to the voice screen; a finished one isn't", () => {
    expect(voiceSendResult({ failure: "Another Orbit turn is running on your account. Wait for it to finish.", status: null })).toEqual({ error: "Another Orbit turn is running on your account. Wait for it to finish." });
    expect(voiceSendResult({ failure: null, status: "partial" })).toEqual({ error: VOICE_TEXT.notFinished });
    expect(voiceSendResult({ failure: null, status: "complete" })).toEqual({ error: null });
    expect(sendRefusal({ error: VOICE_TEXT.wait })).toBe(VOICE_TEXT.wait);
    expect(sendRefusal({ error: null })).toBeNull();
    expect(sendRefusal(undefined)).toBeNull(); // the four chats return nothing: unchanged
  });

  it("refusal codes read as short tool messages", () => {
    expect(toolErrorText("voice_quiz_chat")).toBe(VOICE_TEXT.quiz);
    expect(toolErrorText("orbit_tool_unavailable")).toBe("That tool isn't available right now.");
    expect(toolErrorText("orbit_busy")).toBe("Another Orbit turn is running on your account. Wait for it to finish.");
    expect(toolErrorText("not_signed_in")).toBe(TOOL_TEXT.signIn);
    expect(toolErrorText("orbit_turn_budget")).toContain(TOOL_TEXT.noRoom);
  });

  it("the voice screen for Orbit: a named dialog with the AI line and privacy lines; the four chats' screen has neither", () => {
    const props = { open: true, onClose: () => {}, appName: "Orbit", reply: null, onSend: async () => undefined, onStop: () => {} };
    const orbit = renderToStaticMarkup(createElement(VoiceMode, { ...props, modelLabel: "One AI answers: Claude Haiku 5.5 (Anthropic).", notes: voiceNotes({ searchOn: false, ai: null }), size: "large" }));
    expect(orbit).toContain('role="dialog"');
    expect(orbit).toContain('aria-label="Voice conversation with Orbit"');
    expect(orbit).toContain("One AI answers: Claude Haiku 5.5 (Anthropic).");
    expect(orbit).toContain("Orbit sends what it hears as your question.");
    expect(orbit).toContain("overflow-y-auto");
    const four = renderToStaticMarkup(createElement(VoiceMode, { ...props, appName: "ChatGPT" }));
    expect(four).not.toContain("Orbit sends what it hears");
    expect(four).not.toContain("overflow-y-auto");
    expect(voiceModeSizes("large").picker).toBe("min-h-11");
    expect(voiceModeSizes()).toEqual({ screen: "", picker: "", orb: "h-44 w-44", gap: "gap-8" });
  });
});
