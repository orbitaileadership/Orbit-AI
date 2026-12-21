// #146 PR 7a: files and images in Orbit, as the student sees them. Pure render and pure helpers, no network.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ORBIT, ORBIT_TOOLS } from "@/config/orbit";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { FileChip } from "./file-chip";
import { OrbitTools } from "./orbit-tools";
import {
  canSend, dragHasFiles, ERRORS_FOR_TEST, FILE_LIMIT_TEXT, FILES_TOO_BIG_TEXT, FilesPrivacyNote, filesPrivacyText, MEMORY_FILE_TEXT, NO_FILE_AI_TEXT, NO_PAGE_AI_TEXT,
  OrbitChat, orbitRequestBody, pageRanges, pagesReadText, pasteAction, readersText, TOO_LONG_TEXT, TOOL_NOTICE_TEXT, TOOL_TEXT, toolErrorText, DISCLOSURE,
  blockFileDrop, fileDropHandlers, filesPreviewQuery, lostFileSendAction, MAYBE_SAVED_TEXT, newChatTitle, QUIZ_FILE_TEXT, SAVED_CHAT_OPENED_TEXT,
  acceptSubmit, chipsToRestore, ComposerAction, DROP_TEXT, dropOverlayText,
} from "./orbit-chat";

const grok = { label: "Grok 4.7", company: "xAI" }, claude = { label: "Claude Sonnet 5.5", company: "Anthropic" };

describe("privacy lines (D)", () => {
  it("names the one AI the server would use, or says none can read it", () => {
    expect(filesPrivacyText(grok, false)).toBe("One AI reads this: Grok 4.7 (xAI).");
    expect(filesPrivacyText(claude, true)).toBe("One AI reads this: Claude Sonnet 5.5 (Anthropic).");
    expect(filesPrivacyText(null, true)).toBe(NO_PAGE_AI_TEXT);
    expect(NO_PAGE_AI_TEXT).toBe("No AI can read all of this right now: scanned pages. Remove it or try again later.");
    expect(filesPrivacyText(null, false)).toBe(NO_FILE_AI_TEXT);
  });
  it("discloses more than one AI company in a chat, only when true", () => {
    expect(readersText([grok])).toBeNull();
    expect(readersText([grok, claude])).toBe("More than one AI has read files in this chat: Grok 4.7 (xAI), Claude Sonnet 5.5 (Anthropic).");
  });
  it("renders the lines at 16px, announced, with the memory note only when asked", () => {
    const html = renderToStaticMarkup(createElement(FilesPrivacyNote, { ai: grok, pages: false, readers: [grok, claude], memory: true }));
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("text-[16px]");
    expect(html).toContain("One AI reads this: Grok 4.7 (xAI).");
    expect(html).toContain("More than one AI has read files in this chat");
    expect(html).toContain(MEMORY_FILE_TEXT);
    expect(MEMORY_FILE_TEXT).toBe("Orbit may remember facts from this file and use them in other chats.");
    expect(renderToStaticMarkup(createElement(FilesPrivacyNote, { ai: grok, pages: false, readers: [], memory: false }))).not.toContain(MEMORY_FILE_TEXT);
  });
  it("keeps the always-visible line and drops the old 'use ChatGPT…' text", () => {
    const html = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn() }));
    expect(html).toContain(DISCLOSURE);
    expect(html).not.toMatch(/use ChatGPT, Claude, Gemini or Grok/);
    expect(html).not.toContain("parts of it go to the AIs that answer");
  });
});

describe("composer (E)", () => {
  const html = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn() }));
  it("the box's limit matches the server's 5,000-token check (about 15,000 characters)", () => {
    expect(ORBIT.messageChars).toBe(15_000);
    expect(Math.ceil(ORBIT.messageChars / 3) + 4).toBeLessThanOrEqual(5_004);
    expect(html).toContain(`maxLength="${ORBIT.messageChars}"`);
    expect(html).not.toContain('maxLength="24000"');
  });
  it("the file picker has a name", () => expect(html).toContain('aria-label="Add files or images"'));
  it("paste: a screenshot attaches, ordinary text pastes, too-long text warns", () => {
    expect(pasteAction({ files: 1, text: "", length: 0, selected: 0 })).toBe("files");
    expect(pasteAction({ files: 0, text: "hello", length: 10, selected: 0 })).toBe("text");
    expect(pasteAction({ files: 0, text: "x".repeat(ORBIT.messageChars), length: 1, selected: 0 })).toBe("too_long");
    expect(pasteAction({ files: 0, text: "x".repeat(10), length: ORBIT.messageChars, selected: 10 })).toBe("text"); // replaces the selection
    expect(TOO_LONG_TEXT).toContain("15,000");
  });
  it("drop: only a drag carrying files shows the drop area", () => {
    expect(dragHasFiles(["Files"])).toBe(true);
    expect(dragHasFiles(["text/plain", "text/uri-list"])).toBe(false);
  });
  it("send: text, or files with no text; never while uploading or loading", () => {
    expect(canSend({ input: "", files: 0, loading: false, uploading: false })).toBe(false);
    expect(canSend({ input: "", files: 1, loading: false, uploading: false })).toBe(true);
    expect(canSend({ input: "Hi", files: 0, loading: false, uploading: false })).toBe(true);
    expect(canSend({ input: "", files: 1, loading: false, uploading: true })).toBe(false);
    expect(canSend({ input: "Hi", files: 0, loading: true, uploading: false })).toBe(false);
  });
  it("an empty message with files is sent with its files", () => {
    expect(orbitRequestBody({ content: "", thinkingLevel: "auto", startQuiz: false, attachmentIds: ["f1"], conversationId: null })).toEqual({ content: "", startQuiz: false, attachmentIds: ["f1"] });
  });
  it("3 files a message, said plainly", () => {
    expect(ORBIT.maxAttachments).toBe(3);
    expect(FILE_LIMIT_TEXT).toBe("Orbit takes up to 3 files per message. Send these first, then add more.");
  });
  it("Tools says images and scanned PDFs can be added", () => {
    const tools = renderToStaticMarkup(createElement(OrbitTools, { onAddFiles: () => {}, addFilesHint: "Up to 3 files: documents, PDFs (scanned too) or images. You can also paste or drop them", canAddFiles: true, course: null, thinking: DEFAULT_THINKING_LEVEL, onThinking: () => {}, defaultOpen: true }));
    expect(tools).toContain("images");
  });
});

describe("file chips (E26)", () => {
  it("Orbit's chip: 44px remove with a name and focus ring; state in the accessible text", () => {
    const html = renderToStaticMarkup(createElement(FileChip, { name: "lecture.pdf", kind: "document", state: "needs_ocr", detail: "Scanned · 2 pages · read as page images", touch: true, onOpen: () => {}, onRemove: () => {} }));
    expect(html).toContain('aria-label="Remove lecture.pdf"');
    expect(html).toContain("h-11 w-11");
    expect(html).toContain("focus-visible:ring-2");
    expect(html).toContain("data-orbit-file-remove");
    expect(html).toContain("lecture.pdf: Scanned · 2 pages · read as page images");
  });
  it("the four chats' chip is unchanged (small remove, no marker)", () => {
    const html = renderToStaticMarkup(createElement(FileChip, { name: "a.pdf", state: "ready", onRemove: () => {} }));
    expect(html).toContain("h-6 w-6");
    expect(html).not.toContain("data-orbit-file-remove");
  });
});

describe("what the answer says (C, E27, E28)", () => {
  it("names the file and the pages read and left out", () => {
    expect(pageRanges([1, 2, 3, 5, 7, 8])).toBe("1–3, 5, 7–8");
    expect(pagesReadText({ file: "scan.pdf", read: [1, 2, 3, 4, 5], skipped: [6, 7, 8] })).toBe("Orbit read pages 1–5 of scan.pdf, not pages 6–8. Ask about the others in another message.");
    expect(pagesReadText({ file: "scan.pdf", read: [1], skipped: [2] })).toBe("Orbit read page 1 of scan.pdf, not page 2. Ask about the others in another message.");
    expect(pagesReadText({ file: "scan.pdf", read: [], skipped: [9, 10] })).toContain("couldn't read pages 9–10 of scan.pdf");
  });
  it("partial reading is said plainly", () => expect(TOOL_NOTICE_TEXT.files_partial).toBe("Orbit read part of your files, not all of it."));
  it.each([
    ["not_signed_in", false, TOOL_TEXT.signIn],
    ["budget", true, TOOL_TEXT.allowance],
    ["orbit_turn_budget", true, FILES_TOO_BIG_TEXT],
    ["orbit_call_limit", true, FILES_TOO_BIG_TEXT],
    ["context_too_large", true, FILES_TOO_BIG_TEXT],
    ["orbit_files_unavailable", true, NO_PAGE_AI_TEXT],
    ["attachment_unavailable", true, ERRORS_FOR_TEST.attachment_unavailable],
    ["orbit_quiz_files", false, ERRORS_FOR_TEST.orbit_quiz_files],
    ["orbit_tool_unavailable", true, NO_FILE_AI_TEXT],
    ["orbit_tool_unavailable", false, TOOL_TEXT.unavailable],
  ] as const)("%s → plain words", (code, files, text) => expect(toolErrorText(code, files)).toBe(text));
  it("a search turn's budget refusal keeps its own words", () => expect(toolErrorText("orbit_turn_budget")).toContain("turn off Search the web"));
  it("the reply chip names the one AI that read the files", async () => {
    const { ToolChip } = await import("./orbit-chat");
    const html = renderToStaticMarkup(createElement(ToolChip, { details: { version: ORBIT_TOOLS.version, modelId: "anthropic-default", provider: "anthropic", demo: false, tools: [], status: "complete", rounds: 0, waiting: [], notices: [] }, status: "complete" }));
    expect(html).toContain("Answered by Claude Sonnet 5.5");
    expect(html).not.toContain("searched the web");
  });
});

// #146 PR 7a review round 1 (updater fix round 1).
describe("review round 1", () => {
  it("defect 2: a saved chat is always named in the preview query, so the server can tell a quiz chat", () => {
    expect(new URLSearchParams(filesPreviewQuery({ fileKey: "f1", active: "c1" })).get("conversationId")).toBe("c1");
    expect(new URLSearchParams(filesPreviewQuery({ fileKey: "f1", active: null })).has("conversationId")).toBe(false);
    expect(new URLSearchParams(filesPreviewQuery({ fileKey: "", active: "c1" })).has("ids")).toBe(false);
  });
  it("defect 2: in a quiz chat the line names no single AI, and an image or scan shows the quiz refusal before sending", () => {
    const text = renderToStaticMarkup(createElement(FilesPrivacyNote, { ai: null, pages: false, readers: [grok, claude], memory: false, quiz: { refused: false } }));
    expect(text).toContain(QUIZ_FILE_TEXT);
    expect(text).not.toContain("One AI reads this");
    expect(text).not.toContain("More than one AI");
    expect(text).not.toContain(NO_FILE_AI_TEXT);
    const refused = renderToStaticMarkup(createElement(FilesPrivacyNote, { ai: null, pages: false, readers: [], memory: false, quiz: { refused: true } }));
    expect(refused).toContain(ERRORS_FOR_TEST.orbit_quiz_files.replace(/'/g, "&#x27;"));
    expect(refused).not.toContain("One AI reads this");
  });
  it("defect 3: after Stop or a lost connection, the saved new chat is opened, or the chips are dropped, never left unsendable", () => {
    const known = new Set(["old"]), title = newChatTitle("Stop test question kappa", [{ name: "study-notes.txt" }]);
    const chats = [{ id: "new", title: "Stop test question kappa" }, { id: "old", title: "Stop test question kappa" }];
    expect(lostFileSendAction({ chats, known, title, preview: 404 })).toEqual({ kind: "open", id: "new" });
    // Not in the list yet, but the files are no longer free: drop the chips and say so.
    expect(lostFileSendAction({ chats: [chats[1]], known, title, preview: 404 })).toEqual({ kind: "drop" });
    expect(lostFileSendAction({ chats: null, known, title, preview: 404 })).toEqual({ kind: "drop" });
    // Two matching new chats: don't guess which one.
    expect(lostFileSendAction({ chats: [chats[0], { id: "new2", title }], known, title, preview: 200 })).toEqual({ kind: "drop" });
    // Never reached the server (offline): the files are still free, so the chips come back as before.
    expect(lostFileSendAction({ chats: [chats[1]], known, title, preview: 200 })).toEqual({ kind: "restore" });
    expect(lostFileSendAction({ chats: null, known, title, preview: null })).toEqual({ kind: "restore" });
    expect(newChatTitle("", [{ name: "graph.png" }])).toBe("graph.png");
    expect(newChatTitle("x".repeat(80), [])).toHaveLength(60);
    expect(MAYBE_SAVED_TEXT).toContain("Open it from your chat list");
    expect(SAVED_CHAT_OPENED_TEXT).toContain("saved with its files");
  });
  it("defect 4: a file dropped on the message list attaches and is preventDefault'ed; text drags are left alone", () => {
    const attach = vi.fn(), setDragging = vi.fn();
    const h = fileDropHandlers({ enabled: () => true, setDragging, attach });
    const file = { name: "notes.pdf" } as File;
    const over = { dataTransfer: { types: ["Files"], files: [] as File[] }, preventDefault: vi.fn() };
    h.onDragOver(over);
    expect(over.preventDefault).toHaveBeenCalled(); expect(setDragging).toHaveBeenLastCalledWith(true);
    const drop = { dataTransfer: { types: ["Files"], files: [file] }, preventDefault: vi.fn() };
    h.onDrop(drop);
    expect(drop.preventDefault).toHaveBeenCalled(); expect(attach).toHaveBeenCalledWith([file]); expect(setDragging).toHaveBeenLastCalledWith(false);
    const textOver = { dataTransfer: { types: ["text/plain"], files: [] as File[] }, preventDefault: vi.fn() };
    h.onDragOver(textOver); h.onDrop(textOver);
    expect(textOver.preventDefault).not.toHaveBeenCalled(); expect(attach).toHaveBeenCalledTimes(1);
    // While busy the drop area doesn't show (attach itself refuses while busy).
    const busy = fileDropHandlers({ enabled: () => false, setDragging: vi.fn(), attach });
    const busyOver = { dataTransfer: { types: ["Files"], files: [] as File[] }, preventDefault: vi.fn() };
    busy.onDragOver(busyOver); expect(busyOver.preventDefault).toHaveBeenCalled();
  });
  it("S10: in Create image mode the drag overlay says files can't be added, not 'Drop files to add them'", () => {
    expect(dropOverlayText({ imageMode: false })).toBe(DROP_TEXT);
    expect(dropOverlayText({ imageMode: true })).toBe("Turn off Create image to add files");
  });
  it("defect 4: a file dropped elsewhere on the screen is preventDefault'ed so the browser never opens it", () => {
    const fileDrop = { dataTransfer: { types: ["Files"], files: [] as File[] }, preventDefault: vi.fn() };
    blockFileDrop(fileDrop); expect(fileDrop.preventDefault).toHaveBeenCalled();
    const textDrop = { dataTransfer: { types: ["text/uri-list"], files: [] as File[] }, preventDefault: vi.fn() };
    blockFileDrop(textDrop); expect(textDrop.preventDefault).not.toHaveBeenCalled();
    blockFileDrop({ dataTransfer: null, preventDefault: vi.fn() });
  });
});

describe("Stop after the answer started (round 2, R2-1)", () => {
  const sent = [{ id: "f1", name: "extra.txt" }];
  it("puts the chips back only when Orbit never took the turn", () => {
    expect(chipsToRestore({ accepted: false, sent })).toEqual(sent);
    expect(chipsToRestore({ accepted: true, sent })).toEqual([]); // saved on the stopped message
    expect(chipsToRestore({ accepted: false, sent: [] })).toEqual([]);
  });
  it("tester round 3 (S5): an error event after meta brings no chips back, so a resend can't attach them twice", () => {
    // Both stream-error branches (tool and plain path) run after meta, when accepted is true.
    expect(chipsToRestore({ accepted: true, sent })).toEqual([]);
  });
  it("the too-long line reads the limit from config", () => expect(TOO_LONG_TEXT).toContain(ORBIT.messageChars.toLocaleString("en-US")));
  it("ignores a submit from the Stop click or from a button that isn't Send", () => {
    expect(acceptSubmit({ stopping: false, submitter: "send" })).toBe(true);
    expect(acceptSubmit({ stopping: true, submitter: "send" })).toBe(false); // the pressed Stop node, reused
    expect(acceptSubmit({ stopping: false, submitter: "other" })).toBe(false);
    expect(acceptSubmit({ stopping: false, submitter: null })).toBe(true); // requestSubmit()
    expect(acceptSubmit({ stopping: true, submitter: null })).toBe(false);
  });
  it("Stop is type=button with its own key; Send is a separate submit button", () => {
    const stop = ComposerAction({ busy: true, sendable: true, onStop: () => {} });
    const send = ComposerAction({ busy: false, sendable: true, onStop: () => {} });
    expect(stop.key).toBe("stop"); expect(send.key).toBe("send"); expect(stop.key).not.toBe(send.key);
    const stopHtml = renderToStaticMarkup(stop), sendHtml = renderToStaticMarkup(send);
    expect(stopHtml).toContain('type="button"'); expect(stopHtml).toContain('aria-label="Stop"'); expect(stopHtml).not.toContain("data-orbit-send");
    expect(sendHtml).toContain('type="submit"'); expect(sendHtml).toContain('aria-label="Send"'); expect(sendHtml).toContain("data-orbit-send");
    expect(renderToStaticMarkup(ComposerAction({ busy: false, sendable: false, onStop: () => {} }))).toContain("disabled");
  });
});
