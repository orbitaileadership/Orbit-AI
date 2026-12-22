// #146 PR 8a: Run Python and the computer folder on the Orbit screen. Pure helpers and rendered markup only; synthetic
// data, no network, no model call.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  callsAllowed, composerSuggestion, exclusiveCourseTools, FilesPrivacyNote, FOLDER_MEMORY_TEXT, hasDataFile, MEMORY_FILE_TEXT, orbitRequestBody,
  orbitRunBody, PythonSuggestion, pythonForSend, readersText, searchOnceAfterEdit, searchOnceAfterSend, suggestPython, TOOL_TEXT, toolErrorText,
  TOOLS_COURSE_TEXT, toolStepPhase, usedFolder, voiceButtonState, VOICE_TOOLS_TEXT, ReplyEndNote, ToolChip, noRoomText, talkButtonMode,
} from "./orbit-chat";
import { FolderActivity } from "./folder-activity";
import { PYTHON_TEXT } from "./orbit-tools";
import { ORBIT_TOOLS } from "@/config/orbit";

const sonnet = { label: "Claude Sonnet 5.5", company: "Anthropic" }, grok = { label: "Grok 4.7", company: "xAI" };
const folderReply = { role: "assistant", orbit_details: { version: ORBIT_TOOLS.version, modelId: "xai-default", provider: "xai", demo: true, tools: ["folder"], status: "complete", rounds: 1, waiting: [], notices: [] } };

describe("Run Python for this? (items 12, 39)", () => {
  it("shows for a data file or a clear calculate, plot or run-code ask, and never while Run Python is on", () => {
    expect(suggestPython({ input: "", pythonOn: false, dataFile: true })).toBe(true);
    expect(suggestPython({ input: "Plot this data for me", pythonOn: false, dataFile: false })).toBe(true);
    expect(suggestPython({ input: "Explain graph theory", pythonOn: false, dataFile: false })).toBe(false);
    expect(suggestPython({ input: "Plot this data for me", pythonOn: true, dataFile: true })).toBe(false);
    expect(suggestPython({ input: "Plot this data for me", pythonOn: false, dataFile: true, disabled: true })).toBe(false);
  });
  it("only one suggestion at a time: Python wins with a data file, search otherwise", () => {
    expect(composerSuggestion({ python: true, search: true, dataFile: true })).toBe("python");
    expect(composerSuggestion({ python: true, search: true, dataFile: false })).toBe("search");
    expect(composerSuggestion({ python: true, search: false, dataFile: false })).toBe("python");
    expect(composerSuggestion({ python: false, search: false, dataFile: true })).toBeNull();
  });
  it("is one labelled 44px button", () => {
    const html = renderToStaticMarkup(createElement(PythonSuggestion, { onAccept: () => {} }));
    expect(html).toContain(PYTHON_TEXT.suggestion);
    expect(html).toContain("min-h-11");
  });
  it("an accepted suggestion is for this message only: it clears like search's when the box is emptied or replaced", () => {
    expect(searchOnceAfterEdit("Plot this", { text: "Plot this data", replaced: false })).toBe("Plot this");
    expect(searchOnceAfterEdit("Plot this", { text: "", replaced: false })).toBeNull();
    expect(searchOnceAfterEdit("Plot this", { text: "Plot this", replaced: true })).toBeNull();
    expect(searchOnceAfterSend("Plot this", { carriedWeb: true, accepted: true })).toBeNull();
    expect(searchOnceAfterSend("Plot this", { carriedWeb: true, accepted: false })).toBe("Plot this");
  });
  it("a send carries code: true only as chosen, never on Continue, a quiz start or voice", () => {
    const base = { pythonOn: false, pythonOnce: false, quizStart: false, continueReply: false };
    expect(pythonForSend(base)).toBe(false);
    expect(pythonForSend({ ...base, pythonOn: true })).toBe(true);
    expect(pythonForSend({ ...base, pythonOnce: true })).toBe(true);
    expect(pythonForSend({ ...base, pythonOnce: true, related: true })).toBe(false);
    expect(pythonForSend({ ...base, pythonOn: true, related: true })).toBe(true);
    for (const off of [{ continueReply: true }, { quizStart: true }, { voice: true }]) expect(pythonForSend({ ...base, pythonOn: true, ...off })).toBe(false);
  });
  it("finds data files Python can read", () => {
    expect(hasDataFile([{ name: "marks.csv", status: "ready" }])).toBe(true);
    expect(hasDataFile([{ name: "marks.csv", status: "failed" }, { name: "essay.pdf", status: "ready" }])).toBe(false);
  });
});

describe("what goes to the server (items 1, 14)", () => {
  const base = { content: "Plot my marks", thinkingLevel: "auto" as const, startQuiz: false, attachmentIds: [], conversationId: "c1" };
  it("sends Python and the folder's name only when chosen, and never with voice or Continue", () => {
    expect(orbitRequestBody(base)).not.toHaveProperty("code");
    expect(orbitRequestBody(base)).not.toHaveProperty("folder");
    expect(orbitRequestBody({ ...base, code: true, folder: "Synthetic notes" })).toMatchObject({ code: true, folder: { name: "Synthetic notes" } });
    expect(orbitRequestBody({ ...base, code: true, folder: "Synthetic notes", voice: true })).not.toHaveProperty("code");
    expect(orbitRequestBody({ ...base, code: true, folder: "Synthetic notes", continueReply: true })).not.toHaveProperty("folder");
  });
  it("a round sends the results and nothing new", () => {
    const steps = [{ text: "", calls: [{ id: "p1", name: "run_python", args: { code: "print(1)" } }], results: [{ id: "p1", name: "run_python", output: "1", status: "ok" as const }] }];
    expect(orbitRunBody({ conversationId: "c1", replyId: "r1", steps, code: true, folder: null, thinkingLevel: "auto" })).toEqual({ conversationId: "c1", run: { replyId: "r1", steps }, code: true });
    expect(orbitRunBody({ conversationId: "c1", replyId: "r1", steps, code: false, folder: "Notes", thinkingLevel: "high" })).toEqual({ conversationId: "c1", run: { replyId: "r1", steps }, folder: { name: "Notes" }, thinkingLevel: "high" });
  });
  it("only runs calls to tools this send chose", () => {
    expect(callsAllowed([{ name: "run_python" }], { code: true, folder: false })).toBe(true);
    expect(callsAllowed([{ name: "list_files" }], { code: true, folder: false })).toBe(false);
    expect(callsAllowed([{ name: "web_search" }], { code: true, folder: true })).toBe(false);
    expect(callsAllowed([], { code: true, folder: true })).toBe(false);
    expect(toolStepPhase([{ name: "list_files" }, { name: "run_python" }])).toBe("tool_python");
    expect(toolStepPhase([{ name: "read_file" }])).toBe("tool_folder");
  });
});

describe("course-only, voice and the folder chat rules (items 25, 26, 53, 54)", () => {
  it("course-only and Run Python or the folder are never on together, and the note says what was turned off", () => {
    expect(exclusiveCourseTools({ courseOnly: false, pythonOn: true, pythonOnce: false, folderOn: true }, { courseOnly: true }))
      .toEqual({ courseOnly: true, pythonOn: false, clearPythonOnce: true, folderOn: false, note: TOOLS_COURSE_TEXT.toolsOff });
    expect(exclusiveCourseTools({ courseOnly: true, pythonOn: false, pythonOnce: false, folderOn: false }, { pythonOn: true })).toMatchObject({ courseOnly: false, pythonOn: true, note: TOOLS_COURSE_TEXT.courseOff });
    expect(exclusiveCourseTools({ courseOnly: true, pythonOn: false, pythonOnce: false, folderOn: false }, { folderOn: true })).toMatchObject({ courseOnly: false, folderOn: true });
    expect(exclusiveCourseTools({ courseOnly: false, pythonOn: true, pythonOnce: false, folderOn: false }, { pythonOn: false })).toMatchObject({ pythonOn: false, note: "" });
  });
  it("Talk with Orbit is disabled, with its reason, while Python or the folder is on or in a folder chat", () => {
    expect(voiceButtonState({ supported: true, busy: false, loading: false, quiz: false, dictation: "idle", tools: true })).toEqual({ show: true, disabled: true, reason: VOICE_TOOLS_TEXT });
    expect(voiceButtonState({ supported: true, busy: false, loading: false, quiz: false, dictation: "idle" })).toEqual({ show: true, disabled: false, reason: null });
  });
  it("a chat is a folder chat only when a saved reply used the folder", () => {
    expect(usedFolder([folderReply])).toBe(true);
    expect(usedFolder([{ ...folderReply, orbit_details: { ...folderReply.orbit_details, tools: ["run_python"] } }])).toBe(false);
    expect(usedFolder([{ role: "assistant", orbit_details: null }, { role: "user", orbit_details: folderReply.orbit_details }])).toBe(false);
  });
  it("names more than one AI company for files or apps, and says no memory is saved from folder chats", () => {
    expect(readersText([grok, sonnet], true)).toBe("More than one AI has read files or apps in this chat: Grok 4.7 (xAI), Claude Sonnet 5.5 (Anthropic).");
    expect(readersText([grok, sonnet])).toBe("More than one AI has read files in this chat: Grok 4.7 (xAI), Claude Sonnet 5.5 (Anthropic).");
    const html = renderToStaticMarkup(createElement(FilesPrivacyNote, { ai: grok, pages: false, readers: [grok, sonnet], memory: true, folder: { memory: true } }));
    expect(html).toContain("One AI reads this: Grok 4.7 (xAI).");
    expect(html).toContain("files or apps");
    expect(html).toContain(FOLDER_MEMORY_TEXT.replace("'", "&#x27;"));
    expect(html).not.toContain(MEMORY_FILE_TEXT); // no memory is saved from this chat at all
    expect(renderToStaticMarkup(createElement(FilesPrivacyNote, { ai: grok, pages: false, readers: [], memory: true }))).toContain(MEMORY_FILE_TEXT);
  });
});

describe("error states in plain words (item 41)", () => {
  it.each([
    ["tools_quiz_chat", "aren't available in quiz chats"],
    ["course_only_tools", "can't be used with Only my course material"],
    ["voice_tools", "Voice isn't available"],
    ["orbit_tool_unavailable", TOOL_TEXT.unavailable],
    ["orbit_turn_budget", TOOL_TEXT.noRoom],
    ["orbit_call_limit", TOOL_TEXT.noRoom],
    ["budget", TOOL_TEXT.allowance],
    ["not_signed_in", TOOL_TEXT.signIn],
    ["timeout", TOOL_TEXT.timeout],
    ["orbit_call_failed", TOOL_TEXT.couldntFinish],
  ])("%s", (code, text) => expect(toolErrorText(code)).toContain(text));
});

describe("the folder belongs to one student (item 29)", async () => {
  const { vi } = await import("vitest");
  it("reads the folder and its setting only after this browser's data is claimed for this student", async () => {
    vi.resetModules();
    const order: string[] = [];
    vi.doMock("@/lib/browser-data", () => ({ claimBrowserData: vi.fn(async (id: string) => { await Promise.resolve(); order.push(`claim:${id}`); }) }));
    vi.doMock("@/lib/folder/browser-fs", async orig => ({ ...await orig<typeof import("@/lib/folder/browser-fs")>(),
      loadApprovalMode: () => { order.push("approval"); return "edits"; },
      loadFolder: async () => { order.push("folder"); return { name: "Synthetic notes", handle: {} as FileSystemDirectoryHandle }; },
      permission: async (_h: unknown, ask: boolean) => { order.push(`permission:${ask}`); return "granted"; } }));
    const { loadOrbitFolder } = await import("./orbit-chat");
    expect(await loadOrbitFolder("student-b")).toMatchObject({ approvalMode: "edits", link: { name: "Synthetic notes" }, online: true });
    expect(order).toEqual(["claim:student-b", "approval", "folder", "permission:false"]);
    vi.doUnmock("@/lib/browser-data"); vi.doUnmock("@/lib/folder/browser-fs");
  });
});

describe("review and tester round 1 (items 8, 42; tester bugs 2-5)", () => {
  const waiting = { version: ORBIT_TOOLS.version, modelId: "xai-default", provider: "xai" as const, demo: false, tools: ["run_python" as const], status: "waiting" as const, rounds: 1,
    waiting: [{ id: "call_py_1", name: "run_python" as const, argsHash: "a".repeat(64) }], notices: [] };
  const note = (m: Parameters<typeof ReplyEndNote>[0]["message"]) => renderToStaticMarkup(createElement(ReplyEndNote, { message: m, last: true, disabled: false, onContinue: () => {} })).replace(/&#x27;/g, "'");
  it("a reloaded waiting reply (closed tab mid-round) shows \"This answer didn't finish.\" with no Continue", () => {
    const html = note({ status: "partial", content: "Let me check.", orbit_details: waiting });
    expect(html).toContain(TOOL_TEXT.notFinished);
    expect(html).not.toContain("Continue");
  });
  it("a tool reply saved as an error with its text kept (a failed or timed-out round) also says it didn't finish", () => {
    expect(note({ status: "error", content: "Let me check.", orbit_details: { ...waiting, status: "failed", waiting: [] } })).toContain(TOOL_TEXT.notFinished);
    expect(note({ status: "complete", content: "The mean is 4.", orbit_details: { ...waiting, status: "complete", waiting: [] } })).toBe("");
    expect(note({ status: "partial", content: "Plain", orbit_details: null })).toContain("[Incomplete answer]");
  });
  it("the chip says Answering only while the reply is being written", () => {
    const chip = (status: string) => renderToStaticMarkup(createElement(ToolChip, { details: waiting, status }));
    expect(chip("streaming")).toContain("Answering: Grok 4.7");
    expect(chip("partial")).toContain("Partly answered by Grok 4.7");
    expect(chip("error")).toContain("Partly answered by Grok 4.7");
    expect(chip("complete")).toContain("Answered by Grok 4.7");
  });
  it("review round 2: an error reply that wrote nothing doesn't say it was partly answered", () => {
    const chip = (status: string, content: string) => renderToStaticMarkup(createElement(ToolChip, { details: waiting, status, content }));
    expect(chip("error", "")).toContain("No answer from Grok 4.7");
    expect(chip("error", "  ")).not.toContain("Partly answered");
    expect(chip("error", "Let me check.")).toContain("Partly answered by Grok 4.7");
    expect(chip("partial", "")).toContain("Partly answered by Grok 4.7");
  });
  it("tester round 2 (bug 6): a refused Python or folder round says Orbit couldn't finish, not to check files", () => {
    const py = { search: false, python: true, folder: false }, folder = { search: false, python: false, folder: true };
    expect(toolErrorText("bad_request", false, py)).toBe(TOOL_TEXT.couldntFinish);
    expect(toolErrorText("bad_request", false, folder)).toBe(TOOL_TEXT.couldntFinish);
    // A later round of a reply with data files attached is still not about the files.
    expect(toolErrorText("bad_request", true, py, true)).toBe(TOOL_TEXT.couldntFinish);
    // The first send with files keeps the files advice; a search turn keeps today's words.
    expect(toolErrorText("bad_request", true, py)).toMatch(/attached files/);
    expect(toolErrorText("bad_request")).toMatch(/attached files/);
  });
  it("the no-room advice names only the tools that were on", () => {
    expect(noRoomText({ search: false, python: true, folder: false })).toBe(`${TOOL_TEXT.noRoom} Try a shorter question, or turn off Run Python.`);
    expect(noRoomText({ search: false, python: true, folder: true })).toBe(`${TOOL_TEXT.noRoom} Try a shorter question, or turn off Run Python or Folder.`);
    expect(noRoomText({ search: true, python: false, folder: true })).toBe(`${TOOL_TEXT.noRoom} Try a shorter question, or turn off Search the web or Folder.`);
    expect(noRoomText({ search: false, python: false, folder: false })).toBe(`${TOOL_TEXT.noRoom} Try a shorter question.`);
    for (const code of ["orbit_turn_budget", "orbit_call_limit"]) expect(toolErrorText(code, false, { search: false, python: true, folder: false })).not.toContain("Search the web");
  });
  it("Talk with Orbit, off for a reason, stays tappable so the reason can show; while busy it is plainly disabled", () => {
    const off = voiceButtonState({ supported: true, busy: false, loading: false, quiz: false, dictation: "idle", tools: true });
    expect(talkButtonMode(off, { busy: false, loading: false, dictating: false })).toEqual({ disabled: false, ariaDisabled: true });
    const busy = voiceButtonState({ supported: true, busy: true, loading: false, quiz: false, dictation: "idle", tools: true });
    expect(talkButtonMode(busy, { busy: true, loading: false, dictating: false })).toEqual({ disabled: true, ariaDisabled: false });
    const on = voiceButtonState({ supported: true, busy: false, loading: false, quiz: false, dictation: "idle" });
    expect(talkButtonMode(on, { busy: false, loading: false, dictating: false })).toEqual({ disabled: false, ariaDisabled: false });
  });
  it("a folder change card's Apply and Skip, and the steps toggle, are 44px targets", () => {
    const html = renderToStaticMarkup(createElement(FolderActivity, { onDecide: () => {}, items: [
      { id: "a1", name: "list_files", label: "Listed your folder", status: "ok" },
      { id: "a2", name: "write_file", label: "Write notes.md", status: "waiting", detail: "Creates notes.md" },
    ] }));
    for (const label of ["Apply", "Skip"]) expect(html).toMatch(new RegExp(`<button[^>]*class="[^"]*min-h-11[^"]*"[^>]*>${label}</button>`));
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*class="[^"]*min-h-11/);
  });
});
