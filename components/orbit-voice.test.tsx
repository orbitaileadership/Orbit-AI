// #146 PR 9b: voice in Orbit's screen (dictation, read aloud, voice conversation). Pure helpers and static renders,
// with a stubbed fetch for the transcription client. No microphone, no network, no paid call.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ORBIT } from "@/config/orbit";
import { imageModeAfterEdit } from "./orbit-image";
import {
  appendDictation, orbitRequestBody, replyAI, searchForSend, searchOnceAfterEdit, searchOnceAfterSend, searchPrivacyText, showListen,
  dictationLands, errorAfterDictation, TOO_LONG_TEXT, TOOL_TEXT, toolErrorText, VOICE_ERROR_TEXT, VOICE_TEXT, voiceAIText, voiceButtonState, voiceErrorText, voiceNotes,
  voiceReply, voiceSendResult, VOICE_COMPOSER_TEXT, voiceComposerText,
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
    const idle = "idle" as const;
    expect(voiceButtonState({ supported: false, busy: false, loading: false, quiz: false, dictation: idle }).show).toBe(false);
    expect(voiceButtonState({ supported: true, busy: false, loading: false, quiz: false, dictation: idle })).toEqual({ show: true, disabled: false, reason: null });
    expect(voiceButtonState({ supported: true, busy: true, loading: false, quiz: false, dictation: idle }).disabled).toBe(true);
    expect(voiceButtonState({ supported: true, busy: false, loading: true, quiz: false, dictation: idle }).disabled).toBe(true);
    expect(voiceButtonState({ supported: true, busy: false, loading: false, quiz: true, dictation: idle })).toEqual({ show: true, disabled: true, reason: VOICE_TEXT.quiz });
  });

  it("fix round 1: Talk with Orbit is hidden and disabled while a dictation records or transcribes (one microphone at a time)", () => {
    for (const dictation of ["recording", "working"] as const) {
      expect(voiceButtonState({ supported: true, busy: false, loading: false, quiz: false, dictation })).toEqual({ show: false, disabled: true, reason: null });
    }
  });

  it("fix round 1: a new or successful dictation clears only its own old error", () => {
    const offline = TRANSCRIBE_OFFLINE;
    expect(errorAfterDictation(offline, offline)).toBe("");
    expect(errorAfterDictation("", offline)).toBe("");
    // A file or refused-send error shown since then stays.
    expect(errorAfterDictation("That file couldn't be read.", offline)).toBe("That file couldn't be read.");
    expect(errorAfterDictation("Please wait a minute before starting another turn.", null)).toBe("Please wait a minute before starting another turn.");
  });

  it("names the AI truthfully: the server's choice before a reply, the AI that answered after one", () => {
    const haiku = replyAI("anthropic-haiku-5-5"), luna = replyAI("openai-luna");
    expect(haiku).toEqual({ label: "Claude Haiku 5.5", company: "Anthropic" });
    expect(voiceAIText(haiku, null)).toBe("One AI answers: Claude Haiku 5.5 (Anthropic).");
    // Haiku paused between the preview and the send: the screen says Luna answered.
    expect(voiceAIText(haiku, luna)).toBe("Answered by GPT-6 Luna (OpenAI).");
    expect(voiceAIText(null, null)).toBe(VOICE_ERROR_TEXT.unavailable);
    expect(voiceAIText(null, null)).toBe(voiceErrorText("orbit_tool_unavailable", { searchOn: false }));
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

  it("in a course-only chat says answers come only from the course material, never to turn on Search the web (fix round 3)", () => {
    const ai = { label: "Claude Haiku 5.5", company: "Anthropic" };
    for (const searchOn of [false, true]) {
      const notes = voiceNotes({ searchOn, ai, courseOnly: true });
      expect(notes).toEqual([
        "Your voice is sent to OpenAI to turn into text. Orbit sends what it hears as your question.",
        "Voice gives short, quick answers, only from your course material.",
      ]);
      expect(notes.join(" ")).not.toContain("Search the web");
      expect(notes.join(" ")).not.toContain("Tavily");
    }
    expect(voiceNotes({ searchOn: false, ai, courseOnly: false })).toEqual(voiceNotes({ searchOn: false, ai }));
    expect(readFileSync("components/orbit-chat.tsx", "utf8")).toContain("voiceNotes({searchOn,ai:answeredAI??previewAI,courseOnly:courseOnlyOn})");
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

  it("fix round 1: the voice screen has its own wording for each refusal; Search the web only when it was on", () => {
    const off = { searchOn: false }, on = { searchOn: true };
    for (const code of ["orbit_tool_unavailable", "orbit_files_unavailable", "not_configured", "provider_disabled"]) {
      expect(voiceErrorText(code, off)).toBe("Voice answers aren't available right now. Try again later.");
    }
    for (const code of ["orbit_turn_budget", "orbit_call_limit", "context_too_large"]) {
      expect(voiceErrorText(code, off)).toBe("That question is too big for a voice answer. Try a shorter question.");
      expect(voiceErrorText(code, on)).toBe("That question is too big for a voice answer. Try a shorter question, or turn off Search the web.");
    }
    expect(voiceErrorText("budget", off)).toBe("You've used your AI allowance for now. Close voice to open Usage.");
    expect(voiceErrorText("timeout", off)).toBe(VOICE_ERROR_TEXT.timeout);
    expect(voiceErrorText("orbit_turn_timeout", off)).toBe(VOICE_ERROR_TEXT.timeout);
    expect(voiceErrorText("voice_quiz_chat", off)).toBe(VOICE_TEXT.quiz);
    expect(voiceErrorText("orbit_busy", off)).toBe(VOICE_TEXT.wait);
    // Fix round 3: orbit_busy is account-wide; the voice screen and the composer name the account, never "this chat".
    expect(VOICE_TEXT.wait).toContain("on your account");
    expect(VOICE_TEXT.wait).not.toMatch(/this chat/i);
    expect(voiceComposerText("orbit_busy", off)).toBe("Another Orbit turn is running on your account. Wait a moment and try again.");
    expect(voiceComposerText("orbit_busy", off)).not.toMatch(/this chat|tap the circle/i);
    expect(voiceErrorText("not_signed_in", off)).toBe(TOOL_TEXT.signIn);
    expect(voiceErrorText("rate_limited", off)).toBe("Please wait a minute before starting another turn.");
    for (const code of ["orbit_call_failed", "orbit_incomplete_response", "something_new", undefined]) {
      expect(voiceErrorText(code, off)).toBe(VOICE_ERROR_TEXT.failed);
    }
    // No voice line says "tool", and Search the web appears only with it on.
    for (const text of Object.values(VOICE_ERROR_TEXT)) expect(text).not.toMatch(/tool/i);
    expect(Object.values(VOICE_ERROR_TEXT).filter(t => t.includes("Search the web"))).toEqual([VOICE_ERROR_TEXT.tooBigSearch]);
    // The typed text (and the four chats) are unchanged.
    expect(toolErrorText("orbit_tool_unavailable")).toBe(TOOL_TEXT.unavailable);
    expect(toolErrorText("orbit_turn_budget")).toBe(`${TOOL_TEXT.noRoom} Try a shorter question, or turn off Search the web.`);
    expect(toolErrorText("budget")).toBe(TOOL_TEXT.allowance);
  });

  it("fix round 1: words heard in one chat aren't added in another", () => {
    expect(dictationLands(3, 3)).toBe(true);
    expect(dictationLands(3, 4)).toBe(false); // the student opened another chat while it was transcribing
    expect(dictationLands(null, 4)).toBe(true);
    expect(VOICE_TEXT.dictationMoved).toMatch(/switched chats/);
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

// Fix round 2 (after merging PR 7b and tester round 2).
describe("D. voice with Only my course material, hidden screens, and the composer after voice", () => {
  it("a voice turn carries courseOnly like a typed send (on, or off to turn it off), and never search with it", () => {
    const common = { content: "Explain osmosis", thinkingLevel: "auto" as const, startQuiz: false, attachmentIds: [], voice: true };
    expect(orbitRequestBody({ ...common, conversationId: "chat-1", courseOnly: true })).toEqual({ content: "Explain osmosis", voice: true, conversationId: "chat-1", courseOnly: true });
    expect(orbitRequestBody({ ...common, conversationId: null, projectId: "course-1", courseOnly: false })).toEqual({ content: "Explain osmosis", voice: true, projectId: "course-1", courseOnly: false });
    expect(orbitRequestBody({ ...common, conversationId: "chat-1" })).toEqual({ content: "Explain osmosis", voice: true, conversationId: "chat-1" });
    // The screen computes web as !courseOnly && searchForSend(...), so a course-only voice send never has web.
    expect(searchForSend({ searchOn: true, searchOnce: false, quizStart: false, continueReply: false, related: true })).toBe(true);
  });

  it("Orbit's dictation and the four chats' dictation are cancelled when their screen is hidden; Orbit's voice screen closes", () => {
    const orbit = readFileSync(new URL("./orbit-chat.tsx", import.meta.url), "utf8");
    const app = readFileSync(new URL("../app/chat/chat-app.tsx", import.meta.url), "utf8");
    expect(orbit).toMatch(/<VoiceButton [^>]*active=\{visible\}/);
    expect(orbit).toContain("useEffect(()=>{if(!visible)setVoiceOpen(false);},[visible]);");
    expect(app).toMatch(/<VoiceButton\s+active=\{!orbitMode\}/);
    expect(app).toContain("if (orbitMode) setVoiceOpen(false);");
  });

  it("the composer shows the voice wording for a voice refusal: Search only when it was on, never a raw code", () => {
    expect(voiceComposerText("orbit_turn_budget", { searchOn: false })).toBe(VOICE_ERROR_TEXT.tooBig);
    expect(voiceComposerText("orbit_turn_budget", { searchOn: true })).toBe(VOICE_ERROR_TEXT.tooBigSearch);
    expect(voiceComposerText("not_configured", { searchOn: false })).toBe(VOICE_ERROR_TEXT.unavailable);
    expect(voiceComposerText("timeout", { searchOn: false })).toBe(VOICE_COMPOSER_TEXT.timeout);
    expect(voiceComposerText("weird_code", { searchOn: false })).toBe(VOICE_COMPOSER_TEXT.failed);
    expect(voiceComposerText("budget", { searchOn: false })).toBe(VOICE_COMPOSER_TEXT.allowance);
    expect(voiceComposerText("course_only_no_course", { searchOn: false })).toBe(toolErrorText("course_only_no_course"));
    for (const code of ["not_configured", "timeout", "weird_code", "orbit_tool_unavailable", "orbit_busy", undefined]) {
      const text = voiceComposerText(code, { searchOn: false });
      expect(text).not.toMatch(/\([a-z_]+\)/);
      expect(text).not.toContain("Search the web");
      expect(text).not.toMatch(/tap the circle/i);
      expect(text).not.toContain("Close voice");
    }
  });
});
