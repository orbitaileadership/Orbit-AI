// #146 PR 8d: managing Orbit chats (rename, move, archive, delete, search, save files to a course, export, import).
// The requests and the words students read, kept apart from the screen so they are tested without a browser. Every
// request goes to /api/conversations or /api/files: none calls an AI, reserves allowance or writes usage.
import { CHAT_TITLE_MAX_CHARS } from "@/config/context";
import { getModel } from "@/config/models";
import type { Source } from "@/components/answer-text";
import { chatMarkdown, fileSlug, toPlainText, type ExportMessage } from "@/lib/export/export";

export const MANAGE_TEXT = {
  signIn: "Please sign in again.",
  renameFailed: "Couldn't rename the chat. Try again.",
  renameOffline: "Couldn't rename the chat. Check your connection and try again.",
  moveFailed: "Couldn't move the chat. Try again.",
  moveOffline: "Couldn't move the chat. Check your connection and try again.",
  archiveFailed: "Could not archive this chat. Try again.",
  archiveOffline: "Could not archive this chat. Check your connection and try again.",
  archived: "Chat archived. You can restore it anytime from Archived chats.",
  deleteFailed: "Could not delete this chat. Try again.",
  deleteOffline: "Could not delete this chat. Check your connection and try again.",
  exportFailed: "Couldn't make that file. Try again.",
  saveSome: "Couldn't save some files. Try again.",
  saveOffline: "Couldn't save some files. Check your connection and try again.",
  search: "Search chats",
  export: "Export",
  moveLabel: "Move to course or folder",
} as const;

/** Sent on window after chats are imported into Orbit (Settings → Import), so Orbit reloads its chat list. */
export const ORBIT_IMPORTED_EVENT = "orbit:chats-imported";

export const deleteConfirmText = (title: string | undefined) => `Delete “${title || "this chat"}”? Its messages are deleted too. This can’t be undone.`;
export const savedToCourseText = (course: string, count: number) => `Saved to ${course}. Every chat in this course can use ${count === 1 ? "it" : "them"}.`;
export const saveFilesLabel = (count: number, course: string) => `Save ${count === 1 ? "file" : `${count} files`} to ${course}`;

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
export type ManageResult = { ok: true } | { ok: false; text: string };
const patch = (body: object): RequestInit => ({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** One request. No answer (offline) and a 401 (signed out) each have their own words; anything else is a failure. */
async function request(fetcher: Fetcher, url: string, init: RequestInit, failed: string, offline: string): Promise<ManageResult> {
  const res = await fetcher(url, init).catch(() => null);
  if (!res) return { ok: false, text: offline };
  if (res.status === 401) return { ok: false, text: MANAGE_TEXT.signIn };
  return res.ok ? { ok: true } : { ok: false, text: failed };
}

/** Pure: the name to save, or null when nothing changes (empty, or the same name). Cut to the shared limit. */
export function renameTitle(typed: string, old: string | undefined): string | null {
  const title = typed.trim().slice(0, CHAT_TITLE_MAX_CHARS);
  return !title || title === old ? null : title;
}
export const renameChat = (f: Fetcher, id: string, title: string) =>
  request(f, `/api/conversations/${id}`, patch({ title }), MANAGE_TEXT.renameFailed, MANAGE_TEXT.renameOffline);
export const moveChat = (f: Fetcher, id: string, projectId: string | null) =>
  request(f, `/api/conversations/${id}`, patch({ projectId }), MANAGE_TEXT.moveFailed, MANAGE_TEXT.moveOffline);
export const archiveChat = (f: Fetcher, id: string) =>
  request(f, `/api/conversations/${id}`, patch({ archived: true }), MANAGE_TEXT.archiveFailed, MANAGE_TEXT.archiveOffline);
export const deleteChat = (f: Fetcher, id: string) =>
  request(f, `/api/conversations/${id}`, { method: "DELETE" }, MANAGE_TEXT.deleteFailed, MANAGE_TEXT.deleteOffline);

type Place = { id: string; name: string };
type Folder = Place & { parent_course_id?: string | null };
/**
 * Pure: where the row menu can move a chat. Each active course, then its sections (named with the course), then the
 * standalone folders. An archived course and its sections are never offered.
 */
export function moveTargets(courses: readonly Place[], folders: readonly Folder[], archived: ReadonlySet<string> = new Set()): Place[] {
  const out: Place[] = [];
  for (const course of courses) {
    if (archived.has(course.id)) continue;
    out.push({ id: course.id, name: course.name });
    for (const section of folders.filter(f => f.parent_course_id === course.id).sort((a, b) => a.name.localeCompare(b.name)))
      out.push({ id: section.id, name: `${course.name} · ${section.name}` });
  }
  for (const folder of folders) if (!folder.parent_course_id) out.push({ id: folder.id, name: folder.name });
  return out;
}

/**
 * Pure: a chat's place after a move, as the server saves it (a section move keeps the course as project and the section
 * as section folder). `course` is what the composer names, as reopening the chat would show it; `section` is the
 * section a new chat started from here goes to.
 */
export function placeAfterMove(target: string | null, courses: readonly Place[], folders: readonly Folder[]):
  { projectId: string | null; sectionFolderId: string | null; course: Place | null; section: Place | null } {
  if (!target) return { projectId: null, sectionFolderId: null, course: null, section: null };
  const folder = folders.find(f => f.id === target);
  if (folder?.parent_course_id) {
    const parent = courses.find(c => c.id === folder.parent_course_id);
    return { projectId: folder.parent_course_id, sectionFolderId: folder.id, course: parent ? { id: parent.id, name: parent.name } : { id: folder.id, name: folder.name }, section: { id: folder.id, name: folder.name } };
  }
  const place = courses.find(c => c.id === target) ?? folder;
  return { projectId: target, sectionFolderId: null, course: place ? { id: place.id, name: place.name } : null, section: null };
}

/** Pure: the files on a message that can still be saved to the chat's course. Failed files are never offered. */
export function unsavedFiles<T extends { id: string; status?: string }>(files: readonly T[] | undefined, saved: ReadonlySet<string>): T[] {
  return (files ?? []).filter(f => f.status !== "failed" && !saved.has(f.id));
}
/**
 * Pure: the error under the chat after a management action succeeds. Only the management text it showed last is
 * cleared; a send or upload error shown since (for example "couldn't upload" from attach) stays.
 */
export const errorAfterManageSuccess = (current: string, manageError: string | null) => manageError !== null && current === manageError ? "" : current;
/** One PATCH /api/files/:id per file. Says which were saved and what the student reads. */
export async function saveFilesToCourse(f: Fetcher, ids: readonly string[], course: Place): Promise<{ ok: boolean; saved: string[]; text: string }> {
  const statuses = await Promise.all(ids.map(id => f(`/api/files/${id}`, patch({ projectId: course.id })).then(r => r.status).catch(() => null)));
  const saved = ids.filter((_, i) => statuses[i] !== null && statuses[i]! >= 200 && statuses[i]! < 300);
  if (saved.length === ids.length) return { ok: true, saved, text: savedToCourseText(course.name, saved.length) };
  // No answer for every file that failed (offline) gets the connection words, as rename and move do.
  const offline = statuses.every(s => s === null || (s >= 200 && s < 300));
  return { ok: false, saved, text: statuses.includes(401) ? MANAGE_TEXT.signIn : offline ? MANAGE_TEXT.saveOffline : MANAGE_TEXT.saveSome };
}

// ---------------------------------------------------------------- whole-chat export
export const IMAGE_LINE = "[Image]";
export const INCOMPLETE_LINE = "_[Incomplete answer]_";
/** A saved message as GET /api/conversations/:id returns it. Its imageUrl (a signed link) is never read here. */
export type SavedMessage = { role: "user" | "assistant"; kind?: string; content?: string | null; modelId?: string; status?: string; attachments?: { name: string }[]; sources?: Source[] | null };

/**
 * Pure: every saved message, ready for the shared export helpers. A created image is one neutral line (no link, no
 * description); an answer that didn't finish says so; the AI is named where the saved model is known.
 */
export function orbitExportMessages(rows: readonly SavedMessage[]): ExportMessage[] {
  return rows.map((m): ExportMessage => {
    if (m.role === "user") return { role: "user", content: m.content ?? "", attachments: m.attachments?.map(a => a.name) };
    const complete = !m.status || m.status === "complete";
    const author = getModel(m.modelId)?.label;
    const image = m.kind === "image" || Boolean(m.modelId?.endsWith("-image"));
    const text = image ? IMAGE_LINE : (m.content ?? "").trim();
    return { role: "assistant", author, content: complete ? text : [text, INCOMPLETE_LINE].filter(Boolean).join("\n\n"), sources: image ? undefined : m.sources ?? undefined };
  });
}
export const orbitChatMarkdown = (title: string, rows: readonly SavedMessage[], date?: Date) => chatMarkdown(title || "Orbit chat", orbitExportMessages(rows), date);

export type ExportFormat = "md" | "txt" | "docx";
export const EXPORT_LABELS: Record<ExportFormat, { label: string; hint?: string }> = {
  md: { label: "Whole chat as Markdown", hint: "Questions, answers, equations and sources" },
  txt: { label: "Whole chat as text" },
  docx: { label: "Whole chat as Word (.docx)" },
};
/**
 * Loads every saved message (not only the latest on screen) and saves one file. `save` and `office` are the browser
 * downloads (saveFile, downloadOffice).
 */
export async function exportOrbitChat(i: { fetcher: Fetcher; id: string; title: string; format: ExportFormat;
  save: (name: string, text: string, mime: string) => void; office: (base: string, title: string, md: string) => Promise<void> }): Promise<ManageResult> {
  const res = await i.fetcher(`/api/conversations/${i.id}`).catch(() => null);
  if (res?.status === 401) return { ok: false, text: MANAGE_TEXT.signIn };
  const data = res?.ok ? await res.json().catch(() => null) as { messages?: unknown } | null : null;
  if (!data || !Array.isArray(data.messages)) return { ok: false, text: MANAGE_TEXT.exportFailed };
  const title = i.title || "Orbit chat", base = fileSlug(title, "orbit-chat"), md = orbitChatMarkdown(title, data.messages as SavedMessage[]);
  try {
    if (i.format === "md") i.save(`${base}.md`, md, "text/markdown");
    else if (i.format === "txt") i.save(`${base}.txt`, toPlainText(md), "text/plain");
    else await i.office(base, title, md);
  } catch { return { ok: false, text: MANAGE_TEXT.exportFailed }; }
  return { ok: true };
}
