// #146 PR 6: the Search the web item, the tool chip and the plain words a tool turn uses. Pure render, no network.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { ORBIT_TOOLS } from "@/config/orbit";
import { OrbitTools, SEARCH_HINT_OFF, SEARCH_HINT_ON } from "./orbit-tools";
import { acceptSearchSuggestion, CONTINUE_TEXT, SEARCH_ONCE_TEXT, SearchChip, searchForSend, searchOnceAfterSend, searchOnceAfterEdit, startingPhase, LeadChip, toolFinishReason, orbitRequestBody, SEARCH_STATE_TEXT, SEARCH_SUGGESTION_TEXT, SearchPrivacyNote, SearchSuggestion, suggestSearch, searchPrivacyText, spokenAnswer, streamedToolDetails, TOOL_NOTICE_TEXT, TOOL_TEXT, ToolChip, toolErrorText, ToolPartialNote, turnOffSearch } from "./orbit-chat";
import { OrbitVotePanel } from "./orbit-vote-panel";
import type { ToolTurnDetails } from "@/lib/orbit/details";

const noop = () => {};
const tools = (extra: Partial<Parameters<typeof OrbitTools>[0]> = {}) => renderToStaticMarkup(createElement(OrbitTools, {
  onAddFiles: noop, addFilesHint: "Up to 3 text documents", canAddFiles: true, course: null, thinking: DEFAULT_THINKING_LEVEL, onThinking: noop, defaultOpen: true, ...extra,
}));
const details: ToolTurnDetails = { version: ORBIT_TOOLS.version, modelId: "xai-default", provider: "xai", demo: false, tools: ["web_search"], status: "complete", rounds: 1, waiting: [], notices: [], search: "ok" };

describe("Search the web in the Tools menu", () => {
  it("is a checkbox item that says what it does, off and on", () => {
    const off = tools({ search: false, onSearch: noop });
    expect(off).toMatch(/role="menuitemcheckbox"[^>]*aria-checked="false"/);
    expect(off).toContain("Search the web");
    expect(off).toContain(SEARCH_HINT_OFF);
    const on = tools({ search: true, onSearch: noop });
    expect(on).toMatch(/role="menuitemcheckbox"[^>]*aria-checked="true"/);
    expect(on).toContain(SEARCH_HINT_ON);
  });
  it("isn't shown where search can't be offered", () => expect(tools()).not.toContain("Search the web"));
});

describe("tool turn words", () => {
  it("the privacy line names Tavily and the AI that answers", () => {
    expect(searchPrivacyText({ label: "Grok 4.7", company: "xAI" })).toBe("Search words go to Tavily. The results and your question go to Grok 4.7 (xAI).");
    expect(searchPrivacyText(null)).toContain("Tavily");
  });
  it("explains refusals plainly and never shows a code", () => {
    expect(toolErrorText("budget")).toBe(TOOL_TEXT.allowance);
    expect(toolErrorText("orbit_turn_budget")).toContain(TOOL_TEXT.noRoom);
    expect(toolErrorText("orbit_tool_unavailable")).toBe(TOOL_TEXT.unavailable);
    expect(toolErrorText("orbit_turn_timeout")).toBe(TOOL_TEXT.timeout);
    expect(toolErrorText("not_signed_in")).toBe(TOOL_TEXT.signIn);
    expect(toolErrorText("something_new")).toBe(TOOL_TEXT.couldntFinish);
    for (const text of Object.values(TOOL_NOTICE_TEXT)) expect(text).not.toMatch(/_/);
  });
  it("copy and read-aloud drop [W#] numbers and hidden markers", () => {
    expect(spokenAnswer("It opens at 9 [W1]. Closes at 5 [W2].")).toBe("It opens at 9. Closes at 5.");
  });
  it("sends web only when the student turned search on (fix round 6: no continuation runs)", () => {
    expect(orbitRequestBody({ content: "Hi", thinkingLevel: "auto", startQuiz: false, attachmentIds: [], conversationId: null })).not.toHaveProperty("web");
    expect(orbitRequestBody({ content: "What is in the news today?", thinkingLevel: "auto", startQuiz: false, attachmentIds: [], conversationId: null })).not.toHaveProperty("web");
    expect(orbitRequestBody({ content: "Hi", thinkingLevel: "high", startQuiz: false, attachmentIds: [], conversationId: "c", web: true })).toMatchObject({ thinkingLevel: "high", web: true });
  });
  it("the chip says which one AI answered and that it searched; demo is labelled", () => {
    expect(renderToStaticMarkup(createElement(ToolChip, { details, status: "complete" }))).toContain("Answered by Grok 4.7");
    expect(renderToStaticMarkup(createElement(ToolChip, { details, status: "complete" }))).toContain("searched the web");
    expect(renderToStaticMarkup(createElement(ToolChip, { details: { ...details, demo: true } }))).toContain("Demo reply from Grok 4.7");
  });
  it("the vote panel shows only a status line for a tool turn (no ballots)", () => {
    const html = renderToStaticMarkup(createElement(OrbitVotePanel, { phase: "tool_searching", decision: details, message: "Searching the web" }));
    expect(html).toContain("Searching the web");
    expect(html).not.toMatch(/vote|ballot/i);
  });
});

describe("Related questions", () => {
  it("show only on answers built from web results", async () => {
    const { hasWebResults } = await import("./orbit-chat");
    expect(hasWebResults({ search: "ok" })).toBe(true);
    expect(hasWebResults({ sources: [{ kind: "web" }] })).toBe(true);
    expect(hasWebResults({ orbit_details: details })).toBe(true);
    expect(hasWebResults({ orbit_details: { ...details, search: "failed" } })).toBe(false);
    expect(hasWebResults({})).toBe(false);
  });
});

describe("review round 1: live replies match reloaded ones, targets and focus", () => {
  it("a streamed tool reply carries its details, so the chip shows live (demo labelled) before any reload", () => {
    const running = streamedToolDetails({ details: { ...details, demo: true, status: "running", search: undefined } });
    expect(running).toMatchObject({ status: "running", demo: true });
    expect(renderToStaticMarkup(createElement(LeadChip, { decision: running!, status: "streaming", content: "" }))).toContain("Demo reply from Grok 4.7");
    expect(streamedToolDetails({})).toBeUndefined();
    expect(streamedToolDetails({ details: { version: ORBIT_TOOLS.version, modelId: "xai-default" } })).toBeUndefined(); // malformed
  });
  it("a stopped or cut-off tool reply says it didn't finish, live as after a reload", () => {
    expect(renderToStaticMarkup(createElement(ToolPartialNote, { last: true, disabled: false, onContinue: () => {} })).replace(/&#x27;/g, "'")).toContain(TOOL_TEXT.notFinished);
    const cut = renderToStaticMarkup(createElement(ToolPartialNote, { finishReason: "length", last: true, disabled: false, onContinue: () => {} }));
    expect(cut).toContain("reached its length limit");
    expect(cut).toMatch(/<button[^>]*class="[^"]*min-h-11[^"]*min-w-11[^"]*"[^>]*>Continue<\/button>/);
    expect(renderToStaticMarkup(createElement(ToolPartialNote, { finishReason: "length", last: false, disabled: false, onContinue: () => {} }))).not.toContain("Continue");
  });
  it("Continue stays on the tool path: it sends \"Continue\", asks the server to continue, and never forces a search", () => {
    const body = orbitRequestBody({ content: CONTINUE_TEXT, thinkingLevel: "auto", startQuiz: false, attachmentIds: [], conversationId: "c", web: true, continueReply: true });
    expect(body).toEqual({ content: "Continue", startQuiz: false, conversationId: "c", continueReply: true });
  });
  it("a reloaded cut-off reply shows the length note and Continue from its saved details (review round 2)", () => {
    const saved = { orbit_details: { ...details, status: "partial" as const, search: undefined, finishReason: "length" as const } };
    expect(toolFinishReason(saved)).toBe("length");
    const reloaded = renderToStaticMarkup(createElement(ToolPartialNote, { finishReason: toolFinishReason(saved), last: true, disabled: false, onContinue: () => {} }));
    expect(reloaded).toContain("This answer reached its length limit.");
    expect(reloaded).toMatch(/<button[^>]*>Continue<\/button>/);
    expect(toolFinishReason({ finishReason: "length", orbit_details: details })).toBe("length"); // live stream reason
    expect(toolFinishReason({ orbit_details: details })).toBeUndefined(); // an older record: "didn't finish", no Continue
  });
  it("turning off Search the web keeps focus on the message box", () => {
    const setOn = vi.fn(), box = { focus: vi.fn() };
    turnOffSearch(setOn, box);
    expect(setOn).toHaveBeenCalledWith(false);
    expect(box.focus).toHaveBeenCalledTimes(1);
  });
  it("says search isn't set up; there is no \"answered without searching\" state any more (fix round 6)", () => {
    expect(SEARCH_STATE_TEXT).not.toHaveProperty("not_used");
    expect(SEARCH_STATE_TEXT.unavailable).toBe(TOOL_TEXT.notSetUp);
  });
});

describe("fix round 6: the free rule only suggests search", () => {
  it("suggests on a rule match while Search the web is off, and never when it's on, busy or empty", () => {
    expect(suggestSearch({ input: "What is in the news today?", searchOn: false })).toBe(true);
    expect(suggestSearch({ input: "What is in the news today?", searchOn: true })).toBe(false);
    expect(suggestSearch({ input: "What is in the news today?", searchOn: false, disabled: true })).toBe(false);
    expect(suggestSearch({ input: "Explain binary search", searchOn: false })).toBe(false);
    expect(suggestSearch({ input: "check my draft online for grammar", searchOn: false })).toBe(false);
    expect(suggestSearch({ input: "   ", searchOn: false })).toBe(false);
  });
  it("is a real button with a 44px target, its words as its name, and Orbit's tokens", () => {
    const html = renderToStaticMarkup(createElement(SearchSuggestion, { onAccept: noop }));
    expect(html).toMatch(/^<button type="button"[^>]*class="[^"]*min-h-11[^"]*"/);
    expect(html).toContain(SEARCH_SUGGESTION_TEXT);
    expect(html).toMatch(/border-line bg-surface-200[^"]*text-ink/);
    expect(html).toMatch(/focus-visible:ring-brand/);
    expect(html).toMatch(/<svg[^>]*aria-hidden/);
  });
  // Review round 4 (tester R7-1): accepting is for this message only. The setter passed is the one-message state
  // (searchOnce), never the standing Search the web choice; the next tests check what the send carries.
  it("accepting turns search on for this message only and keeps focus on the message box", () => {
    const setOnce = vi.fn(), box = { focus: vi.fn() };
    acceptSearchSuggestion(setOnce, "  Latest news on synthetic topic \n", box);
    expect(setOnce).toHaveBeenCalledWith("Latest news on synthetic topic"); // the text it was accepted for, trimmed
    expect(box.focus).toHaveBeenCalledTimes(1);
  });
  it("the Tavily privacy line shows only once Search the web is on", () => {
    const ai = { label: "Grok 4.7", company: "xAI" };
    expect(renderToStaticMarkup(createElement(SearchPrivacyNote, { on: false, ai }))).toBe("");
    expect(renderToStaticMarkup(createElement(SearchPrivacyNote, { on: true, ai }))).toContain("Search words go to Tavily");
  });
});

describe("review round 4: an accepted suggestion searches one message; the search status is truthful", () => {
  const off = { searchOn: false, searchOnce: false, quizStart: false, continueReply: false };
  it("accept → the send carries web: true → once the server accepts it, the next send carries no web", () => {
    let once: string | null = "Latest news on synthetic topic"; // accepted
    expect(searchForSend({ ...off, searchOnce: once !== null })).toBe(true);
    once = searchOnceAfterSend(once, { carriedWeb: true, accepted: true });
    expect(once).toBeNull();
    expect(searchForSend({ ...off, searchOnce: once !== null })).toBe(false);
    expect(orbitRequestBody({ content: "Explain that more simply", thinkingLevel: DEFAULT_THINKING_LEVEL, startQuiz: false, attachmentIds: [], conversationId: "c1", web: searchForSend({ ...off, searchOnce: once !== null }) })).not.toHaveProperty("web");
  });
  it("a send that fails before the server accepts it keeps the one-message search, so Send searches again", () => {
    expect(searchOnceAfterSend("Latest news", { carriedWeb: true, accepted: false })).toBe("Latest news");
  });
  it("a send that didn't carry it (Continue, quiz start) doesn't use it up", () => {
    expect(searchOnceAfterSend("Latest news", { carriedWeb: false, accepted: true })).toBe("Latest news");
  });
  it("Tools → Search the web stays on after a send; it isn't the one-message state", () => {
    expect(searchForSend({ ...off, searchOn: true })).toBe(true);
    expect(searchOnceAfterSend(null, { carriedWeb: true, accepted: true })).toBeNull();
    expect(searchForSend({ ...off, searchOn: true })).toBe(true); // still on for the next message
  });
  it("Continue and a quiz start never carry web", () => {
    for (const state of [{ searchOn: true, searchOnce: false }, { searchOn: false, searchOnce: true }, { searchOn: true, searchOnce: true }]) {
      expect(searchForSend({ ...off, ...state, continueReply: true })).toBe(false);
      expect(searchForSend({ ...off, ...state, quizStart: true })).toBe(false);
    }
  });
  it("the this-message chip has a 44px × with a clear name and Orbit's tokens", () => {
    const html = renderToStaticMarkup(createElement(SearchChip, { label: SEARCH_ONCE_TEXT, removeLabel: "Don't search the web for this message", onRemove: noop }));
    expect(html).toContain("Search the web: this message");
    expect(html).toMatch(/<button type="button" aria-label="Don&#x27;t search the web for this message" class="[^"]*h-11 w-11[^"]*focus-visible:ring-brand/);
    expect(html).toMatch(/border-line bg-surface-200[^"]*text-ink/);
  });
  it("cancelling the this-message search keeps focus on the message box", () => {
    const setOnce = vi.fn(), box = { focus: vi.fn() };
    turnOffSearch(() => setOnce(null), box); // as the composer's × does
    expect(setOnce).toHaveBeenCalledWith(null);
    expect(box.focus).toHaveBeenCalledTimes(1);
  });
  it("shows \"Searching the web…\" from send until the answer starts only when a live send carries web", () => {
    expect(startingPhase({ web: true, live: true })).toBe("tool_searching");
    expect(startingPhase({ web: true, live: false })).toBe("preparing"); // demo: no search runs
    expect(startingPhase({ web: false, live: true })).toBe("preparing"); // plain, Continue or quiz start
    expect(startingPhase({ web: true, live: undefined })).toBe("preparing"); // usage not loaded yet
  });
});

describe("tester R8-1, R9-1: the one-message search belongs to the exact text it was accepted for", () => {
  const off = { searchOn: false, searchOnce: false, quizStart: false, continueReply: false };
  const accepted = "Latest news on synthetic topic";
  const sends = (once: string | null) => searchForSend({ ...off, searchOnce: once !== null });
  it("emptying the box clears it, so the next unrelated text isn't searched", () => {
    expect(searchOnceAfterEdit(accepted, { text: "", replaced: false })).toBeNull();
    expect(searchOnceAfterEdit(accepted, { text: "  \n\t", replaced: false })).toBeNull();
    const once = searchOnceAfterEdit(searchOnceAfterEdit(accepted, { text: "", replaced: false }), { text: "Synthetic essay draft", replaced: false });
    expect(once).toBeNull();
    expect(sends(once)).toBe(false);
  });
  it("a starter (or any programmatic replace) clears it", () => {
    expect(searchOnceAfterEdit(accepted, { text: "Make me a study plan", replaced: true })).toBeNull();
  });
  it("select-all then paste (or typing over) different text clears it, so the new text isn't searched", () => {
    const once = searchOnceAfterEdit(accepted, { text: "Synthetic essay draft: my personal reflection on…", replaced: false });
    expect(once).toBeNull();
    expect(sends(once)).toBe(false);
    expect(searchOnceAfterEdit(accepted, { text: "L", replaced: false })).toBeNull(); // typed over, first key
  });
  it("typing more of the same message keeps it", () => {
    const once = searchOnceAfterEdit(accepted, { text: `${accepted}, and more`, replaced: false });
    expect(once).toBe(accepted);
    expect(sends(once)).toBe(true);
    expect(searchOnceAfterEdit(accepted, { text: `${accepted} `, replaced: false })).toBe(accepted); // trailing space
  });
  it("deleting characters from the end of the accepted text clears it", () => {
    expect(searchOnceAfterEdit(accepted, { text: accepted.slice(0, -3), replaced: false })).toBeNull();
  });
  it("never turns it on, and a failed send still keeps it", () => {
    expect(searchOnceAfterEdit(null, { text: "anything", replaced: false })).toBeNull();
    expect(searchOnceAfterSend(accepted, { carriedWeb: true, accepted: false })).toBe(accepted);
    // the failed-send restore puts back the same text, so editing on from it keeps the search
    expect(searchOnceAfterEdit(accepted, { text: `${accepted}?`, replaced: false })).toBe(accepted);
  });
});

describe("review round 5: a tapped Related question never takes the one-message search", () => {
  const off = { searchOn: false, searchOnce: false, quizStart: false, continueReply: false };
  it("a Related question with only a one-message search accepted carries no web, and the search stays for the typed text", () => {
    let once: string | null = "Latest news on synthetic topic";
    const web = searchForSend({ ...off, searchOnce: once !== null, related: true });
    expect(web).toBe(false);
    once = searchOnceAfterSend(once, { carriedWeb: web, accepted: true });
    expect(once).toBe("Latest news on synthetic topic");
    expect(searchForSend({ ...off, searchOnce: once !== null })).toBe(true); // the typed text still searches
  });
  it("Tools → Search the web still applies to a Related question, without using up the one-message search", () => {
    const related = true;
    const web = searchForSend({ ...off, searchOn: true, searchOnce: true, related });
    expect(web).toBe(true);
    expect(searchOnceAfterSend("Latest news", { carriedWeb: web && !related, accepted: true })).toBe("Latest news"); // as send() passes it
    expect(searchForSend({ ...off, searchOn: true, related: true })).toBe(true);
  });
});
