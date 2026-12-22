// #146 PR 8b fix round 5 (tester R5-2): after a refused send with files from Add from apps, the screen treats the chat
// as an apps chat (no voice) when the server had saved the question with its app marker. Pure helpers (vitest has no
// DOM). Synthetic data only; no network.
import { describe, expect, it } from "vitest";
import { appsChatAfterRefusal, voiceButtonState, voiceComposerText, voiceErrorText } from "./orbit-chat";
import { ORBIT_PLUGIN_TEXT } from "./orbit-plugins";

const chat = "00000000-0000-4000-8000-000000000146";

describe("fix round 5 (tester R5-2)", () => {
  it("a tool refusal after the question was saved with app files keeps that chat an apps chat", () => {
    for (const error of ["budget", "orbit_turn_budget", "context_too_large", "reserve_failed", "rate_limited"])
      expect(appsChatAfterRefusal({ error, tool: true, conversationId: chat }, 1)).toBe(chat);
  });
  it("strict where the server saved no marker: no app files, no chat id, not a tool refusal, or refused before saving", () => {
    expect(appsChatAfterRefusal({ error: "budget", tool: true, conversationId: chat }, 0)).toBeNull();
    expect(appsChatAfterRefusal({ error: "budget", tool: true }, 1)).toBeNull();
    expect(appsChatAfterRefusal({ error: "budget", conversationId: chat }, 1)).toBeNull();
    expect(appsChatAfterRefusal({ error: "attachment_unavailable", tool: true, conversationId: chat }, 1)).toBeNull();
    expect(appsChatAfterRefusal({ error: "budget", tool: true, conversationId: 42 }, 1)).toBeNull();
  });
  it("in that chat the voice button is off with the plugin and app reason", () => {
    const t = voiceButtonState({ supported: true, busy: false, loading: false, quiz: false, dictation: "idle", tools: false, plugins: true });
    expect(t).toMatchObject({ disabled: true, reason: ORBIT_PLUGIN_TEXT.voice });
  });
  it("voice refused there by the server names plugins and apps; in a folder chat, 8a's folder text stands", () => {
    expect(voiceErrorText("voice_tools", { searchOn: false, appsChat: true })).toBe(ORBIT_PLUGIN_TEXT.voice);
    expect(voiceComposerText("voice_tools", { searchOn: false, appsChat: true })).toBe(ORBIT_PLUGIN_TEXT.voice);
    expect(voiceErrorText("voice_tools", { searchOn: false })).toContain("Run Python or Folder");
  });
});
