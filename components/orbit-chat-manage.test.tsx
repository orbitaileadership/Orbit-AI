// #146 PR 8d: managing Orbit chats. The repository has no DOM test environment, so this checks the pure helpers, the
// requests they make (through a recording fetch), and the static render of the shared components and the Orbit screen.
// Synthetic names only.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CHAT_TITLE_MAX_CHARS } from "@/config/context";
import { ORBIT } from "@/config/orbit";
import { readOrbitDetails } from "@/lib/orbit/details";
import { ChatRowMenu } from "./chat-row-menu";
import { ExportMenu } from "./export-menu";
import { chatShortcut, SearchChats } from "./search-chats";
import { IMPORT_TARGETS, importTargetName } from "./import-history";
import { OrbitChat } from "./orbit-chat";
import * as manage from "./orbit-manage";

type Call = { url: string; method: string; body: unknown };
/** A fetch that records each request and answers with the given status (null: offline). */
function recorder(status: number | null | ((url: string) => number | null), json: unknown = { ok: true }) {
  const calls: Call[] = [];
  const fetcher: manage.Fetcher = async (url, init) => {
    calls.push({ url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const code = typeof status === "function" ? status(url) : status;
    if (code === null) throw new TypeError("Failed to fetch");
    return Response.json(code === 401 ? { error: "not_signed_in" } : json, { status: code });
  };
  return { calls, fetcher };
}
/** Item 11: every 8d request goes to one of these, never to an AI, usage or billing route. */
const ALLOWED = /^\/api\/(conversations|files|import|courses|projects)(\/|\?|$)/;
const onlyAllowed = (calls: Call[]) => calls.every(c => ALLOWED.test(c.url));

describe("1. rename", () => {
  it("saves a new name, cut to the shared limit; an empty or same name changes nothing", () => {
    expect(manage.renameTitle("  Biology notes  ", "Old")).toBe("Biology notes");
    expect(manage.renameTitle("n".repeat(200), "Old")).toBe("n".repeat(CHAT_TITLE_MAX_CHARS));
    expect(manage.renameTitle("   ", "Old")).toBeNull();
    expect(manage.renameTitle(" Old ", "Old")).toBeNull();
  });

  it("PATCHes the title only; failure, offline and signed out each have their own words", async () => {
    const ok = recorder(200);
    expect(await manage.renameChat(ok.fetcher, "c1", "Biology notes")).toEqual({ ok: true });
    expect(ok.calls).toEqual([{ url: "/api/conversations/c1", method: "PATCH", body: { title: "Biology notes" } }]);
    expect(await manage.renameChat(recorder(500).fetcher, "c1", "x")).toEqual({ ok: false, text: "Couldn't rename the chat. Try again." });
    expect(await manage.renameChat(recorder(null).fetcher, "c1", "x")).toEqual({ ok: false, text: "Couldn't rename the chat. Check your connection and try again." });
    expect(await manage.renameChat(recorder(401).fetcher, "c1", "x")).toEqual({ ok: false, text: "Please sign in again." });
    expect(onlyAllowed(ok.calls)).toBe(true);
  });
});

describe("2. move to a course, section or folder", () => {
  const courses = [{ id: "bio", name: "Synthetic Biology 101" }, { id: "old", name: "Archived Chem" }];
  const folders = [{ id: "lab", name: "Lab 2", parent_course_id: "bio" }, { id: "a1", name: "Assignment 1", parent_course_id: "bio" },
    { id: "oldsec", name: "Old section", parent_course_id: "old" }, { id: "notes", name: "My notes", parent_course_id: null }];

  it("lists active courses with their sections, then standalone folders; never an archived course", () => {
    expect(manage.moveTargets(courses, folders, new Set(["old"]))).toEqual([
      { id: "bio", name: "Synthetic Biology 101" }, { id: "a1", name: "Synthetic Biology 101 · Assignment 1" },
      { id: "lab", name: "Synthetic Biology 101 · Lab 2" }, { id: "notes", name: "My notes" },
    ]);
  });

  it("places the chat as the server saves it, and names the course the composer shows", () => {
    expect(manage.placeAfterMove("lab", courses, folders)).toEqual({ projectId: "bio", sectionFolderId: "lab", course: { id: "bio", name: "Synthetic Biology 101" }, section: { id: "lab", name: "Lab 2" } });
    expect(manage.placeAfterMove("bio", courses, folders)).toEqual({ projectId: "bio", sectionFolderId: null, course: { id: "bio", name: "Synthetic Biology 101" }, section: null });
    expect(manage.placeAfterMove("notes", courses, folders)).toEqual({ projectId: "notes", sectionFolderId: null, course: { id: "notes", name: "My notes" }, section: null });
    // Remove from folder: no course, so the composer names none (Only my course material then asks for one).
    expect(manage.placeAfterMove(null, courses, folders)).toEqual({ projectId: null, sectionFolderId: null, course: null, section: null });
  });

  it("PATCHes projectId (null removes it); a refused move says so", async () => {
    const ok = recorder(200);
    await manage.moveChat(ok.fetcher, "c1", "lab");
    await manage.moveChat(ok.fetcher, "c1", null);
    expect(ok.calls.map(c => c.body)).toEqual([{ projectId: "lab" }, { projectId: null }]);
    expect(await manage.moveChat(recorder(404).fetcher, "c1", "theirs")).toEqual({ ok: false, text: "Couldn't move the chat. Try again." });
    expect(await manage.moveChat(recorder(401).fetcher, "c1", "lab")).toEqual({ ok: false, text: "Please sign in again." });
  });
});

describe("7. archive and delete from the list", () => {
  it("archive PATCHes archived:true; delete sends DELETE; failures keep Orbit's words", async () => {
    const ok = recorder(200);
    await manage.archiveChat(ok.fetcher, "c2");
    await manage.deleteChat(ok.fetcher, "c3");
    expect(ok.calls).toEqual([{ url: "/api/conversations/c2", method: "PATCH", body: { archived: true } }, { url: "/api/conversations/c3", method: "DELETE", body: undefined }]);
    expect(await manage.archiveChat(recorder(500).fetcher, "c2")).toEqual({ ok: false, text: "Could not archive this chat. Try again." });
    expect(await manage.deleteChat(recorder(500).fetcher, "c3")).toEqual({ ok: false, text: "Could not delete this chat. Try again." });
    expect(await manage.deleteChat(recorder(401).fetcher, "c3")).toEqual({ ok: false, text: "Please sign in again." });
    expect(manage.MANAGE_TEXT.archived).toBe("Chat archived. You can restore it anytime from Archived chats.");
  });

  it("delete asks first, naming the chat", () => {
    expect(manage.deleteConfirmText("Biology notes")).toBe("Delete “Biology notes”? Its messages are deleted too. This can’t be undone.");
    expect(manage.deleteConfirmText("")).toContain("“this chat”");
  });

  it("the row menu is 44px, names the chat, and is disabled while a turn runs", () => {
    const html = renderToStaticMarkup(createElement(ChatRowMenu, { title: "Biology notes", folders: [], folderId: null, onRename: vi.fn(), onMove: vi.fn(), onDelete: vi.fn(), touch: true, disabled: true }));
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Options for Biology notes"[^>]*class="[^"]*h-11 w-11/);
  });
});

describe("5. save a chat's files to its course", () => {
  it("offers only files not yet in the course, never a failed one", () => {
    const files = [{ id: "f1", status: "ready" }, { id: "f2", status: "failed" }, { id: "f3", status: "ready" }];
    expect(manage.unsavedFiles(files, new Set(["f3"])).map(f => f.id)).toEqual(["f1"]);
    expect(manage.unsavedFiles(undefined, new Set())).toEqual([]);
    expect(manage.saveFilesLabel(1, "Synthetic Biology 101")).toBe("Save file to Synthetic Biology 101");
    expect(manage.saveFilesLabel(2, "Synthetic Biology 101")).toBe("Save 2 files to Synthetic Biology 101");
  });

  it("PATCHes each file with the course and uses the four chats' words", async () => {
    const ok = recorder(200);
    expect(await manage.saveFilesToCourse(ok.fetcher, ["f1", "f2"], { id: "bio", name: "Synthetic Biology 101" }))
      .toEqual({ ok: true, saved: ["f1", "f2"], text: "Saved to Synthetic Biology 101. Every chat in this course can use them." });
    expect(ok.calls).toEqual([{ url: "/api/files/f1", method: "PATCH", body: { projectId: "bio" } }, { url: "/api/files/f2", method: "PATCH", body: { projectId: "bio" } }]);
    expect((await manage.saveFilesToCourse(ok.fetcher, ["f1"], { id: "bio", name: "Bio" })).text).toBe("Saved to Bio. Every chat in this course can use it.");
  });

  it("says when some failed, and which were saved; signed out asks to sign in", async () => {
    const some = recorder(url => (url.endsWith("f2") ? 409 : 200));
    expect(await manage.saveFilesToCourse(some.fetcher, ["f1", "f2"], { id: "bio", name: "Bio" })).toEqual({ ok: false, saved: ["f1"], text: "Couldn't save some files. Try again." });
    // Round 1: offline (no answer for any failed file) uses the connection words, as rename and move do.
    expect((await manage.saveFilesToCourse(recorder(null).fetcher, ["f1"], { id: "bio", name: "Bio" })).text).toBe("Couldn't save some files. Check your connection and try again.");
    const mixed = recorder(url => (url.endsWith("f2") ? null : 409));
    expect((await manage.saveFilesToCourse(mixed.fetcher, ["f1", "f2"], { id: "bio", name: "Bio" })).text).toBe("Couldn't save some files. Try again.");
    expect((await manage.saveFilesToCourse(recorder(401).fetcher, ["f1"], { id: "bio", name: "Bio" })).text).toBe("Please sign in again.");
  });

  it("round 2: a successful save clears only its own old error, never an upload failure shown since", async () => {
    const upload = "That file couldn't be uploaded. Try again.";
    const failedSave = (await manage.saveFilesToCourse(recorder(409).fetcher, ["f1"], { id: "bio", name: "Bio" })).text;
    // The save failed, then a file failed to upload: the upload error is on screen and survives a later save.
    expect(manage.errorAfterManageSuccess(upload, failedSave)).toBe(upload);
    expect(manage.errorAfterManageSuccess(upload, null)).toBe(upload);
    // The save's own earlier failure still goes away.
    expect(manage.errorAfterManageSuccess(failedSave, failedSave)).toBe("");
    expect(manage.errorAfterManageSuccess("", failedSave)).toBe("");
    // Orbit's save success goes through clearManageError, with no blanket setError("").
    const orbit = readFileSync(new URL("./orbit-chat.tsx", import.meta.url), "utf8");
    const save = orbit.slice(orbit.indexOf("async function saveToCourse("), orbit.indexOf("function exportChat("));
    expect(save).toContain("if(result.ok){clearManageError();");
    expect(save).not.toContain('setError("")');
    expect(orbit).toContain("setError(current=>manage.errorAfterManageSuccess(current,old))");
  });
});

describe("6. export the whole chat", () => {
  const SIGNED = "https://storage.example.test/generated/u1/img.png?token=synthetic-secret";
  const many = Array.from({ length: ORBIT.contextRows + 20 }, (_, i): manage.SavedMessage => i % 2
    ? { role: "assistant", content: `Answer ${i}`, modelId: "anthropic-default", status: "complete" }
    : { role: "user", content: `Question ${i}` });

  it("keeps every saved message, not only the latest on screen", () => {
    const md = manage.orbitChatMarkdown("Long chat", many, new Date("2026-12-21T00:00:00Z"));
    for (let i = 0; i < many.length; i++) expect(md).toContain(i % 2 ? `Answer ${i}` : `Question ${i}`);
    expect(md.startsWith("# Long chat\n\n_Exported 2026-12-21_")).toBe(true);
  });

  it("drops hidden markers, keeps real sources, names the AI, and marks unfinished answers", () => {
    const md = manage.orbitChatMarkdown("Chat", [
      { role: "user", content: "Explain osmosis", attachments: [{ name: "lab-notes.pdf" }] },
      { role: "assistant", content: "Water moves across a membrane [S1].[[remember: likes diagrams]] [S9]\n\n[[related: What is diffusion? | Why do cells swell?]]", modelId: "anthropic-default", status: "complete", sources: [{ n: 1, label: "lab-notes.pdf p. 2", kind: "file" } as never] },
      { role: "assistant", content: "Half an ans", modelId: "openai-default", status: "partial" },
      { role: "assistant", content: "", status: "error" },
      { role: "assistant", content: "", status: "complete" },
    ]);
    expect(md).toContain("Water moves across a membrane [S1].");
    expect(md).toContain("lab-notes.pdf p. 2");
    expect(md).not.toMatch(/remember|related:|\[S9\]/);
    expect(md).toContain("_Attached: lab-notes.pdf_");
    expect(md).toMatch(/## Claude[^\n]*\n\nWater/);
    expect(md).toContain(`Half an ans\n\n${manage.INCOMPLETE_LINE}`);
    expect(md.split(manage.INCOMPLETE_LINE)).toHaveLength(3); // the partial and the failed answer
  });

  it("shows a created image as a neutral line, never its link or description", () => {
    const rows = [{ role: "user", content: "Draw a synthetic cell" }, { role: "assistant", kind: "image", content: "Draw a synthetic cell", modelId: "openai-image", status: "complete", imageUrl: SIGNED }] as manage.SavedMessage[];
    const md = manage.orbitChatMarkdown("Images", rows);
    expect(md).toContain(manage.IMAGE_LINE);
    expect(md).not.toMatch(/token=|https?:/);
    expect(md.match(/Draw a synthetic cell/g)).toHaveLength(1); // only the student's own message
  });

  it("loads GET /api/conversations/:id and saves each format; a load failure or 401 says so", async () => {
    const saved: [string, string][] = [], office = vi.fn(async () => {});
    const ok = recorder(200, { messages: many });
    const run = (format: manage.ExportFormat, fetcher = ok.fetcher) => manage.exportOrbitChat({ fetcher, id: "c1", title: "Cell biology", format, save: (name, text) => { saved.push([name, text]); }, office });
    expect(await run("md")).toEqual({ ok: true });
    expect(await run("txt")).toEqual({ ok: true });
    expect(await run("docx")).toEqual({ ok: true });
    expect(saved.map(s => s[0])).toEqual(["cell-biology.md", "cell-biology.txt"]);
    expect(saved[1][1]).not.toContain("## ");
    expect(office).toHaveBeenCalledWith("cell-biology", "Cell biology", expect.stringContaining(`Answer ${many.length - 1}`));
    expect(ok.calls.every(c => c.url === "/api/conversations/c1" && c.method === "GET")).toBe(true);
    expect(await run("md", recorder(500).fetcher)).toEqual({ ok: false, text: "Couldn't make that file. Try again." });
    expect(await run("md", recorder(null).fetcher)).toEqual({ ok: false, text: "Couldn't make that file. Try again." });
    expect(await run("md", recorder(401).fetcher)).toEqual({ ok: false, text: "Please sign in again." });
    expect(manage.EXPORT_LABELS.md.label).toBe("Whole chat as Markdown");
    expect(manage.EXPORT_LABELS.txt.label).toBe("Whole chat as text");
    expect(manage.EXPORT_LABELS.docx.label).toBe("Whole chat as Word (.docx)");
  });

  it("the Export menu is 44px with touch, and disabled while a turn runs", () => {
    const html = renderToStaticMarkup(createElement(ExportMenu, { label: "Export", options: [], touch: true, disabled: true }));
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*class="[^"]*min-h-11/);
    expect(renderToStaticMarkup(createElement(ExportMenu, { label: "Export", options: [], compact: true, touch: true }))).toMatch(/aria-label="Export"[^>]*class="[^"]*h-11 w-11/);
  });
});

describe("3, 4. Search chats and the shortcuts", () => {
  const key = (k: string, o: { ctrl?: boolean; meta?: boolean; shift?: boolean } = {}) => ({ key: k, ctrlKey: Boolean(o.ctrl), metaKey: Boolean(o.meta), shiftKey: Boolean(o.shift) });

  it("Ctrl+K / Cmd+K searches and Ctrl+Shift+O starts a new chat, on the screen that is shown", () => {
    expect(chatShortcut(key("k", { ctrl: true }))).toBe("search");
    expect(chatShortcut(key("K", { meta: true }))).toBe("search");
    expect(chatShortcut(key("O", { ctrl: true, shift: true }))).toBe("new");
    expect(chatShortcut(key("k"))).toBeNull();
    expect(chatShortcut(key("k", { ctrl: true, shift: true }))).toBeNull();
    expect(chatShortcut(key("o", { ctrl: true }))).toBeNull();
  });

  it("the four chats' listener does nothing while Orbit is shown, so one key press opens one dialog", () => {
    const orbitShown = true;
    expect(chatShortcut(key("k", { ctrl: true }), !orbitShown)).toBeNull();
    expect(chatShortcut(key("O", { meta: true, shift: true }), !orbitShown)).toBeNull();
    // With a four-chat app shown it toggles as before.
    expect(chatShortcut(key("k", { ctrl: true }), true)).toBe("search");
  });

  it("the dialog says Orbit and lists the chats it is given", () => {
    const html = renderToStaticMarkup(createElement(SearchChats, { open: false, onClose: vi.fn(), onOpen: vi.fn(), onNew: vi.fn(), appName: "Orbit",
      chats: [{ id: "c1", title: "Synthetic osmosis notes", updatedAt: "2026-12-20T10:00:00Z" }] }));
    expect(html).toContain('placeholder="Search Orbit chats…"');
    expect(html).toContain("Synthetic osmosis notes");
  });
});

describe("the Orbit screen", () => {
  const html = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn() }));
  it("has a 44px Search chats entry in the sidebar, and keeps the empty list text", () => {
    expect(html).toMatch(/<button[^>]*class="[^"]*min-h-11[^"]*"[^>]*>.*?Search chats/);
    expect(html).toContain("Your Orbit chats appear here.");
  });
  it("shows no Export, Archive or Delete before a chat is open", () => {
    expect(html).not.toContain('aria-label="Archive chat"');
    expect(html).not.toContain('aria-label="Delete chat"');
    expect(html).not.toContain(">Export<");
  });
});

describe("8. import into Orbit", () => {
  it("offers Orbit with the four apps, named Orbit", () => {
    expect(IMPORT_TARGETS).toEqual(["openai", "anthropic", "google", "xai", "orbit"]);
    expect(importTargetName("orbit")).toBe("Orbit");
    expect(importTargetName("openai")).toBe("ChatGPT");
  });

  it("an imported answer (no model, no Orbit details) reads as a plain answer, with no vote panel", () => {
    // openChat maps each row through readOrbitDetails; LeadChip is drawn only when it returns details.
    expect(readOrbitDetails(undefined)).toBeNull();
    expect(readOrbitDetails(null)).toBeNull();
    const md = manage.orbitChatMarkdown("Imported", [{ role: "user", content: "What is ATP?" }, { role: "assistant", content: "Energy currency.", status: "complete" }]);
    expect(md).toContain("## AI\n\nEnergy currency.");
  });

  it("the import event name is shared by Settings and Orbit", () => {
    expect(manage.ORBIT_IMPORTED_EVENT).toBe("orbit:chats-imported");
  });
});

describe("14. shared components keep their defaults", () => {
  it("ChatRowMenu without the new props is the same 28px button with no disabled state", () => {
    const html = renderToStaticMarkup(createElement(ChatRowMenu, { title: "chat", folders: [], folderId: null, onRename: vi.fn(), onMove: vi.fn(), onDelete: vi.fn() }));
    expect(html).toContain("grid h-7 w-7 place-items-center rounded-md");
    expect(html).not.toMatch(/disabled|h-11|min-h-11/);
  });
  it("ExportMenu without the new props keeps its sizes", () => {
    expect(renderToStaticMarkup(createElement(ExportMenu, { label: "Export", options: [] }))).toContain('class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-ink-muted hover:bg-surface-200 hover:text-ink"');
    expect(renderToStaticMarkup(createElement(ExportMenu, { label: "Export", options: [], compact: true }))).toContain('class="grid h-8 w-8 place-items-center rounded-lg text-ink-muted transition hover:bg-surface-200 hover:text-ink "');
  });
});
