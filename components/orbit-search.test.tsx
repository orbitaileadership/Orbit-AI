// #146 PR 6: the Search the web item, the tool chip and the plain words a tool turn uses. Pure render, no network.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { ORBIT_TOOLS } from "@/config/orbit";
import { OrbitTools, SEARCH_HINT_OFF, SEARCH_HINT_ON } from "./orbit-tools";
import { CONTINUE_TEXT, LeadChip, toolFinishReason, orbitContinuationBody, orbitRequestBody, SEARCH_STATE_TEXT, searchPrivacyText, spokenAnswer, streamedToolDetails, TOOL_NOTICE_TEXT, TOOL_TEXT, ToolChip, toolErrorText, ToolPartialNote, turnOffSearch } from "./orbit-chat";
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
  it("sends web only when the student turned search on, and continuations carry only the run", () => {
    expect(orbitRequestBody({ content: "Hi", thinkingLevel: "auto", startQuiz: false, attachmentIds: [], conversationId: null })).not.toHaveProperty("web");
    expect(orbitContinuationBody({ conversationId: "c", replyId: "r", steps: [], thinkingLevel: "auto", web: false })).toEqual({ conversationId: "c", run: { replyId: "r", steps: [] } });
    expect(orbitContinuationBody({ conversationId: "c", replyId: "r", steps: [], thinkingLevel: "high", web: true })).toMatchObject({ thinkingLevel: "high", web: true });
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
  it("says so when the AI answered without searching", () => {
    expect(SEARCH_STATE_TEXT.not_used).toBe("Orbit answered without searching the web.");
    expect(SEARCH_STATE_TEXT.unavailable).toBe(TOOL_TEXT.notSetUp);
  });
});
