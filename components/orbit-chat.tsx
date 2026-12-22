"use client";

import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { COURSE_ONLY_TEXT, FOLDER_TEXT, OrbitTools, PYTHON_TEXT, type OrbitThinking } from "@/components/orbit-tools";
import { FolderActivity, type Activity } from "@/components/folder-activity";
import { FolderDialog } from "@/components/folder-dialog";
import { claimBrowserData } from "@/lib/browser-data";
import { loadApprovalMode, loadFolder, permission, runFolderTool, saveApprovalMode, saveFolder, type ApprovalMode, type FolderLink } from "@/lib/folder/browser-fs";
import { codeSupported, resultForModel, runPython, type RunFile, type RunResult } from "@/lib/code/runner";
import { DATA_FILE } from "@/lib/code/tools";
import type { Step, ToolLogEntry } from "@/lib/folder/run";
import { isFolderTool } from "@/lib/folder/tools";
import { INLINE_INDEX_BYTES } from "@/config/files";
import { ArchivedChats } from "./archived-chats";
import { FolderBrowser } from "./folder-browser";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PROVIDERS, getModel, type ProviderId } from "@/config/models";
import { ORBIT } from "@/config/orbit";
import { THEMES } from "@/config/themes";
import { claimQuizSubmit, consumeQuizSubmit } from "@/lib/courses/quiz-launch";
import { ProviderLogo } from "@/components/provider-logo";
import { AppRail, AppSwitcher, OrbitGlyph } from "@/components/app-rail";
import { OrbitHero } from "@/components/orbit-hero";
import { SidebarSection } from "@/components/sidebar-section";
import { CourseChatTree, type TreeFolder } from "@/components/course-chat-tree";
import { OrbitVotePanel, OrbitAvailabilityNotice } from "@/components/orbit-vote-panel";
import { FileChip } from "@/components/file-chip";
import { DocumentPreview } from "@/components/document-preview";
import { fileNote, uploadFile, type UploadedFile } from "@/lib/files/upload-client";
import { Markdown } from "@/components/markdown";
import { SpeakButton } from "@/components/speak-button";
import { UsageShortcut } from "@/components/usage-meter";
import { hideRememberMarkers } from "@/lib/profile/personal";
import { STUDY_WIDGET_ERROR_TEXT } from "@/lib/courses/quiz-output";
import { isAdaptiveDetails, isToolDetails, readOrbitDetails, type OrbitDetails, type PagesRead, type ToolTurnDetails } from "@/lib/orbit/details";
import { AdaptiveActivityPanel } from "@/components/orbit-activity";
import type { Source } from "@/components/answer-text";
import { WebSourcesRow } from "@/components/web-sources";
import { SourceList } from "@/components/answer-text";
import { RelatedQuestions, relatedFor } from "@/components/related-questions";
import { hideRelatedMarkers } from "@/lib/chat/related";
import { downloadDataFile, loadDataFiles, readTurn, runToolStep, type TurnEvent } from "@/lib/chat/tool-loop";
import { PLUGIN_BY_ID, pluginOfTool, type PluginId } from "@/lib/plugins/catalog";
import { runPluginTool } from "@/lib/plugins/run";
import { MentionChips, MentionMenu, mentionAria, mentionAt, mentionKey, mentionOptions, withoutMention, type Mention } from "@/components/plugin-mentions";
import { type OrbitExtensions, focusAfterDialogClose, OrbitAppsPicker, pluginsOffered, OrbitPluginChooser, OrbitPluginsPane, ORBIT_PLUGIN_TEXT, orbitPluginOptions, isRetryPluginNote, pluginErrorText, pluginPhaseText, pluginQuizBlock, pluginsForSend, PluginSuggestion, retryPluginNote, suggestPlugin, withPluginSuggestion } from "@/components/orbit-plugins";
import { asksForPython, COMPANY, CONTINUE_MESSAGE, orbitToolRoute } from "@/lib/orbit/tool-route";
import { VoiceButton } from "@/components/voice-button";
import { VoiceMode, type VoiceSendResult } from "@/components/voice-mode";
import { answersLeft, answersText, isLow, typicalAnswerMicros } from "@/lib/billing/estimate";
import { CHAT_TITLE_MAX_CHARS } from "@/config/context";
import { ChatRowMenu } from "@/components/chat-row-menu";
import { chatShortcut, SearchChats } from "@/components/search-chats";
import { ExportMenu } from "@/components/export-menu";
import { saveFile } from "@/lib/export/export";
import * as manage from "@/components/orbit-manage";
import { EditQuestion, isStudyMode, MemoryUpdated, QuizProgress, quizRefusal, RetryButton, STUDY_TEXT, studyChipLabel, studyErrorText } from "@/components/orbit-study-mode";
import { orbitRetryBody, RETRY_TEXT, retryOffered, retryTargetFor, type RetryTarget } from "@/lib/orbit/retry";
import type { StudyMode } from "@/lib/chat/context";
import type { QuizState } from "@/lib/chat/quiz";
import { claimSend, IMAGE_PRICE_MICROS, IMAGE_TEXT, imageModeAfterEdit, imageOutcome, isImageMessage, orbitImageBody, OrbitImageReply, sendTarget } from "@/components/orbit-image";

type Message = { id: string; displayKey?: string; role: "user" | "assistant"; content: string; status?: string; model_id?: string; orbit_details?: OrbitDetails | null; attachments?: UploadedFile[];
  sources?: Source[] | null; finishReason?: string; notices?: readonly string[]; search?: string; kind?: string; imageUrl?: string | null; error?: string;
  activity?: Activity[]; // #146 PR 8a: Python runs and folder actions while the reply is written; PR 8b fix round 1: and as saved, when reopened
  serverId?: string; remembered?: string[]; // #146 PR 8c: a streamed question's saved ID; memories this reply saved
  retryPending?: boolean }; // #146 PR 8c: the old reply, still shown while Try again or Regenerate waits for the server
type Chat = { id: string; title: string; projectId: string | null; sectionFolderId?: string | null; updatedAt?: string };
/** #146 PR 10: an old chat (one of the four separate AIs, an old Wolfram or quiz chat), from GET ?provider=older. */
export type OlderChat = { id: string; title: string; modelId: string; projectId: string | null; sectionFolderId?: string | null; updatedAt: string; app: string };
/** The older chats Orbit lists: only the four separate AIs' (app is their provider), newest first. */
export const olderChats = (rows: readonly OlderChat[] | null | undefined) => (rows ?? []).filter(c => PROVIDERS.includes(c.app as ProviderId));
/** Fix round 1: GET ?provider=older returns at most this many rows a call (app/api/conversations/route.ts). */
export const OLDER_PAGE = 200;
/**
 * Pure (fix round 1): add one page of older chats (fetched at offset) to those already listed, once each. next is the
 * offset of the following page, or null when this page came back short (every older chat is loaded).
 */
export function addOlderPage(listed: readonly OlderChat[], page: readonly OlderChat[] | null | undefined, offset: number) {
  const rows = page ?? [], seen = new Set(listed.map(c => c.id));
  return { older: [...listed, ...olderChats(rows).filter(c => !seen.has(c.id))], next: rows.length < OLDER_PAGE ? null : offset + rows.length };
}
/** The app name shown beside an old chat, so nothing is relabelled as another AI. */
export const olderAppName = (c: Pick<OlderChat, "app">) => THEMES[c.app as ProviderId]?.appName ?? "AI";
const PHASES: Record<string,string> = {tool_python:"Running Python…",tool_folder:"Reading your folder…",tool_waiting:"Waiting for your OK…",tool_answering:"Orbit is answering…",tool_searching:"Searching the web…",preparing:"Preparing this turn…",planning:"Planning this request…",adaptive_summarizing:"Updating the conversation summary…",adaptive_working:"Working on coordinated tasks…",adaptive_verifying:"Checking a selected task…",adaptive_escalating:"Reworking one deficient task…",adaptive_synthesizing:"Integrating the accepted work…",adaptive_answering:"Answering directly…",voting:"Checking availability and collecting votes…",voting_without_google:"Google is unavailable. Three AIs are voting without it…",retrying_google:"Google is temporarily unavailable. Retrying its vote once…",summarizing:"Updating conversation context…",collaborating:"A specialist is contributing…",answering:"The lead is answering…"};
/** Where the other AIs are: icons at the top right on a phone (AppSwitcher), the bar on the left on a computer (AppRail). */
export const NOT_ENABLED_TEXT = "Orbit isn’t switched on yet, so your message wasn’t sent. To use ChatGPT, Claude, Gemini or Grok instead, tap its icon at the top of the screen on a phone, or pick it in the bar on the left on a computer.";
export const FILE_STILL_READING_TEXT = "A file is still being read. Send once it shows Ready.";
// #146 PR 7a: files and images in Orbit (one AI reads them). What students read.
export const FILE_LIMIT_TEXT = `Orbit takes up to ${ORBIT.maxAttachments} files per message. Send these first, then add more.`;
export const FILE_FAILED_TEXT = "Orbit couldn't read this file. Try a PDF, Word file or image.";
export const TOO_LONG_TEXT = `That's too long for one message (about ${ORBIT.messageChars.toLocaleString("en-US")} characters). Send it in parts.`;
export const MEMORY_FILE_TEXT = "Orbit may remember facts from this file and use them in other chats.";
// #146 PR 8a: Run Python and the folder in Orbit.
export const FOLDER_MEMORY_TEXT = "Orbit doesn't save memories from chats that use your folder or apps.";
export const VOICE_TOOLS_TEXT = "Voice isn't available while Run Python or Folder is on, or in a chat that has used your folder.";
export const FOLDER_DENIED_TEXT = "Allow access to your folder to send this, or remove the folder chip.";
export const TOOLS_COURSE_TEXT = {
  toolsOff: "Run Python and Folder are off while Only my course material is on.",
  courseOff: "Only my course material is off while Run Python or Folder is on.",
} as const;
/**
 * #146 PR 8a (item 29): the folder and "Don't ask for edits" for this student. Read only after claimBrowserData has
 * dropped another student's data (lib/browser-data.ts, #153); nothing is asked of the browser here.
 */
export async function loadOrbitFolder(userId: string): Promise<{ approvalMode: ApprovalMode; link: FolderLink | null; online: boolean }> {
  await claimBrowserData(userId);
  const approvalMode = loadApprovalMode();
  const link = await loadFolder().catch(() => null);
  const online = link ? (await permission(link.handle, false).catch(() => "denied")) === "granted" : false;
  return { approvalMode, link, online };
}
/** Pure: whether a saved reply in this chat used the student's folder (its Orbit details name it). */
export const usedFolder = (messages: readonly { role: string; orbit_details?: unknown }[]) =>
  messages.some(m => { if (m.role !== "assistant") return false; const d = readOrbitDetails(m.orbit_details); return Boolean(d && isToolDetails(d) && d.tools.includes("folder")); });
/**
 * Pure (tester bug 7): whether an opened chat is a folder chat. The saved rows the screen gets are only the newest ones,
 * so the server's own answer (usedFolder, from every saved reply) counts too.
 */
export const folderChatFromLoad = (data: { messages: readonly { role: string; orbit_details?: unknown }[]; usedFolder?: unknown }) =>
  data.usedFolder === true || usedFolder(data.messages);
/**
 * #146 PR 8b: whether a chat has used a plugin or files from Add from apps (saved replies say so): like a folder chat.
 * Review round 3: a reply's raw `tools` naming "plugin" or "app" is enough, as on the server, so a reply that no longer
 * parses (a plugin removed from the catalog) still counts.
 */
export const usedApps = (messages: readonly { role: string; orbit_details?: unknown }[]) =>
  messages.some(m => {
    if (m.role !== "assistant" || !m.orbit_details || typeof m.orbit_details !== "object") return false;
    const tools = (m.orbit_details as { tools?: unknown }).tools;
    return Array.isArray(tools) && (tools.includes("plugin") || tools.includes("app"));
  });
/** Pure (#146 PR 8b): an opened chat is a plugin or app chat when the server says so (usedApps) or its rows do. */
export const appsChatFromLoad = (data: { messages: readonly { role: string; orbit_details?: unknown }[]; usedApps?: unknown }) =>
  data.usedApps === true || usedApps(data.messages);
/**
 * Pure (#146 PR 8b fix round 5, tester R5-2): the chat a refused send names is an app chat when the server had already
 * saved the question with its app marker (lib/chat/turn.ts APP_FILES_MARKER). That is every tool refusal that carries the
 * chat's id after a send with files from Add from apps, except attachment_unavailable, which is refused before the
 * question is saved and unlinks the files. Plugins alone save no marker before a reply row, so they don't count here.
 */
export const appsChatAfterRefusal = (d: { tool?: unknown; conversationId?: unknown; error?: unknown }, appFiles: number): string | null =>
  d.tool === true && appFiles > 0 && typeof d.conversationId === "string" && d.error !== "attachment_unavailable" ? d.conversationId : null;
/**
 * Pure (#146 PR 8b fix round 1): a reopened reply's saved steps (GET /api/orbit `toolLog`, from tool_log), shown
 * read-only as the four chats show theirs: Python runs, folder steps and app steps, including an old Wolfram|Alpha step
 * (it reads "Used tools"). Only finished states are kept, so a saved step never shows a card that waits for an answer.
 */
export function savedActivity(replyId: string, log: unknown): Activity[] | undefined {
  if (!Array.isArray(log)) return undefined;
  const steps = log.filter((t): t is ToolLogEntry => Boolean(t) && typeof t === "object" && typeof t.name === "string" && typeof t.label === "string");
  return steps.length ? steps.map((t, i) => ({ id: `${replyId}-${i}`, name: t.name, label: t.label, status: t.status === "ok" || t.status === "declined" ? t.status : "error",
    ...(typeof t.code === "string" ? { code: t.code } : {}), ...(typeof t.output === "string" ? { stdout: t.output } : {}), ...(Array.isArray(t.links) ? { links: t.links } : {}) })) : undefined;
}
/**
 * Pure (#146 PR 8b fix round 2, R2-1): where the transcript should scroll when its box gets shorter, e.g. the message
 * box grows ("One AI reads this…", the memory line) just after a write card appeared, which hid Send and Don't send on a
 * phone. Only when the student was at the end before the change (within 8px), or Orbit's own scroll to the end is still
 * running (`following`): someone who scrolled up isn't moved. null = leave it.
 */
export function endAfterShrink(area: { scrollTop: number; scrollHeight: number; clientHeight: number }, before: number, following = false): number | null {
  if (area.clientHeight >= before) return null;
  return following || area.scrollHeight - before - area.scrollTop <= 8 ? area.scrollHeight - area.clientHeight : null;
}
/** Pure: a data file Python can read (lib/code/tools.ts DATA_FILE), attached now and not failed. */
export const hasDataFile = (files: readonly { name: string; status?: string }[]) => files.some(f => f.status !== "failed" && DATA_FILE.test(f.name));
/**
 * Pure: "Run Python for this?" shows only while Run Python is off, when a data file is attached or the message clearly
 * asks to calculate, plot or run code (lib/orbit/tool-route.ts asksForPython). Suggest-only: it never starts Python.
 */
export function suggestPython(i: { input: string; pythonOn: boolean; dataFile: boolean; disabled?: boolean }) {
  return !i.pythonOn && !i.disabled && (i.dataFile || (Boolean(i.input.trim()) && asksForPython(i.input)));
}
/** Pure: only one suggestion at a time. Python wins when a data file is attached; otherwise search keeps priority (PR 6). */
export function composerSuggestion(i: { python: boolean; search: boolean; dataFile: boolean }): "python" | "search" | null {
  if (i.python && (i.dataFile || !i.search)) return "python";
  return i.search ? "search" : i.python ? "python" : null;
}
/** Pure: whether a send carries code: true. Run Python (this chat) or an accepted suggestion (this typed message); never Continue, a quiz start or voice. */
export function pythonForSend(i: { pythonOn: boolean; pythonOnce: boolean; quizStart: boolean; continueReply: boolean; related?: boolean; voice?: boolean }) {
  return (i.pythonOn || (i.pythonOnce && !i.related)) && !i.quizStart && !i.continueReply && !i.voice;
}
/**
 * Pure: Only my course material and Run Python or the folder are never on together (the server refuses both). Turning
 * one on turns the other off, and `note` says so; turning one off changes nothing else.
 */
export function exclusiveCourseTools(state: { courseOnly: boolean; pythonOn: boolean; pythonOnce: boolean; folderOn: boolean }, change: { courseOnly: boolean } | { pythonOn: boolean } | { folderOn: boolean }) {
  if ("courseOnly" in change) {
    const off = change.courseOnly && (state.pythonOn || state.pythonOnce || state.folderOn);
    return { courseOnly: change.courseOnly, pythonOn: change.courseOnly ? false : state.pythonOn, clearPythonOnce: change.courseOnly, folderOn: change.courseOnly ? false : state.folderOn, note: off ? TOOLS_COURSE_TEXT.toolsOff : "" };
  }
  const on = "pythonOn" in change ? change.pythonOn : change.folderOn;
  return { courseOnly: on ? false : state.courseOnly, pythonOn: "pythonOn" in change ? change.pythonOn : state.pythonOn, clearPythonOnce: false,
    folderOn: "folderOn" in change ? change.folderOn : state.folderOn, note: on && state.courseOnly ? TOOLS_COURSE_TEXT.courseOff : "" };
}
/** Pure: the body for one tool round (#146 PR 8a): the results for the calls the reply asked for, and nothing new. */
export function orbitRunBody(i: { conversationId: string; replyId: string; steps: readonly Step[]; code: boolean; folder: string | null; thinkingLevel: OrbitThinking }) {
  return { conversationId: i.conversationId, run: { replyId: i.replyId, steps: i.steps }, ...(i.code ? { code: true } : {}), ...(i.folder ? { folder: { name: i.folder } } : {}),
    ...(i.thinkingLevel === "auto" ? {} : { thinkingLevel: i.thinkingLevel }) };
}
/** Pure: the status line while a round's calls run in the browser. */
export const toolStepPhase = (calls: readonly { name: string }[]) => calls.some(c => c.name === "run_python") ? "tool_python"
  // #146 PR 8b: "Using <app>…" while a plugin call runs.
  : calls.some(c => pluginOfTool(c.name)) ? `tool_plugin:${pluginOfTool(calls.find(c => pluginOfTool(c.name))!.name)}` : "tool_folder";
/** Pure (#146 PR 8b fix round 1): the status line for the one call that is running now ("Using Wikipedia…" while Wikipedia runs). */
export const callPhase = (name: string) => name === "run_python" ? "tool_python" : pluginOfTool(name) ? `tool_plugin:${pluginOfTool(name)}` : "tool_folder";
/** Pure: every call is to a tool this send chose (Python, or the folder while connected); anything else ends the reply as unfinished. */
export const callsAllowed = (calls: readonly { name: string }[], i: { code: boolean; folder: boolean; plugins?: readonly PluginId[] }) =>
  calls.length > 0 && calls.every(c => c.name === "run_python" ? i.code : pluginOfTool(c.name) ? Boolean(i.plugins?.includes(pluginOfTool(c.name)!)) : isFolderTool(c.name) && i.folder);
export const FILES_TOO_BIG_TEXT = "This is too much to read in one question. Ask about fewer pages or files.";
export const NO_FILE_AI_TEXT = "No AI can read all of this right now. Remove it or try again later.";
export const NO_PAGE_AI_TEXT = "No AI can read all of this right now: scanned pages. Remove it or try again later.";
export const DROP_TEXT = "Drop files to add them";
/** Pure: the text over the chat while files are dragged. Create image mode refuses files, so it says so (#146 PR 7a). */
export const dropOverlayText = (i: { imageMode: boolean }) => i.imageMode ? IMAGE_TEXT.noFiles : DROP_TEXT;
export const QUIZ_FILE_TEXT = "In a quiz chat, your files go to the AIs that answer.";
type AIName = { label: string; company: string };
/** Pure: the privacy line by the files. Names the one AI the server would use now (GET ?tools=files, same choice as sending). */
export function filesPrivacyText(ai: AIName | null, pages: boolean) {
  return ai ? `One AI reads this: ${ai.label} (${ai.company}).` : pages ? NO_PAGE_AI_TEXT : NO_FILE_AI_TEXT;
}
/** Pure: shown when files in this chat have been read by more than one AI company. null otherwise. */
export function readersText(readers: readonly AIName[], apps = false) {
  // #146 PR 8a: a chat that has used the folder says "files or apps".
  return readers.length > 1 ? `More than one AI has read ${apps ? "files or apps" : "files"} in this chat: ${readers.map(r => `${r.label} (${r.company})`).join(", ")}.` : null;
}
/** Pure: what a paste into the message box does. Files (a screenshot) attach; text that would pass the limit warns. */
export function pasteAction(i: { files: number; text: string; length: number; selected: number }): "files" | "too_long" | "text" {
  if (i.files > 0) return "files";
  return i.length - i.selected + i.text.length > ORBIT.messageChars ? "too_long" : "text";
}
/** Pure: a drag carries files (not text or a link), so the drop area shows. */
export const dragHasFiles = (types: readonly string[]) => types.includes("Files");
type FileDrag = { dataTransfer: { types: ArrayLike<string> | readonly string[]; files: FileList | ArrayLike<File> } | null; preventDefault(): void };
/**
 * Pure: drag handlers for the whole Orbit chat area (round 1, defect 4). A drag carrying files shows the drop area and
 * the drop attaches them; text and link drags are left alone, so they still go into the message box as before.
 */
export function fileDropHandlers(o: { enabled: () => boolean; setDragging: (on: boolean) => void; attach: (files: FileList | File[]) => void }) {
  return {
    onDragOver(e: FileDrag) { if (!e.dataTransfer || !dragHasFiles(Array.from(e.dataTransfer.types))) return; e.preventDefault(); if (o.enabled()) o.setDragging(true); },
    onDragLeave(e: { currentTarget: { contains(n: Node | null): boolean }; relatedTarget: EventTarget | null }) { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) o.setDragging(false); },
    onDrop(e: FileDrag) { if (!e.dataTransfer?.files.length) return; e.preventDefault(); o.setDragging(false); o.attach(Array.from(e.dataTransfer.files)); },
  };
}
/** Pure: a file dropped anywhere else on the Orbit screen never makes the browser open it (and leave Orbit). */
export function blockFileDrop(e: FileDrag) { if (e.dataTransfer && dragHasFiles(Array.from(e.dataTransfer.types))) e.preventDefault(); }
/**
 * Pure: the GET ?tools=files query. A saved chat is always named, so the server knows a quiz chat (round 1, defect 2).
 * #146 PR 7b: with Only my course material on, the course files count too (a draft names its course).
 */
export function filesPreviewQuery(i: { fileKey: string; active: string | null; courseOnly?: boolean; projectId?: string | null; tools?: boolean }) {
  return new URLSearchParams({ tools: "files", ...(i.fileKey ? { ids: i.fileKey } : {}), ...(i.active ? { conversationId: i.active } : {}), ...(i.tools ? { tools_on: "1" } : {}),
    ...(i.courseOnly ? { courseOnly: "1", ...(!i.active && i.projectId ? { projectId: i.projectId } : {}) } : {}) }).toString();
}
// #146 PR 7b: "Only my course material" in Orbit.
export const NO_COURSE_AI_TEXT = "No AI can read your course material right now. Turn off Only my course material or try again later.";
export const NO_COURSE_PAGE_AI_TEXT = "No AI can read your course material right now: scanned pages. Turn off Only my course material or try again later.";
export const COURSE_LINE_TEXT = "Text from this course goes to the AIs that answer.";
/** Pure (D1, D2): listed in Tools in a chat or draft with a course, or while saved on (so it can be turned off); never in a quiz chat. */
export const courseOnlyListed = (i: { course: boolean; on: boolean; quiz: boolean }) => !i.quiz && (i.course || i.on);
/**
 * Pure: whether a send says courseOnly (true or false): every send except a quiz's. So turning it off is saved on the
 * next send even in a chat that has left its course (review round 1, problem 2); where nothing is saved, false changes
 * nothing. A quiz never sends it: the server keeps the plain quiz path.
 */
export const courseOnlyOffered = (i: { course: boolean; on: boolean; quiz: boolean }) => !i.quiz;
/**
 * Pure: the course line while Only my course material is on. Names the one AI the server would use (GET ?tools=files)
 * and, when the course has scanned files, the AI that reads one a question names (D4, review round 1).
 */
export function courseOnlyPrivacyText(ai: AIName | null, pages: boolean, scans?: { ai: AIName | null }) {
  if (!ai) return pages ? NO_COURSE_PAGE_AI_TEXT : NO_COURSE_AI_TEXT;
  const main = `One AI reads your course material: ${ai.label} (${ai.company}).`;
  if (!scans || (scans.ai && scans.ai.label === ai.label && scans.ai.company === ai.company)) return main;
  return `${main} ${scans.ai ? `A scanned file you ask about by name goes to ${scans.ai.label} (${scans.ai.company}).` : "No AI can read scanned course files right now."}`;
}
/**
 * Pure (review round 1, problem 4): the files preview only for the query it answered, so another chat, a new chat, a
 * folder or a course launch never shows the previous view's AI; until the new preview answers, no AI is named.
 */
export function currentPreview<T extends { query: string }>(stored: T | null, query: string): T | null {
  return stored && stored.query === query ? stored : null;
}
/**
 * Pure (D3): Only my course material and Search the web (standing or this message) are never on together. Turning one
 * on turns the other off, and `note` says so; turning one off changes nothing else.
 */
export function exclusiveTools(state: { courseOnly: boolean; searchOn: boolean; searchOnce: boolean }, change: { courseOnly: boolean } | { searchOn: boolean }) {
  if ("courseOnly" in change) {
    const searchOff = change.courseOnly && (state.searchOn || state.searchOnce);
    return { courseOnly: change.courseOnly, searchOn: change.courseOnly ? false : state.searchOn, clearSearchOnce: change.courseOnly, note: searchOff ? COURSE_ONLY_TEXT.searchOff : "" };
  }
  return { courseOnly: change.searchOn ? false : state.courseOnly, searchOn: change.searchOn, clearSearchOnce: false, note: change.searchOn && state.courseOnly ? COURSE_ONLY_TEXT.courseOff : "" };
}
// Round 1, defect 3: a new chat's send with files that ended (Stop, lost connection) before Orbit confirmed it.
export const SAVED_CHAT_OPENED_TEXT = "Your question was saved with its files in this chat. Check whether it was answered before you send it again.";
export const MAYBE_SAVED_TEXT = "Your question may have been saved with its files. Open it from your chat list to check, then ask there.";
/** Pure: the title the server gives a new chat (lib/chat/turn.ts): the question, or the first file's name. */
export const newChatTitle = (content: string, files: readonly { name: string }[]) => (content || files[0]?.name || "Files").slice(0, 60);
/**
 * Pure: what the screen does after such a send. The server may already have saved the chat with the files, and then
 * the chips can't be sent again. Open the new chat if the refreshed list shows it; drop the chips if the server says
 * the files are no longer free (404); otherwise (not saved, or no answer) put the chips back as before.
 */
export function lostFileSendAction(i: { chats: readonly { id: string; title: string }[] | null; known: ReadonlySet<string>; title: string; preview: number | null }):
  { kind: "open"; id: string } | { kind: "drop" } | { kind: "restore" } {
  const found = (i.chats ?? []).filter(c => !i.known.has(c.id) && c.title === i.title);
  if (found.length === 1) return { kind: "open", id: found[0].id };
  if (found.length > 1 || i.preview === 404) return { kind: "drop" };
  return { kind: "restore" };
}
/**
 * Pure (round 2, R2-1): the chips to put back after a send ended early (Stop, lost connection). Once Orbit confirmed
 * the turn (its first event), the server has saved the question with its files, so they stay on that message.
 */
export function chipsToRestore<T>(i: { accepted: boolean; sent: readonly T[] }): T[] { return i.accepted ? [] : [...i.sent]; }
/**
 * Pure (round 2, R2-1): whether a form submit is a real Send. A submit from the click that pressed Stop, or from any
 * button other than Send, is ignored. Enter in the box calls send() directly and doesn't go through here.
 */
export function acceptSubmit(i: { stopping: boolean; submitter: "send" | "other" | null }) { return !i.stopping && i.submitter !== "other"; }
/** Stop and Send have separate keys, so React never turns the pressed Stop button into a submit button. */
export function ComposerAction({ busy, sendable, onStop, label = "Send" }: { busy: boolean; sendable: boolean; onStop: () => void; label?: string }) {
  return busy
    ? <button key="stop" type="button" onClick={onStop} aria-label="Stop" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-surface-000 transition hover:opacity-85"><span className="h-3 w-3 rounded-[3px] bg-current"/></button>
    : <button key="send" type="submit" data-orbit-send="" disabled={!sendable} aria-label={label} className="orbit-send grid h-9 w-9 shrink-0 place-items-center rounded-full text-white transition disabled:opacity-35">
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M10 16V4M5 9l5-5 5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </button>;
}
/** Pure: Send is allowed with text, or with files and no text (#146 PR 7a). Never while a file is still uploading. */
export const canSend = (i: { input: string; files: number; loading: boolean; uploading: boolean }) => (Boolean(i.input.trim()) || i.files > 0) && !i.loading && !i.uploading;
/** Pure: "1–3, 5" from page numbers. */
export function pageRanges(pages: readonly number[]) {
  const sorted = [...new Set(pages)].sort((a, b) => a - b), out: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    out.push(j > i ? `${sorted[i]}–${sorted[j]}` : `${sorted[i]}`);
    i = j;
  }
  return out.join(", ");
}
/** Pure: which pages of a file were read, when not all were. Names the file and pages (Noah's December 20 answer 2). */
export function pagesReadText(p: PagesRead) {
  const word = (n: number) => (n === 1 ? "page" : "pages");
  return p.read.length
    ? `Orbit read ${word(p.read.length)} ${pageRanges(p.read)} of ${p.file}, not ${word(p.skipped.length)} ${pageRanges(p.skipped)}. Ask about the others in another message.`
    : `Orbit couldn't read ${word(p.skipped.length)} ${pageRanges(p.skipped)} of ${p.file} this time. Ask about fewer pages in another message.`;
}
const ERRORS: Record<string,string> = {
  section_unavailable:"This section was removed, so its saved chat can be read but cannot use section materials. Start a new chat in a current section.",
  orbit_thinking_unavailable:"The selected thinking level is unavailable for Orbit’s configured models. Contact the team.",
  orbit_not_enabled:NOT_ENABLED_TEXT,
  orbit_provider_unavailable:"A model needed for this Orbit turn is unavailable. Completed calls may still use allowance.",
  orbit_no_capable_model:"No available Orbit model supports this request and effort setting. Try again when the required models are available.",
  orbit_invalid_plan:"Orbit could not validate its plan. Completed calls may use allowance; retry manually if needed.",
  orbit_tasks_unavailable:"This plan needs coordinated tasks, which are not available in this preview. Completed calls may use allowance.",
  orbit_task_failed:"A required task could not be completed. Earlier calls may use allowance; reopen this chat before retrying manually.",
  orbit_task_insufficient:"There is not enough supplied information to complete a required task. Add the missing context before trying again; earlier calls may use allowance.",
  orbit_verification_invalid:"Orbit could not validate a required check. The turn remains incomplete; earlier calls may use allowance.",
  orbit_verification_unavailable:"A suitable model for a required check is unavailable. The turn remains incomplete; earlier calls may use allowance.",
  orbit_escalation_unavailable:"A suitable model for reworking the task is unavailable. The turn remains incomplete; earlier calls may use allowance.",
  orbit_redundant_plan:"Orbit proposed duplicate work and stopped before running it. Planning may use allowance; retry manually if needed.",
  orbit_google_unavailable:"Google could not join the vote (503). Completed calls may still use allowance.",
  orbit_call_timeout:"A model timed out before Orbit could complete the answer. Completed calls may still use allowance.",
  orbit_vote_failed:"Orbit’s vote could not be completed. No answer was generated. Completed routing calls may still use allowance.",
  attachment_unavailable:"An attached file is no longer available. Remove it and attach it again.",
  orbit_quiz_files:"Quiz chats read text files only. Remove the image or scanned file, or ask about it in a new Orbit chat.",
  orbit_files_unavailable:NO_PAGE_AI_TEXT,
  bad_request:"That message could not be sent. Check the attached files (up to 3) and try again.",
  orbit_busy:"Another Orbit turn is running on your account. Wait for it to finish.",
  orbit_call_failed:"A provider call failed. Any partial answer is saved. You can send a follow-up to try again.",
  orbit_incomplete_response:"The model did not finish. Any partial answer is saved; check it before using it.",
  budget:"Your remaining allowance could not cover the next step. Earlier routing or specialist calls may already have used allowance.",
  paused:"Orbit has been paused by the team.",trial_expired:"Your trial has ended.",fx_not_configured:"Usage billing needs configuration by the team.",
  skills_too_long:"Your skills are too long for this question. Turn some off in Plugins & skills.", // #146 PR 8b fix round 4
  rate_limited:"Please wait a minute before starting another turn.",context_too_large:"This request is too large for Orbit's context limit. Split it into smaller parts.",
  orbit_helper_limit:"This request exceeds Orbit's routing and collaboration allowance. Try a smaller task.",
  db_setup:"Orbit's database update has not been applied. Contact the team.",
  save_failed:"The answer could not be fully saved. Refresh to check your saved chat before continuing.",
  orbit_postsave_failed:"Your answer is complete and saved, but related chat, practice, memory or attachment updates could not all be confirmed. Reopen the chat to check before sending another request.",
  reserve_failed:"Orbit couldn't check your allowance right now. Your message was not sent; try again shortly.",
  load_failed:"Orbit couldn't load this chat right now. Your message was not sent; try again shortly.",
  // Review round 3 (suggestion 2): the chat's earlier messages couldn't be read, so no answer was started.
  history_unavailable:"Orbit couldn't read this chat's earlier messages, so no answer was started and nothing was charged. Try again shortly.",
  not_found:"This Orbit chat is no longer available. Start a new chat or reopen it from the sidebar.",
  course_unavailable:"This course is no longer available. Choose a current course and try again.",
  quiz_start_required:"Open this saved quiz from the course workspace before sending its first message.",
  quiz_already_started:"This quiz already started. Reopen it from Saved quizzes to continue.",
  quiz_turn_pending:"The previous quiz answer is still finishing. Refresh this chat before continuing.",
  invalid_quiz:"This saved quiz needs to be recreated from the course workspace.",
  course_only_web:"Search the web can't be used with Only my course material. Turn one of them off and send again.",
  course_only_no_course:"Only my course material needs a course. Turn it off in Tools, or open a chat in a course.",
  course_only_quiz:"Quiz chats can't use Only my course material. Turn it off in Tools.",
  study_widget_invalid:"The model didn't create an interactive study set. Send the prepared retry request to try again; completed calls may use allowance.",
  not_signed_in:"Your sign-in expired. Sign in again, then reopen your saved chat.",
  voice_quiz_chat:"Voice isn't available in quiz chats.",
  // #146 PR 8a: Run Python and Folder.
  tools_quiz_chat:"Run Python and Folder aren't available in quiz chats. Turn them off in Tools.",
  course_only_tools:"Run Python and Folder can't be used with Only my course material. Turn one of them off and send again.",
  voice_tools:"Voice isn't available while Run Python or Folder is on, or in a chat that has used your folder.",
};

/** The plain-word refusals, for tests that check the exact text a code maps to. */
export const ERRORS_FOR_TEST: Readonly<Record<string, string>> = ERRORS;
// #146 PR 6: what students read about tool turns (docs/ORBIT_TOOLS_PLAN.md section 10).
export const TOOL_TEXT = {
  unavailable: "That tool isn't available right now.",
  failed: "That tool didn't work. Orbit answered without it.",
  couldntFinish: "Orbit couldn't finish. Try again.",
  timeout: "This took too long and stopped. Try again.",
  notSetUp: "This tool isn't available yet.",
  noRoom: "There wasn't room to use tools on this question.",
  allowance: "You've used your AI allowance for now.",
  signIn: "Please sign in again.",
  notFinished: "This answer didn't finish.",
} as const;
export const TOOL_NOTICE_TEXT: Record<string, string> = {
  tools_withheld: TOOL_TEXT.noRoom,
  history_trimmed: "Orbit sent fewer older messages to stay within this question's limit.",
  summary_skipped: "Older messages weren't summarized for this answer, so it may not remember them.",
  results_shortened: "Orbit read part of this, not all of it.",
  files_partial: "Orbit read part of your files, not all of it.",
  course_scan_unread: "A scanned course file wasn't read for this question. Ask about it by name to read it.",
};
export const SEARCH_STATE_TEXT: Record<string, string> = {
  failed: TOOL_TEXT.failed,
  empty: "The search found nothing, so this answer isn't from a search.",
  unavailable: TOOL_TEXT.notSetUp,
};
/** Pure: the privacy line shown only while Search the web is on. Names the AI the server would use. */
export function searchPrivacyText(ai: { label: string; company: string } | null) {
  return `Search words go to Tavily. The results and your question go to ${ai ? `${ai.label} (${ai.company})` : "the one AI that answers"}.`;
}
/** Pure: the "no room" advice names only the tools the student turned on (tester round 1, bug 5). */
export function noRoomText(on: { search: boolean; python: boolean; folder: boolean; plugins?: boolean }) {
  const off = [on.search ? "Search the web" : "", on.python ? "Run Python" : "", on.folder ? "Folder" : "", on.plugins ? ORBIT_PLUGIN_TEXT.noRoomName : ""].filter(Boolean);
  return `${TOOL_TEXT.noRoom} Try a shorter question${off.length ? `, or turn off ${off.length > 1 ? `${off.slice(0, -1).join(", ")} or ${off.at(-1)}` : off[0]}` : ""}.`;
}
/**
 * Pure: a tool turn's refusal or failure, in plain words. `files`: the question had files (#146 PR 7a). `on`: the tools
 * this send used (#146 PR 8a); without it, a search turn as before. `round`: a later tool round of the same reply.
 */
export function toolErrorText(code: unknown, files = false, on: { search: boolean; python: boolean; folder: boolean; plugins?: boolean } = { search: true, python: false, folder: false }, round = false) {
  // Tester round 2 (bug 6): a refused Python or folder round (stale, or its text changed) isn't about attached files.
  if (code === "bad_request" && (round || (!files && (on.python || on.folder || on.plugins)))) return TOOL_TEXT.couldntFinish;
  const plugin = pluginErrorText(code, Boolean(on.plugins)); // #146 PR 8b: the refusal names plugins when they were on
  if (plugin) return plugin;
  if (files && (code === "orbit_turn_budget" || code === "orbit_call_limit" || code === "context_too_large")) return FILES_TOO_BIG_TEXT;
  if (code === "budget" || code === "orbit_turn_budget" || code === "orbit_call_limit") return code === "budget" ? TOOL_TEXT.allowance : noRoomText(on);
  if (code === "not_signed_in") return TOOL_TEXT.signIn;
  if (files && code === "orbit_tool_unavailable") return NO_FILE_AI_TEXT; // the student picked no tool; no AI can read the files
  if (code === "orbit_tool_unavailable" || code === "not_configured" || code === "provider_disabled") return TOOL_TEXT.unavailable;
  if (code === "timeout" || code === "orbit_turn_timeout") return TOOL_TEXT.timeout;
  if (typeof code === "string" && ERRORS[code] && !["orbit_call_failed", "orbit_incomplete_response", "budget"].includes(code)) return ERRORS[code];
  return TOOL_TEXT.couldntFinish;
}
/** Pure (#146 PR 9a): a Create image refusal or failure, in plain words. */
export function imageErrorText(code: unknown) {
  if (code === "not_configured" || code === "provider_disabled" || code === "no_image_model") return IMAGE_TEXT.unavailable;
  if (code === "budget") return TOOL_TEXT.allowance;
  if (code === "not_signed_in") return TOOL_TEXT.signIn;
  if (code === "offline_image") return IMAGE_TEXT.offline;
  if (code === "save_failed") return IMAGE_TEXT.saveFailed;
  if (code === "image_not_saved") return IMAGE_TEXT.notSaved;
  if (code === "too_long") return IMAGE_TEXT.tooLong;
  if (code === "image_quiz_chat") return IMAGE_TEXT.quiz;
  if (code === "empty_message") return IMAGE_TEXT.empty;
  if (code === "timeout") return IMAGE_TEXT.timeout;
  if (typeof code === "string" && ["orbit_not_enabled", "rate_limited", "orbit_busy", "paused", "not_found", "course_unavailable", "load_failed", "reserve_failed", "trial_expired", "fx_not_configured"].includes(code)) return ERRORS[code];
  return IMAGE_TEXT.failed;
}
// #146 PR 9b: voice in Orbit (docs/ORBIT_TOOLS_PLAN.md sections 2, 5 and 10). What students read.
export const VOICE_TEXT = {
  dictate: "Dictate a message",
  talk: "Talk with Orbit",
  transcribing: "Transcribing…",
  dictationPrivacy: "Your voice is sent to OpenAI to turn into text.",
  sendsHeard: "Orbit sends what it hears as your question.",
  short: "Voice gives short, quick answers. Turn on Search the web if you need recent facts.",
  // Fix round 3: with Only my course material on, Search the web can't be turned on, so voice says where answers come from.
  shortCourse: "Voice gives short, quick answers, only from your course material.",
  quiz: "Voice isn't available in quiz chats.",
  // Fix round 3: orbit_busy is account-wide, so the busy line names the account, not this chat.
  wait: "Another Orbit turn is running on your account. Wait a moment, then tap the circle.",
  notFinished: "This answer didn't finish. What Orbit said is saved in the chat.",
  // Fix round 1: what a dictation shows if the student opened another chat while it was being transcribed.
  dictationMoved: "You switched chats while Orbit was transcribing, so those words weren't added. Dictate again here.",
} as const;
/** #146 PR 9b fix round 1: the voice screen's own words for a refused or failed voice turn (the composer keeps its text). */
export const VOICE_ERROR_TEXT = {
  unavailable: "Voice answers aren't available right now. Try again later.",
  tooBig: "That question is too big for a voice answer. Try a shorter question.",
  tooBigSearch: "That question is too big for a voice answer. Try a shorter question, or turn off Search the web.",
  allowance: "You've used your AI allowance for now. Close voice to open Usage.",
  timeout: "That took too long and stopped. Tap the circle to try again.",
  failed: "Orbit couldn't answer that. Tap the circle to try again.",
} as const;
/**
 * Pure (fix round 1): a voice turn's refusal or failure, for the voice screen. Search the web is named only when it was
 * on; the allowance line says where Usage is. Codes without voice wording use the typed text (never the files text).
 */
export function voiceErrorText(code: unknown, i: { searchOn: boolean; appsChat?: boolean }) {
  // Fix round 5 (tester R5-2): voice refused in a plugin or app chat (not a folder chat) names plugins and apps.
  if (code === "voice_tools" && i.appsChat) return ORBIT_PLUGIN_TEXT.voice;
  if (code === "orbit_tool_unavailable" || code === "orbit_files_unavailable" || code === "not_configured" || code === "provider_disabled") return VOICE_ERROR_TEXT.unavailable;
  if (code === "orbit_turn_budget" || code === "orbit_call_limit" || code === "context_too_large") return i.searchOn ? VOICE_ERROR_TEXT.tooBigSearch : VOICE_ERROR_TEXT.tooBig;
  if (code === "budget") return VOICE_ERROR_TEXT.allowance;
  if (code === "timeout" || code === "orbit_turn_timeout") return VOICE_ERROR_TEXT.timeout;
  if (code === "voice_quiz_chat") return VOICE_TEXT.quiz;
  if (code === "orbit_busy") return VOICE_TEXT.wait;
  if (code === "not_signed_in" || (typeof code === "string" && ERRORS[code] && !["orbit_call_failed", "orbit_incomplete_response"].includes(code))) return toolErrorText(code);
  return VOICE_ERROR_TEXT.failed;
}
/** Fix round 2: the composer's line for a voice refusal, seen once the voice screen closes. */
export const VOICE_COMPOSER_TEXT = {
  allowance: "You've used your AI allowance for now.",
  timeout: "That voice answer took too long and stopped. Try again.",
  failed: "Orbit couldn't answer that voice question. Try again.",
  // Fix round 3: busy, without the voice screen's circle.
  wait: "Another Orbit turn is running on your account. Wait a moment and try again.",
} as const;
/**
 * Pure (fix round 2): what the composer shows for a voice turn's refusal or failure. The same words as the voice screen
 * (voiceErrorText: Search the web only when it was on, never a raw code), without the voice screen's own directions
 * ("Tap the circle", "Close voice"); the composer's Open Usage link follows the allowance line.
 */
export function voiceComposerText(code: unknown, i: { searchOn: boolean; appsChat?: boolean }) {
  const text = voiceErrorText(code, i);
  return text === VOICE_ERROR_TEXT.allowance ? VOICE_COMPOSER_TEXT.allowance : text === VOICE_ERROR_TEXT.timeout ? VOICE_COMPOSER_TEXT.timeout
    : text === VOICE_ERROR_TEXT.failed ? VOICE_COMPOSER_TEXT.failed : text === VOICE_TEXT.wait ? VOICE_COMPOSER_TEXT.wait : text;
}
type VoiceAI = { label: string; company: string };
/**
 * Pure: a dictated transcript added to what is typed (a space between), never sent. A transcript that would pass the
 * message box's limit is refused with TOO_LONG_TEXT, never cut; the typed text stays.
 */
export function appendDictation(current: string, heard: string): { text: string } | { error: string } {
  const add = heard.trim();
  if (!add) return { text: current };
  const text = current.trim() ? `${current.trimEnd()} ${add}` : add;
  return text.length > ORBIT.messageChars ? { error: TOO_LONG_TEXT } : { text };
}
/** Pure: the voice screen's AI line. Before a reply, the AI the server would use (GET ?tools=voice); after one, the AI that answered. */
export function voiceAIText(preview: VoiceAI | null, answered: VoiceAI | null) {
  if (answered) return `Answered by ${answered.label} (${answered.company}).`;
  return preview ? `One AI answers: ${preview.label} (${preview.company}).` : VOICE_ERROR_TEXT.unavailable;
}
/** Pure: the AI that wrote a saved or streamed reply, from its model ID. */
export function replyAI(modelId: string | null | undefined): VoiceAI | null {
  const model = modelId ? getModel(modelId) : undefined;
  return model ? { label: model.label, company: COMPANY[model.provider] } : null;
}
/**
 * Pure: the voice screen's privacy lines: where the voice and question go, short answers, and Tavily when Search the web is
 * on. Fix round 3: with Only my course material on, the short-answer line says answers come only from the course material
 * (never "Turn on Search the web", which that chat refuses) and there is no Tavily line.
 */
export function voiceNotes(i: { searchOn: boolean; ai: VoiceAI | null; courseOnly?: boolean }): string[] {
  return [`${VOICE_TEXT.dictationPrivacy} ${VOICE_TEXT.sendsHeard}`, i.courseOnly ? VOICE_TEXT.shortCourse : VOICE_TEXT.short,
    ...(i.searchOn && !i.courseOnly ? [searchPrivacyText(i.ai)] : [])];
}
/** Pure: the reply the voice screen reads: the newest text answer (never an image), without hidden markers or [W#] numbers. */
export function voiceReply(messages: readonly Pick<Message, "id" | "role" | "content" | "status" | "kind" | "model_id" | "error">[]) {
  const r = [...messages].reverse().find(m => m.role === "assistant" && !isImageMessage(m));
  return r ? { id: r.id, content: hideRememberMarkers(r.content).replace(/\s?\[[SW]\d+\]/g, ""), status: r.status ?? "complete", error: r.error } : null;
}
/** Pure: Listen (read aloud) shows only under a finished text answer with words: not while streaming, not on a failed one. */
export const showListen = (m: { status?: string; content: string }) => m.status !== "streaming" && m.status !== "error" && Boolean(m.content.trim());
/**
 * Pure: the "Talk with Orbit" button. Hidden where the browser can't record, and while a dictation is recording or
 * transcribing (fix round 1: one microphone at a time, and Send keeps its room at 375px); disabled while busy and in
 * quiz chats.
 */
export function voiceButtonState(i: { supported: boolean; busy: boolean; loading: boolean; quiz: boolean; dictation: "idle" | "recording" | "working"; tools?: boolean; plugins?: boolean }): { show: boolean; disabled: boolean; reason: string | null } {
  // #146 PR 8a: also disabled while Run Python or the folder is on, or in a chat that has used the folder.
  // #146 PR 8b (fix round 1): and while a plugin is chosen, or in a plugin or app chat, with the plugin reason.
  return { show: i.supported && i.dictation === "idle", disabled: i.busy || i.loading || i.quiz || Boolean(i.tools) || Boolean(i.plugins) || i.dictation !== "idle", reason: i.quiz ? VOICE_TEXT.quiz : i.tools ? VOICE_TOOLS_TEXT : i.plugins ? ORBIT_PLUGIN_TEXT.voice : null };
}
/**
 * Pure (#146 PR 8a, tester round 1 bug 3): a Talk with Orbit button that is off for a reason (a quiz chat, Run Python or
 * the folder) stays focusable and tappable (aria-disabled), so a tap can show the reason on screen; a phone has no
 * hover for the tooltip. While busy, loading or dictating it is plainly disabled, as before.
 */
export function talkButtonMode(t: { disabled: boolean; reason: string | null }, i: { busy: boolean; loading: boolean; dictating: boolean }) {
  const explain = t.disabled && Boolean(t.reason) && !i.busy && !i.loading && !i.dictating;
  return { disabled: t.disabled && !explain, ariaDisabled: explain };
}
/** Pure (fix round 1): a transcript is added only in the chat its dictation started in (view numbers; null = unknown). */
export const dictationLands = (startedIn: number | null, now: number) => startedIn === null || startedIn === now;
/**
 * Pure (fix round 1): the composer's error line when a dictation starts again or succeeds. Only the last dictation's own
 * error is cleared; a file or refused-send error stays.
 */
export const errorAfterDictation = (current: string, dictationError: string | null) => dictationError !== null && current === dictationError ? "" : current;
/** Pure: what an Orbit voice send tells the voice screen: the refusal or failure it showed, or that the answer didn't finish. */
export function voiceSendResult(i: { failure: string | null; status: string | null }): VoiceSendResult {
  if (i.failure) return { error: i.failure };
  return { error: i.status && i.status !== "complete" ? VOICE_TEXT.notFinished : null };
}
/** Pure: the Add files hint in Tools. In image mode Add files is disabled, so the hint says how to turn it back on. */
export const addFilesHint = (i: { imageMode: boolean; count: number }) => i.imageMode ? IMAGE_TEXT.noFiles
  : i.count >= ORBIT.maxAttachments ? `${ORBIT.maxAttachments} files added, the most for one message` : `Up to ${ORBIT.maxAttachments} files: documents, PDFs (scanned too) or images. You can also paste or drop them`;
/** Pure: Related questions show only on answers built from web results. */
export const hasWebResults = (m: { search?: string | null; sources?: readonly { kind?: string }[] | null; orbit_details?: unknown }) =>
  m.search === "ok" || Boolean(m.sources?.some(s => s.kind === "web")) || (() => { const d = readOrbitDetails(m.orbit_details); return Boolean(d && isToolDetails(d) && d.search === "ok"); })();
/** Pure: the text to copy or read aloud: no hidden markers, no [W#] numbers. */
export const spokenAnswer = (content: string) => hideRelatedMarkers(hideRememberMarkers(content), true).replace(/\s?\[[SW]\d+\]/g, "").trim();

export function orbitErrorText(code: unknown, phase: "start" | "finish") {
  if (phase === "finish" && code === "reserve_failed") return "Orbit could not reserve the next call. Your turn may already be saved, and completed calls may use allowance. Reopen the chat before retrying manually.";
  // Review round 4 (problem 1): on a later Run Python or folder round, round 1 was already answered and charged.
  if (phase === "finish" && code === "history_unavailable") return "Orbit couldn't read this chat's earlier messages for the next step. Your reply may be partly saved, and completed calls may use allowance. Reopen the chat before trying again.";
  if (typeof code === "string" && ERRORS[code]) return ERRORS[code];
  const safeCode = typeof code === "string" && /^[a-z_]{1,40}$/.test(code) ? ` (${code})` : "";
  return phase === "start" ? `Orbit could not start this turn${safeCode}. Your message was not sent; try again.` : `Orbit could not finish this turn${safeCode}. Completed calls may still use allowance.`;
}

/** The POST /api/orbit body. Auto thinking sends no thinkingLevel, so the server keeps its own default. */
export function orbitRequestBody(i: { content: string; thinkingLevel: OrbitThinking; startQuiz: boolean; attachmentIds: string[]; conversationId: string | null; projectId?: string; web?: boolean; continueReply?: boolean; courseOnly?: boolean; voice?: boolean; code?: boolean; folder?: string | null; mode?: StudyMode }) {
  // #146 PR 9b: a voice turn sends what was heard, with no files, no thinking level (voice ignores it) and no quiz start.
  // Search only with the standing Search the web (the caller decides web; never with course-only). Only my course
  // material (#146 PR 7b) is sent as on a typed send, so a voice turn in a course-only chat stays course-only.
  if (i.voice) return { content: i.content, voice: true, ...(i.conversationId ? { conversationId: i.conversationId } : { projectId: i.projectId }), ...(i.web ? { web: true } : {}),
    ...(i.courseOnly !== undefined ? { courseOnly: i.courseOnly } : {}) };
  // Continue on a cut-off tool answer stays on the tool path with the same AI (the server checks), and never forces a search.
  if (i.continueReply && i.conversationId) return { content: i.content, ...(i.thinkingLevel === "auto" ? {} : { thinkingLevel: i.thinkingLevel }), startQuiz: false, conversationId: i.conversationId, continueReply: true };
  return { ...(i.mode ? { mode: i.mode } : {}), content: i.content, ...(i.thinkingLevel === "auto" ? {} : { thinkingLevel: i.thinkingLevel }), startQuiz: i.startQuiz, ...(i.attachmentIds.length ? { attachmentIds: i.attachmentIds } : {}), ...(i.conversationId ? { conversationId: i.conversationId } : { projectId: i.projectId }), ...(i.web ? { web: true } : {}),
    // #146 PR 7b: sent wherever it is offered, so turning it off is saved on this send (D8). Continue keeps the chat's setting.
    ...(i.courseOnly !== undefined ? { courseOnly: i.courseOnly } : {}),
    // #146 PR 8a: Run Python and the folder (its name only), only when chosen; never on voice or Continue (above).
    ...(i.code ? { code: true } : {}), ...(i.folder ? { folder: { name: i.folder } } : {}) };
}
/** Pure: the tool-turn details a streamed event carries (meta, done, error), so the live reply matches the reloaded one. */
export function streamedToolDetails(ev: { details?: unknown }): ToolTurnDetails | undefined {
  const details = readOrbitDetails(ev.details);
  return details && isToolDetails(details) ? details : undefined;
}
/**
 * Fix round 6: the free rule only suggests search. True when what's typed looks like it needs the web and Search the
 * web is off; sending without accepting is a plain turn (no Tavily call, no tool turn).
 */
export function suggestSearch(i: { input: string; searchOn: boolean; disabled?: boolean }) {
  return !i.searchOn && !i.disabled && Boolean(i.input.trim()) && orbitToolRoute({ content: i.input }).kind === "search";
}
/** The privacy line under the composer: only while Search the web is on, or the suggestion is accepted for this message. */
export function SearchPrivacyNote({ on, ai }: { on: boolean; ai: { label: string; company: string } | null }) {
  return on ? <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-ink-muted">{searchPrivacyText(ai)}</p> : null;
}
/** #146 PR 7a: the lines by the files: the one AI that reads them, more than one AI in this chat, and the memory note. */
export function FilesPrivacyNote({ ai, pages, readers, memory, quiz, folder }: { ai: AIName | null; pages: boolean; readers: readonly AIName[]; memory: boolean; quiz?: { refused: boolean };
  folder?: { memory: boolean } }) { // #146 PR 8a: the folder chip shows, or the chat has used the folder
  const more = quiz ? null : readersText(readers, Boolean(folder));
  return <div role="status" aria-live="polite" className="mb-1 space-y-0.5 px-1 text-[16px] leading-6 text-ink-muted">
    {/* A quiz chat keeps the plain path: no single AI reads the files there, and images and scans are refused. */}
    <p>{quiz ? (quiz.refused ? ERRORS.orbit_quiz_files : QUIZ_FILE_TEXT) : filesPrivacyText(ai, pages)}</p>
    {more && <p>{more}</p>}
    {/* A chat that uses the folder saves no memories at all, so the file line would be wrong there. */}
    {memory && !folder?.memory && <p>{MEMORY_FILE_TEXT}</p>}
    {folder?.memory && <p>{FOLDER_MEMORY_TEXT}</p>}
  </div>;
}
/** "Search the web for this?" (44px target). Accepting turns Search the web on; the button then goes away. */
export const SEARCH_SUGGESTION_TEXT = "Search the web for this?";
export function SearchSuggestion({ onAccept }: { onAccept: () => void }) {
  return <button type="button" onClick={onAccept} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-200 px-3 text-sm font-medium text-ink transition hover:bg-surface-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden className="shrink-0 text-ink-muted"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5"/><path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
    {SEARCH_SUGGESTION_TEXT}
  </button>;
}
/** #146 PR 8a: "Run Python for this?" (44px). Accepting runs Python for this message only; focus stays in the box. */
export function PythonSuggestion({ onAccept }: { onAccept: () => void }) {
  return <button type="button" onClick={onAccept} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-200 px-3 text-sm font-medium text-ink transition hover:bg-surface-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden className="shrink-0 text-ink-muted"><path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    {PYTHON_TEXT.suggestion}
  </button>;
}
/**
 * Review round 4 (tester R7-1): accepting the suggestion turns search on for this message only (searchOnce), never
 * the standing Tools → Search the web choice, and keeps focus on the message box (the button disappears).
 * Tester R9-1: searchOnce holds the (trimmed) text it was accepted for, so searchOnceAfterEdit can tell when the
 * text is no longer that message.
 */
export function acceptSearchSuggestion(setSearchOnce: (text: string | null) => void, text: string, messageBox: { focus: () => void } | null) {
  setSearchOnce(text.trim());
  messageBox?.focus();
}
/**
 * Pure: whether a send carries web: true. Search the web (standing) or an accepted suggestion (this message); never a
 * quiz start or Continue. Review round 5: a tapped Related question (related) isn't the typed text the suggestion was
 * accepted for, so only the standing Search the web applies to it.
 */
export function searchForSend(i: { searchOn: boolean; searchOnce: boolean; quizStart: boolean; continueReply: boolean; related?: boolean }): boolean {
  return (i.searchOn || (i.searchOnce && !i.related)) && !i.quizStart && !i.continueReply;
}
/**
 * Pure: the one-message search after a send. Cleared once the server accepted a turn that carried it, so the next
 * message is plain again; kept when the send failed before that (offline, signed out, refused), so Send searches again.
 */
export function searchOnceAfterSend(searchOnce: string | null, send: { carriedWeb: boolean; accepted: boolean }): string | null {
  return send.carriedWeb && send.accepted ? null : searchOnce;
}
/**
 * Pure (tester R8-1, R9-1): the one-message search belongs to the exact text it was accepted for (searchOnce holds
 * it, trimmed). Kept only while the box's text (trimmed) still starts with that text, i.e. the student is typing more
 * of the same message. Cleared when the box is emptied, its text is replaced (a starter, Prepare retry, a course
 * launch), pasted or typed over (select-all), or cut short. A failed send restores the same text without calling
 * this, so Send still searches.
 */
export function searchOnceAfterEdit(searchOnce: string | null, edit: { text: string; replaced: boolean }): string | null {
  if (searchOnce === null || edit.replaced) return null;
  const text = edit.text.trim();
  return text !== "" && text.startsWith(searchOnce) ? searchOnce : null;
}
/** Pure: the first status a send shows. A live send with search waits on the server's search before the answer. */
export function startingPhase(i: { web: boolean; live: boolean | undefined }): "tool_searching" | "preparing" {
  return i.web && i.live ? "tool_searching" : "preparing";
}
/** Under a question on a computer, Copy and the closed Edit button show on hover or focus (always on a phone). */
const HOVER_REVEAL = "opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100";
/** The search chip in the composer (standing "Search the web" or "this message"), with a 44px × that turns it off. */
export const SEARCH_ONCE_TEXT = "Search the web: this message";
export function SearchChip({ label, removeLabel, onRemove, disabled }: { label: string; removeLabel: string; onRemove: () => void; disabled?: boolean }) {
  return <span className="inline-flex min-h-11 items-center gap-1 rounded-full border border-line bg-surface-200 pl-3 pr-1 text-sm font-medium text-ink">
    {label}
    <button type="button" onClick={onRemove} disabled={disabled} aria-label={removeLabel} className="grid h-11 w-11 place-items-center rounded-full text-ink-muted transition hover:bg-surface-300 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
    </button>
  </span>;
}
/** Turning off Search the web keeps keyboard focus on the message box instead of dropping it to the page. */
export function turnOffSearch(setSearchOn: (on: boolean) => void, messageBox: { focus: () => void } | null) {
  setSearchOn(false);
  messageBox?.focus();
}
// What Continue sends and shows; the server adds the instruction for the AI (lib/orbit/tool-route.ts).
export const CONTINUE_TEXT = CONTINUE_MESSAGE;
/** Why a tool-turn reply stopped: the live stream's reason, or the saved one after a reload (review round 2). */
export function toolFinishReason(m: { finishReason?: string; orbit_details?: OrbitDetails | null }): string | undefined {
  return m.finishReason ?? (m.orbit_details && isToolDetails(m.orbit_details) ? m.orbit_details.finishReason : undefined);
}
/** A tool-turn reply that didn't finish, with Continue (44px target) when it hit the length limit and is the newest. */
export function ToolPartialNote({ finishReason, last, disabled, onContinue }: { finishReason?: string; last: boolean; disabled: boolean; onContinue: () => void }) {
  return <p className="mt-2 text-sm text-ink-muted">{finishReason==="length"?"This answer reached its length limit.":TOOL_TEXT.notFinished}{last&&finishReason==="length"&&<>{" "}<button type="button" disabled={disabled} onClick={onContinue} className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 font-medium text-brand underline underline-offset-4 disabled:opacity-40">Continue</button></>}</p>;
}

/**
 * Under a reply that didn't finish. A tool reply (a round left waiting after a closed tab, Stop, or a failed round, saved
 * as partial or as an error with its text kept) says "This answer didn't finish.", with Continue only after the length
 * limit; never Continue into a waiting round (#146 PR 8a, item 8). Other partial replies keep "[Incomplete answer]".
 */
export function ReplyEndNote({ message: m, last, disabled, onContinue }: { message: { status?: string; content: string; finishReason?: string; orbit_details?: OrbitDetails | null }; last: boolean; disabled: boolean; onContinue: () => void }) {
  const tool = Boolean(m.orbit_details && isToolDetails(m.orbit_details));
  if (m.status === "partial") return tool ? <ToolPartialNote finishReason={toolFinishReason(m)} last={last} disabled={disabled} onContinue={onContinue}/> : <p className="mt-2 text-xs text-ink-subtle">[Incomplete answer]</p>;
  if (m.status === "error" && tool && m.content.trim() && m.content !== STUDY_WIDGET_ERROR_TEXT) return <ToolPartialNote last={last} disabled={disabled} onContinue={onContinue}/>;
  return null;
}
/** A tool turn's answer: which AI wrote it and whether it searched. No votes; one AI answered. */
export function ToolChip({ details, status, content }: { details: ToolTurnDetails; status?: string; content?: string }) {
  const label = getModel(details.modelId)?.label ?? "One AI";
  const searched = details.search === "ok" || details.search === "empty";
  // Tester round 1 (bug 4): only a reply still being written says "Answering:". One that stopped (a round left waiting
  // after a closed tab, Stop, a failed round) says it was only partly answered. Review round 2: an error reply with no
  // text wasn't partly answered at all.
  const who = details.demo ? `Demo reply from ${label}` : status === "complete" ? `Answered by ${label}` : status === undefined || status === "streaming" ? `Answering: ${label}`
    : status === "error" && content !== undefined && !content.trim() ? `No answer from ${label}` : `Partly answered by ${label}`;
  return <p className="mb-3 inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-surface-100 py-1 pl-1 pr-3 text-sm text-ink-muted">
    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-200"><ProviderLogo provider={details.provider} size={13} /></span>
    <span className="min-w-0 truncate"><span className="font-medium text-ink">{who}</span>{searched ? " · searched the web" : ""}</span>
  </p>;
}

/** A failure Orbit already explains in plain words. Anything else is mapped by orbitFailureText. */
export class OrbitSendError extends Error {}
export const OFFLINE_TEXT = "You’re offline or the connection dropped. Your message wasn’t sent. Try again.";
/** What the student reads when a send fails. Browsers report a lost connection as a TypeError ("Failed to fetch"), which is never shown raw. */
export function orbitFailureText(error: unknown, state: { responded: boolean; accepted: boolean; completed: boolean; aborted: boolean }) {
  if (state.completed) return "Your answer is complete and saved. The connection closed afterward; reopen the chat to check any other updates.";
  if (state.aborted) return "Stopped locally. A dispatched answer may still finish and use allowance. Reopen the chat to check the saved result.";
  if (error instanceof OrbitSendError) return error.message;
  const network = error instanceof TypeError;
  if (!state.accepted) {
    if (network && !state.responded) return OFFLINE_TEXT;
    return network ? "The connection dropped while sending. Your message may not have reached Orbit. Reopen your chats to check before trying again." : orbitErrorText(undefined, "start");
  }
  return network ? "The connection dropped before Orbit finished. Part of the answer may be saved. Reopen the chat to check it before continuing." : orbitErrorText(undefined, "finish");
}

/** Routing selection is not proof of a completed answer or specialist contribution. */
export function LeadChip({ decision: raw, status, content }: { decision: OrbitDetails; status?: string; content: string }) {
  const [open, setOpen] = useState(false);
  const decision = readOrbitDetails(raw);
  if (!decision) return null;
  if (isToolDetails(decision)) return <ToolChip details={decision} status={status} content={content} />;
  if (isAdaptiveDetails(decision)) {
    const answered = !decision.demo && decision.status === "complete" && status === "complete" && Boolean(hideRememberMarkers(content).trim());
    return <AdaptiveActivityPanel run={decision} answered={answered} messageStatus={status}/>;
  }
  const votes = decision.ballots.filter(b => b.nominee === decision.lead).length;
  const lead = getModel(decision.leadModelId)?.label;
  const answered = !decision.demo && status === "complete" && Boolean(hideRememberMarkers(content).trim());
  const attribution = decision.demo ? "Simulated lead" : answered ? "Answered by" : "Selected lead";
  return <div className="mb-3">
    <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
      className="inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-surface-100 py-1 pl-1 pr-3 text-left text-xs text-ink-muted transition hover:border-line-strong hover:text-ink">
      <span className="flex shrink-0 -space-x-1.5">
        {PROVIDERS.filter(p => !decision.unavailableProviders?.includes(p)).map(p => <span key={p} className={`grid h-6 w-6 place-items-center rounded-full border-2 border-surface-100 bg-surface-200 ${p === decision.lead ? "relative z-10 ring-2 ring-brand" : "opacity-60"}`}><ProviderLogo provider={p} size={13} /></span>)}
      </span>
      <span className="min-w-0 truncate">{attribution} <span className="font-medium text-ink">{THEMES[decision.lead].appName}</span>
        {decision.specialist ? <>{decision.demo ? " · simulated specialist selected: " : " · specialist selected: "}<span className="font-medium text-ink">{THEMES[decision.specialist].appName}</span></> : null} · {votes} of {decision.ballots.length} {decision.demo ? "simulated votes" : "votes"}{decision.tied ? " (tie-break)" : ""}</span>
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    <OrbitAvailabilityNotice decision={decision} />
    {open && <div className="model-menu mt-2 rounded-2xl border border-line bg-surface-100 p-3 text-xs text-ink-muted">
      <ul className="grid gap-2 sm:grid-cols-2">{decision.ballots.map(b => <li key={b.voter} className="flex items-center gap-2">
        <ProviderLogo provider={b.voter} size={16} /><span className="text-ink">{THEMES[b.voter].appName}</span>
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <ProviderLogo provider={b.nominee} size={16} />{THEMES[b.nominee].appName}{b.collaborate ? " · wants a specialist" : ""}</li>)}</ul>
      <p className="mt-3 leading-5">{lead ? `Selected lead model: ${lead}. ` : ""}{`${decision.demo ? "Simulated lead votes" : "Lead votes"}: ${votes} of ${decision.ballots.length}. `}{decision.specialist ? `Specialist selected: ${THEMES[decision.specialist].appName}. ` : ""}{decision.thinkingLevel ? `Thinking level: ${decision.thinkingLevel}. ` : ""}{decision.tied ? "Tied vote: a stable tie-break selected the lead. " : ""}{decision.demo ? "Selections and votes are simulated; no provider answered this demo. " : !answered ? "Selection does not confirm a completed answer or specialist contribution. " : ""}No AI can vote for itself; a specialist is selected when three ask. The vote is a recommendation, not a guarantee of correctness.</p>
    </div>}
  </div>;
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" aria-label="Copy" title="Copy" onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}
    className="grid h-8 w-8 place-items-center rounded-lg text-ink-muted transition hover:bg-surface-200 hover:text-ink">
    {done ? <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      : <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden><rect x="5" y="5" width="8.5" height="8.5" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M10.5 3.2A1.8 1.8 0 0 0 8.8 2H4a2 2 0 0 0-2 2v4.8a1.8 1.8 0 0 0 1.2 1.7" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>}
  </button>;
}

const STARTERS = [
  { icon: "🧠", label: "Explain a concept", text: "Explain why confidence intervals are often misunderstood." },
  { icon: "✍️", label: "Critique my argument", text: "Help me plan and critique an argument for my essay: " },
  { icon: "🧮", label: "Check my working", text: "Check my working on this problem and point out mistakes: " },
  { icon: "🗓️", label: "Plan my week", text: "Using my course deadlines, help me plan this week." },
];
export const DISCLOSURE = "Orbit can make mistakes. Your message is shared with the AIs that answer it.";
export const SUBTITLE = "Ask anything. Orbit chooses which AIs help answer.";
/** The student's message bubble. wrap-anywhere breaks one long word (a pasted link, a course item title) inside the bubble instead of widening the page. */
export const USER_BUBBLE_CLASS = "min-w-0 max-w-[85%] whitespace-pre-wrap wrap-anywhere rounded-3xl bg-surface-200 px-5 py-2.5 text-[16px] leading-7";
const greetingFor = (name: string) => { const h = new Date().getHours(); return `${h < 5 || h >= 18 ? "Good evening" : h < 12 ? "Good morning" : "Good afternoon"}${name ? `, ${name}` : ""}`; };

export function OrbitChat({ onSelectProvider, onCourses, courseLaunch, userId, account, onUsage, onMemory, visible=true, dots, onActivity, extensions, pluginsRequest, singleAI=true, onOpenOlder, request, olderOpenId=null, onShowOrbit, onOlderChanged }: { userId: string;
  /** #146 PR 10: false = the four separate chats are off. No app rail or switcher; old chats are listed under Older chats
   * (and in Search and Archived chats) and open read-only through onOpenOlder. request: a new chat or Search chats,
   * asked for by the old-chat screen. Defaults to on (as before). */
  singleAI?: boolean; onOpenOlder?: (chat: OlderChat) => void; request?: { kind: "new" | "search" | "show"; n: number } | null;
  /** Fix round 1: the old chat shown beside Orbit's sidebar (Orbit's own chat area is hidden, kept as it was), and how
   * the sidebar returns to Orbit when the student picks something of Orbit's there. */
  olderOpenId?: string | null; onShowOrbit?: () => void;
  /** Fix round 2: an old chat renamed or moved here, so the old-chat screen's header, Export and folder chip follow. */
  onOlderChanged?: (id: string, patch: { title?: string; projectId?: string | null; sectionFolderId?: string | null }) => void;
  // #146 PR 8b: the student's plugins and skills (the app's one useExtensions, so they are claimed for this student
  // first, #153), and a request to open the Plugins page inside Orbit (Settings → Plugins & skills).
  extensions?: OrbitExtensions; pluginsRequest?: { tab: "plugins" | "skills"; n: number } | null; onUsage?: () => void;
  /** #146 PR 8c: a reply saved memories (true: open Settings → Memory). */ onMemory?: (open: boolean) => void; account?: (compact: boolean) => ReactNode; visible?: boolean; dots?: Partial<Record<ProviderId | "orbit", "running" | "done">>; onActivity?: (state: "running" | "done" | null) => void; onSelectProvider: (provider: ProviderId) => void; onCourses?:()=>void; courseLaunch?:(import("@/lib/courses/types").CourseLaunch & {key:number})|null }) {
  const [thinkingLevel,setThinkingLevel]=useState<OrbitThinking>(DEFAULT_THINKING_LEVEL);
  const [archivesOpen,setArchivesOpen]=useState(false);
  const [archiveStatus,setArchiveStatus]=useState("");
  const [folderFilter,setFolderFilter]=useState<{id:string;name:string}|null>(null);
  const [courseGroups,setCourseGroups]=useState<{id:string;name:string}[]>([]);
  // Archived courses are hidden from the course tree; their chats stay in the plain chat list.
  const [archivedCourseIds,setArchivedCourseIds]=useState<Set<string>>(new Set());
  const [courseFolders,setCourseFolders]=useState<TreeFolder[]>([]);
  const [draftFolder,setDraftFolder]=useState<{id:string;name:string}|null>(null);
  const [quizReadyIds,setQuizReadyIds]=useState<Set<string>>(()=>new Set());
  const launchOwner=useRef({}), sendLock=useRef(false), stopping=useRef(false);
  const [quizLaunch,setQuizLaunch]=useState<typeof courseLaunch>(null);
  const appliedLaunch=useRef<typeof courseLaunch>(null);
  const cancelLaunch=()=>{consumeQuizSubmit(quizLaunch?.submitQuiz);};
  const [course,setCourse]=useState<{id:string;name:string}|null>(null);
  const [chats,setChats]=useState<Chat[]>([]), [active,setActive]=useState<string|null>(null);
  const [older,setOlder]=useState<OlderChat[]>([]); // #146 PR 10: only loaded with the four chats switched off
  // Fix round 1: Load more under Older chats (next offset, or null when all are loaded); a refresh reloads as many.
  const [olderNext,setOlderNext]=useState<number|null>(null), [olderMore,setOlderMore]=useState<"idle"|"loading"|"failed">("idle");
  const olderLoaded=useRef(0);
  const [olderFailed,setOlderFailed]=useState(false), [olderRetrying,setOlderRetrying]=useState(false); // fix round 4
  const [boxFocus,setBoxFocus]=useState(0); // fix round 2: a request to focus the message box after the next commit
  const [messages,setMessages]=useState<Message[]>([]), [input,setInput]=useState("");
  const [busy,setBusy]=useState(false), [loading,setLoading]=useState(false), [phase,setPhase]=useState(""), [error,setError]=useState("");
  const [decision,setDecision]=useState<OrbitDetails|null>(null), [dropped,setDropped]=useState(false), [sidebar,setSidebar]=useState(false);
  // Tester round 4 (R4-2): a refused Edit reopens its edit box with the typed words. Used once: cleared when the box takes
  // it (onRestoreUsed), on Cancel, when another chat opens, and when any send, retry or Create image starts.
  const [restoredEdit,setRestoredEdit]=useState<{text:string;key:number}|null>(null), editRestores=useRef(0);
  const [firstName,setFirstName]=useState("");
  const [files,setFiles]=useState<UploadedFile[]>([]), [uploading,setUploading]=useState(false), picker=useRef<HTMLInputElement>(null);
  const [previewFileId,setPreviewFileId]=useState<string|null>(null);
  // #146 PR 6: "Search the web" stays on for this chat until the student turns it off. The server decides, not this screen.
  const [searchOn,setSearchOn]=useState(false);
  const [searchOnce,setSearchOnce]=useState<string|null>(null); // an accepted "Search the web for this?": the text it was accepted for (the next message only)
  const [searchAI,setSearchAI]=useState<{modelId:string;label:string;company:string}|null>(null);
  // #146 PR 7b: "Only my course material", saved with the chat (GET and the meta event say what is saved).
  const [courseOnly,setCourseOnly]=useState(false), [quizChat,setQuizChat]=useState(false), [toolNote,setToolNote]=useState("");
  // #146 PR 8c: the study mode chosen for the next send, the chat's saved one, whether it can change, and quiz progress.
  const [studyMode,setStudyMode]=useState<StudyMode>("chat"), [savedMode,setSavedMode]=useState<StudyMode>("chat"), [modeLocked,setModeLocked]=useState(false), [quizState,setQuizState]=useState<QuizState|null>(null);
  const resetStudy=(mode:StudyMode="chat",locked=false,quiz:QuizState|null=null)=>{setStudyMode(mode);setSavedMode(mode);setModeLocked(locked);setQuizState(quiz);};
  // #146 PR 9a: Tools → "Create image" for the next message only. Cleared once the server accepts the request.
  const [imageMode,setImageMode]=useState(false), [creating,setCreating]=useState(false);
  const [usage,setUsage]=useState<{live:boolean;allowance:number;spent:number;reserved:number;available?:number;typical?:Record<string,number>}|null>(null);
  const [usageLink,setUsageLink]=useState(false);
  // #146 PR 7a: the one AI that would read the files now, and who has read this chat's files (GET ?tools=files).
  // The chat id the server says has used the folder (tester bug 7); compared with active, so another chat never inherits it.
  const [savedFolderChat,setSavedFolderChat]=useState<string|null>(null);
  // #146 PR 8b: plugins chosen for this chat (Tools → Plugins), @mentions and an accepted suggestion (this message), the
  // files that came from Add from apps (D5), the chooser, the apps list, the Plugins page, and the chat the server says
  // has used plugins or apps.
  const [chatPlugins,setChatPlugins]=useState<PluginId[]>([]), [mentions,setMentions]=useState<PluginId[]>([]), [mention,setMention]=useState<Mention|null>(null);
  const [pluginOnce,setPluginOnce]=useState<{id:PluginId;text:string}|null>(null), [appFileIds,setAppFileIds]=useState<ReadonlySet<string>>(new Set());
  const [chooserOpen,setChooserOpen]=useState(false), [appsOpen,setAppsOpen]=useState(false), [pluginsPage,setPluginsPage]=useState<"plugins"|"skills"|null>(null);
  const [savedAppsChat,setSavedAppsChat]=useState<string|null>(null), [seenPluginsRequest,setSeenPluginsRequest]=useState(0);
  // #146 PR 8b fix round 1: each opening of the Plugins page moves focus to its Back button once the dialog that opened it has closed.
  const [backFocus,setBackFocus]=useState(0);
  useEffect(()=>{if(!backFocus)return;return focusAfterDialogClose(document,()=>document.querySelector<HTMLElement>("[data-orbit-plugins-back]")?.focus());},[backFocus]);
  const draftEdits=useRef(new Map<string,Record<string,string>>());
  const [fileAI,setFileAI]=useState<{files:AIName|null;pages:boolean;readers:AIName[];quiz?:boolean;quizRefused?:boolean;scans?:{ai:AIName|null};query:string}|null>(null);
  const [memoryOn,setMemoryOn]=useState(false), [dragging,setDragging]=useState(false);
  // #146 PR 9b: voice. Only the student's press starts the microphone (dictation or Talk with Orbit).
  const [voiceSupported,setVoiceSupported]=useState(false), [voiceOpen,setVoiceOpen]=useState(false), [dictation,setDictation]=useState<"idle"|"recording"|"working">("idle");
  const [voicePreview,setVoicePreview]=useState<{chat:string|null;voice:VoiceAI|null;quiz:boolean}|null>(null);
  const [voiceBaseline,setVoiceBaseline]=useState<string|null>(null); // the newest reply when the voice screen opened
  const talkButton=useRef<HTMLButtonElement>(null);
  const [talkWhy,setTalkWhy]=useState<string|null>(null); // the reason shown after a tap on a Talk with Orbit that is off
  // #146 PR 8a: Run Python (this chat, screen state only) or an accepted "Run Python for this?" (the text it was accepted
  // for); the computer folder (remembered by the browser for this student) and whether this chat uses it (the chip).
  const [pythonSupported,setPythonSupported]=useState(false), [pythonOn,setPythonOn]=useState(false), [pythonOnce,setPythonOnce]=useState<string|null>(null);
  const [folderLink,setFolderLink]=useState<FolderLink|null>(null), [folderOnline,setFolderOnline]=useState(false), [folderOn,setFolderOn]=useState(false), [folderDialog,setFolderDialog]=useState(false);
  const [approvalMode,setApprovalMode]=useState<ApprovalMode>("ask");
  const approvals=useRef(new Map<string,(ok:boolean)=>void>()), rerunCache=useRef(new Map<string,RunFile>());
  // #146 PR 8d: chat management. The row being renamed, Search chats, a short status line, and which files are already
  // saved to the open chat's course (from GET /api/files?projectId=, so Save is offered only for the others).
  const [renaming,setRenaming]=useState<string|null>(null), [searchOpen,setSearchOpen]=useState(false), [note,setNote]=useState("");
  const [courseFiles,setCourseFiles]=useState<{course:string;ids:Set<string>}|null>(null), [savingFiles,setSavingFiles]=useState(false);
  const [isMac,setIsMac]=useState(false);
  useEffect(()=>{
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser capability, known only after mount
    setVoiceSupported(typeof window!=="undefined"&&!!navigator.mediaDevices?.getUserMedia&&typeof MediaRecorder!=="undefined");
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
    setPythonSupported(codeSupported());
  },[]);
  // #146 PR 8a (item 29): the folder and "Don't ask for edits" are read only after this browser's data is claimed for
  // this student (lib/browser-data.ts), so another student's folder is never shown or used.
  useEffect(()=>{
    let alive=true;
    void loadOrbitFolder(userId).then(got=>{if(!alive)return;setApprovalMode(got.approvalMode);setFolderLink(got.link);setFolderOnline(got.online);}).catch(()=>{});
    return()=>{alive=false;};
  },[userId]);
  // Leaving Orbit's screen (unmount) declines any change still waiting for the student's OK.
  useEffect(()=>{const waiting=approvals.current;return()=>{for(const decide of waiting.values())decide(false);waiting.clear();};},[]);
  const resetTools=()=>{setPythonOn(false);setPythonOnce(null);setFolderOn(false);setChatPlugins([]);setMentions([]);setMention(null);setPluginOnce(null);};
  const loadToolState=useCallback(()=>{
    void fetch("/api/orbit?tools=search").then(r=>r.ok?r.json():null).then(d=>setSearchAI(d?.search??null)).catch(()=>{});
    void fetch("/api/usage").then(r=>r.ok?r.json():null).then(d=>{if(d&&typeof d.live==="boolean")setUsage(d);}).catch(()=>{});
  },[]);
  // Remote data only; state changes after the responses arrive.
  useEffect(()=>{loadToolState();},[loadToolState]);
  useEffect(()=>{
    if(!files.some(f=>f.status==="queued"||f.status==="processing"))return;
    let alive=true;
    const refresh=async()=>{
      const updates=await Promise.all(files.filter(f=>f.status==="queued"||f.status==="processing").map(async f=>{
        try{const r=await fetch(`/api/files/${f.id}/preview`,{cache:"no-store"});const d=await r.json();return {id:f.id,status:d.indexStatus as UploadedFile["status"]|undefined};}
        catch{return {id:f.id,status:undefined};}
      }));
      if(alive)setFiles(current=>current.map(f=>{const next=updates.find(u=>u.id===f.id)?.status;return next&&next!==f.status?{...f,status:next}:f;}));
    };
    const timer=window.setInterval(()=>{void refresh();},5_000);
    return()=>{alive=false;window.clearInterval(timer);};
  },[files]);
  const errorLine=useRef<HTMLParagraphElement>(null), messageBox=useRef<HTMLTextAreaElement>(null);
  // Short phones: bring a new error into view next to the message box.
  useEffect(()=>{if(error)errorLine.current?.scrollIntoView?.({block:"nearest"});},[error]);
  const controller=useRef<AbortController|null>(null), bottom=useRef<HTMLDivElement>(null), transcript=useRef<HTMLDivElement>(null), view=useRef(0), endScroll=useRef(0);
  const refresh=useCallback(async()=>{
    const [list,groups,folders,old]=await Promise.all([fetch("/api/conversations?provider=orbit"),fetch("/api/courses"),fetch("/api/projects"),singleAI?null:fetch("/api/conversations?provider=older").catch(()=>Response.error())]);
    // Fix round 4: a failed first read of Older chats says so (with Try again), so old history never looks lost.
    if(old)try{
      if(!old.ok)throw new Error();
      let page=addOlderPage([],(await old.json()).conversations,0);
      while(page.next!==null&&page.next<olderLoaded.current){
        const more=await fetch(`/api/conversations?provider=older&offset=${page.next}`);if(!more.ok)break;
        page=addOlderPage(page.older,(await more.json()).conversations,page.next);
      }
      olderLoaded.current=page.next??Infinity;setOlder(page.older);setOlderNext(page.next);setOlderMore("idle");setOlderFailed(false);
    }catch{setOlderFailed(true);}
    if(groups.ok){const data=await groups.json();setCourseGroups(data.courses??[]);setArchivedCourseIds(new Set((data.archived??[]).map((c:{id:string})=>c.id)));}
    if(folders.ok)setCourseFolders((await folders.json()).projects??[]);
    if(list.ok) setChats((await list.json()).conversations??[]);
  },[singleAI]);
  useEffect(() => {
    const changed = (event: Event) => {
      const detail = (event as CustomEvent<{ deletedId?: string; coursesChanged?: boolean }>).detail;
      const id = detail?.deletedId;
      if (!id && !detail?.coursesChanged) return;
      setCourse(current => current?.id === id ? null : current);
      setFolderFilter(current => current?.id === id ? null : current);
      void refresh().catch(() => setError("Could not refresh Orbit chats."));
    };
    window.addEventListener('orbit:folders-changed', changed);
    return () => window.removeEventListener('orbit:folders-changed', changed);
  }, [refresh]);
  // Loads remote data; state updates happen after the fetch responses.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{refresh().catch(()=>setError("Could not load Orbit chats."));return()=>controller.current?.abort();},[refresh]);
  // #146 PR 8d: chats were imported into Orbit (Settings → Import, ORBIT_IMPORTED_EVENT): show them without a reload.
  useEffect(()=>{
    const imported=()=>{void refresh().catch(()=>setError("Could not refresh Orbit chats."));};
    window.addEventListener(manage.ORBIT_IMPORTED_EVENT,imported);
    return()=>window.removeEventListener(manage.ORBIT_IMPORTED_EVENT,imported);
  },[refresh]);
  useEffect(()=>{
    // Live snapshots must not pull an inspected disclosure (or its keyboard focus) out of view.
    const area=transcript.current;
    if(area?.querySelector("details[data-orbit-activity][open]") ||
      (area?.contains(document.activeElement) && document.activeElement?.closest("[data-orbit-activity]")))return;
    bottom.current?.scrollIntoView({behavior:"smooth"});
    endScroll.current=Date.now();
  },[messages,phase]);
  // R2-1: the transcript's box also shrinks when the message box grows during or after that scroll; keep the end in view
  // then (a smooth scroll still running counts as following the end for 1s).
  const scroller=useCallback((area:HTMLDivElement|null)=>{
    if(!area||typeof ResizeObserver==="undefined")return;
    let before=area.clientHeight;
    const watch=new ResizeObserver(()=>{const top=endAfterShrink(area,before,Date.now()-endScroll.current<1000);before=area.clientHeight;if(top!==null)area.scrollTop=top;});
    watch.observe(area);
    return()=>watch.disconnect();
  },[]);
  // Orbit stays mounted while the student is elsewhere: report running (orange) / finished-unseen (blue) for the app rail.
  const seen=useRef(true);
  useEffect(()=>{
    if(busy){seen.current=visible;onActivity?.("running");return;}
    if(visible){seen.current=true;onActivity?.(null);}
    else if(!seen.current)onActivity?.("done");
  },[busy,visible,onActivity]);
  // A file dropped outside the chat area (the sidebar, the header) is never opened by the browser over Orbit.
  useEffect(()=>{
    if(!visible)return;
    window.addEventListener("dragover",blockFileDrop);window.addEventListener("drop",blockFileDrop);
    return()=>{window.removeEventListener("dragover",blockFileDrop);window.removeEventListener("drop",blockFileDrop);};
  },[visible]);
  // #146 PR 9b fix round 2: leaving Orbit (it stays mounted, hidden) ends a voice conversation: the voice screen closes,
  // which stops its microphone and speech. Dictation is cancelled by VoiceButton's active={visible}.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{if(!visible)setVoiceOpen(false);},[visible]);
  useEffect(()=>{fetch("/api/profile").then(r=>r.ok?r.json():null).then((j:{profile?:{display_name?:string;memory_enabled?:boolean}}|null)=>{if(j){setFirstName((j.profile?.display_name??"").trim().split(/\s+/)[0]??"");setMemoryOn(j.profile?.memory_enabled===true);}}).catch(()=>{});},[]);
  const fileKey=files.filter(f=>f.status==="ready"||f.status==="needs_ocr").map(f=>f.id).join(",");
  const chatHasFiles=Boolean(active)&&messages.some(m=>m.attachments?.length);
  // #146 PR 8a: a chat that has used the folder (saved replies say so): sticky tool turns, no voice, no automatic memory.
  const folderChat=Boolean(active)&&(usedFolder(messages)||savedFolderChat===active);
  // #146 PR 8b: a chat that has used a plugin or app files: one AI, no voice, no automatic memory (like a folder chat).
  const appsChat=Boolean(active)&&(usedApps(messages)||savedAppsChat===active);
  const privateChat=folderChat||appsChat;
  const ext=extensions?.ext, pluginOptions=ext?orbitPluginOptions(ext):[];
  const pluginsChosen=chatPlugins.length>0||mentions.length>0||pluginOnce!==null;
  const pythonChosen=pythonSupported&&(pythonOn||pythonOnce!==null);
  // The one AI that would read the folder, or Python's data files, is named before sending (7a's line and preview).
  const toolsPreview=folderOn||privateChat||pluginsChosen||(pythonChosen&&(hasDataFile(files)||hasDataFile(messages.flatMap(m=>m.attachments??[]))));
  const showFileLine=Boolean(fileKey)||chatHasFiles||toolsPreview;
  const courseOnlyOn=courseOnly&&Boolean(course);
  const previewQuery=filesPreviewQuery({fileKey,active,courseOnly:courseOnlyOn,projectId:course?.id,tools:toolsPreview});
  const preview=currentPreview(fileAI,previewQuery);
  useEffect(()=>{
    if(!fileKey&&!chatHasFiles&&!courseOnlyOn&&!toolsPreview)return;
    let alive=true;
    void fetch(`/api/orbit?${previewQuery}`).then(r=>r.ok?r.json():null).then(d=>{if(alive)setFileAI(d&&typeof d.pages==="boolean"?{...d,query:previewQuery}:null);}).catch(()=>{});
    return()=>{alive=false;};
  },[fileKey,chatHasFiles,courseOnlyOn,toolsPreview,previewQuery,busy]);
  // #146 PR 9b: the AI a voice turn would use now, and whether this chat is a quiz chat (voice refused). No paid call.
  const loadVoicePreview=useCallback((chat:string|null)=>{
    void fetch(`/api/orbit?${new URLSearchParams({tools:"voice",...(chat?{conversationId:chat}:{})})}`).then(r=>r.ok?r.json():null)
      .then(d=>{if(d&&"voice" in d)setVoicePreview({chat,voice:d.voice??null,quiz:d.quiz===true});}).catch(()=>{});
  },[]);
  useEffect(()=>{if(voiceSupported)loadVoicePreview(active);},[voiceSupported,active,loadVoicePreview]);
  // #146 PR 8d: which of this chat's files are already in its course, so "Save file to <course>" offers only the others.
  // Read only (GET /api/files?projectId=); a failed read offers every file, and saving one again is harmless.
  const savedFilesCourse=active&&chatHasFiles?course?.id??null:null;
  useEffect(()=>{
    if(!savedFilesCourse)return;
    let alive=true;
    const done=(ids:string[])=>{if(alive)setCourseFiles({course:savedFilesCourse,ids:new Set(ids)});};
    void fetch(`/api/files?projectId=${savedFilesCourse}`).then(r=>r.ok?r.json():null).then((d:{files?:{id:string}[]}|null)=>done((d?.files??[]).map(f=>f.id))).catch(()=>done([]));
    return()=>{alive=false;};
  },[savedFilesCourse]);
  async function openChat(id:string,preserveInput=false) {
    if(!preserveInput)cancelLaunch();
    const token=++view.current;setRestoredEdit(null);setFiles([]);setLoading(true);setSidebar(false);setPluginsPage(null);setError("");setNote("");setUsageLink(false);setSearchOn(false);setSearchOnce(null);setImageMode(false);setToolNote("");resetTools();if(!preserveInput)setInput("");
    try {
      const res=await fetch(`/api/orbit?conversationId=${id}`);if(!res.ok)throw new Error();
      const data=await res.json();if(token!==view.current)return;
      setCourse(data.course??null);setCourseOnly(data.courseOnly===true&&data.quiz!==true);setQuizChat(data.quiz===true);resetStudy(isStudyMode(data.mode)?data.mode:"chat",data.modeLocked===true,data.quizState??null);setActive(id);setSavedFolderChat(folderChatFromLoad(data)?id:null);setSavedAppsChat(appsChatFromLoad(data)?id:null);setMessages(data.messages.map(({toolLog,...message}:Message&{toolLog?:unknown})=>{const activity=savedActivity(message.id,toolLog);return {...message,orbit_details:readOrbitDetails(message.orbit_details),...(activity?{activity}:{})};}));setDropped(data.olderMessages);setDecision(null);
      setQuizReadyIds(previous=>{const next=new Set(previous);if(data.quizStartReady)next.add(id);else next.delete(id);return next;});
      if(data.quizStartReady&&data.course?.id&&!preserveInput)void fetch(`/api/courses/${data.course.id}/quiz?conversationId=${id}`)
        .then(r=>r.ok?r.json():null).then(saved=>{if(saved?.prompt&&token===view.current)setInput(current=>current||saved.prompt);}).catch(()=>{});
    } catch {if(token===view.current){
      const failedLaunch=preserveInput&&courseLaunch?.conversationId===id&&courseLaunch.submitQuiz;
      consumeQuizSubmit(failedLaunch||undefined);
      if(failedLaunch)setInput("");
      setError(failedLaunch?"Could not open this quiz. Open it from Saved quizzes to try again.":"Could not open this chat. Try again.");
    }}
    finally{if(token===view.current)setLoading(false);}
  }
  const openChatRef=useRef(openChat);
  useEffect(()=>{openChatRef.current=openChat;});
  useEffect(()=>{
    if(!courseLaunch)return;
    if(appliedLaunch.current?.key===courseLaunch.key&&appliedLaunch.current.submitQuiz===courseLaunch.submitQuiz)return;
    appliedLaunch.current=courseLaunch;setSidebar(false);
    if(sendLock.current){consumeQuizSubmit(courseLaunch.submitQuiz);setError(orbitErrorText("orbit_busy","start"));return;}
    const auto=claimQuizSubmit(courseLaunch.submitQuiz,launchOwner.current);
    setQuizLaunch(auto?courseLaunch:null);
    // A deliberate workspace navigation opens a draft or saved course conversation.
    setCourse({id:courseLaunch.folder?.id??courseLaunch.course.id,name:courseLaunch.folder?.name??courseLaunch.course.name});
    setFolderFilter({id:courseLaunch.course.id,name:courseLaunch.course.name});
    setDraftFolder(courseLaunch.folder??null);
    setInput(courseLaunch.prompt+(courseLaunch.startQuiz?'':courseLaunch.item?`\n\nAssignment: ${courseLaunch.item.title}\nDue: ${courseLaunch.item.due??"unconfirmed"}\n${courseLaunch.item.details}`:""));setSearchOnce(null);setPythonOnce(null);setImageMode(false); // a course launch replaces the text (searchOnceAfterEdit with replaced: true)
    if(courseLaunch.conversationId)setQuizReadyIds(previous=>{const next=new Set(previous);if(courseLaunch.startQuiz)next.add(courseLaunch.conversationId!);else next.delete(courseLaunch.conversationId!);return next;});
    if(courseLaunch.conversationId){void openChatRef.current(courseLaunch.conversationId,true);return;}
    view.current++;setActive(null);setMessages([]);setDecision(null);setDropped(false);setLoading(false);setCourseOnly(false);setQuizChat(false);resetStudy();setToolNote("");setPythonOn(false);setFolderOn(false);
  },[courseLaunch]);
  // Fix round 1: with an old chat beside the sidebar, picking something of Orbit's there shows Orbit again.
  const showOrbit=()=>{if(olderOpenId)onShowOrbit?.();};
  // Fix round 1: New chat from the sidebar beside an old chat also shows Orbit again.
  function newChat(){showOrbit();cancelLaunch();setPluginsPage(null);setCourseOnly(false);setQuizChat(false);resetStudy();setToolNote("");setSearchOn(false);setSearchOnce(null);setImageMode(false);resetTools();setUsageLink(false);setFiles([]);setCourse(draftFolder??folderFilter);view.current++;setLoading(false);setActive(null);setMessages([]);setDecision(null);setDropped(false);setError("");setNote("");setSidebar(false);}
  // #146 PR 8d: archive and delete work on any Orbit chat (header: the open one; row menu: any). A failure shows where
  // it was asked: the header's under the chat, the row menu's in the sidebar. A 401 asks the student to sign in again.
  const fetcher:manage.Fetcher=(url,init)=>fetch(url,init);
  // A management failure shown under the chat (header archive or delete, export, save to course) goes away after a
  // later action succeeds. Only that text is cleared, never a send or upload error shown since.
  const [manageError,setManageError]=useState<string|null>(null);
  const showManageError=(text:string)=>{setManageError(text);setError(text);};
  const clearManageError=()=>{const old=manageError;setManageError(null);setError(current=>manage.errorAfterManageSuccess(current,old));};
  async function archiveChat(id:string|null=active,from:"header"|"row"="header") {
    if(!id||busy||loading)return;
    setLoading(true);
    try{
      const result=await manage.archiveChat(fetcher,id);
      if(!result.ok){if(from==="header")showManageError(result.text);else setArchiveStatus(result.text);return;}
      clearManageError();
      if(id===active)newChat();else{setChats(prev=>prev.filter(c=>c.id!==id));setOlder(prev=>prev.filter(c=>c.id!==id));if(id===olderOpenId){onShowOrbit?.();setBoxFocus(n=>n+1);}}
      setArchiveStatus(manage.MANAGE_TEXT.archived);await refresh().catch(()=>{});
    }finally{setLoading(false);}
  }
  async function deleteChat(id:string|null=active,from:"header"|"row"="header") {
    if(!id||busy||loading||!window.confirm(manage.deleteConfirmText([...chats,...older].find(c=>c.id===id)?.title)))return;
    setLoading(true);
    try{
      const result=await manage.deleteChat(fetcher,id);
      if(!result.ok){if(from==="header")showManageError(result.text);else setArchiveStatus(result.text);return;}
      clearManageError();
      try{for(const key of Object.keys(localStorage))if(key.startsWith(`orbit.quiz.v1.${userId}:${id}:`)||key.startsWith(`orbit.study.v1.${userId}:${id}:`))localStorage.removeItem(key);}catch{ /* Browser storage may be unavailable. */ }
      if(id===active)newChat();else{setChats(prev=>prev.filter(c=>c.id!==id));setOlder(prev=>prev.filter(c=>c.id!==id));if(id===olderOpenId){onShowOrbit?.();setBoxFocus(n=>n+1);}}
      setArchiveStatus("");await refresh().catch(()=>{});
    }finally{setLoading(false);}
  }
  /**
   * After rename (Enter or Escape), focus goes back to the chat's row: its name, or its options button in a course. Not
   * when the student moved focus elsewhere themselves (a click on another control also ends the rename).
   */
  const focusRow=(id:string)=>requestAnimationFrame(()=>{
    if(document.activeElement&&document.activeElement!==document.body)return;
    document.querySelector<HTMLElement>(`[data-orbit-chat-row="${id}"],[data-orbit-chat-menu="${id}"] button`)?.focus();
  });
  async function renameChat(id:string,typed:string) {
    setRenaming(null);focusRow(id);
    const old=[...chats,...older].find(c=>c.id===id)?.title, title=manage.renameTitle(typed,old), isOlder=older.some(c=>c.id===id);
    if(!title)return;
    const setTitle=(from:string|undefined,to:string)=>{const named=<T extends Chat>(c:T)=>c.id===id&&(from===undefined||c.title===from)?{...c,title:to}:c;setChats(prev=>prev.map(named));setOlder(prev=>prev.map(named));if(isOlder)onOlderChanged?.(id,{title:to});};
    setTitle(undefined,title);
    const result=await manage.renameChat(fetcher,id,title);
    if(result.ok){setArchiveStatus("");clearManageError();return;}
    if(old!==undefined)setTitle(title,old); // the saved name comes back, unless it was renamed again meanwhile
    setArchiveStatus(result.text);
  }
  async function moveChat(id:string,target:string|null) {
    if(busy||loading)return;
    const result=await manage.moveChat(fetcher,id,target);
    if(!result.ok){setArchiveStatus(result.text);return;}
    const place=manage.placeAfterMove(target,courseGroups,courseFolders);
    const moved=<T extends Chat>(c:T)=>c.id===id?{...c,projectId:place.projectId,sectionFolderId:place.sectionFolderId}:c;
    setChats(prev=>prev.map(moved));setOlder(prev=>prev.map(moved));setArchiveStatus("");clearManageError();
    if(older.some(c=>c.id===id))onOlderChanged?.(id,{projectId:place.projectId,sectionFolderId:place.sectionFolderId}); // fix round 2
    // The open chat's course line follows it straight away: the composer never names the old course.
    if(id===active){setCourse(place.course);setDraftFolder(place.section);setFolderFilter(courseGroups.find(g=>g.id===place.projectId)??null);}
  }
  /** Opens a chat from the list or Search chats, with its course and section as the course tree does. */
  function openListed(chat:Chat){
    // Fix round 1: beside an old chat, Orbit is shown again; its own open chat is just shown (no reload drops its files).
    if(olderOpenId){onShowOrbit?.();if(chat.id===active)return;}
    const parent=courseGroups.find(c=>c.id===chat.projectId);
    if(parent){setFolderFilter(parent);const section=courseFolders.find(f=>f.id===chat.sectionFolderId);setDraftFolder(section?{id:section.id,name:section.name}:null);}
    void openChat(chat.id);
  }
  // #146 PR 7a: documents, PDFs (scanned too) and images, from the button, a paste or a drop. One AI reads them.
  async function attach(list:FileList|File[]|null,fromApp=false){
    if(!list?.length||busy||loading)return;
    if(imageMode){setError(IMAGE_TEXT.noFiles+".");return;} // a paste or drop in Create image mode (#146 PR 9a)
    setError("");setUploading(true);
    const room=ORBIT.maxAttachments-files.length;
    if(list.length>room)setError(FILE_LIMIT_TEXT);
    try{for(const file of Array.from(list).slice(0,Math.max(0,room))){
      const up=await uploadFile(file,userId);
      if(!("id" in up)){setError(up.error);continue;}
      if(up.status==="failed"){setError(up.error||FILE_FAILED_TEXT);continue;}
      setFiles(prev=>[...prev,up]);
      if(fromApp)setAppFileIds(prev=>new Set(prev).add(up.id)); // #146 PR 8b (D5): an app file: no automatic memories
    }}finally{setUploading(false);if(picker.current)picker.current.value="";}
  }
  /** Removing a chip moves focus to the next chip's remove button, or to the message box. */
  function removeFile(id:string){
    const index=files.findIndex(f=>f.id===id);
    setFiles(prev=>prev.filter(f=>f.id!==id));
    requestAnimationFrame(()=>{const next=document.querySelectorAll<HTMLButtonElement>("[data-orbit-file-remove]")[index];(next??messageBox.current)?.focus();});
  }
  async function send(asked?: string, opts?: { continueReply?: boolean; voice?: boolean; retry?: { target: RetryTarget; edit?: string } }): Promise<VoiceSendResult> {
    // #146 PR 9b: a voice turn sends what the voice screen heard. Like a Related question it is sent on its own, and it
    // never takes or clears the composer's draft, file chips, image mode or one-message search. It reports back to the
    // voice screen what went wrong (voiceSendResult), so a refusal with no reply row is still shown there.
    const voice=Boolean(opts?.voice&&asked!==undefined);
    // What this send showed the student, for the voice screen (voice turns only read it).
    // Fix round 1: a refusal with a code gives the voice screen its own wording (voiceErrorText); the composer keeps its text.
    let shown:string|null=null,finalStatus:string|null=null,voiceText:string|null=null,composerText:string|null=null;
    // Fix round 2: for a voice refusal the composer shows the voice wording too (voiceComposerText), never the typed-chat
    // text or a raw code, so it still reads right after the voice screen closes.
    const showError=(text:string)=>{if(text)shown=voiceText??text;setError(text&&composerText?composerText:text);};
    if(voice&&(busy||loading||sendLock.current))return {error:VOICE_TEXT.wait};
    if(voice&&(pythonOn||folderOn||folderChat))return {error:VOICE_TOOLS_TEXT}; // #146 PR 8a: the server refuses it too
    if(voice&&(pluginsChosen||appsChat))return {error:ORBIT_PLUGIN_TEXT.voice}; // #146 PR 8b: the server refuses it too
    // #146 PR 8c: Try again, Regenerate or Edit replaces the newest turn. It is sent on its own, like Continue: the draft,
    // the chips, image mode and one-message choices stay; the server takes the path, AI, search and Python from the saved
    // reply. Until the server confirms the old reply is replaced, a refusal or failure puts the screen back as it was.
    const retrying=opts?.retry&&active&&!voice?opts.retry:null;
    const questionAt=retrying?messages.findLastIndex(m=>m.role==="user"):-1;
    if(retrying&&questionAt<0)return;
    // A Related question or Continue is sent on its own: the typed draft and attached files stay as they are.
    const content=(retrying?retrying.edit??messages[questionAt].content:asked??input).trim();
    // Tester round 4 (R4-2): a refused Edit (not yet accepted) reopens the edit box with the words the student typed.
    const restoreEdit=()=>{if(retrying?.edit!==undefined)setRestoredEdit({text:content,key:++editRestores.current});};
    if(retrying?busy||loading||sendLock.current:(!content&&(asked!==undefined||!files.length))||busy||loading||sendLock.current)return;
    // #146 PR 9a: only Tools → "Create image" sends to /api/images; no typed words ever do.
    if(!retrying&&sendTarget({imageMode,related:asked!==undefined})==="/api/images"){if(content)await createImage(content);return;}
    if(!retrying&&!voice&&asked!==undefined&&files.length){showError("Send or remove the attached files first.");return;}
    if(!retrying&&!voice&&files.some(f=>f.status==="queued"||f.status==="processing")){showError(FILE_STILL_READING_TEXT);return;}
    consumeQuizSubmit(quizLaunch?.submitQuiz);sendLock.current=true;
    // #146 PR 8a: Run Python and the folder, only as chosen; never on voice, Continue, a quiz start or in a quiz chat.
    // A Related question gets the standing Run Python, not an accepted one-message suggestion.
    const startsQuiz=!voice&&!retrying&&Boolean(active&&quizReadyIds.has(active)), continuing=Boolean(opts?.continueReply&&active);
    // #146 PR 8c: a retried tool reply runs its own tools again (the server checks); Quiz me chosen now has none.
    const retryReply=retrying&&"replyId" in retrying.target?messages.find(m=>"replyId" in retrying.target&&m.id===retrying.target.replyId):undefined;
    const retryTools=retryReply?.orbit_details&&isToolDetails(retryReply.orbit_details)?retryReply.orbit_details.tools:[];
    const quizNow=studyMode==="quiz";
    const code=retrying?pythonSupported&&retryTools.includes("run_python"):pythonSupported&&!quizNow&&pythonForSend({pythonOn,pythonOnce:pythonOnce!==null,quizStart:startsQuiz,continueReply:continuing,related:asked!==undefined,voice});
    const link=retrying?retryTools.includes("folder")?folderLink:null:folderOn&&!voice&&!quizNow&&!startsQuiz&&!continuing?folderLink:null;
    if(link&&!folderOnline){
      // The browser asks again on this click; nothing is sent until access is allowed (the dialog's Allow access step).
      const ok=(await permission(link.handle,true).catch(()=>"denied"))==="granted";
      setFolderOnline(ok);
      if(!ok){sendLock.current=false;setFolderDialog(true);showError(FOLDER_DENIED_TEXT);return voice?{error:FOLDER_DENIED_TEXT}:undefined;}
    }
    const sentFiles=voice||retrying?[]:files,attachmentIds=sentFiles.map(f=>f.id),knownChats=new Set(chats.map(c=>c.id)),newChat=!active;
    setBusy(true);setRestoredEdit(null);showError("");setUsageLink(false);if(asked===undefined&&!retrying)setInput("");if(!voice&&!retrying)setFiles([]);setDecision(null);
    const before=messages; // #146 PR 8c: what a refused retry puts back
    const userId=retrying?messages[questionAt].id:crypto.randomUUID(),localReply=crypto.randomUUID();let terminal=false,completed=false,accepted=false,responded=false,refused=false,serverReply:string|undefined;
    const streaming:Message={id:localReply,displayKey:localReply,role:"assistant",content:"",status:"streaming"};
    // Tester round 1 (bug 4): a retry keeps the old question and reply on screen, marked "Trying again…", until the
    // server says the old reply is replaced (`replaced`, or a tool turn's `meta`). Only then does the placeholder take
    // its place, with anything the stream sent before (the vote's details). The two never both show as the answer.
    let swapped=!retrying||"questionId" in retrying.target;const held:Partial<Message>={};
    const swap=()=>{if(swapped)return;swapped=true;setMessages(prev=>[...prev.slice(0,questionAt),{...prev[questionAt],content},{...streaming,...held}]);};
    if(retrying&&swapped)setMessages(prev=>[...prev.slice(0,questionAt),{...prev[questionAt],content},streaming]); // no saved reply to keep
    // Tester round 2 (R2-1): the edited words show straight away; a refusal puts `before` back exactly.
    else if(retrying)setMessages(prev=>prev.map((m,i)=>i===questionAt?{...m,content}:i>questionAt&&m.role==="assistant"?{...m,retryPending:true}:m));
    else setMessages(prev=>[...prev,{id:userId,displayKey:userId,role:"user",content,attachments:sentFiles},streaming]);
    // #146 PR 8c: the study mode goes with a send only when it changed (never with voice, Continue or a quiz start).
    const modeSent=!retrying&&!voice&&!continuing&&!startsQuiz&&studyMode!==savedMode?studyMode:undefined;
    const keepMode=()=>{if(modeSent){setSavedMode(modeSent);setQuizChat(modeSent==="quiz");}};
    const studyRefusal=(code:unknown)=>studyErrorText(code)??(retrying&&code==="orbit_tool_unavailable"?TOOL_TEXT.unavailable:null);
    const abort=new AbortController();controller.current=abort;
    const patch=(change:Partial<Message>)=>swapped?setMessages(prev=>prev.map(m=>m.id===localReply||m.id===serverReply?{...m,...change}:m)):void Object.assign(held,change);
    // #146 PR 8c: the question's saved ID (for Edit and a retry with no saved reply), and what a finished reply saved.
    const markQuestion=(id:unknown)=>{if(typeof id==="string")setMessages(prev=>prev.map(m=>m.id===userId?{...m,serverId:id}:m));};
    const finished=(ev:{remembered?:unknown;quiz?:unknown})=>{
      const saved=Array.isArray(ev.remembered)?ev.remembered.map((r:{content?:unknown}|null)=>r?.content).filter((c):c is string=>typeof c==="string"):[];
      if(saved.length){patch({remembered:saved});onMemory?.(false);}
      const quiz=ev.quiz as QuizState|null|undefined;
      if(quiz&&typeof quiz==="object"&&typeof quiz.asked==="number")setQuizState(quiz);
    };
    const firstQuizTurn=!voice&&Boolean(active&&quizReadyIds.has(active));
    const withFiles=sentFiles.length>0||chatHasFiles;
    const continueReply=Boolean(opts?.continueReply&&active);
    const related=asked!==undefined; // a Related question (or Continue) is not the typed text a one-message search belongs to
    // #146 PR 7b: never with Only my course material (they are kept apart on the screen; the server refuses both).
    const web=retrying?retryTools.includes("web_search"):!courseOnly&&!quizNow&&searchForSend({searchOn,searchOnce:searchOnce!==null,quizStart:firstQuizTurn,continueReply,related});let toolPath=false;
    // #146 PR 8b: the plugins this send carries (the chat's, @mentions, an accepted suggestion), the student's skills,
    // and which files came from Add from apps. None on voice, Continue or a quiz (Quiz me chosen now included, #146 PR
    // 8c); the server checks each again.
    // Merge of #146 PR 8c: a retried plugin reply runs its own saved plugins again (the server takes them from the saved
    // reply, as it does search and Python); a retry carries the student's skills but no new plugin choice or files.
    const quizSend=quizChat||firstQuizTurn||quizNow;
    const chosenPlugins=pluginsForSend({chat:chatPlugins,mentions:related?[]:mentions,once:pluginOnce&&!related?pluginOnce.id:null,options:pluginOptions,blocked:Boolean(voice)||continueReply||quizSend||Boolean(retrying)});
    const retryPlugins=retryReply?.orbit_details&&isToolDetails(retryReply.orbit_details)?[...(retryReply.orbit_details.plugins??[])]:[];
    const plugins=retrying?retryPlugins:chosenPlugins.plugins, skills=extensions&&!voice&&!continueReply&&!quizSend?[...extensions.skills]:[];
    const appFiles=sentFiles.filter(f=>appFileIds.has(f.id)).map(f=>f.id);
    const pluginBody=retrying?(skills.length?{skills}:{}):{...(plugins.length?{plugins,...(chosenPlugins.mentions.length?{mentions:chosenPlugins.mentions}:{})}:{}),...(skills.length?{skills}:{}),...(appFiles.length&&!quizSend?{appFiles}:{})};
    const toolsOn={search:web,python:code,folder:Boolean(link),plugins:plugins.length>0};
    const voiceRefusal=(code:unknown)=>{if(voice){const why={searchOn:web,appsChat:appsChat&&!folderChat};voiceText=voiceErrorText(code,why);composerText=voiceComposerText(code,why);}};
    const offered=!retrying&&courseOnlyOffered({course:Boolean(course),on:courseOnly,quiz:quizNow||firstQuizTurn});
    // A retry of a turn that saved no reply can't know which tools it used, so it goes without Python and the folder: say so.
    setToolNote(retrying&&"questionId" in retrying.target&&(pythonOn||pythonOnce!==null||folderOn)?RETRY_TEXT.noTools:"");
    // Second-model note 1 (#146 PR 8b): nor the chosen plugins (the server refuses plugins on such a retry): say so too.
    const pluginNote=retryPluginNote({noReply:Boolean(retrying&&"questionId" in retrying.target),plugins:pluginsChosen,tools:pythonOn||pythonOnce!==null||folderOn});if(pluginNote)setToolNote(pluginNote);
    setPhase(startingPhase({web,live:usage?.live}));
    // Once the server accepts the turn, an accepted suggestion has been used: the next message is plain again.
    // Tester round 3 (S5): like Stop, an error after Orbit confirmed the turn leaves the files on the saved question.
    const restoreAfter=()=>{const back=chipsToRestore({accepted,sent:sentFiles});if(back.length)setFiles(back);};
    const acceptTurn=()=>{accepted=true;keepMode();if(retrying){swap();return;}setSearchOnce(prev=>searchOnceAfterSend(prev,{carriedWeb:web&&!related,accepted:true}));setPythonOnce(prev=>searchOnceAfterSend(prev,{carriedWeb:code&&!related,accepted:true}));if(!related){setPluginOnce(null);setMentions([]);}};
    try {
      let text="",chatId:string|null=active;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each server event is checked field by field
      const event=(ev:any)=>{
        if(ev.t==="meta"&&ev.orbit){
          // A tool turn (#146 PR 6): one AI, through the shared chat engine.
          // Fix round 4 (#146 PR 8b): an accepted send with app files or plugins keeps this an apps chat, whatever later details say.
          acceptTurn();toolPath=true;markQuestion(ev.userMessageId);setActive(ev.conversationId);if(typeof ev.conversationId==="string"){chatId=ev.conversationId;if(appFiles.length||plugins.length)setSavedAppsChat(ev.conversationId);}setDropped(Boolean(ev.dropped));setPhase("tool_answering");if(typeof ev.courseOnly==="boolean")setCourseOnly(ev.courseOnly);
          serverReply=ev.replyId;patch({id:ev.replyId,model_id:ev.modelId,notices:Array.isArray(ev.notices)?ev.notices:undefined,orbit_details:streamedToolDetails(ev)??null});
        }
        // #146 PR 8c: a plain retry is accepted once its old reply is replaced (after the lead's reservation), not here.
        else if(ev.t==="meta"){if(!retrying)acceptTurn();markQuestion(ev.userMessageId);setActive(ev.conversationId);setDropped(ev.dropped);if(ev.path==="adaptive")setPhase("planning");}
        else if(ev.t==="replaced"){acceptTurn();}
        else if(ev.t==="stage")setPhase(ev.stage);
        else if(ev.t==="decision"){const details=readOrbitDetails(ev.decision);setDecision(details);patch({orbit_details:details});}
        else if(ev.t==="adaptive_run"){const details=readOrbitDetails(ev.run);if(details&&isAdaptiveDetails(details)){setDecision(details);patch({orbit_details:details});}}
        else if(ev.t==="reply"){serverReply=ev.replyId;patch({id:ev.replyId,model_id:ev.modelId});}
        else if(ev.t==="delta"){text+=ev.v;patch({content:text});}
        else if(ev.t==="done"&&toolPath){
          terminal=true;completed=ev.status==="complete";finalStatus=typeof ev.status==="string"?ev.status:null;
          patch({content:ev.content,status:ev.status==="complete"?"complete":ev.status==="error"?"error":"partial",finishReason:ev.finishReason,sources:ev.grounding==="none"?undefined:ev.sources,
            notices:Array.isArray(ev.notices)?ev.notices:undefined,search:typeof ev.search==="string"?ev.search:undefined,...(streamedToolDetails(ev)?{orbit_details:streamedToolDetails(ev)}:{})});
          finished(ev);
        }
        else if(ev.t==="done"){terminal=true;completed=true;patch({content:ev.content,status:"complete"});finished(ev);if(ev.warning)showError(orbitErrorText(ev.warning,"finish"));}
        else if(ev.t==="error"&&retrying&&!accepted){terminal=true;refused=true;setMessages(before);if(ev.code==="budget")setUsageLink(true);restoreEdit();showError(studyRefusal(ev.code)??orbitErrorText(ev.code,"start"));}
        else if(ev.t==="error"&&toolPath){terminal=true;if(ev.code==="budget")setUsageLink(true);patch({status:"partial",...(streamedToolDetails(ev)?{orbit_details:streamedToolDetails(ev)}:{})});restoreAfter();voiceRefusal(ev.code);showError(toolErrorText(ev.code,withFiles||courseOnly,toolsOn));}
        else if(ev.t==="error"){terminal=true;if(ev.code==="budget")setUsageLink(true);patch({status:ev.code==="study_widget_invalid"?"error":"partial",...(ev.code==="study_widget_invalid"?{content:STUDY_WIDGET_ERROR_TEXT}:{})});if(ev.code==="study_widget_invalid"){setInput("Regenerate the interactive study set.");setSearchOnce(prev=>searchOnceAfterEdit(prev,{text:"Regenerate the interactive study set.",replaced:true}));setPythonOnce(null);}restoreAfter();showError(orbitErrorText(ev.code,"finish"));}
      };
      // #146 PR 8a: one request per round. When the AI asks to run Python or use the folder (only when chosen), the calls
      // run here (after the student's OK for a change) and the results go back to continue the same reply. Each round is
      // checked and charged by the server; the round number comes from its ledger, never from here.
      let body:object=retrying&&active?orbitRetryBody({conversationId:active,target:retrying.target,...(retrying.edit!==undefined?{edit:content}:{}),thinkingLevel,folder:link?.name??null})
        :orbitRequestBody({content,thinkingLevel,startQuiz:firstQuizTurn,attachmentIds,conversationId:active,projectId:course?.id,web,continueReply,courseOnly:offered?courseOnly:undefined,voice,code,folder:link?.name??null,mode:modeSent});
      if(!voice&&!continueReply)body={...body,...pluginBody};
      const steps:Step[]=[], dataCache=new Map<string,RunFile>();
      const dataFiles=[...messages.flatMap(m=>m.attachments??[]),...sentFiles].filter((f,i,all)=>f.status!=="failed"&&DATA_FILE.test(f.name)&&all.findIndex(x=>x.name===f.name)===i);
      for(;;){
        const res=await fetch("/api/orbit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:abort.signal});
        responded=true;
        if(!res.ok){
          refused=true;
          const d=await res.json().catch(()=>({}));
          if(d.error==="budget")setUsageLink(true); // tester round 1 (bug 6): plain sends and retries too
          voiceRefusal(d.error);
          // A refused file turn in a new chat may already have saved the chat with the files in it: resend there.
          if(d.tool&&!active&&sentFiles.length&&typeof d.conversationId==="string")setActive(d.conversationId);
          // Fix round 5 (tester R5-2): a refusal after the question was saved with files from Add from apps keeps the chat
          // an apps chat on the screen too (no voice), as the server already counts it.
          const appsAfter=appsChatAfterRefusal(d,appFiles.length);if(appsAfter)setSavedAppsChat(appsAfter);
          const study=studyRefusal(d.error);if(study)throw new OrbitSendError(study);
          throw new OrbitSendError(d.tool||res.status===401?toolErrorText(d.error,withFiles||courseOnly,toolsOn,steps.length>0):orbitErrorText(d.error,accepted?"finish":"start"));
        }
        if(!res.body)throw new OrbitSendError("The response connection could not be opened.");
        const turn=await readTurn(res.body,(ev:TurnEvent)=>event(ev));
        if(!turn)break;
        // A call to a tool this send didn't choose (or the folder after it went away) ends the reply as unfinished.
        const chat=toolPath&&typeof turn.replyId==="string"?chatId:null;
        if(!chat||!callsAllowed(turn.calls,{code,folder:Boolean(link),plugins})){terminal=true;patch({status:"partial"});showError(TOOL_TEXT.couldntFinish);break;}
        // Fix round 1: the status line follows the call that is running (callPhase), not the round's first plugin.
        let runningPhase=toolStepPhase(turn.calls);setPhase(runningPhase);
        const results=await runToolStep(turn.calls,{
          signal:abort.signal, newId:()=>crypto.randomUUID(),
          activity:(id,base,change)=>{if(change.status==="running"){runningPhase=callPhase(base.name);setPhase(runningPhase);}setMessages(prev=>prev.map(m=>m.id!==localReply&&m.id!==serverReply?m:{...m,activity:m.activity?.some(a=>a.id===id)?m.activity.map(a=>a.id===id?{...a,...change}:a):[...(m.activity??[]),{...base,...change}]}));},
          python:code?async(src,signal)=>{const got=await loadDataFiles(dataFiles,dataCache,signal,(id,sig)=>downloadDataFile(id,sig,INLINE_INDEX_BYTES));return {result:await runPython(src,got.files,signal),missing:got.missing};}:undefined,
          folder:link?{run:(name,args,dryRun)=>runFolderTool(link,name,args,dryRun),approvalMode,onDenied:()=>setFolderOnline(false)}:undefined,
          // #146 PR 8b: only the chosen plugins, with the student's own sign-in; actions wait for their OK (edits kept).
          plugin:plugins.length?{ids:plugins,run:runPluginTool,edits:id=>{const e=draftEdits.current.get(id);draftEdits.current.delete(id);return e;}}:undefined,
          approve:(id,signal)=>new Promise<boolean>(resolve=>{
            if(signal.aborted){resolve(false);return;}
            setPhase("tool_waiting");
            const done=(ok:boolean)=>{approvals.current.delete(id);signal.removeEventListener("abort",stopped);setPhase(runningPhase);resolve(ok);};
            const stopped=()=>done(false);
            approvals.current.set(id,done);signal.addEventListener("abort",stopped,{once:true});
          }),
          resultForModel,
        });
        if(abort.signal.aborted)throw new OrbitSendError(TOOL_TEXT.notFinished);
        steps.push({text:turn.text,calls:turn.calls,results});
        setPhase("tool_answering");
        body={...orbitRunBody({conversationId:chat,replyId:turn.replyId,steps,code,folder:link?.name??null,thinkingLevel}),...(plugins.length?{plugins}:{}),...(skills.length?{skills}:{})};
      }
      if(!terminal)throw new OrbitSendError("The connection ended before Orbit finished. Refresh to check the saved answer before continuing.");
    } catch(e) {
      if(!accepted&&!refused&&newChat&&sentFiles.length){
        // Stop or a lost connection before Orbit confirmed a new chat with files: the server may already have saved the
        // chat with these files, and then the chips can't be sent again. Refusals (!res.ok) are handled as before.
        setMessages(prev=>prev.filter(m=>m.id!==userId&&m.id!==localReply));setInput(content);
        const failure=orbitFailureText(e,{responded,accepted,completed,aborted:abort.signal.aborted});
        const listed=await fetch("/api/conversations?provider=orbit").then(r=>r.ok?r.json():null).catch(()=>null) as {conversations?:Chat[]}|null;
        const preview=await fetch(`/api/orbit?${filesPreviewQuery({fileKey:attachmentIds.join(","),active:null})}`).then(r=>r.status).catch(()=>null);
        const next=lostFileSendAction({chats:listed?.conversations??null,known:knownChats,title:newChatTitle(content,sentFiles),preview});
        if(listed?.conversations)setChats(listed.conversations);
        if(next.kind==="open"){await openChat(next.id,true);setInput(content);showError(SAVED_CHAT_OPENED_TEXT);}
        else if(next.kind==="drop")showError(MAYBE_SAVED_TEXT);
        else{setFiles(sentFiles);showError(failure);}
      }
      // #146 PR 8c: a retry or edit that wasn't accepted puts the old question and reply back, as the server kept them.
      else if(!accepted&&retrying){setMessages(before);restoreEdit();}
      // A refused voice turn leaves the draft and chips alone: what was heard isn't put in the box (#146 PR 9b).
      else if(!accepted){setMessages(prev=>prev.filter(m=>m.id!==userId&&m.id!==localReply));if(!voice){setInput(content);setFiles(chipsToRestore({accepted,sent:sentFiles}));}}
      // Stopped or cut off after the answer started: the files are saved on the stopped message, so no chips come back.
      else if(!completed){patch({status:"partial"});const back=chipsToRestore({accepted,sent:sentFiles});if(back.length)setFiles(back);}
      if(accepted||refused||!newChat||!sentFiles.length)showError(orbitFailureText(e,{responded,accepted,completed,aborted:abort.signal.aborted}));
    }
    finally{
      if(firstQuizTurn&&active){const checked=await fetch(`/api/orbit?conversationId=${active}`).catch(()=>null);if(checked?.ok){const status=await checked.json().catch(()=>null);setQuizReadyIds(previous=>{const next=new Set(previous);if(status?.quizStartReady)next.add(active);else next.delete(active);return next;});}}
      for(const decide of approvals.current.values())decide(false); // Stop or a failure declines any change still waiting
      approvals.current.clear();
      // Tester round 2 (R2-2): the "Trying again without Run Python or the folder" note ends with the retry.
      setToolNote(prev=>prev===RETRY_TEXT.noTools?"":prev);
      setToolNote(prev=>isRetryPluginNote(prev)?"":prev);
      controller.current=null;sendLock.current=false;setBusy(false);setPhase("");loadToolState();await refresh().catch(()=>{});
    }
    return voice?voiceSendResult({failure:shown,status:finalStatus}):undefined;
  }
  /**
   * #146 PR 9a: one Create image request (one paid call, OpenAI only; the server decides). retryOf is a failed image
   * reply's id: Try again sends the same description once more as a new request. sendLock makes a double click one request.
   */
  async function createImage(prompt:string,retryOf?:string){
    if(!prompt||busy||loading||sendLock.current)return;
    if(files.length){setError(IMAGE_TEXT.hintFiles+".");return;}
    if(!claimSend(sendLock))return;
    setBusy(true);setCreating(true);setRestoredEdit(null);setError("");setUsageLink(false);
    const fromBox=retryOf===undefined, userKey=crypto.randomUUID(), replyKey=crypto.randomUUID(), chat=active;
    if(fromBox)setInput("");
    setMessages(prev=>[...prev.filter(m=>m.id!==retryOf),...(fromBox?[{id:userKey,role:"user" as const,content:prompt}]:[]),
      {id:replyKey,displayKey:replyKey,role:"assistant" as const,kind:"image",content:prompt,model_id:"openai-image",status:"streaming"}]);
    let status:number|null=null, out:{conversationId?:unknown;title?:unknown;error?:unknown;message?:Message}|null=null;
    try{
      const res=await fetch("/api/images",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(orbitImageBody({prompt,conversationId:chat,projectId:course?.id}))});
      status=res.status;out=await res.json().catch(()=>null);
    }catch{status=null;}
    const result=imageOutcome(status,out);
    if(result.accepted){
      setImageMode(false); // used: the next message is a plain question again
      if(!chat&&typeof out?.conversationId==="string")setActive(out.conversationId);
      setMessages(prev=>prev.map(m=>m.id!==replyKey?m:result.ok&&out?.message?{...out.message,displayKey:replyKey}:{...m,status:"error",error:imageErrorText(result.code)}));
    }else if(fromBox){
      // Not accepted (offline, signed out, refused before saving): the description goes back and image mode stays on.
      setMessages(prev=>prev.filter(m=>m.id!==userKey&&m.id!==replyKey));setInput(prompt);setError(imageErrorText(result.code));
    }else setMessages(prev=>prev.map(m=>m.id!==replyKey?m:{...m,status:"error",error:imageErrorText(result.code)}));
    if(result.code==="budget")setUsageLink(true);
    sendLock.current=false;setBusy(false);setCreating(false);loadToolState();await refresh().catch(()=>{});
  }
  const sendRef=useRef(send);
  useEffect(()=>{sendRef.current=send;});
  /** #146 PR 8d: a chat's files saved to its course (PATCH /api/files/:id each), as in the four chats. */
  async function saveToCourse(ids:string[]){
    if(!course||savingFiles||!ids.length)return;
    const target=course;setSavingFiles(true);
    const result=await manage.saveFilesToCourse(fetcher,ids,target);
    setSavingFiles(false);
    setCourseFiles(prev=>prev?.course===target.id?{course:target.id,ids:new Set([...prev.ids,...result.saved])}:prev);
    if(result.ok){clearManageError();setNote(result.text);}else{setNote("");showManageError(result.text);}
  }
  /** #146 PR 8d: the whole chat (every saved message, from GET /api/conversations/:id), never while a turn runs. */
  function exportChat(format:manage.ExportFormat){
    if(!active||busy||loading)return;
    void manage.exportOrbitChat({fetcher,id:active,title:chats.find(c=>c.id===active)?.title??"",format,save:saveFile,
      office:(base,title,md)=>import("@/lib/export/office").then(o=>o.downloadOffice("docx",base,title,md))}).then(r=>{if(r.ok)clearManageError();else showManageError(r.text);});
  }
  const exportOptions=(Object.keys(manage.EXPORT_LABELS) as manage.ExportFormat[]).map(format=>({...manage.EXPORT_LABELS[format],run:()=>exportChat(format)}));
  const canExport=Boolean(active)&&messages.some(m=>m.role==="assistant"&&m.status!=="streaming"&&(m.content.trim()||isImageMessage(m)));
  // #146 PR 8d: ⌘/Ctrl+K (Search chats) and ⌘/Ctrl+Shift+O (a new Orbit chat), only while Orbit is shown. The four
  // chats' listener does nothing then (app/chat/chat-app.tsx). Neither runs while a turn is running or a chat is opening.
  const shortcut=useRef<(action:"search"|"new")=>void>(()=>{});
  useEffect(()=>{shortcut.current=action=>{if(busy||loading)return;if(action==="search")setSearchOpen(o=>!o);else newChat();};});
  useEffect(()=>{
    if(!visible)return;
    const onKey=(e:KeyboardEvent)=>{const action=chatShortcut(e);if(!action)return;e.preventDefault();shortcut.current(action);};
    window.addEventListener("keydown",onKey);
    return()=>window.removeEventListener("keydown",onKey);
  },[visible]);
  useEffect(()=>{
    if(!quizLaunch?.submitQuiz||quizLaunch.submitQuiz.consumed)return;
    if(courseLaunch!==quizLaunch||!visible||busy||uploading||files.length){consumeQuizSubmit(quizLaunch.submitQuiz);return;}
    if(loading||active!==quizLaunch.conversationId)return;
    if(!active||!quizReadyIds.has(active)||input!==quizLaunch.prompt){consumeQuizSubmit(quizLaunch.submitQuiz);return;}
    consumeQuizSubmit(quizLaunch.submitQuiz);
    void sendRef.current();
  },[quizLaunch,courseLaunch,visible,busy,uploading,files,loading,active,quizReadyIds,input]);
  // #146 PR 9b: dictation adds the transcript to the box (never sends it), as an edit: image mode, a one-message search
  // whose text still starts the box and file chips all stay. Latest state via a ref: the recording outlives a render.
  // Fix round 1: the chat a dictation started in (view.current), and the last error a dictation showed, so a new
  // dictation clears only its own old error, and words heard in one chat never land in another.
  const dictated=useRef<(heard:string)=>void>(()=>{});
  const dictationView=useRef<number|null>(null),dictationError=useRef<string|null>(null);
  const dictationFailed=(text:string)=>{dictationError.current=text;setError(text);};
  const clearDictationError=()=>{const old=dictationError.current;dictationError.current=null;setError(current=>errorAfterDictation(current,old));};
  const dictationState=(next:"idle"|"recording"|"working")=>{
    setDictation(next);
    if(next==="recording"){dictationView.current=view.current;clearDictationError();}
  };
  useEffect(()=>{dictated.current=(heard:string)=>{
    if(!dictationLands(dictationView.current,view.current)){dictationFailed(VOICE_TEXT.dictationMoved);return;}
    const next=appendDictation(input,heard);
    if("error" in next){dictationFailed(next.error);return;}
    clearDictationError();
    setInput(next.text);setSearchOnce(prev=>searchOnceAfterEdit(prev,{text:next.text,replaced:false}));setPythonOnce(prev=>searchOnceAfterEdit(prev,{text:next.text,replaced:false}));setImageMode(on=>imageModeAfterEdit(on,{text:next.text,replaced:false}));
    requestAnimationFrame(()=>{const box=messageBox.current;if(!box)return;box.focus();box.setSelectionRange(next.text.length,next.text.length);box.style.height="auto";box.style.height=`${Math.min(box.scrollHeight,200)}px`;});
  };});
  const sendByVoice=useCallback(async(heard:string):Promise<VoiceSendResult>=>{
    for(let i=0;sendLock.current&&i<100;i++)await new Promise(r=>setTimeout(r,100)); // the last turn is still saving
    return sendRef.current(heard,{voice:true});
  },[]);
  const newestReply=[...messages].reverse().find(m=>m.role==="assistant"&&!isImageMessage(m));
  const openVoice=()=>{setVoiceBaseline(newestReply?.id??null);loadVoicePreview(active);setVoiceOpen(true);};
  const closeVoice=()=>{
    setVoiceOpen(false);
    // Focus goes back to Talk with Orbit, or to the box if the button is now disabled.
    requestAnimationFrame(()=>{const b=talkButton.current;(b&&!b.disabled?b:messageBox.current)?.focus();});
  };
  // A quiz chat (the voice preview's answer, a quiz ready to start, or the chat's saved mode from #146 PR 7b): no voice.
  const voiceQuiz=quizChat||Boolean(active&&((voicePreview?.chat===active&&voicePreview.quiz)||quizReadyIds.has(active)));
  const talk=voiceButtonState({supported:voiceSupported,busy,loading,quiz:voiceQuiz,dictation,tools:pythonOn||folderOn||folderChat,plugins:appsChat||pluginsChosen}); // #146 PR 8b fix round 1: each with its own reason
  const talkMode=talkButtonMode(talk,{busy,loading,dictating:dictation!=="idle"});
  if(talkWhy!==null&&talkWhy!==talk.reason)setTalkWhy(null); // the reason went away or changed: hide it until the next tap
  const previewAI=voicePreview?.voice??null;
  const answeredAI=newestReply&&newestReply.id!==voiceBaseline&&newestReply.status!=="streaming"?replyAI(newestReply.model_id):null;
  const empty=!messages.length&&!loading;
  const openFolder=(folder:{id:string;name:string;parent_course_id?:string|null})=>{cancelLaunch();setCourseOnly(false);setQuizChat(false);resetStudy();setToolNote("");setSearchOnce(null);setImageMode(false);resetTools();view.current++;setSidebar(false);setPluginsPage(null);setLoading(false);setError("");setFolderFilter({id:folder.parent_course_id??folder.id,name:courseGroups.find(c=>c.id===folder.parent_course_id)?.name??folder.name});setCourse({id:folder.id,name:folder.name});setDraftFolder(folder.parent_course_id?{id:folder.id,name:folder.name}:null);setActive(null);setMessages([]);setInput("");setDecision(null);setDropped(false);};
  // #146 PR 8d: the row menu on every Orbit chat (course tree and Chats): rename, move, archive, delete. 44px.
  const targets=manage.moveTargets(courseGroups,courseFolders,archivedCourseIds);
  const rowMenu=(c:Chat)=><div data-orbit-chat-menu={c.id} className="shrink-0 pr-0.5"><ChatRowMenu touch disabled={busy||loading} title={c.title||"Untitled"} folders={targets}
    folderId={c.sectionFolderId??c.projectId} moveLabel={manage.MANAGE_TEXT.moveLabel} onRename={()=>setRenaming(c.id)} onMove={id=>void moveChat(c.id,id)}
    onArchive={()=>void archiveChat(c.id,"row")} onDelete={()=>void deleteChat(c.id,"row")}/></div>;
  const folderIcon=<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden className="shrink-0"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.5 1.5h4.5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>;
  // #146 PR 6 (fix round 6): search runs only when Search the web is on, or the suggestion is accepted for one message.
  const quizHere=studyMode==="quiz"||Boolean(active&&quizReadyIds.has(active)); // #146 PR 8c: the mode chosen now
  const searching=(searchOn||searchOnce!==null)&&!imageMode; // Create image (#146 PR 9a) doesn't search
  const searchSuggest=!imageMode&&!courseOnly&&!quizHere&&suggestSearch({input,searchOn:searching,disabled:busy||loading}); // no search suggestion while course-only is on (D3)
  // #146 PR 8a: "Run Python for this?" never in a quiz chat, with course-only or in Create image; one suggestion at a time.
  // #146 PR 8c: Study mode in Tools, and Try again / Regenerate / Edit on the newest turn (lib/orbit/retry.ts).
  const chooseMode=(mode:StudyMode)=>{
    setStudyMode(mode);
    // Tester round 1 (bug 5): the note also says why Regenerate and Edit went away.
    if(mode==="quiz"){const any=searchOn||searchOnce!==null||pythonOn||pythonOnce!==null||folderOn||courseOnly;setSearchOn(false);setSearchOnce(null);resetTools();setCourseOnly(false);setToolNote([any?STUDY_TEXT.quizTools:"",messages.length?RETRY_TEXT.quiz:""].filter(Boolean).join(" "));}
    else setToolNote("");
    messageBox.current?.focus();
  };
  const studyTools=modeLocked||Boolean(active&&quizReadyIds.has(active))?undefined:{mode:studyMode,onMode:chooseMode,quizBlocked:quizRefusal({files:chatHasFiles||files.length>0,folder:folderChat||folderOn,courseOnly})
    // Merge of #146 PR 8b and 8c: nor in a chat that has used plugins or Add from apps, or with a plugin chosen (one AI only).
    // Reviewer round 9 (R9-1): a chat that has used them gets a reason that is true for it (turning plugins off won't help).
    ??pluginQuizBlock({used:appsChat,chosen:pluginsChosen})};
  const replySaved=(m:{id:string;displayKey?:string})=>m.displayKey===undefined||m.id!==m.displayKey;
  const retryTarget=busy||loading||!active||studyMode==="quiz"||quizChat?null:retryTargetFor(messages,replySaved);
  const lastQuestion=messages.findLastIndex(m=>m.role==="user");
  const retry=(edit?:string)=>{if(retryTarget)void send(undefined,{retry:{target:retryTarget,...(edit!==undefined?{edit}:{})}});};
  const pythonSuggest=pythonSupported&&!imageMode&&!courseOnly&&!quizHere&&pythonOnce===null&&suggestPython({input,pythonOn,dataFile:hasDataFile(files),disabled:busy||loading});
  // #146 PR 8b: "Use <app> for this?" only when neither 8a suggestion shows (one at a time), never in a quiz chat, with
  // course-only or in Create image; the first matching switched-on plugin in Tools order.
  const pluginSuggest=!imageMode&&!courseOnly&&!quizHere&&pluginOnce===null?suggestPlugin({input,options:pluginOptions,enabled:ext?.plugins.filter(p=>p.enabled).map(p=>p.id)??[],chosen:[...chatPlugins,...mentions],disabled:busy||loading}):null;
  const shownSuggestion=withPluginSuggestion(composerSuggestion({python:pythonSuggest,search:searchSuggest,dataFile:hasDataFile(files)}),pluginSuggest);
  const suggest=shownSuggestion==="search";
  const offerCourseOnly=courseOnlyListed({course:Boolean(course),on:courseOnly,quiz:quizHere});
  // D3: Only my course material and Search the web are never on together; the short note says what was turned off.
  const chooseTool=(change:{courseOnly:boolean}|{searchOn:boolean})=>{const next=exclusiveTools({courseOnly,searchOn,searchOnce:searchOnce!==null},change);
    // #146 PR 8a: course-only also turns Run Python and the folder off (and the other way round, chooseCodeTool).
    const tools="courseOnly" in change?exclusiveCourseTools({courseOnly,pythonOn,pythonOnce:pythonOnce!==null,folderOn},change):null;
    if(tools){setPythonOn(tools.pythonOn);setFolderOn(tools.folderOn);if(tools.clearPythonOnce)setPythonOnce(null);}
    // #146 PR 8b fix round 1: and the chosen plugins, which are hidden while it is on (the server refuses them).
    const pluginsOff="courseOnly" in change&&change.courseOnly&&pluginsChosen;
    if(pluginsOff){setChatPlugins([]);setMentions([]);setMention(null);setPluginOnce(null);}
    setCourseOnly(next.courseOnly);setSearchOn(next.searchOn);if(next.clearSearchOnce)setSearchOnce(null);setToolNote([next.note,tools?.note,pluginsOff?ORBIT_PLUGIN_TEXT.courseOff:""].filter(Boolean).join(" "));};
  const chooseCodeTool=(change:{pythonOn:boolean}|{folderOn:boolean})=>{const next=exclusiveCourseTools({courseOnly,pythonOn,pythonOnce:pythonOnce!==null,folderOn},change);
    setCourseOnly(next.courseOnly);setPythonOn(next.pythonOn);setFolderOn(next.folderOn);if("pythonOn" in change&&!change.pythonOn)setPythonOnce(null);setToolNote(next.note);};
  const acceptPythonSuggestion=()=>{const next=exclusiveCourseTools({courseOnly,pythonOn,pythonOnce:false,folderOn},{pythonOn:false});setToolNote(next.note);setPythonOnce(input.trim());messageBox.current?.focus();};
  // Tools → Folder: a remembered folder is used in this chat (chip); otherwise, or when already on, the folder dialog opens.
  const openFolderTool=()=>{if(folderLink&&!folderOn){chooseCodeTool({folderOn:true});messageBox.current?.focus();}else setFolderDialog(true);};
  const linkFolder=(next:FolderLink)=>{saveFolder(next);setFolderLink(next);setFolderOnline(true);setFolderDialog(false);chooseCodeTool({folderOn:true});};
  const reconnectFolder=async()=>{if(!folderLink)return;const ok=(await permission(folderLink.handle,true).catch(()=>"denied"))==="granted";setFolderOnline(ok);if(ok){setFolderDialog(false);setError(e=>e===FOLDER_DENIED_TEXT?"":e);}};
  const unlinkFolder=()=>{saveFolder(null);setFolderLink(null);setFolderOnline(false);setFolderOn(false);setFolderDialog(false);};
  // "Run again" under a Python run: the edited code with this chat's data files, in the browser. No AI call, no charge.
  const rerunPython=async(src:string):Promise<RunResult>=>{
    const list=messages.flatMap(m=>m.attachments??[]).filter((f,i,all)=>f.status!=="failed"&&DATA_FILE.test(f.name)&&all.findIndex(x=>x.name===f.name)===i);
    const signal=new AbortController().signal;
    const got=await loadDataFiles(list,rerunCache.current,signal,(id,sig)=>downloadDataFile(id,sig,INLINE_INDEX_BYTES));
    return runPython(src,got.files);
  };
  // #146 PR 8b: @mentions (the four chats' logic and menu), the Plugins page inside Orbit, and Add from apps.
  const mentionList=mentionOptions(pluginOptions,mentions,mention);
  const pickMention=(id:PluginId)=>{if(!mention)return;setInput(prev=>withoutMention(prev,mention));setMentions(prev=>prev.includes(id)?prev:[...prev,id]);setMention(null);requestAnimationFrame(()=>messageBox.current?.focus());};
  // Fix round 1: it also closes the phone drawer (as the four chats' openPlugins does) and focuses Back.
  const openPluginsPage=(tab:"plugins"|"skills")=>{setChooserOpen(false);setAppsOpen(false);setMention(null);setSidebar(false);setPluginsPage(tab);setBackFocus(n=>n+1);};
  const closePluginsPage=()=>{setPluginsPage(null);requestAnimationFrame(()=>(document.querySelector<HTMLElement>("[data-orbit-tools]:not(:disabled)")??messageBox.current)?.focus());};
  if(pluginsRequest&&pluginsRequest.n!==seenPluginsRequest){setSeenPluginsRequest(pluginsRequest.n);openPluginsPage(pluginsRequest.tab);}
  // #146 PR 10: "New chat in Orbit" (or a shortcut) from an old chat: a new chat with focus in the message box, unless a
  // turn is running or a chat is opening (then Orbit is just shown as it is); or Search chats.
  // Fix round 1: "show" (Back to Orbit) only shows Orbit as it was and focuses its message box; it never starts a chat.
  const answerRequest=useRef<(kind:"new"|"search"|"show")=>void>(()=>{});
  useEffect(()=>{answerRequest.current=kind=>{if(kind==="search"){if(!busy&&!loading)setSearchOpen(true);return;}if(kind==="new"&&!busy&&!loading)newChat();setBoxFocus(n=>n+1);};});
  // Fix round 2: focus the message box once the render that shows it (a new chat's composer, or Orbit again) commits.
  // Fix round 3: the box is disabled while a chat loads (archive, delete), so a request waits until loading ends. Each
  // request is handled once (boxFocused); one made during a running turn is dropped (the box stays disabled until the
  // turn ends, which could be long after), so a later loading or busy change never moves focus.
  const boxFocused=useRef(0);
  useEffect(()=>{if(!boxFocus||boxFocus===boxFocused.current||loading)return;boxFocused.current=boxFocus;if(!busy)messageBox.current?.focus();},[boxFocus,loading,busy]);
  useEffect(()=>{if(request)answerRequest.current(request.kind);},[request]);
  const loadMoreOlder=async()=>{
    const from=olderNext;if(from===null||olderMore==="loading")return;
    setOlderMore("loading");
    try{
      const res=await fetch(`/api/conversations?provider=older&offset=${from}`);if(!res.ok)throw new Error();
      const rows=(await res.json()).conversations as OlderChat[];
      setOlder(prev=>addOlderPage(prev,rows,from).older);const next=rows.length<OLDER_PAGE?null:from+rows.length;
      olderLoaded.current=next??Infinity;setOlderNext(next);setOlderMore("idle");
    }catch{setOlderMore("failed");}
  };
  const shownActive=olderOpenId?null:active;
  const searchModel=searchAI?getModel(searchAI.modelId):undefined;
  const remainingNow=usage?.live?(usage.available??usage.allowance-usage.spent-usage.reserved):Infinity;
  const perSearchAnswer=searchModel?typicalAnswerMicros(searchModel,usage?.typical):0;
  const lowForSearch=Boolean(searching&&usage?.live&&searchModel&&isLow(remainingNow,usage.allowance,perSearchAnswer));
  // The click that presses Stop never also sends: a submit in the same task is ignored (round 2, R2-1).
  const stop=()=>{stopping.current=true;setTimeout(()=>{stopping.current=false;},0);controller.current?.abort();};
  const drop=fileDropHandlers({enabled:()=>!busy&&!loading,setDragging,attach:list=>void attach(list)});
  const lowForImage=Boolean(imageMode&&usage?.live&&IMAGE_PRICE_MICROS&&remainingNow<IMAGE_PRICE_MICROS);
  const chooseImage=(on:boolean)=>{setImageMode(on);if(on)setSearchOnce(null);messageBox.current?.focus();};
  const composer=(
    <form onSubmit={e=>{e.preventDefault();const by=(e.nativeEvent as SubmitEvent).submitter;if(acceptSubmit({stopping:stopping.current,submitter:by?(by.hasAttribute("data-orbit-send")?"send":"other"):null}))void send();}} className="relative w-full">
      {dragging&&<div aria-hidden className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-[28px] border-2 border-dashed border-brand bg-surface-100/90 text-[16px] font-medium text-ink">{dropOverlayText({imageMode})}</div>}
      {quizChat&&<QuizProgress quiz={quizState} busy={busy||loading} onPractise={text=>void send(text)}/>}
      {error&&<p ref={errorLine} role="alert" className="mx-auto mb-2 max-w-3xl rounded-xl border border-line-strong bg-surface-100 px-4 py-3 text-sm">{error}{usageLink&&onUsage&&<>{" "}<button type="button" onClick={onUsage} className="inline-flex min-h-11 items-center px-1 font-medium text-brand underline underline-offset-4">Open Usage</button></>}</p>}
      {lowForSearch&&searchModel&&<p role="status" className="mx-auto mb-2 max-w-3xl rounded-xl border border-line bg-surface-200 px-4 py-2.5 text-sm">
        {remainingNow<perSearchAnswer?`Not enough allowance left for an answer with ${searchModel.label}.`:`Running low: ${answersText(answersLeft(remainingNow,searchModel,usage?.typical))} with ${searchModel.label}. A search answer can use more.`}
      </p>}
      {lowForImage&&<p role="status" className="mx-auto mb-2 max-w-3xl rounded-xl border border-line bg-surface-200 px-4 py-2.5 text-sm">{IMAGE_TEXT.noRoom}</p>}
      {toolNote&&<p role="status" className="mx-auto mb-2 max-w-3xl break-words px-2 text-xs text-ink-muted">{toolNote}</p>}
      {note&&<p role="status" className="mx-auto mb-2 max-w-3xl break-words px-2 text-sm text-ink-muted">{note}</p>}
      {course&&<p className="mx-auto mb-2 max-w-3xl break-words px-2 text-xs text-ink-muted"><span className="mr-1.5 inline-block align-[-2px]">{folderIcon}</span><span className="font-medium text-ink">{course.name}</span> · {courseOnlyOn&&preview?courseOnlyPrivacyText(preview.files,preview.pages,preview.scans):COURSE_LINE_TEXT}</p>}
      <div className="orbit-composer chat-column relative mx-auto max-w-3xl rounded-[28px] border border-line bg-surface-100 p-2.5 pl-4 shadow-composer transition focus-within:border-line-strong">
        {suggest&&<div className="mb-1 flex flex-wrap gap-2 pt-1"><SearchSuggestion onAccept={()=>acceptSearchSuggestion(setSearchOnce,input,messageBox.current)}/></div>}
        {shownSuggestion==="python"&&<div className="mb-1 flex flex-wrap gap-2 pt-1"><PythonSuggestion onAccept={acceptPythonSuggestion}/></div>}
        {shownSuggestion==="plugin"&&pluginSuggest&&<div className="mb-1 flex flex-wrap gap-2 pt-1"><PluginSuggestion plugin={pluginSuggest} onAccept={()=>{setPluginOnce({id:pluginSuggest,text:input.trim()});messageBox.current?.focus();}}/></div>}
        {(chatPlugins.length>0||pluginOnce!==null)&&<div className="mb-1 flex flex-wrap gap-2 pt-1">
          {chatPlugins.map(id=>{const name=PLUGIN_BY_ID.get(id)?.name??id;return <SearchChip key={id} label={ORBIT_PLUGIN_TEXT.chip(name)} removeLabel={ORBIT_PLUGIN_TEXT.remove(name)} disabled={busy} onRemove={()=>{setChatPlugins(prev=>prev.filter(x=>x!==id));messageBox.current?.focus();}}/>;})}
          {pluginOnce!==null&&!chatPlugins.includes(pluginOnce.id)&&(()=>{const name=PLUGIN_BY_ID.get(pluginOnce.id)?.name??pluginOnce.id;return <SearchChip label={ORBIT_PLUGIN_TEXT.once(name)} removeLabel={ORBIT_PLUGIN_TEXT.removeOnce(name)} disabled={busy} onRemove={()=>{setPluginOnce(null);messageBox.current?.focus();}}/>;})()}
        </div>}
        <MentionChips touch mentions={mentions} onRemove={id=>{setMentions(prev=>prev.filter(x=>x!==id));messageBox.current?.focus();}}/>
        {mention&&<MentionMenu listId="orbit-plugin-mentions" mention={mention} options={mentionList} installedCount={pluginOptions.length} onPick={pickMention} onBrowse={()=>openPluginsPage("plugins")}/>}
        {(pythonChosen||(folderOn&&folderLink))&&<div className="mb-1 flex flex-wrap gap-2 pt-1">
          {pythonOn&&<SearchChip label={PYTHON_TEXT.chip} removeLabel={PYTHON_TEXT.remove} disabled={busy} onRemove={()=>{chooseCodeTool({pythonOn:false});messageBox.current?.focus();}}/>}
          {!pythonOn&&pythonOnce!==null&&<SearchChip label={PYTHON_TEXT.once} removeLabel={PYTHON_TEXT.removeOnce} disabled={busy} onRemove={()=>{setPythonOnce(null);messageBox.current?.focus();}}/>}
          {folderOn&&folderLink&&<SearchChip label={FOLDER_TEXT.chip(folderLink.name)} removeLabel={FOLDER_TEXT.remove(folderLink.name)} disabled={busy} onRemove={()=>{setFolderOn(false);messageBox.current?.focus();}}/>}
        </div>}
        {/* Tester round 1 (bug 7): a quiz chat never searches, so Search the web isn't offered or shown there. */}
        {searching&&!quizHere&&<div className="mb-1 flex flex-wrap gap-2 pt-1">
          {searchOn
            ? <SearchChip label="Search the web" removeLabel="Turn off Search the web" disabled={busy} onRemove={()=>{setSearchOnce(null);turnOffSearch(setSearchOn,messageBox.current);}}/>
            : <SearchChip label={SEARCH_ONCE_TEXT} removeLabel="Don't search the web for this message" disabled={busy} onRemove={()=>turnOffSearch(()=>setSearchOnce(null),messageBox.current)}/>}
        </div>}
        {courseOnly&&<div className="mb-1 flex flex-wrap gap-2 pt-1"><SearchChip label={COURSE_ONLY_TEXT.chip} removeLabel={COURSE_ONLY_TEXT.remove} disabled={busy} onRemove={()=>{chooseTool({courseOnly:false});messageBox.current?.focus();}}/></div>}
        {studyTools&&studyMode!=="chat"&&<div className="mb-1 flex flex-wrap gap-2 pt-1"><SearchChip label={studyChipLabel(studyMode)} removeLabel={STUDY_TEXT.chipRemove} disabled={busy} onRemove={()=>chooseMode("chat")}/></div>}
        {imageMode&&<div className="mb-1 flex flex-wrap gap-2 pt-1"><SearchChip label={IMAGE_TEXT.mode} removeLabel={IMAGE_TEXT.removeMode} disabled={busy} onRemove={()=>chooseImage(false)}/></div>}
        {(files.length>0||uploading)&&<div className="mb-2 flex flex-wrap gap-2 pt-1">
          {files.map(f=><FileChip key={f.id} name={f.name} kind={f.kind} state={f.status} detail={fileNote(f)} touch onOpen={()=>setPreviewFileId(f.id)} onRemove={busy?undefined:()=>removeFile(f.id)}/>)}
          {uploading&&<FileChip name="Uploading" state="uploading"/>}
        </div>}
        {showFileLine&&preview&&<FilesPrivacyNote ai={preview.files} pages={preview.pages} readers={chatHasFiles||privateChat?preview.readers:[]} memory={memoryOn&&files.length>0} quiz={preview.quiz?{refused:preview.quizRefused===true}:undefined}
          folder={folderOn||privateChat||pluginsChosen||files.some(f=>appFileIds.has(f.id))?{memory:memoryOn}:undefined}/>}
        <textarea ref={messageBox} aria-label="Message Orbit" {...mentionAria("orbit-plugin-mentions",mention,mentionList)} placeholder={imageMode?IMAGE_TEXT.placeholder:empty?"Ask Orbit anything":"Reply to Orbit…"} maxLength={ORBIT.messageChars}
          onPaste={e=>{const pasted=Array.from(e.clipboardData.files),t=e.currentTarget;
            const action=pasteAction({files:pasted.length,text:e.clipboardData.getData("text"),length:input.length,selected:t.selectionEnd-t.selectionStart});
            if(action==="files"){e.preventDefault();void attach(pasted);}else if(action==="too_long")setError(TOO_LONG_TEXT);}} rows={empty?2:1} value={input} disabled={busy||loading}
          onBlur={()=>setTimeout(()=>setMention(null),150)}
          onChange={e=>{const text=e.target.value;setInput(text);setMention(pluginsOffered({quiz:quizHere,courseOnly})?mentionAt(text,e.target.selectionStart??text.length):null);setPluginOnce(prev=>prev&&searchOnceAfterEdit(prev.text,{text,replaced:false})!==null?prev:null);setSearchOnce(prev=>searchOnceAfterEdit(prev,{text,replaced:false}));setPythonOnce(prev=>searchOnceAfterEdit(prev,{text,replaced:false}));setImageMode(on=>imageModeAfterEdit(on,{text,replaced:false}));}} onInput={e=>{const t=e.currentTarget;t.style.height="auto";t.style.height=`${Math.min(t.scrollHeight,200)}px`;}}
          onKeyDown={e=>{const key=mentionKey(e.key,mention,mentionList.length);if(key==="close"){e.preventDefault();setMention(null);return;}
            if(key&&mention){e.preventDefault();if("pick" in key)pickMention(mentionList[key.pick].id);else setMention({...mention,index:key.index});return;}
            if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}
          className="max-h-52 w-full resize-none bg-transparent py-1.5 text-base text-ink outline-none placeholder:text-ink-subtle disabled:opacity-60"/>
        <div className="mt-1 flex items-center gap-1.5">
          <input ref={picker} type="file" multiple hidden aria-label="Add files or images" onChange={e=>void attach(e.target.files)}/>
          <OrbitTools disabled={busy||loading} thinking={thinkingLevel} onThinking={setThinkingLevel} search={searchOn} onSearch={!quizHere?on=>chooseTool({searchOn:on}):undefined}
            courseOnly={courseOnly} onCourseOnly={offerCourseOnly?on=>chooseTool({courseOnly:on}):undefined}
            image={imageMode} onImage={chooseImage} canImage={!files.length&&!uploading}
            python={pythonOn} onPython={pythonSupported&&!quizHere?on=>chooseCodeTool({pythonOn:on}):undefined}
            folder={folderOn&&folderLink?folderLink.name:null} onFolder={!quizHere?openFolderTool:undefined}
            onApps={!quizHere?()=>setAppsOpen(true):undefined} canApps={!uploading&&!imageMode&&files.length<ORBIT.maxAttachments}
            plugins={chatPlugins.map(id=>PLUGIN_BY_ID.get(id)?.name??id)} onPlugins={pluginsOffered({quiz:quizHere,courseOnly})&&extensions?()=>setChooserOpen(true):undefined}
            study={studyTools}
            canAddFiles={!uploading&&!imageMode&&files.length<ORBIT.maxAttachments} onAddFiles={()=>picker.current?.click()}
            addFilesHint={addFilesHint({imageMode,count:files.length})}
            course={course} onClearCourse={active?undefined:()=>{setCourse(null);setCourseOnly(false);setFolderFilter(null);setDraftFolder(null);}}/>
          <span className="flex-1"/>
          {/* #146 PR 9b: dictation and Talk with Orbit sit beside Send, not inside Tools. Both 44px. */}
          <VoiceButton size="large" label={VOICE_TEXT.dictate} describedBy="orbit-dictation-note" disabled={busy||loading} hint={course?.name} active={visible}
            onError={dictationFailed} onText={heard=>dictated.current(heard)} onState={dictationState}/>
          {talk.show&&<button ref={talkButton} type="button" onClick={talkMode.ariaDisabled?()=>setTalkWhy(talk.reason):openVoice} disabled={talkMode.disabled} aria-disabled={talkMode.ariaDisabled||undefined} aria-label={VOICE_TEXT.talk} title={talk.reason??VOICE_TEXT.talk}
            aria-describedby={talk.reason?"orbit-voice-reason":undefined}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-muted transition hover:bg-surface-300 hover:text-ink disabled:opacity-40 aria-disabled:opacity-40">
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M3 9v2M6.5 6.5v7M10 4v12M13.5 6.5v7M17 9v2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
          </button>}
          <span id="orbit-dictation-note" className="sr-only">{VOICE_TEXT.dictationPrivacy}</span>
          {talk.reason&&<span id="orbit-voice-reason" className="sr-only">{talk.reason}</span>}
          {busy&&creating
            ? <button type="button" disabled aria-label={IMAGE_TEXT.mode} className="orbit-send grid h-9 w-9 shrink-0 place-items-center rounded-full text-white opacity-35"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M10 16V4M5 9l5-5 5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg></button>
            : <ComposerAction busy={busy} sendable={canSend({input,files:files.length,loading,uploading})} onStop={stop} label={imageMode?IMAGE_TEXT.mode:"Send"}/>}
        </div>
      </div>
      {/* Shown after a tap on Talk with Orbit while it is off, until the reason changes (tester round 1, bug 3). */}
      <p role="status" aria-live="polite" className={talkWhy?"mx-auto mt-2 max-w-3xl text-center text-sm text-ink-muted":"sr-only"}>{talkWhy??""}</p>
      {dictation!=="idle"&&<p role="status" aria-live="polite" className="mx-auto mt-2 max-w-3xl text-center text-xs text-ink-muted">{dictation==="working"?`${VOICE_TEXT.transcribing} `:""}{VOICE_TEXT.dictationPrivacy}</p>}
      <SearchPrivacyNote on={searching} ai={searchAI}/>
      {imageMode&&<p className="mx-auto mt-2 max-w-3xl text-center text-xs text-ink-muted">{IMAGE_TEXT.privacy}</p>}
      <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-ink-subtle">{DISCLOSURE}</p>
      <FolderDialog open={folderDialog} link={folderLink} needsPermission={Boolean(folderLink)&&!folderOnline} onClose={()=>setFolderDialog(false)}
        onLinked={linkFolder} onReconnect={()=>void reconnectFolder()} onDisconnect={unlinkFolder}
        approvalMode={approvalMode} onApprovalMode={m=>{setApprovalMode(m);saveApprovalMode(m);}}/>
    </form>
  );

  return <div className="flex h-dvh bg-surface-000 font-ui text-ink">
    <SearchChats open={searchOpen&&(visible||Boolean(olderOpenId))} onClose={()=>setSearchOpen(false)} appName="Orbit" onNew={newChat}
      chats={[...chats.filter(c=>!archivedCourseIds.has(c.projectId??'')),...older].map(c=>({id:c.id,title:c.title,updatedAt:c.updatedAt??""}))} onOpen={id=>{const old=older.find(c=>c.id===id);if(old){if(!busy&&!loading)onOpenOlder?.(old);return;}const chat=chats.find(c=>c.id===id);if(chat&&!busy&&!loading)openListed(chat);}}/>
    {archivesOpen&&<ArchivedChats provider={singleAI?"orbit":"all"} onClose={()=>setArchivesOpen(false)} onRestored={()=>{void refresh().catch(()=>setError("Could not refresh chats. Reload to see your restored chat."));}}/>}
    {singleAI&&<AppRail active="orbit" dots={dots} onOrbit={()=>{}} onProvider={onSelectProvider} account={account?.(true)}/>}
    {sidebar&&<div className="fixed inset-0 z-20 bg-black/50 md:hidden" onClick={()=>setSidebar(false)}/>}
    {/* Fix round 2: on a phone, the closed sidebar behind an open old chat is out of the tab order and accessibility tree
        (visibility); from md it stays beside the old chat and usable. */}
    <aside className={`fixed inset-y-0 left-0 z-30 flex w-72 shrink-0 flex-col bg-surface-100 transition-transform md:static md:translate-x-0 ${sidebar?"translate-x-0":"-translate-x-full"}${olderOpenId&&!sidebar?" max-md:invisible":""}`}>
      <div className="flex items-center gap-2.5 px-5 pb-3 pt-5">
        <OrbitGlyph size={24}/><span className="text-[21px] font-semibold tracking-tight">Orbit</span>
        <span className="rounded-full border border-line px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-ink-subtle">Preview</span>
        <button onClick={()=>setSidebar(false)} className="ml-auto rounded-md p-1 text-ink-muted hover:text-ink md:hidden" aria-label="Close menu"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg></button>
      </div>
      <div className="px-3">
        <button onClick={newChat} disabled={busy} className="group/new flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[16px] transition hover:bg-surface-200 disabled:opacity-50">
          <span aria-hidden className="orbit-send -ml-0.5 grid h-[22px] w-[22px] place-items-center rounded-full text-white transition-transform group-hover/new:rotate-90"><svg viewBox="0 0 16 16" width="12" height="12"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></span>
          New chat
        </button>
        <button type="button" disabled={busy||loading} onClick={()=>{setSearchOpen(true);setSidebar(false);}} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[16px] transition hover:bg-surface-200 disabled:opacity-50">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><circle cx="9" cy="9" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.5"/><path d="M13 13l3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
          {manage.MANAGE_TEXT.search}
          <kbd className="ml-auto hidden font-sans text-xs text-ink-muted md:inline">{isMac?"⌘K":"Ctrl K"}</kbd>
        </button>
        <button disabled={busy||loading} onClick={()=>{setArchivesOpen(true);setSidebar(false);}} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[16px] hover:bg-surface-200 disabled:opacity-50">Archived chats</button>
        {archiveStatus&&<p role="status" className="px-3 py-2 text-xs text-ink-muted">{archiveStatus}</p>}
        <button onClick={()=>{setSidebar(false);onCourses?.();}} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[16px] transition hover:bg-surface-200 disabled:opacity-50">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M3 5.5 10 3l7 2.5L10 8 3 5.5zM5.5 7v4.2c0 1.3 2 2.3 4.5 2.3s4.5-1 4.5-2.3V7M17 5.5V10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Courses
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        <CourseChatTree storageKey="orbit-course-tree" courses={courseGroups} folders={courseFolders} chats={chats.filter(c=>!archivedCourseIds.has(c.projectId??''))} activeId={shownActive} disabled={busy||loading}
          onCourse={f=>{showOrbit();openFolder(f);}} onSection={folder=>{showOrbit();openFolder(folder);}} onChat={chat=>{showOrbit();if(olderOpenId&&chat.id===active)return;const parent=courseGroups.find(c=>c.id===chat.projectId);setFolderFilter(parent??null);const section=courseFolders.find(f=>f.id===chat.sectionFolderId);setDraftFolder(section?{id:section.id,name:section.name}:null);void openChat(chat.id);}}
          renamingId={renaming} onRenameCommit={(id,title)=>void renameChat(id,title)} renderChatAction={rowMenu} />
        <FolderBrowser userId={userId} standaloneOnly disabled={busy||loading} onOpen={f=>{showOrbit();openFolder(f);}}/>
        <SidebarSection storageKey="orbit-recents" title="Chats" actionVisible
          action={folderFilter?<button type="button" className="rounded-lg px-2 py-1 text-xs text-ink-muted transition hover:bg-surface-300 hover:text-ink" onClick={()=>{setFolderFilter(null);setDraftFolder(null);if(!active)setCourse(null);}}>Show all</button>:undefined}>
        <nav className="space-y-0.5" aria-label="Orbit chats">
          {chats.filter(c=>!courseGroups.some(g=>g.id===c.projectId)&&(!folderFilter||courseGroups.some(g=>g.id===folderFilter.id)||c.projectId===folderFilter.id)).map(c=><div key={c.id}
            className={`group flex min-w-0 items-center rounded-xl transition-colors ${shownActive===c.id?"bg-surface-300 font-medium":"hover:bg-surface-200"}`}>
            {renaming===c.id
              ? <input autoFocus defaultValue={c.title} aria-label="Chat name" maxLength={CHAT_TITLE_MAX_CHARS} onBlur={e=>void renameChat(c.id,e.target.value)}
                  onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();if(e.key==="Escape"){setRenaming(null);focusRow(c.id);}}}
                  className="min-h-11 min-w-0 flex-1 rounded-xl bg-surface-000 px-3 py-2 text-[16px] outline-none ring-1 ring-brand"/>
              : <button data-orbit-chat-row={c.id} onClick={()=>openListed(c)} disabled={busy||loading} aria-current={shownActive===c.id?"page":undefined}
                  className="min-w-0 flex-1 truncate rounded-xl px-3 py-2 text-left text-[16px] disabled:opacity-50">{c.title||"Untitled"}</button>}
            {rowMenu(c)}
          </div>)}
          {!chats.length&&<p className="px-3 py-2 text-sm text-ink-subtle">Your Orbit chats appear here.</p>}
        </nav>
        </SidebarSection>
        {/* #146 PR 10: old chats from the four separate AIs, newest first. Each opens read-only; the menu renames, moves,
            archives or deletes it. The app it was with is named, never relabelled. */}
        {!singleAI&&(older.length>0||olderFailed)&&<SidebarSection storageKey="orbit-older" title="Older chats">
          {olderFailed&&<div role="alert" data-older-list-failed className="px-3 py-1">
            <p className="text-sm text-ink-muted">Couldn’t load your older chats. They’re still saved.</p>
            <button type="button" disabled={olderRetrying} onClick={()=>{setOlderRetrying(true);void refresh().catch(()=>setOlderFailed(true)).finally(()=>setOlderRetrying(false));}}
              className="mt-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl px-3 py-2 text-[16px] font-medium text-ink transition hover:bg-surface-200 disabled:opacity-50">Try again</button>
          </div>}
          <nav className="space-y-0.5" aria-label="Older chats">
            {older.map(c=><div key={c.id} className={`group flex min-w-0 items-center rounded-xl transition-colors ${olderOpenId===c.id?"bg-surface-300 font-medium":"hover:bg-surface-200"}`}>
              {renaming===c.id
                ? <input autoFocus defaultValue={c.title} aria-label="Chat name" maxLength={CHAT_TITLE_MAX_CHARS} onBlur={e=>void renameChat(c.id,e.target.value)}
                    onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();if(e.key==="Escape"){setRenaming(null);focusRow(c.id);}}}
                    className="min-h-11 min-w-0 flex-1 rounded-xl bg-surface-000 px-3 py-2 text-[16px] outline-none ring-1 ring-brand"/>
                : <button data-orbit-chat-row={c.id} onClick={()=>{setSidebar(false);onOpenOlder?.(c);}} disabled={busy||loading} aria-current={olderOpenId===c.id?"page":undefined} aria-label={`${c.title||"Untitled"}, older ${olderAppName(c)} chat`}
                    className="flex min-h-11 min-w-0 flex-1 flex-col rounded-xl px-3 py-1.5 text-left text-[16px] disabled:opacity-50">
                    <span className="truncate">{c.title||"Untitled"}</span><span className="truncate text-sm text-ink-muted">{olderAppName(c)}</span></button>}
              {rowMenu(c)}
            </div>)}
          </nav>
          {/* Fix round 1: every old chat is reachable, a page of 200 at a time (Search covers every loaded one). */}
          {olderNext!==null&&<button type="button" data-older-more onClick={()=>void loadMoreOlder()} disabled={olderMore==="loading"} aria-label="Load more older chats"
            className="mt-1 flex min-h-11 w-full items-center justify-center rounded-xl px-3 py-2 text-[16px] text-ink-muted transition hover:bg-surface-200 hover:text-ink disabled:opacity-50">
            {olderMore==="loading"?"Loading…":"Load more"}</button>}
          {olderMore==="failed"&&<p role="alert" className="px-3 py-1 text-sm text-ink-muted">Couldn’t load more older chats. Try again.</p>}
        </SidebarSection>}
      </div>
      {onUsage && <div className="shrink-0 px-3 py-2">
        <UsageShortcut onClick={() => { setSidebar(false); onUsage(); }} />
      </div>}
      {/* Fix round 1: with the four chats off there is no app rail, so the account menu (Settings, Sign out) shows here at every size. */}
      {account&&<div className={`border-t border-line px-3 py-2${singleAI?" md:hidden":""}`}>{account(false)}</div>}
    </aside>
    <main hidden={Boolean(olderOpenId)} className="relative flex min-w-0 flex-1 flex-col" onDragOver={drop.onDragOver} onDragLeave={drop.onDragLeave} onDrop={drop.onDrop}>
      <header className="flex min-h-14 items-center gap-2 px-3 py-2.5 sm:px-4">
        <button onClick={()=>setSidebar(true)} className="rounded-md p-1 text-ink-muted hover:text-ink md:hidden" aria-label="Open menu"><svg viewBox="0 0 16 16" width="18" height="18" aria-hidden><path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg></button>
        <span className="hidden items-center gap-2 text-lg sm:flex">Orbit</span>
        {/* #146 PR 8d: on a 375px phone Export, Archive, Delete and the five app icons must fit one row, so Archive is an
            icon there, the gaps are tighter, and the phone Export menu opens to the right of its button (it sits on the left).
            Fix round 2: below 360px (max-[360px] means width < 360, e.g. a 320px phone) an open chat's row can't fit, so the
            app icons take a second line, right-aligned, and Export (then near the right end) opens its menu leftward. */}
        <div className="ml-auto flex items-center gap-0.5 max-[360px]:min-w-0 max-[360px]:flex-1 max-[360px]:flex-wrap max-[360px]:justify-end max-[360px]:gap-y-1 sm:gap-1">
          {/* #146 PR 8d: the whole chat as a file (every saved message). 44px, like Archive and Delete beside it. */}
          {canExport&&<>
            <div className="min-[360px]:hidden"><ExportMenu compact touch align="right" label={manage.MANAGE_TEXT.export} options={exportOptions} disabled={busy||loading}/></div>
            <div className="hidden min-[360px]:block sm:hidden"><ExportMenu compact touch align="left" label={manage.MANAGE_TEXT.export} options={exportOptions} disabled={busy||loading}/></div>
            <div className="hidden sm:block"><ExportMenu touch align="right" label={manage.MANAGE_TEXT.export} options={exportOptions} disabled={busy||loading}/></div>
          </>}
          {active&&<button disabled={busy||loading} onClick={()=>void archiveChat()} aria-label="Archive chat" title="Archive chat" className="grid h-11 w-11 place-items-center whitespace-nowrap rounded-full text-sm text-ink-muted hover:bg-surface-200 disabled:opacity-40 sm:flex sm:w-auto sm:items-center sm:px-3">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="sm:hidden"><path d="M2.5 3.5h11v3h-11zM3.5 6.5v6h9v-6M6.5 9h3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
            <span className="hidden sm:inline">Archive chat</span></button>}
          {active&&<button disabled={busy||loading} onClick={()=>void deleteChat()} aria-label="Delete chat" title="Delete chat" className="grid h-11 w-11 place-items-center rounded-full text-ink-muted hover:bg-surface-200 hover:text-danger disabled:opacity-40">
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden><path d="M3 4h10M6.5 4V2.5h3V4M5 4l.6 9h4.8L11 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg></button>}
          {singleAI&&<div className={active?"contents max-[360px]:flex max-[360px]:basis-full max-[360px]:justify-end":"contents"}><AppSwitcher active="orbit" dots={dots} onOrbit={()=>{}} onProvider={onSelectProvider}/></div>}
        </div>
      </header>
      {pluginsPage&&extensions ? <OrbitPluginsPane page={extensions.page} tab={pluginsPage} onBack={closePluginsPage}
        onTry={prompt=>{newChat();setPluginsPage(null);setInput(prompt);requestAnimationFrame(()=>messageBox.current?.focus());}}/>
      : empty ? <div className="flex flex-1 flex-col items-center justify-center-safe overflow-y-auto px-4 pb-[8vh] pt-2 *:shrink-0 [@media(max-height:44rem)]:pb-4">
        {/* On short screens (under 704 px tall, e.g. 375×600 or 375×667) the graphic gives way so the message box stays on screen. */}
        <div className="[@media(max-height:44rem)]:hidden"><OrbitHero size={184}/></div>
        <h1 className="mt-6 [@media(max-height:44rem)]:mt-0 text-center text-[30px] font-medium tracking-tight sm:text-[40px]"><span className="orbit-gradient-text">{greetingFor(firstName)}</span></h1>
        <p className="mb-7 mt-2 max-w-md text-center text-sm leading-6 text-ink-muted [@media(max-height:44rem)]:mb-4">{SUBTITLE}</p>
        {composer}
        {!input.trim()&&<div className="no-scrollbar -mx-4 mt-5 flex min-w-0 max-w-[100vw] gap-2 self-stretch overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0">
          {STARTERS.map(st=><button key={st.label} type="button" onClick={()=>{setInput(st.text);setSearchOnce(prev=>searchOnceAfterEdit(prev,{text:st.text,replaced:true}));setPythonOnce(null);setImageMode(false);requestAnimationFrame(()=>{const el=document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message Orbit"]');el?.focus();el?.setSelectionRange(st.text.length,st.text.length);});}}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-line px-3.5 py-2 text-sm text-ink-muted transition hover:border-line-strong hover:bg-surface-100 hover:text-ink">
            <span aria-hidden className="text-[16px] leading-none">{st.icon}</span>{st.label}</button>)}
        </div>}
      </div> : <>
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
          <div ref={transcript} className="chat-column chat-transcript mx-auto max-w-3xl px-4 py-6">
            {loading&&<p role="status" className="orbit-shimmer text-sm">Opening chat…</p>}
            {dropped&&<p className="mb-6 rounded-xl bg-surface-200 px-4 py-2.5 text-center text-xs text-ink-muted">Recent messages and any available summary are used. Older history may be left out or partly summarized. This view shows the latest {ORBIT.contextRows} saved messages.</p>}
            {messages.map((m,idx)=>m.role==="user"
              ? <div key={m.id} className="group msg-in mb-8 flex flex-col items-end gap-1">{m.content&&<div className={USER_BUBBLE_CLASS}>{m.content}</div>}{m.attachments?.length ? <div className="flex max-w-[85%] flex-wrap justify-end gap-2">{m.attachments.map(f=><FileChip key={f.id} name={f.name} kind={f.kind} state={f.status} detail={fileNote(f)} onOpen={()=>setPreviewFileId(f.id)}/>)}</div> : null}{active&&course&&courseFiles?.course===course.id&&(()=>{
                const unsaved=manage.unsavedFiles(m.attachments,courseFiles.ids);
                return unsaved.length>0&&<button type="button" disabled={savingFiles||busy} onClick={()=>void saveToCourse(unsaved.map(f=>f.id))}
                  className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline disabled:opacity-40">{manage.saveFilesLabel(unsaved.length,course.name)}</button>;
              })()}{(m.content||(idx===lastQuestion&&retryTarget))&&<div className="flex w-full flex-wrap items-center justify-end gap-0.5">{m.content&&<div className={HOVER_REVEAL}><CopyButton text={m.content}/></div>}
                {/* Tester round 1 (bug 1): only the closed Edit button is hover-only; the open edit box always shows. */}
                {idx===lastQuestion&&retryTarget&&!isImageMessage(messages[messages.length-1])&&<EditQuestion text={m.content} maxChars={ORBIT.messageChars} disabled={busy||loading} revealClass={HOVER_REVEAL} restore={restoredEdit??undefined} onRestoreUsed={()=>setRestoredEdit(null)} onSave={text=>{setRestoredEdit(null);retry(text);}}/>}</div>}</div>
              : isImageMessage(m) ? <article key={m.displayKey??m.id} className="msg-in mb-8 min-w-0">
                <OrbitImageReply m={m} last={idx===messages.length-1} disabled={busy||loading} onRetry={()=>void createImage(m.content,m.id)}/>
              </article>
              : <article key={m.displayKey??m.id} className="msg-in mb-8">
                {m.orbit_details&&<LeadChip decision={m.orbit_details} status={m.status} content={m.content}/>}
                {m.status==="error"&&m.content===STUDY_WIDGET_ERROR_TEXT
                  ? <div className="rounded-xl border border-warning/30 bg-surface-100 p-4 text-sm text-ink" role="alert">{STUDY_WIDGET_ERROR_TEXT} <button type="button" onClick={()=>{setInput("Regenerate the interactive study set.");setSearchOnce(prev=>searchOnceAfterEdit(prev,{text:"Regenerate the interactive study set.",replaced:true}));setPythonOnce(null);}} className="font-semibold text-brand underline underline-offset-4">Prepare retry</button></div>
                  : m.status==="streaming"&&!m.content&&phase.startsWith("tool_")
                  ? <p role="status" aria-live="polite" className="orbit-shimmer py-2 text-[16px] font-medium">{PHASES[phase]??pluginPhaseText(phase)}</p>
                  : m.status==="streaming"&&!m.content
                  ? <OrbitVotePanel phase={phase} decision={decision} message={PHASES[phase]??"Working…"}/>
                  : <>{m.sources&&<WebSourcesRow sources={m.sources} text={m.content}/>}<div className={`text-[16px] leading-7 ${m.status==="streaming"?"md-streaming":""}`}><Markdown text={hideRememberMarkers(m.content)} sources={m.sources??undefined} final={m.status!=="streaming"} interaction={{storageScope:`${userId}:${active??"draft"}:${m.id}`}}/></div></>}
                {/* #146 PR 8a: Python runs and folder actions (the four chats' component), with Apply / Skip and Run again. */}
                {m.activity?.length?<FolderActivity items={m.activity} onDecide={(id,ok,edits)=>{if(edits)draftEdits.current.set(id,edits);approvals.current.get(id)?.(ok);}} onRun={pythonSupported?rerunPython:undefined}/>:null}
                {m.status==="streaming"&&m.content&&(phase==="tool_python"||phase==="tool_folder"||phase==="tool_waiting"||pluginPhaseText(phase))&&<p role="status" aria-live="polite" className="orbit-shimmer py-2 text-[16px] font-medium">{PHASES[phase]??pluginPhaseText(phase)}</p>}
                {m.retryPending&&<p role="status" aria-live="polite" className="orbit-shimmer py-2 text-[16px] font-medium">{RETRY_TEXT.trying}</p>}
                <ReplyEndNote message={m} last={idx===messages.length-1} disabled={busy||loading} onContinue={()=>void send(CONTINUE_TEXT,{continueReply:true})}/>
                {m.status!=="streaming"&&m.sources&&m.sources.length>0&&<SourceList sources={m.sources}/>}
                {m.status!=="streaming"&&(()=>{const lines=[...(m.notices??(m.orbit_details&&isToolDetails(m.orbit_details)?m.orbit_details.notices:[])).map(n=>TOOL_NOTICE_TEXT[n]),SEARCH_STATE_TEXT[m.search??(m.orbit_details&&isToolDetails(m.orbit_details)?m.orbit_details.search??"":"")],...(m.orbit_details&&isToolDetails(m.orbit_details)?m.orbit_details.pagesRead??[]:[]).map(pagesReadText)].filter(Boolean);
                  return lines.length?<ul role="status" className="mt-2 space-y-1 text-sm text-ink-muted">{[...new Set(lines)].map(line=><li key={line}>{line}</li>)}</ul>:null;})()}
                <MemoryUpdated items={m.remembered} onManage={onMemory?()=>onMemory(true):undefined}/>
                {(()=>{const again=Boolean(retryTarget)&&retryOffered({message:m,last:idx===messages.length-1,quiz:quizHere,busy:busy||loading,studyError:m.status==="error"&&m.content===STUDY_WIDGET_ERROR_TEXT});
                  return m.status!=="streaming"&&(m.content.trim()||again)&&<div className="mt-1.5 -ml-1.5 flex items-center gap-0.5">{m.content.trim()&&<><CopyButton text={spokenAnswer(m.content)}/>{showListen(m)&&<SpeakButton compact id={m.id} text={spokenAnswer(m.content)}/>}</>}
                    {again&&<RetryButton status={m.status} disabled={busy||loading} onRetry={()=>retry()}/>}{idx===messages.length-1&&m.model_id&&<span className="ml-1 text-xs text-ink-subtle">{getModel(m.model_id)?.label}</span>}</div>;})()}
                <RelatedQuestions questions={hasWebResults(m)?relatedFor({kind:"text",status:m.status??"",content:m.content}):[]} disabled={busy||loading} onAsk={q=>void send(q)}/>
              </article>)}
            <div ref={bottom}/>
          </div>
        </div>
        <div className="px-4 pb-3 pt-1">{composer}</div>
      </>}
    </main>
    <DocumentPreview fileId={previewFileId} onClose={()=>setPreviewFileId(null)}/>
    {/* #146 PR 8b fix round 1: outside the composer <form>, because the app pickers have their own forms (a nested form
        submitted natively and reloaded the page). */}
    <OrbitPluginChooser open={chooserOpen} options={pluginOptions} chosen={chatPlugins} onChange={setChatPlugins} onOpenPage={()=>openPluginsPage("plugins")} onClose={()=>setChooserOpen(false)}/>
    <OrbitAppsPicker open={appsOpen} onClose={()=>setAppsOpen(false)} onPicked={list=>void attach(list,true)} onError={setError}/>
    {/* #146 PR 9b: the existing voice screen, for Orbit: one AI, named truthfully; refusals are shown on it. */}
    {voiceOpen&&<VoiceMode open onClose={closeVoice} appName="Orbit" modelLabel={voiceAIText(previewAI,answeredAI)} reply={voiceReply(messages)}
      onSend={sendByVoice} onStop={()=>controller.current?.abort()} hint={course?.name} size="large"
      notes={voiceNotes({searchOn,ai:answeredAI??previewAI,courseOnly:courseOnlyOn})}/>}
  </div>;
}
