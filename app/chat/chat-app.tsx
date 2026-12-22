"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FOLDER_ACCESS, IMAGE_MODELS, MENU_MAIN, PROVIDERS, defaultModelFor, getModel, modelsFor, type ProviderId } from "@/config/models";
import { THEMES, type ProviderTheme } from "@/config/themes";
import { CHAT_TITLE_MAX_CHARS } from "@/config/context";
import { missedConcepts, type QuizState } from "@/lib/chat/quiz";
import { historyUnavailableText, lostConnectionText, refusalText, retryPlan, savedQuestionPlan, type RetryPlan } from "@/lib/chat/resend";
import { STUDY_WIDGET_ERROR_TEXT } from "@/lib/courses/quiz-output";
import { claimQuizSubmit, consumeQuizSubmit, quizLaunchBlocksSend } from "@/lib/courses/quiz-launch";
import { answersLeft, answersText, isLow, timesCheaper, typicalAnswerMicros } from "@/lib/billing/estimate";
import { signOut } from "../login/actions";
import { ProviderLogo } from "@/components/provider-logo";
import { OrbitChat } from "@/components/orbit-chat";
import { ORBIT_IMPORTED_EVENT } from "@/components/orbit-manage";
import { ModelMenu } from "@/components/model-menu";
import { UsageShortcut } from "@/components/usage-meter";
import { ChatRowMenu } from "@/components/chat-row-menu";
import { ToolsMenu, type ConnectedApp, type StudyMode } from "@/components/tools-menu";
import { startApp } from "./start-app";
import { olderLayout, patchConvs } from "./single-ai";
import { BACK_TO_ORBIT_TEXT, OLDER_LOAD_FAILED_TEXT, olderChatText, singleAIRefusalText } from "@/lib/chat/single-ai-text";
import { FolderBrowser } from "@/components/folder-browser";
import { ProjectDialog } from "@/components/project-dialog";
import { FileChip } from "@/components/file-chip";
import { DocumentPreview } from "@/components/document-preview";
import { SourceList, type Source } from "@/components/answer-text";
import { WebSourcesRow } from "@/components/web-sources";
import { RelatedQuestions, relatedFor } from "@/components/related-questions";
import { ACCEPT_ATTR, fileNote, uploadFile, type UploadedFile } from "@/lib/files/upload-client";
import { attachLimitMessage, fileSignature, planAttachments } from "@/lib/files/attachments";
import { folderErrorTarget, folderNotice, removeFile } from "@/lib/files/messages";
import { FolderDialog } from "@/components/folder-dialog";
import { ExportMenu, type ExportOption } from "@/components/export-menu";
import { CopyAnswer, Markdown } from "@/components/markdown";
import { SettingsDialog, type SettingsTab } from "@/components/settings-dialog";
import { ImagePending, PendingIndicator } from "@/components/pending-indicator";
import { AppRail, AppSwitcher, RunDot } from "@/components/app-rail";
import { SidebarSection } from "@/components/sidebar-section";
import { CourseChatTree } from "@/components/course-chat-tree";
import { AccountMenu } from "@/components/account-menu";
import { VoiceButton } from "@/components/voice-button";
import { SpeakButton } from "@/components/speak-button";
import { VoiceMode } from "@/components/voice-mode";
import { OneDriveDialog } from "@/components/onedrive-dialog";
import { GitHubDialog } from "@/components/github-dialog";
import { MailDialog, type MailTarget } from "@/components/mail-dialog";
import { ArchivedChats } from "@/components/archived-chats";
import { chatShortcut, SearchChats } from "@/components/search-chats";
import { PluginsPage } from "@/components/plugins-page";
import { isPluginTool, PLUGIN_BY_ID, PLUGINS, type PluginId } from "@/lib/plugins/catalog";
import { pluginConfigured } from "@/lib/plugins/connect";
import { runPluginTool } from "@/lib/plugins/run";
import { runPluginCall } from "@/lib/plugins/step";
import { appSources } from "@/components/app-sources";
import { MentionChips, MentionMenu, mentionAria, mentionAt, mentionKey, mentionOptions, withoutMention } from "@/components/plugin-mentions";
import { activeSkills, SAVE_FAILED, useExtensions } from "@/lib/plugins/state";
import { claimBrowserData } from "@/lib/browser-data";
import { NotionDialog, YouTubeDialog, ZoteroDialog } from "@/components/connector-dialogs";
import { pickFromGoogleDrive } from "@/lib/connectors/google-drive";
import { ConnectorError } from "@/lib/connectors/types";
import { extractCards, toFlashcardText } from "@/lib/export/flashcards";
import { answerMarkdown, chatMarkdown, cleanAnswer, fileSlug, normalizeMath, markdownTables, saveFile, toCsv, toPlainText, type ExportMessage } from "@/lib/export/export";
import { FolderActivity, PluginSources, previewFor, type Activity } from "@/components/folder-activity";
import { loadApprovalMode, loadFolder, permission, runFolderTool, saveApprovalMode, saveFolder, type ApprovalMode, type FolderLink } from "@/lib/folder/browser-fs";
import { describeCall, isFolderTool, isWriteTool } from "@/lib/folder/tools";
import { codeSupported, resultForModel, runPython, type RunFile, type RunResult } from "@/lib/code/runner";
import { DATA_FILE, isCodeTool } from "@/lib/code/tools";
import { INLINE_INDEX_BYTES } from "@/config/files";
import type { Step, StepResult, ToolLogEntry } from "@/lib/folder/run";
import { readTurn, SEARCH_STEP_DETAIL, searchStepResult } from "@/lib/chat/tool-loop";
import type { ToolCall } from "@/lib/providers/types";

// Chats, projects and usage live in Supabase (see app/api/*). Each AI app has its own chats and projects.
type Message = {
  id: string;
  serverReplyId?: string;
  role: "user" | "assistant";
  kind: "text" | "image";
  content: string;
  imageUrl?: string | null;
  modelId?: string;
  finishReason?: string;
  toolContextCompacted?: boolean;
  status: "complete" | "partial" | "streaming" | "error";
  error?: string; // friendly error text for a failed reply
  attachments?: { id: string; name: string; kind: string; status: string; error?: string | null; project_id?: string | null }[];
  sources?: Source[];
  activity?: Activity[]; // file actions in the connected folder
  toolLog?: ToolLogEntry[]; // saved file actions, as loaded from the server
  remembered?: string[]; // memories this answer saved (Settings → Memory)
  retryPlan?: RetryPlan; // a failed reply: what "Try again" does (lib/chat/resend.ts)
  resendMentions?: PluginId[]; // the @-mentioned plugins of a question that may need sending again
  webSkipped?: boolean; // "Always search first" was on but web search isn't set up, so no search ran
};
type Pending = { key: string; file?: UploadedFile; name: string; sig?: string; uploading: boolean; progress?: number; error?: string };
type ChatSettings = { mode: StudyMode; courseOnly: boolean; web?: boolean; summarized?: boolean; summaryIncomplete?: boolean; quiz?: QuizState | null };
type ConvSummary = { id: string; title: string; modelId: string; projectId: string | null; sectionFolderId?: string | null; updatedAt: string };
type Project = { id: string; name: string; instructions: string; parent_course_id?: string | null };
type Usage = import("@/components/usage-meter").UsageData & { live: boolean; liveProviders?: ProviderId[]; allowance: number; spent: number; reserved: number; typical?: Record<string, number>; allowanceCad?: number | null; usdCadRate?: number | null; expiresAt?: string | null };

const APP_KEY = "polar.app.v1";
const NEW_FOLDER = "new"; // folder id used for the create dialog's errors
const SIDEBAR_KEY = "orbit.sidebar.collapsed";
const DRAFT = "draft"; // messages key for a chat that hasn't been saved yet
const tmpId = () => `tmp-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
// #146 PR 10: with the four separate chats switched off, an old chat opens read-only in Orbit's neutral tokens (no
// data-theme), with plain layout classes. Its own AI is still named in the read-only line and on each model label.
const OLDER_CHAT_THEME: ProviderTheme = { ...THEMES.openai, appName: "Orbit", disclaimer: "" };
const perProvider = <T,>(v: () => T) => Object.fromEntries(PROVIDERS.map((p) => [p, v()])) as Record<ProviderId, T>;

function errorText(code: string, label: string, appName: string): string {
  switch (code) {
    case "budget": return `You don't have enough budget left for a ${label} answer, so this reply was paused. Your chat is saved.`;
    case "paused": return "Orbit AI is paused by the team right now. Your chat is saved — try again later.";
    case "rate_limited": return "That's a lot of messages in a minute. Wait a moment, then try again.";
    case "not_configured": return `${label} isn't set up yet (missing API key or price).`;
    case "trial_expired": return "Your free trial has ended. Contact the Orbit team for next steps.";
    case "fx_not_configured": return "Usage billing is not configured yet. Contact the Orbit team.";
    case "incomplete_stream": return "The connection ended before the model finished. Your partial reply is saved.";
    case "timeout": return `${label} took too long to respond. Your chat is saved; try again shortly.`;
    case "unavailable": return `${appName} is temporarily unavailable. Your chat is saved; try again shortly.`;
    case "unknown": return `${appName} returned an unexpected error. Your chat is saved; try again shortly.`;
    case "video_too_large": return "This video is too large for the chat input limit. Use a shorter video or paste the relevant transcript excerpt.";
    case "video_check_failed": return "Couldn’t check this video’s input size, so no video answer was started. Try again or paste a transcript excerpt.";
    case "context_too_large": return "This request is too large for the chat context limit. Try fewer files or split the question into smaller parts.";
    case "provider_disabled": return `${appName} is turned off by the team right now. Try another app on the left.`;
    case "no_image_model": return `${appName} can't make images.`;
    case "message_too_long": return "That message is too long. Try splitting it up.";
    case "section_unavailable": return "This section was removed. You can read the saved chat, then start a new chat in a current section.";
    case "model_unavailable": return `${label} isn't available on this API key. Pick another model in the menu.`;
    case "auth": return `${appName} rejected the API key. It may have expired or been revoked.`;
    case "rate_limit": return `${appName} is rate-limiting us or the API account is out of credit. Try again shortly.`;
    case "search_in_progress": return "A search for this question is already running or was already attempted. Wait for it to finish; if the reply cannot continue, send a new message.";
    case "history_unavailable": return historyUnavailableText(false); // a refusal picks its text by round (lib/chat/resend.ts refusalText)
    case "search_save_failed": return "The search finished, but its results could not be saved. Send a new message to try again.";
    case "reserve_failed": return "Couldn't check your budget. Make sure the database migrations have been run.";
    case "db_setup": return "The database isn't fully set up yet. Run every file in supabase/migrations in order in the Supabase SQL Editor.";
    case "bad_request": return `${label} couldn't handle that request.`;
    case "not_found": return "That chat or folder isn't available anymore. Start a new chat and try again.";
    case "offline_image": return "Couldn't reach Orbit, so the image may not have been made. Check your connection and try again.";
    case "single_ai_chats_off": return singleAIRefusalText(code)!; // #146 PR 10: never a resend to Orbit
    default: return `${label} didn't respond. Your chat is saved.`;
  }
}

// Starter suggestions under the empty-chat composer (like the apps' prompt chips), tuned for studying.
const STARTERS: { label: string; icon: string; text: string; mode?: StudyMode; upload?: boolean }[] = [
  { label: "Explain a concept", icon: "💡", text: "", mode: "explain" },
  { label: "Quiz me", icon: "🎯", text: "", mode: "quiz" },
  { label: "Summarize notes", icon: "📄", text: "Summarize these notes into the key points I need to know: ", upload: true },
  { label: "Make flashcards", icon: "🗂️", text: "Make flashcards on " },
  { label: "Plan my week", icon: "🗓️", text: "Help me plan my study week. My deadlines and exams are: " },
];

/**
 * singleAI (#146 PR 10, decided on the server by app/page.tsx): whether the four separate chats are on. Off: Orbit is the
 * only chat. This screen then only shows an old chat, opened from Orbit, read-only: no app rail or switcher, no chat list,
 * no composer and no control that sends. Defaults to on (everything as before).
 */
export function ChatApp({ email, userId, isAdmin = false, onCourses, courseLaunch, singleAI = true }: { email: string; isAdmin?: boolean; userId: string; onCourses?: () => void; courseLaunch?: (import("@/lib/courses/types").CourseLaunch & {key:number}) | null; singleAI?: boolean }) {
  const router = useRouter();
  const [provider, setProvider] = useState<ProviderId>("openai");
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [orbitMode, setOrbitMode] = useState(false);
  const [convs, setConvs] = useState<Record<ProviderId, ConvSummary[] | null>>(() => perProvider<ConvSummary[] | null>(() => null));
  const [projects, setProjects] = useState<Record<ProviderId, Project[]>>(() => perProvider<Project[]>(() => []));
  const [courseProjects, setCourseProjects] = useState<Project[]>([]);
  // Archived courses are hidden from the course tree; their chats stay in the plain chat list.
  const [archivedCourseIds, setArchivedCourseIds] = useState<Set<string>>(new Set());
  const [quizReadyIds, setQuizReadyIds] = useState<Set<string>>(() => new Set());
  const launchOwner = useRef({});
  const launchView = useRef(0);
  const courseInventory = useRef(0);
  const [quizLaunch, setQuizLaunch] = useState<typeof courseLaunch>(null);
  const appliedLaunch = useRef<typeof courseLaunch>(null);
  const cancelLaunch = () => { launchView.current++; consumeQuizSubmit(courseLaunch?.submitQuiz); consumeQuizSubmit(quizLaunch?.submitQuiz); };
  const [activeIds, setActiveIds] = useState<Record<ProviderId, string | null>>(() => perProvider<string | null>(() => null));
  const [projectFilter, setProjectFilter] = useState<Record<ProviderId, string | null>>(() => perProvider<string | null>(() => null));
  const [draftModels, setDraftModels] = useState<Record<ProviderId, string>>(() =>
    Object.fromEntries(PROVIDERS.map((p) => [p, defaultModelFor(p)])) as Record<ProviderId, string>,
  );
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [dropped, setDropped] = useState<Record<string, boolean>>({});
  const [input, setInput] = useState("");
  const [imageMode, setImageMode] = useState(false);
  const [archivesOpen, setArchivesOpen] = useState(false);
  const [archiveStatus, setArchiveStatus] = useState("");
  const [archiving, setArchiving] = useState<string | null>(null);
  const archiveRef = useRef<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false); // phone: slide-in menu
  const [collapsed, setCollapsed] = useState(false); // computer: chats sidebar hidden (remembered)
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "1");
    } catch {}
  }, []);
  function toggleSidebar(next: boolean) {
    setCollapsed(next);
    try {
      localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
    } catch {}
  }
  // One answer runs at a time, but the student can move around the app while it does. run = the chat it belongs to.
  const [run, setRun] = useState<{ key: string; provider: ProviderId } | null>(null);
  const runRef = useRef<{ key: string; provider: ProviderId } | null>(null);
  const [finished, setFinished] = useState<Record<string, ProviderId>>({}); // answered while the student was elsewhere
  const [orbitDot, setOrbitDot] = useState<"running" | "done" | null>(null);
  const [orbitLoaded, setOrbitLoaded] = useState(false); // Orbit mounts on first visit, then stays mounted
  const viewKeyRef = useRef("");
  const [usage, setUsage] = useState<Usage | null>(null);
  const [ready, setReady] = useState(false); // saved app choice restored
  const [projectDialog, setProjectDialog] = useState<null | { editing?: Project }>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending[]>([]); // files attached to the next message
  const pendingRef = useRef<Pending[]>([]); // read by attachFiles, so two quick picks can't pass the limit
  useEffect(() => { pendingRef.current = pending; }, [pending]);
  // A folder's error, shown only inside that folder's dialog (above its backdrop). NEW_FOLDER = the create dialog.
  const [folderError, setFolderError] = useState<{ folderId: string; text: string } | null>(null);
  const openFolderRef = useRef<string | null>(null); // the folder whose dialog is open now, read when a slow action ends
  useEffect(() => { openFolderRef.current = projectDialog ? projectDialog.editing?.id ?? NEW_FOLDER : null; }, [projectDialog]);
  const [settings, setSettings] = useState<Record<string, ChatSettings>>({});
  const [courseFiles, setCourseFiles] = useState<Record<string, UploadedFile[]>>({});
  const [courseUploading, setCourseUploading] = useState<{ folderId: string; name: string }[]>([]);
  const [folder, setFolder] = useState<FolderLink | null>(null); // folder the student connected (browser folder access)
  const [folderOnline, setFolderOnline] = useState(false); // false = the browser wants permission again
  const [folderDialog, setFolderDialog] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState<SettingsTab | null>(null);
  const [firstName, setFirstName] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [page, setPage] = useState<"chat" | "plugins">("chat");
  const [pluginsTab, setPluginsTab] = useState<"plugins" | "skills">("plugins");
  const openPlugins = (tab: "plugins" | "skills" = "plugins") => { cancelLaunch(); setPluginsTab(tab); setPage("plugins"); setSidebarOpen(false); };
  const extensions = useExtensions(userId);
  // @-mentions: "@GitHub" in the message box makes the AI use that plugin for this message (like the apps).
  const [mentions, setMentions] = useState<PluginId[]>([]);
  const [orbitPlugins, setOrbitPlugins] = useState<{ tab: "plugins" | "skills"; n: number } | null>(null); // #146 PR 8b
  // #146 PR 10: a request to Orbit (a new chat with focus in its message box, or Search chats), from an old chat.
  // Fix round 1: "show" only shows Orbit as it was (Back to Orbit); "new" and "search" are the two shortcuts.
  const [orbitRequest, setOrbitRequest] = useState<{ kind: "new" | "search" | "show"; n: number } | null>(null);
  const readOnly = !singleAI;
  // Fix round 1: an old chat whose messages could not be read (a lasting line with Try again), and moving focus to
  // its title heading when one opens.
  const [olderLoadFailed, setOlderLoadFailed] = useState<string | null>(null);
  const [olderRetry, setOlderRetry] = useState(0);
  const [titleFocus, setTitleFocus] = useState(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const olderProjects = useRef(new Set<ProviderId>()); // fix round 3: apps whose folders an old chat has read
  useEffect(() => { if (titleFocus) requestAnimationFrame(() => titleRef.current?.focus()); }, [titleFocus]);
  const [mention, setMention] = useState<{ query: string; at: number; index: number } | null>(null);
  const [isMac, setIsMac] = useState(false);
  // Shortcuts the apps share: ⌘/Ctrl+K search chats, ⌘/Ctrl+Shift+O new chat.
  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform)); // eslint-disable-line react-hooks/set-state-in-effect
    const onKey = (e: KeyboardEvent) => {
      // #146 PR 8d: nothing while Orbit is shown; Orbit handles both shortcuts itself (its own search, a new Orbit chat).
      const action = chatShortcut(e, !orbitModeRef.current);
      // #146 PR 10: from an old (read-only) chat both shortcuts go to Orbit: its Search chats, or a new Orbit chat.
      // Fix round 2: Search opens over the old chat (as the sidebar's Search does); only a new chat switches to Orbit.
      if (action && !singleAI) { e.preventDefault(); if (action === "new") setOrbitMode(true); setOrbitRequest((r) => ({ kind: action, n: (r?.n ?? 0) + 1 })); return; }
      if (action === "search") { e.preventDefault(); setSearchOpen((o) => !o); }
      if (action === "new") { e.preventDefault(); newChatRef.current(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [singleAI]);
  const newChatRef = useRef<() => void>(() => {});
  const orbitModeRef = useRef(orbitMode);
  useEffect(() => { orbitModeRef.current = orbitMode; }, [orbitMode]);
  const [voiceOpen, setVoiceOpen] = useState(false); // voice conversation screen
  const voiceButtonRef = useRef<HTMLButtonElement>(null);
  // Closing the voice screen puts focus back on its button, or on the message box if that button is disabled.
  const closeVoice = useCallback(() => {
    setVoiceOpen(false);
    requestAnimationFrame(() => {
      const button = voiceButtonRef.current;
      (button && !button.disabled ? button : document.querySelector<HTMLTextAreaElement>("textarea[data-composer]"))?.focus();
    });
  }, []);
  // #146 PR 9b fix round 2: opening Orbit (this screen stays mounted, hidden) ends a voice conversation here.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (orbitMode) setVoiceOpen(false); }, [orbitMode]);
  const [oneDriveOpen, setOneDriveOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const [mailTarget, setMailTarget] = useState<MailTarget>(null);
  const [appOpen, setAppOpen] = useState<"notion" | "zotero" | "youtube" | null>(null);
  const [memoryVersion, setMemoryVersion] = useState(0);
  const [codeOk, setCodeOk] = useState(false); // this browser can run Python (known only after mount)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCodeOk(codeSupported());
  }, []);
  const [approvalMode, setApprovalMode] = useState<ApprovalMode>("ask"); // read from storage after mount
  const approvals = useRef(new Map<string, (approve: boolean) => void>()); // file changes waiting for Apply / Skip
  const draftEdits = useRef(new Map<string, Record<string, string>>()); // the student's edits to a draft (e.g. an email) before confirming
  const fileInput = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const theme = singleAI ? THEMES[provider] : OLDER_CHAT_THEME;
  const appConvs = convs[provider];
  const filter = projectFilter[provider];
  const groupProjectId = (id: string | null) => projects[provider].find(p => p.id === id)?.parent_course_id ?? id;
  const courseIds = new Set(courseProjects.map(c => c.id));
  const folderFilter = projects[provider].find(p => p.id === filter);
  const courseFilter = Boolean(filter && (courseIds.has(filter) || folderFilter?.parent_course_id));
  const visibleConvs = (appConvs ?? []).filter(c => !courseIds.has(c.projectId ?? '') && (!filter || courseFilter || c.projectId === filter));
  const activeId = activeIds[provider];
  const active = appConvs?.find((c) => c.id === activeId) ?? null;
  const openedChatRef = useRef<string | null>(null);
  useEffect(() => { openedChatRef.current = active?.id ?? null; }, [active?.id]);
  const msgKey = active ? active.id : `${DRAFT}:${provider}`;
  const busy = run !== null && run.key === msgKey; // this chat's answer is still running
  const otherRunning = run !== null && !busy;      // an answer is running in another chat
  const thread = messages[msgKey] ?? [];
  // Each app uses only its own models; a chat saved with another AI's model (before Oct 19 2026) continues on this app's choice.
  const savedModel = getModel(active?.modelId);
  const modelId = savedModel?.enabled && savedModel.provider === provider ? savedModel.id : draftModels[provider];
  const generationProvider = getModel(modelId)?.provider ?? provider;
  const currentModel = getModel(modelId);
  const empty = thread.length === 0;

  // ---------------------------------------------------------------- downloads (Markdown, text, CSV)
  const forExport = (m: Message): ExportMessage => ({
    role: m.role, content: m.content, sources: m.sources, author: getModel(m.modelId)?.label,
    attachments: m.attachments?.map((a) => a.name),
    runs: m.activity?.filter((a) => a.name === "run_python").map((a) => ({ code: a.code, stdout: a.stdout, files: a.outputs?.map((f) => f.name) })),
  });
  function office(kind: "docx" | "xlsx" | "pptx", base: string, title: string, md: string) {
    const nice = title.charAt(0).toUpperCase() + title.slice(1);
    import("@/lib/export/office").then((o) => o.downloadOffice(kind, base, nice, md)).catch(() => alertLine("Couldn't make that file. Try again."));
  }
  function answerOptions(m: Message, index: number): ExportOption[] {
    const question = [...thread.slice(0, index)].reverse().find((x) => x.role === "user")?.content ?? "";
    const base = fileSlug(question || active?.title || "");
    const md = answerMarkdown(forExport(m));
    const tables = markdownTables(cleanAnswer(m.content, m.sources));
    const cards = extractCards(cleanAnswer(m.content, m.sources).replace(/\s?\[[SW]\d+\]/g, ""));
    return [
      { label: "Markdown (.md)", hint: "Keeps headings, equations and sources", run: () => saveFile(`${base}.md`, md, "text/markdown") },
      { label: "Plain text (.txt)", run: () => saveFile(`${base}.txt`, toPlainText(md), "text/plain") },
      { label: "Word (.docx)", hint: "Formatted document", run: () => office("docx", base, question.slice(0, 80) || "Orbit answer", md) },
      { label: "PowerPoint (.pptx)", hint: "Slides from the headings and points", run: () => office("pptx", base, question.slice(0, 80) || "Orbit answer", md) },
      ...(tables.length ? [{ label: "Excel (.xlsx)", hint: `${tables.length} table${tables.length === 1 ? "" : "s"}, one sheet each`, run: () => office("xlsx", base, "", md) }] : []),
      ...tables.map((t, i) => ({
        label: tables.length === 1 ? "Table as CSV (.csv)" : `Table ${i + 1} as CSV (.csv)`,
        hint: `${t[0].slice(0, 3).join(", ")}${t[0].length > 3 ? "…" : ""} · ${t.length - 1} rows`,
        run: () => saveFile(`${base}${tables.length > 1 ? `-table-${i + 1}` : ""}.csv`, toCsv(t), "text/csv"),
      })),
      ...(cards.length >= 2 ? [{
        label: "Flashcards for Anki / Quizlet (.txt)",
        hint: `${cards.length} cards · import as tab-separated text`,
        run: () => saveFile(`${base}-flashcards.txt`, toFlashcardText(cards), "text/plain"),
      }] : []),
    ];
  }
  const exportable = thread.filter((m) => m.kind === "text" && m.status !== "error" && (m.content.trim() || m.activity?.length));
  const canExport = exportable.some((m) => m.role === "assistant");
  function chatOptions(): ExportOption[] {
    const title = active?.title || "Chat";
    const md = () => chatMarkdown(title, exportable.map(forExport));
    return [
      { label: "Whole chat as Markdown", hint: "Questions, answers, equations and sources", run: () => saveFile(`${fileSlug(title, "orbit-chat")}.md`, md(), "text/markdown") },
      { label: "Whole chat as text", run: () => saveFile(`${fileSlug(title, "orbit-chat")}.txt`, toPlainText(md()), "text/plain") },
      { label: "Whole chat as Word (.docx)", run: () => office("docx", fileSlug(title, "orbit-chat"), title, md()) },
    ];
  }
  const chatSettings: ChatSettings = settings[msgKey] ?? { mode: "chat", courseOnly: false };
  const setChatSettings = (patch: Partial<ChatSettings>) => setSettings((prev) => ({ ...prev, [msgKey]: { ...chatSettings, ...patch } }));
  const currentProjectId = active?.projectId ?? filter;
  const activeProject = projects[provider].find(p => p.id === currentProjectId) ?? courseProjects.find(p => p.id === currentProjectId) ?? null;
  const activeProjectIsFolder = projects[provider].some(p => p.id === activeProject?.id);
  const imageModel = IMAGE_MODELS[provider];

  // ---------------------------------------------------------------- loading
  const handleAuth = useCallback((res: Response) => {
    if (res.status === 401 || res.status === 403 || res.redirected) {
      router.replace("/");
      router.refresh();
      return true;
    }
    return false;
  }, [router]);

  // The student's first name (Settings → Profile) for the apps' personal greetings; refreshed when Settings closes.
  useEffect(() => {
    if (settingsOpen) return;
    fetch("/api/profile").then((r) => (r.ok ? r.json() : null)).then((j: { profile?: { display_name?: string } } | null) => {
      if (j) setFirstName((j.profile?.display_name ?? "").trim().split(/\s+/)[0] ?? "");
    }).catch(() => {});
  }, [settingsOpen]);

  const loadUsage = useCallback(async () => {
    const res = await fetch("/api/usage").catch(() => null);
    if (res?.ok) setUsage(await res.json());
  }, []);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(APP_KEY);
    } catch {}
    // Orbit always opens first; a saved separate AI stays one tap away (#146 PR 3).
    const start = startApp(saved);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProvider(start.provider);
    setOrbitMode(start.orbit);
    setReady(true);
    loadUsage();
    // Folder data saved for another student (or before it was tagged) is dropped first (lib/browser-data.ts).
    const claimed = claimBrowserData(userId);
    setApprovalMode(loadApprovalMode());
    // The connected folder is remembered; the browser may want the student to allow it again (asked on next send).
    claimed.then(loadFolder).then(async (link) => {
      if (!link) return;
      setFolder(link);
      setFolderOnline((await permission(link.handle, false)) === "granted");
    });
  }, [loadUsage, userId]);

  useEffect(() => {
    // Wait until the saved choice is restored, or we'd overwrite it (React runs effects twice in dev).
    if (!ready) return;
    try {
      localStorage.setItem(APP_KEY, orbitMode ? "orbit" : provider);
    } catch {}
    if (convs[provider] !== null) return;
    const token=courseInventory.current;
    (async () => {
      const [c, p] = await Promise.all([
        fetch(`/api/conversations?provider=${provider}`).catch(() => null),
        fetch(`/api/projects?provider=${provider}`).catch(() => null),
      ]);
      if (c && handleAuth(c)) return;
      const list: ConvSummary[] = c?.ok ? (await c.json()).conversations : [];
      const projs: Project[] = p?.ok ? (await p.json()).projects : [];
      if(token!==courseInventory.current)return;
      for (const r of [c, p]) {
        if (r && !r.ok) {
          const e = (await r.clone().json().catch(() => ({}))) as { message?: string };
          alertLine(e.message ?? "Couldn't load your chats and folders. Refresh to try again.");
          break;
        }
      }
      setConvs((prev) => ({ ...prev, [provider]: list }));
      setProjects((prev) => ({ ...prev, [provider]: projs }));
      setActiveIds((prev) => (prev[provider] ? prev : { ...prev, [provider]: list[0]?.id ?? null }));
    })();
  }, [ready, provider, orbitMode, convs, handleAuth]);

  useEffect(() => {
    if (!courseLaunch || !ready) return;
    if (appliedLaunch.current?.key === courseLaunch.key && appliedLaunch.current.submitQuiz === courseLaunch.submitQuiz) return;
    let cancelled=false;
    const token=++launchView.current;
    setSidebarOpen(false); // A course launch shows the chat, not the phone menu (#145 COURSE-9).
    if (courseLaunch.provider === "orbit") {
      setOrbitMode(true); // eslint-disable-line react-hooks/set-state-in-effect
      return;
    }
    const p=courseLaunch.provider as ProviderId;
    if (!PROVIDERS.includes(p)) return;
    const auto=claimQuizSubmit(courseLaunch.submitQuiz,launchOwner.current);
    if(runRef.current||archiveRef.current)consumeQuizSubmit(courseLaunch.submitQuiz);
    Promise.all([`/api/conversations?provider=${p}`,`/api/projects?provider=${p}`].map(async path=>{
      const response=await fetch(path); if(handleAuth(response)||!response.ok)throw new Error(); return response.json();
    })).then(([c,projects])=>{
      if(cancelled||token!==launchView.current)return;
      if(courseLaunch.conversationId&&!c.conversations?.some((chat:ConvSummary)=>chat.id===courseLaunch.conversationId))throw new Error();
      courseInventory.current++;
      appliedLaunch.current=courseLaunch;
      setConvs(prev=>({...prev,[p]:c.conversations??[]}));setProjects(prev=>({...prev,[p]:projects.projects??[]}));
      setProvider(p);setOrbitMode(false);setPage("chat");setImageMode(false);setPending([]);
      setProjectFilter(prev=>({...prev,[p]:(courseLaunch.folder?.id ?? courseLaunch.course.id)}));setActiveIds(prev=>({...prev,[p]:courseLaunch.conversationId??null}));
      if (courseLaunch.conversationId) setQuizReadyIds(previous => { const next = new Set(previous); if (courseLaunch.startQuiz) next.add(courseLaunch.conversationId!); else next.delete(courseLaunch.conversationId!); return next; });
      setInput(courseLaunch.prompt+(courseLaunch.startQuiz?"":courseLaunch.item?`\n\nAssignment: ${courseLaunch.item.title}\nDue: ${courseLaunch.item.due??"unconfirmed"}\n${courseLaunch.item.details}`:""));
      setQuizLaunch(auto?courseLaunch:null);
    }).catch(()=>{if(!cancelled&&token===launchView.current){consumeQuizSubmit(courseLaunch.submitQuiz);alertLine("Could not open the course chat. Please try again.");}});
    return()=>{cancelled=true;};
  },[courseLaunch,ready,handleAuth]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void fetch('/api/courses').then(async response => {
      if (response.ok && !cancelled) { const data = await response.json(); if (!cancelled) { setCourseProjects(data.courses); setArchivedCourseIds(new Set((data.archived ?? []).map((c: Project) => c.id))); } }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [ready, courseLaunch]);

  useEffect(() => {
    const refresh = (event: Event) => {
      const detail = (event as CustomEvent<{ deletedId?: string; filesFor?: string; coursesChanged?: boolean }>).detail;
      if (detail?.coursesChanged) {
        void fetch('/api/courses').then(async response => {
          if (response.ok) { const data = await response.json(); setCourseProjects(data.courses); setArchivedCourseIds(new Set((data.archived ?? []).map((c: Project) => c.id))); }
        }).catch(() => {});
      }
      if (detail?.deletedId) {
        const id = detail.deletedId;
        setCourseProjects(prev => prev.filter(c => c.id !== id));
        setProjectFilter(prev => Object.fromEntries(PROVIDERS.map(p => [p, prev[p] === id ? null : prev[p]])) as Record<ProviderId, string | null>);
        setConvs(prev => Object.fromEntries(PROVIDERS.map(p => [p, prev[p]?.map(c => c.projectId === id ? { ...c, projectId: null } : c) ?? null])) as Record<ProviderId, ConvSummary[] | null>);
      }
      if (detail?.filesFor) {
        const id = detail.filesFor;
        void fetch(`/api/files?projectId=${id}`).then(async response => {
          if (response.ok) { const data = await response.json(); setCourseFiles(prev => ({ ...prev, [id]: data.files })); }
        }).catch(() => {});
      }
      void fetch('/api/projects').then(async response => {
      if (!response.ok) return;
      const data = await response.json();
      setProjects(perProvider<Project[]>(() => data.projects));
    }).catch(() => {}); };
    window.addEventListener('orbit:folders-changed', refresh);
    return () => window.removeEventListener('orbit:folders-changed', refresh);
  }, []);

  // Load an opened chat's messages once.
  useEffect(() => {
    if (!active || messages[active.id]) return;
    const id = active.id;
    (async () => {
      const res = await fetch(`/api/conversations/${id}`).catch(() => null);
      if (!res || handleAuth(res) || !res.ok) { consumeQuizSubmit(quizLaunch?.conversationId===id?quizLaunch.submitQuiz:undefined); if (readOnly) setOlderLoadFailed(id); else alertLine("Could not open this chat. Reopen it to try again."); return; }
      const out = (await res.json()) as { messages: Message[]; mode?: StudyMode; courseOnly?: boolean; summarized?: boolean; summaryIncomplete?: boolean; quiz?: QuizState | null; quizStartReady?: boolean };
      setQuizReadyIds(previous => { const next = new Set(previous); if (out.quizStartReady) next.add(id); else next.delete(id); return next; });
      if (out.quizStartReady && quizLaunch?.conversationId !== id) {
        if (active.projectId) void fetch(`/api/courses/${active.projectId}/quiz?conversationId=${id}`)
          .then(r => r.ok ? r.json() : null).then(data => { if (data?.prompt && openedChatRef.current === id) setInput(current => current || data.prompt); }).catch(() => {});
      }
      const withActivity = out.messages.map((m) =>
        m.toolLog?.length ? { ...m, toolContextCompacted: m.toolLog.some(t => t.contextLimited), activity: m.toolLog.map((t, i) => ({ id: `${m.id}-${i}`, name: t.name, label: t.label, status: t.status, code: t.code, stdout: t.output, links: t.links })) } : m,
      );
      setOlderLoadFailed((failed) => (failed === id ? null : failed));
      setMessages((prev) => (prev[id] ? prev : { ...prev, [id]: withActivity }));
      setSettings((prev) => (prev[id] ? prev : { ...prev, [id]: { mode: out.mode ?? "chat", courseOnly: Boolean(out.courseOnly), summarized: out.summarized, summaryIncomplete:out.summaryIncomplete, quiz: out.quiz } }));
    })().catch(()=>{consumeQuizSubmit(quizLaunch?.conversationId===id?quizLaunch.submitQuiz:undefined);if (readOnly) setOlderLoadFailed(id); else alertLine("Could not open this chat. Reopen it to try again.");});
  }, [active, messages, handleAuth, quizLaunch, readOnly, olderRetry]);

  // Follow the reply while the student is at the bottom; if they scroll up to read, stay put and show a ↓ button.
  const scrollRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const onThreadScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const away = el.scrollHeight - el.scrollTop - el.clientHeight > 120;
    stick.current = !away;
    setAwayFromBottom(away);
  };
  const toBottom = (smooth = true) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  };
  useEffect(() => {
    stick.current = true;
    requestAnimationFrame(() => toBottom(false));
  }, [msgKey]);
  useEffect(() => {
    if (stick.current) toBottom(false);
  }, [messages]);

  // ---------------------------------------------------------------- helpers
  const patchMessages = (key: string, fn: (m: Message[]) => Message[]) =>
    setMessages((prev) => ({ ...prev, [key]: fn(prev[key] ?? []) }));

  const setActive = (id: string | null) => { cancelLaunch(); setActiveIds((prev) => ({ ...prev, [provider]: id })); };

  // Which chat the student is looking at, for the running (orange) / finished-unseen (blue) dots.
  useEffect(() => { if (orbitMode) setOrbitLoaded(true); }, [orbitMode]); // eslint-disable-line react-hooks/set-state-in-effect
  useEffect(() => {
    viewKeyRef.current = orbitMode ? "" : msgKey;
    if (!orbitMode) setFinished((f) => { if (!(msgKey in f)) return f; const next = { ...f }; delete next[msgKey]; return next; }); // eslint-disable-line react-hooks/set-state-in-effect
  }, [msgKey, orbitMode]);
  function startRun(key: string) { runRef.current = { key, provider }; setRun(runRef.current); }
  function moveRun(from: string, to: string) { if (runRef.current?.key === from) { runRef.current = { ...runRef.current, key: to }; setRun(runRef.current); } }
  function endRun() {
    const r = runRef.current;
    runRef.current = null;
    setRun(null);
    if (r && viewKeyRef.current !== r.key) setFinished((f) => ({ ...f, [r.key]: r.provider }));
  }

  function adoptConversation(newId: string, title: string, fromKey: string) {
    setMessages((prev) => {
      const next = { ...prev, [newId]: prev[fromKey] ?? [] };
      if (fromKey !== newId) delete next[fromKey];
      return next;
    });
    setSettings((prev) => ({ ...prev, [newId]: prev[fromKey] ?? prev[newId] ?? { mode: "chat", courseOnly: false } }));
    setConvs((prev) => {
      const list = prev[provider] ?? [];
      const existing = list.find((c) => c.id === newId);
      const summary: ConvSummary = existing
        ? { ...existing, modelId, updatedAt: new Date().toISOString() }
        : { id: newId, title, modelId, projectId: groupProjectId(filter), sectionFolderId: folderFilter?.parent_course_id ? folderFilter.id : null, updatedAt: new Date().toISOString() };
      return { ...prev, [provider]: [summary, ...list.filter((c) => c.id !== newId)] };
    });
    moveRun(fromKey, newId);
    // Follow the new chat only if the student is still looking at it (they may have moved on while it answers).
    if (viewKeyRef.current === fromKey) setActive(newId);
  }

  // CHAT-8: while a chat's model change is saving, sending (and another change) waits, so a message never goes to the
  // old model while the picker already shows the new one.
  const savingModelRef = useRef(false);
  const [savingModel, setSavingModel] = useState(false);
  async function setModel(id: string) {
    if (readOnly) return; // #146 PR 10: no model change in an old chat (the server refuses it too)
    cancelLaunch();
    if (!getModel(id)?.enabled || savingModelRef.current) return;
    if (active) {
      savingModelRef.current = true;
      setSavingModel(true);
      try {
        const res=await fetch(`/api/conversations/${active.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modelId: id }) }).catch(()=>null);
        if (res && handleAuth(res)) return;
        if(!res?.ok) {alertLine("Couldn't save the model change. Try again."); return;}
        setConvs((prev) => ({ ...prev, [provider]: (prev[provider] ?? []).map((c) => (c.id === active.id ? { ...c, modelId: id } : c)) }));
      } finally {
        savingModelRef.current = false;
        setSavingModel(false);
      }
    } else setDraftModels((prev) => ({ ...prev, [provider]: id }));
  }

  function pickProvider(p: ProviderId) {
    cancelLaunch();
    setProvider(p);
    setInput("");
    setImageMode(false);
    setPending([]);
    setSidebarOpen(false);
  }

  /**
   * #146 PR 10 fix round 1: Back to Orbit from an old chat only shows Orbit again, exactly as it was (its open chat,
   * draft and pending files), with focus in its message box. It never starts a new chat; Orbit's sidebar has New chat.
   */
  function backToOrbit() {
    cancelLaunch();
    setOrbitMode(true);
    setOrbitRequest((r) => ({ kind: "show", n: (r?.n ?? 0) + 1 }));
  }
  /** #146 PR 10: an old chat picked in Orbit's Older chats, Search chats or a course: shown here read-only. */
  function openOlder(c: { id: string; app: string; title: string; modelId: string; projectId: string | null; sectionFolderId?: string | null; updatedAt: string }) {
    if (!PROVIDERS.includes(c.app as ProviderId)) return;
    const p = c.app as ProviderId;
    cancelLaunch();
    const summary: ConvSummary = { id: c.id, title: c.title, modelId: c.modelId, projectId: c.projectId, sectionFolderId: c.sectionFolderId ?? null, updatedAt: c.updatedAt };
    setConvs((prev) => ({ ...prev, [p]: [summary, ...(prev[p] ?? []).filter((x) => x.id !== c.id)] }));
    setProjectFilter((prev) => ({ ...prev, [p]: null }));
    setActiveIds((prev) => ({ ...prev, [p]: c.id }));
    setProvider(p); setPage("chat"); setInput(""); setImageMode(false); setPending([]); setEditing(null); setSidebarOpen(false);
    setOlderLoadFailed(null);
    setOrbitMode(false);
    setTitleFocus((n) => n + 1); // fix round 1: focus moves to the chat's title heading
    // Fix round 3: the chat's folder chip needs this app's folders. The list loader never runs for an app whose chats
    // came from Orbit, so read them once here (owner-filtered, no model call). A failed read leaves no chip, no retry.
    if (convs[p] === null && !olderProjects.current.has(p)) {
      olderProjects.current.add(p);
      void fetch(`/api/projects?provider=${p}`).then(async (r) => {
        if (!r.ok) return;
        const data = await r.json();
        setProjects((prev) => ({ ...prev, [p]: data.projects ?? [] }));
      }).catch(() => {});
    }
  }
  newChatRef.current = () => newChat();
  function newChat() {
    cancelLaunch();
    setPage("chat");
    setActive(null);
    setMessages((prev) => ({ ...prev, [`${DRAFT}:${provider}`]: [] }));
    setSettings((prev) => ({ ...prev, [`${DRAFT}:${provider}`]: { mode: "chat", courseOnly: false } }));
    setPending([]);
    setSidebarOpen(false);
  }

  async function archiveChat(id: string) {
    if (runRef.current || archiveRef.current) return;
    archiveRef.current = id;
    setArchiveStatus("Archiving chat…");
    const target = provider;
    setArchiving(id);
    const res = await fetch(`/api/conversations/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archived: true }) }).catch(() => null);
    archiveRef.current = null;
    setArchiving(null);
    if (!res?.ok) { setArchiveStatus("Could not archive this chat. Try again."); return; }
    setConvs(prev => ({ ...prev, [target]: (prev[target] ?? []).filter(c => c.id !== id) }));
    setActiveIds(prev => prev[target] === id ? { ...prev, [target]: null } : prev);
    setArchiveStatus("Chat archived. You can restore it anytime from Archived chats.");
  }

  async function deleteChat(id: string) {
    const title = (convs[provider] ?? []).find((c) => c.id === id)?.title || "this chat";
    if (!window.confirm(`Delete “${title}”? Its messages are deleted too. This can’t be undone.`)) return;
    const res = await fetch(`/api/conversations/${id}`, { method: "DELETE" }).catch(() => null);
    if (res && handleAuth(res)) return;
    if (!res?.ok) { alertLine(res ? "Couldn't delete the chat. Try again." : "Couldn't delete the chat. Check your connection and try again."); return; }
    try { for (const key of Object.keys(localStorage)) if (key.startsWith(`orbit.quiz.v1.${userId}:${id}:`) || key.startsWith(`orbit.study.v1.${userId}:${id}:`) || key.startsWith(`orbit.quiz.v1.${id}:`)) localStorage.removeItem(key); } catch { /* Browser storage may be unavailable. */ }
    setConvs((prev) => ({ ...prev, [provider]: (prev[provider] ?? []).filter((c) => c.id !== id) }));
    if (activeId === id) setActive(null);
  }

  async function renameChat(id: string, title: string) {
    setRenaming(null);
    const t = title.trim().slice(0, CHAT_TITLE_MAX_CHARS);
    const target = provider;
    const old = (convs[target] ?? []).find((c) => c.id === id)?.title;
    if (!t || t === old) return;
    const setTitle = (from: string | undefined, to: string) =>
      setConvs((prev) => ({ ...prev, [target]: (prev[target] ?? []).map((c) => (c.id === id && (from === undefined || c.title === from) ? { ...c, title: to } : c)) }));
    setTitle(undefined, t);
    const res = await fetch(`/api/conversations/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: t }) }).catch(() => null);
    if (res && handleAuth(res)) return;
    if (res?.ok) return;
    // Put the saved name back, unless the student renamed it again meanwhile.
    if (old !== undefined) setTitle(t, old);
    alertLine(res ? "Couldn't rename the chat. Try again." : "Couldn't rename the chat. Check your connection and try again.");
  }

  async function moveToProject(id: string, projectId: string | null) {
    const res = await fetch(`/api/conversations/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId }) }).catch(() => null);
    if (res && handleAuth(res)) return;
    if (!res?.ok) alertLine(res ? "Couldn't move the chat. Try again." : "Couldn't move the chat. Check your connection and try again.");
    else setConvs((prev) => ({ ...prev, [provider]: (prev[provider] ?? []).map((c) => (c.id === id ? { ...c, projectId: groupProjectId(projectId), sectionFolderId: projects[provider].find(p => p.id === projectId)?.parent_course_id ? projectId : null } : c)) }));
  }

  function selectCourse(id: string | null) {
    setProjectFilter((prev) => ({ ...prev, [provider]: id }));
    if (id) {
      newChat();
      loadCourseFiles(id);
    }
    setSidebarOpen(false);
  }

  function openCourse(p: Project) {
    if (!projects[provider].some(folder => folder.id === p.id)) { onCourses?.(); return; }
    setProjectDialog({ editing: p });
    openFolderRef.current = p.id;
    setFolderError(null);
    loadCourseFiles(p.id);
  }

  async function saveProject(v: { name: string; instructions: string }) {
    const editing = projectDialog?.editing;
    const res = await fetch(editing ? `/api/projects/${editing.id}` : "/api/projects", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editing ? v : { ...v, provider }),
    }).catch(() => null);
    if (!res?.ok) {
      const e = (res ? await res.json().catch(() => ({})) : {}) as { message?: string };
      folderProblem(editing?.id ?? NEW_FOLDER, editing?.name ?? v.name, e.message ?? (res ? "Couldn't save the folder. Try again." : "Couldn't save the folder. Check your connection and try again."));
      return;
    }
    setFolderError(null);
    const { project } = (await res.json()) as { project: Project };
    // Each app has its own courses.
    setProjects((prev) => ({
      ...prev,
      [provider]: editing ? (prev[provider] ?? []).map((p) => (p.id === project.id ? project : p)) : [project, ...(prev[provider] ?? [])],
    }));
    if (!editing) {
      setProjectFilter((prev) => ({ ...prev, [provider]: project.id }));
      newChat();
      // Keep the dialog open on the new course so files can be added right away.
      openCourse(project);
      return;
    }
    window.dispatchEvent(new Event("orbit:folders-changed"));
    setProjectDialog(null);
  }

  async function deleteProject(id: string) {
    const res = await fetch(`/api/projects/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      folderProblem(id, projects[provider].find((p) => p.id === id)?.name ?? "Folder", res ? "Couldn't delete the folder. Try again." : "Couldn't delete the folder. Check your connection and try again.");
      return;
    }
    setProjects((prev) => Object.fromEntries(PROVIDERS.map((pv) => [pv, prev[pv].filter((p) => p.id !== id)])) as Record<ProviderId, Project[]>);
    setConvs((prev) => ({ ...prev, [provider]: (prev[provider] ?? []).map((c) => (c.projectId === id ? { ...c, projectId: null } : c)) }));
    setProjectFilter((prev) => ({ ...prev, [provider]: null }));
    window.dispatchEvent(new CustomEvent("orbit:folders-changed", { detail: { deletedId: id } }));
    setProjectDialog(null);
  }

  // ---------------------------------------------------------------- files
  async function attachFiles(list: File[]) {
    // Every picker (files, drop, paste, GitHub, Drive, OneDrive, mail, Notion, Zotero) comes through here.
    const plan = planAttachments(pendingRef.current, list);
    if (plan.refused) alertLine(attachLimitMessage(plan.refused));
    const chips: Pending[] = plan.accepted.map((f) => ({ key: tmpId(), name: f.name, sig: fileSignature(f), uploading: true }));
    pendingRef.current = [...pendingRef.current.filter((x) => !plan.replaced.includes(x.key)), ...chips];
    setPending((prev) => [...prev.filter((x) => !plan.replaced.includes(x.key)), ...chips]);
    for (const [i, f] of plan.accepted.entries()) {
      const key = chips[i].key;
      const out = await uploadFile(f, userId, undefined, fraction =>
        setPending(prev => prev.map(x => x.key === key ? { ...x, progress: Math.round(fraction * 100) } : x)));
      setPending((prev) => prev.map((x) => (x.key !== key ? x : !("id" in out) ? { ...x, uploading: false, error: out.error } : { ...x, uploading: false, file: out })));
    }
  }

  // Cloud files (lib/connectors): picked in Google's picker or our OneDrive browser, then uploaded like any file.
  async function pickGoogleDrive() {
    try {
      const files = await pickFromGoogleDrive(alertLine);
      if (files.length) await attachFiles(files);
    } catch (e) {
      alertLine(e instanceof ConnectorError ? e.message : "Couldn't open Google Drive. Try again.");
    }
  }
  // #146 PR 8b: the same list, now shared with Orbit's Add from apps (components/app-sources.tsx).
  const cloudSources: ConnectedApp[] = appSources({
    open: (d) => (d === "github" ? setGithubOpen(true) : d === "onedrive" ? setOneDriveOpen(true) : setAppOpen(d)),
    mail: setMailTarget, googleDrive: pickGoogleDrive, youtube: true,
  });

  const loadCourseFiles = useCallback(async (projectId: string) => {
    const res = await fetch(`/api/files?projectId=${projectId}`).catch(() => null);
    if (res?.ok) {
      const { files } = (await res.json()) as { files: UploadedFile[] };
      setCourseFiles((prev) => ({ ...prev, [projectId]: files }));
    }
  }, []);

  const activeProjectId = activeProject?.id;
  useEffect(() => {
    if (activeProjectId) void loadCourseFiles(activeProjectId);
  }, [activeProjectId, loadCourseFiles]);

  // Sends a folder's error to its own open dialog, or to the page notice (named by folder) once that dialog is closed.
  function folderProblem(folderId: string, folderName: string, text: string) {
    if (folderErrorTarget(openFolderRef.current, folderId) === "dialog") setFolderError({ folderId, text });
    else alertLine(folderNotice(folderName, text));
  }

  async function uploadCourseFiles(folder: Project, list: File[]) {
    const projectId = folder.id;
    setFolderError(null);
    const failed: string[] = [];
    for (const f of list.slice(0, 20)) {
      const item = { folderId: projectId, name: f.name };
      setCourseUploading((prev) => [...prev, item]);
      const out = await uploadFile(f, userId, projectId);
      setCourseUploading((prev) => prev.filter((x) => x !== item));
      if (!("id" in out)) {
        const line = `${f.name}: ${out.error}`;
        failed.push(line);
        folderProblem(projectId, folder.name, folderErrorTarget(openFolderRef.current, projectId) === "dialog" ? failed.join(" ") : line);
      }
      else setCourseFiles((prev) => ({ ...prev, [projectId]: [out, ...(prev[projectId] ?? [])] }));
    }
  }

  // A chat attachment saved to the course: every chat in the course can use it, no re-upload needed.
  async function saveToCourse(messageId: string, ids: string[]) {
    const course = activeProject;
    if (!course) return;
    const ok = await Promise.all(
      ids.map((id) => fetch(`/api/files/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: course.id }) }).then((r) => r.ok).catch(() => false)),
    );
    const saved = ids.filter((_, i) => ok[i]);
    patchMessages(msgKey, (list) => list.map((x) => (x.id === messageId ? { ...x, attachments: x.attachments?.map((a) => (saved.includes(a.id) ? { ...a, project_id: course.id } : a)) } : x)));
    loadCourseFiles(course.id);
    alertLine(saved.length === ids.length ? `Saved to ${course.name}. Every chat in this course can use ${saved.length === 1 ? "it" : "them"}.` : "Couldn't save some files. Try again.");
  }

  async function deleteCourseFile(folder: Project, fileId: string) {
    const projectId = folder.id;
    const problem = await removeFile(fileId);
    if (problem) { folderProblem(projectId, folder.name, problem); return; }
    setFolderError((e) => (e?.folderId === projectId ? null : e));
    setCourseFiles((prev) => ({ ...prev, [projectId]: (prev[projectId] ?? []).filter((f) => f.id !== fileId) }));
  }

  const [notice, setNotice] = useState<string | null>(null);
  function alertLine(text: string) {
    setNotice(text);
    // Longer notices (a folder and file name plus the reason) stay up longer: 6 s at least, about 70 ms a character, 15 s at most.
    setTimeout(() => setNotice((n) => (n === text ? null : n)), Math.min(15_000, Math.max(6_000, text.length * 70)));
  }

  // Voice conversations send through the latest send() once any earlier reply has finished.
  const busyRef = useRef(false);
  const sendRef = useRef(send);
  const refocusComposer = useRef(false);
  useEffect(() => {
    if (!refocusComposer.current || empty) return;
    refocusComposer.current = false;
    document.querySelector<HTMLTextAreaElement>("textarea[data-composer]")?.focus();
  }, [empty]);
  useEffect(() => {
    busyRef.current = run !== null;
    sendRef.current = send;
  });
  useEffect(() => {
    if (!quizLaunch?.submitQuiz || quizLaunch.submitQuiz.consumed) return;
    if (courseLaunch !== quizLaunch || orbitMode || page !== "chat" || run || archiving || pending.length) {
      consumeQuizSubmit(quizLaunch.submitQuiz); return;
    }
    if (provider !== quizLaunch.provider || !active || active.id !== quizLaunch.conversationId || !messages[active.id] || !settings[active.id]) return;
    // Never substitute the saved model or auto-start an already claimed quiz.
    if (!quizReadyIds.has(active.id) || modelId !== active.modelId || !currentModel?.enabled || generationProvider !== provider || input !== quizLaunch.prompt) {
      consumeQuizSubmit(quizLaunch.submitQuiz); return;
    }
    consumeQuizSubmit(quizLaunch.submitQuiz);
    void sendRef.current(quizLaunch.prompt);
  }, [quizLaunch, courseLaunch, orbitMode, page, run, archiving, pending, provider, active, messages, settings, quizReadyIds, modelId, currentModel, generationProvider, input]);
  const sendByVoice = useCallback(async (text: string) => {
    for (let i = 0; busyRef.current && i < 100; i++) await new Promise((r) => setTimeout(r, 100));
    await sendRef.current(text, false, { voice: true });
  }, []);

  // ---------------------------------------------------------------- sending
  async function send(text: string, retry = false, opts: { voice?: boolean; edit?: boolean; related?: boolean; fromComposer?: boolean; resend?: { attachments: NonNullable<Message["attachments"]>; mentions: PluginId[]; replaces: string[] } } = {}) {
    // A clicked "Related" question is sent as text on its own: the composer draft, pending files, @mentions and image
    // mode are left exactly as the student set them. So is a question sent again after a lost connection (`resend`).
    if (readOnly) return; // #146 PR 10: an old chat never sends (no control offers it; the server refuses it too)
    const resend = retry ? undefined : opts.resend;
    const related = Boolean(opts.related && !retry);
    const image = imageMode && !related && !resend;
    const sentMentions = related ? [] : resend ? resend.mentions : mentions;
    // A ready quiz has no saved first user turn. Retry the optimistic question as
    // a fresh first turn; the normal regeneration path requires a saved turn.
    const readyQuizRetry = Boolean(retry && active?.id && quizReadyIds.has(active.id));
    const priorQuestion = readyQuizRetry ? [...(messages[msgKey] ?? [])].reverse().find(m => m.role === "user") : null;
    const content = text.trim() || (readyQuizRetry ? priorQuestion?.content?.trim() ?? "" : "");
    const ready = related || resend ? [] : pending.filter((p) => p.file);
    const sentFiles = resend ? resend.attachments : ready.map((p) => ({ id: p.file!.id, name: p.file!.name, kind: p.file!.kind, status: p.file!.status, error: p.file!.error }));
    if ((!content && (!retry || readyQuizRetry) && !sentFiles.length) || runRef.current || archiveRef.current || (!related && !resend && pending.some((p) => p.uploading)) || savingModelRef.current) return;
    if (quizLaunchBlocksSend(quizLaunch?.conversationId, active?.id, Boolean(messages[msgKey]), Boolean(settings[msgKey]))) return;
    cancelLaunch();
    const key = msgKey;
    const label = currentModel?.label ?? theme.appName;
    stick.current = true; // a new question always brings the view to the bottom

    const attachmentIds = readyQuizRetry ? (priorQuestion?.attachments ?? []).map(a => a.id) : retry || image ? [] : sentFiles.map((f) => f.id);
    if (!retry) {
      const attachments = image ? [] : sentFiles;
      // A resent question takes the place of the failed one (and its error reply).
      patchMessages(key, (m) => [...m.filter((x) => !resend?.replaces.includes(x.id)), { id: tmpId(), role: "user", kind: "text", content, status: "complete", attachments }]);
      if (!related && !resend) {
        // The first message moves the composer from the greeting to below the thread (a new textarea), so keep the focus.
        // Enter in the box or a click or tap on Send: focus was somewhere in the composer form. iOS doesn't focus a tapped button, so the form's submit says so too.
        refocusComposer.current = empty && (Boolean(opts.fromComposer) || Boolean(document.activeElement?.closest("form")?.querySelector("textarea[data-composer]")));
        setInput("");
        setMentions([]);
        setMention(null);
        if (!imageMode) setPending([]);
      }
    } else {
      // Drop the failed reply (or, for an edit, rewrite the question); the server does the same.
      patchMessages(key, (m) => {
        const last = m.map((x) => x.role).lastIndexOf("user");
        const kept = m.slice(0, last + 1);
        return opts.edit && content ? kept.map((x, i) => (i === last ? { ...x, content } : x)) : kept;
      });
    }

    if (image && !retry) return sendImage(content, key);

    const replyTmp = tmpId();
    patchMessages(key, (m) => [...m, { id: replyTmp, role: "assistant", kind: "text", content: "", modelId, status: "streaming" }]);
    let currentKey = key;
    let convId = active?.id;
    const patchReply = (fn: (m: Message) => Message) => patchMessages(currentKey, (list) => list.map((x) => (x.id === replyTmp ? fn(x) : x)));

    startRun(key);
    const controller = new AbortController();
    abortRef.current = controller;

    // Folder tools only with the browser's permission. If it lapsed, this click lets the browser ask again.
    const quizRequest = Boolean(active?.id && quizReadyIds.has(active.id)) || chatSettings.mode === "quiz";
    let link = !quizRequest && FOLDER_ACCESS[generationProvider] ? folder : null;
    if (link) {
      const ok = (await permission(link.handle, true).catch(() => "denied")) === "granted";
      setFolderOnline(ok);
      if (!ok) {
        link = null;
        alertLine("Folder access wasn't allowed, so this reply can't use your files. Allow it from the + menu.");
      }
    }

    // Data files the Python sandbox gets in /data: this chat's attachments and the course's files.
    const dataFiles = new Map<string, string>();
    for (const f of [...(messages[key] ?? []).flatMap((m) => m.attachments ?? []), ...sentFiles, ...(activeProject ? courseFiles[activeProject.id] ?? [] : [])]) {
      if (f.status !== "failed" && DATA_FILE.test(f.name)) dataFiles.set(f.id, f.name);
    }
    const code = codeSupported();
    // Installed, switched-on plugins with tools (the AI decides when to use them) and installed skills.
    // An @-mentioned plugin is used for this message even if it's switched off for chats.
    const plugins = extensions.ext.plugins.filter((p) => (p.enabled || sentMentions.includes(p.id)) && PLUGIN_BY_ID.get(p.id)?.tools.length && pluginConfigured(PLUGIN_BY_ID.get(p.id)!)).map((p) => p.id);
    const skills = activeSkills(extensions.ext);
    const firstQuizTurn = Boolean(convId && quizReadyIds.has(convId) && (!retry || readyQuizRetry));
    const quizTurn = firstQuizTurn || chatSettings.mode === "quiz";
    const common = { provider: generationProvider, homeProvider: provider, modelId, mode: quizTurn ? "quiz" : chatSettings.mode, courseOnly: chatSettings.courseOnly, web: quizTurn ? false : Boolean(chatSettings.web), code: quizTurn ? false : code, voice: opts.voice || undefined, folder: link ? { name: link.name } : undefined,
      plugins: !quizTurn && plugins.length ? plugins : undefined, skills: !quizTurn && skills.length ? skills : undefined,
      mentions: !quizTurn && sentMentions.filter((m) => plugins.includes(m)).length ? sentMentions.filter((m) => plugins.includes(m)) : undefined };
    let body: object = { ...common, content, retry: retry && !readyQuizRetry, startQuiz: firstQuizTurn, ...(opts.edit ? { edit: true } : {}), attachmentIds, conversationId: convId, projectId: active ? undefined : filter };
    const steps: Step[] = [];
    const dataCache = new Map<string, RunFile>(); // data files downloaded once per reply
    // CHAT-2: `meta` proves the server saved the question. Before it, "Try again" must not regenerate an older one.
    let accepted = false;
    let streamStarted = false;
    // `uncertain`: the server may have saved the question (a stream that broke, or a refusal with no error code).
    const failedPlan = (uncertain = streamStarted) => {
      const plan = retryPlan({ accepted, streamStarted: uncertain, conversationId: convId });
      // A new chat that may exist under an id we never got: reload the Chats list so the student can see it.
      if (plan === "unknown") void reloadChatList(provider);
      return { retryPlan: plan, resendMentions: sentMentions };
    };
    try {
      // One request per model round. When the model asks for file actions, run them here (after Apply for changes),
      // then send the results back to continue the same reply.
      for (;;) {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        // #146 PR 10: the four chats were switched off after this page loaded (a stale tab): say so, never resend.
        if (res.status === 403) {
          const refused = singleAIRefusalText(((await res.clone().json().catch(() => null)) as { error?: string } | null)?.error);
          if (refused) { patchReply((m) => ({ ...m, status: "error", error: refused, retryPlan: "unknown" })); return; }
        }
        if (handleAuth(res)) return;
        if (!res.ok || !res.body) {
          const err = (await res.json().catch(() => ({}))) as { error?: string; conversationId?: string };
          if (err.conversationId && !convId) {
            adoptConversation(err.conversationId, content.slice(0, 60), key);
            currentKey = convId = err.conversationId;
          }
          const plan = failedPlan(streamStarted || (!err.error && !accepted));
          const error = refusalText(err.error, { accepted, conversationId: convId }, (code) => errorText(code, label, theme.appName));
          patchReply((m) => ({ ...m, status: "error", error, ...plan }));
          return;
        }
        streamStarted = true;
        // The response is read by the shared loop helper (lib/chat/tool-loop.ts); a tool_calls event ends the round.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- server events are checked field by field below
        const toolTurn = await readTurn(res.body, (ev: any) => {
            if (ev.t === "meta") {
              accepted = true;
              if (ev.webSkipped === true) patchReply((m) => ({ ...m, webSkipped: true }));
              if (!convId) {
                adoptConversation(ev.conversationId, ev.title, key);
                currentKey = convId = ev.conversationId;
              }
              if (typeof ev.replyId === "string" && ev.replyId) patchReply((m) => ({ ...m, serverReplyId: ev.replyId }));
              if (ev.toolContextCompacted) patchReply((m) => ({ ...m, toolContextCompacted: true }));
              setDropped((prev) => ({ ...prev, [ev.conversationId]: ev.dropped }));
              setSettings((prev)=>({...prev,[ev.conversationId]:{...(prev[ev.conversationId]??chatSettings),summaryIncomplete:Boolean(ev.summaryIncomplete)}}));
              if (ev.summarized) setSettings((prev) => ({ ...prev, [ev.conversationId]: { ...(prev[ev.conversationId] ?? chatSettings), summarized: true } }));
            } else if (ev.t === "delta") patchReply((m) => ({ ...m, content: m.content + ev.v }));
            else if (ev.t === "done") {
              // Same shape as a reloaded message: [] = files were searched but none used, undefined = no files involved.
              patchReply((m) => ({
                ...m, status: ev.status === "error" ? "error" : ev.status === "partial" ? "partial" : "complete", error:ev.status === "error" ? ev.error : undefined, finishReason:ev.finishReason, sources: ev.grounding === "none" ? undefined : ev.sources,
                ...(typeof ev.content === "string" ? { content: ev.content } : {}), // the saved text (quiz/memory lines removed)
                ...(Array.isArray(ev.remembered) && ev.remembered.length ? { remembered: ev.remembered.map((r: { content: string }) => r.content) } : {}),
              }));
              if (Array.isArray(ev.remembered) && ev.remembered.length) setMemoryVersion((v) => v + 1);
              if (ev.quiz !== undefined) {
                const cid = convId ?? currentKey;
                setSettings((prev) => ({ ...prev, [cid]: { ...(prev[cid] ?? chatSettings), quiz: ev.quiz } }));
              }
            }
            else if (ev.t === "error") patchReply((m) => ({ ...m, status: "error", error: errorText(ev.code, label, theme.appName), ...failedPlan() }));
        });
        if (!toolTurn) break;
        if (!link && toolTurn.calls.some((c) => isFolderTool(c.name))) {
          patchReply((m) => ({ ...m, status: "partial" }));
          break;
        }
        const results = await runToolCalls(link, toolTurn.calls, patchReply, controller.signal, { files: dataFiles, cache: dataCache });
        if (controller.signal.aborted) {
          patchReply((m) => ({ ...m, status: "partial" }));
          break;
        }
        steps.push({ text: toolTurn.text, calls: toolTurn.calls, results });
        body = { ...common, conversationId: convId, run: { replyId: toolTurn.replyId, steps } };
      }
    } catch (e) {
      const stopped = (e as Error).name === "AbortError";
      // A lost connection is a TypeError ("Failed to fetch"); never show it raw, and say whether the question was saved.
      const error = stopped ? undefined : e instanceof TypeError || !accepted ? lostConnectionText({ accepted, streamStarted, conversationId: convId }) : errorText("unknown", label, theme.appName);
      const plan = stopped ? {} : failedPlan();
      patchReply((m) => ({ ...m, status: stopped ? "partial" : "error", error, ...plan }));
    } finally {
      if (firstQuizTurn && convId) {
        const checked = await fetch(`/api/conversations/${convId}`).catch(() => null);
        if (checked?.ok) {
          const status = await checked.json().catch(() => null);
          setQuizReadyIds(previous => { const next = new Set(previous); if (status?.quizStartReady) next.add(convId!); else next.delete(convId!); return next; });
        }
      }
      for (const decide of approvals.current.values()) decide(false);
      approvals.current.clear();
      endRun();
      abortRef.current = null;
      loadUsage();
    }
  }

  // Reload this app's chat list without dropping what is shown when the reload fails (offline), and without opening
  // another chat (the error stays in view).
  async function reloadChatList(p: ProviderId) {
    const res = await fetch(`/api/conversations?provider=${p}`).catch(() => null);
    if (res && handleAuth(res)) return;
    const out = res?.ok ? ((await res.json().catch(() => null)) as { conversations?: ConvSummary[] } | null) : null;
    if (!out?.conversations) { alertLine("Couldn't reload your chats. Check your connection, then reload the page."); return; }
    setConvs((prev) => ({ ...prev, [p]: out.conversations! }));
  }

  // "Try again" under a failed reply (#145 CHAT-2). Regenerating is right only when the server saved this question;
  // otherwise the question (and its files) is sent again as a new turn. When that can't be told, the chat is reloaded
  // first, so a question is never saved twice. Every send still goes through /api/chat (one request per press).
  const retryingRef = useRef(false);
  const [retrying, setRetrying] = useState(false);
  async function tryAgain(reply: Message) {
    if (runRef.current || archiveRef.current || retryingRef.current) return;
    const plan = reply.retryPlan ?? "regenerate";
    const key = msgKey;
    const list = messages[key] ?? [];
    const at = list.findIndex((x) => x.id === reply.id);
    const question = at > 0 ? [...list.slice(0, at)].reverse().find((x) => x.role === "user") : undefined;
    // A ready course quiz keeps its own first-turn retry.
    if (plan === "unknown") return; // no button: the student checks their chats first
    if (plan === "regenerate" || !question || (active && quizReadyIds.has(active.id))) return send("", true);
    let again = plan === "resend";
    if (plan === "check") {
      if (!active) return;
      retryingRef.current = true;
      setRetrying(true);
      try {
        const res = await fetch(`/api/conversations/${active.id}`).catch(() => null);
        if (res && handleAuth(res)) return;
        const out = res?.ok ? ((await res.json().catch(() => null)) as { messages?: Message[] } | null) : null;
        if (!out?.messages) { alertLine("Couldn't check whether your message was saved. Check your connection and try again."); return; }
        again = savedQuestionPlan(out.messages, { content: question.content, attachmentIds: (question.attachments ?? []).map((a) => a.id) }) === "resend";
      } finally {
        retryingRef.current = false;
        setRetrying(false);
      }
      if (viewKeyRef.current !== key) return; // the student moved to another chat while it checked
    }
    // After the check, use the latest send (this render's state is stale).
    if (!again) return sendRef.current("", true);
    return sendRef.current(question.content, false, { resend: { attachments: question.attachments ?? [], mentions: reply.resendMentions ?? [], replaces: [question.id, reply.id] } });
  }

  // Run the model's file actions on the connected folder. Reads run straight away; changes are checked
  // first (dry run), then wait for the student's Apply / Skip.
  async function runToolCalls(
    link: FolderLink | null, calls: ToolCall[], patchReply: (fn: (m: Message) => Message) => void, signal: AbortSignal,
    data: { files: Map<string, string>; cache: Map<string, RunFile> },
  ): Promise<StepResult[]> {
    const results: StepResult[] = [];
    for (const c of calls) {
      const actId = `${c.id}:${tmpId()}`;
      const setAct = (patch: Partial<Activity>) =>
        patchReply((m) => {
          const list = m.activity ?? [];
          const base: Activity = { id: actId, name: c.name, label: describeCall(c.name, c.args), status: "running" };
          return { ...m, activity: list.some((a) => a.id === actId) ? list.map((a) => (a.id === actId ? { ...a, ...patch } : a)) : [...list, { ...base, ...patch }] };
        });
      const fail = (error: string) => {
        setAct({ status: "error", detail: error, preview: undefined });
        results.push({ id: c.id, name: c.name, output: `Error: ${error}`, status: "error" });
        if (/didn't allow access/.test(error)) setFolderOnline(false);
      };
      if (signal.aborted) {
        results.push({ id: c.id, name: c.name, output: "Stopped by the student.", status: "declined" });
        continue;
      }
      if (c.name === "web_search") {
        // The next authenticated chat round performs the search and replaces this placeholder.
        setAct({ status: "ok", detail: SEARCH_STEP_DETAIL });
        results.push(searchStepResult(c));
        continue;
      }
      if (isCodeTool(c.name)) {
        // Python runs in a sandbox in this browser (no network, time and memory limits); nothing to approve.
        const src = typeof c.args.code === "string" ? c.args.code : "";
        setAct({ status: "running", code: src });
        const missing: string[] = [];
        const files: RunFile[] = [];
        for (const [id, name] of data.files) {
          let f = data.cache.get(id);
          if (!f) {
            const bytes = await downloadFile(id, signal);
            if (!bytes) {
              missing.push(name);
              continue;
            }
            f = { name, bytes };
            data.cache.set(id, f);
          }
          files.push({ name: f.name, bytes: f.bytes.slice(0) }); // the worker takes its own copy
        }
        const r = await runPython(src, files, signal);
        setAct({ status: r.ok ? "ok" : "error", stdout: [r.stdout, r.stderr].filter((x) => x.trim()).join("\n").trim(), detail: r.error ?? undefined, outputs: r.files });
        const note = missing.length ? `\n\nCouldn't load these data files: ${missing.join(", ")}.` : "";
        results.push({ id: c.id, name: c.name, output: resultForModel(r) + note, status: r.ok ? "ok" : "error" });
        continue;
      }
      if (isPluginTool(c.name)) {
        // Apps the student connected (Plugins page): run here with their own sign-in. If it isn't connected,
        // show Connect in the chat and carry on once they've signed in (or tell the AI they chose not to).
        // #146 PR 8b: the same rules as before, now shared with Orbit (lib/plugins/step.ts).
        results.push(await runPluginCall(c, {
          set: setAct, run: runPluginTool,
          wait: async () => {
            const ok = await new Promise<boolean>((resolve) => {
              approvals.current.set(actId, resolve);
              if (signal.aborted) resolve(false);
              signal.addEventListener("abort", () => resolve(false), { once: true });
            });
            approvals.current.delete(actId);
            return ok;
          },
          edits: () => { const edited = draftEdits.current.get(actId); draftEdits.current.delete(actId); return edited; },
        }));
        continue;
      }
      if (!isFolderTool(c.name) || !link) {
        fail(link ? `Unknown tool ${c.name}.` : "No folder is connected.");
        continue;
      }
      setAct({ status: "running" });
      if (isWriteTool(c.name)) {
        const check = await runFolderTool(link, c.name, c.args, true);
        if (!check.ok) {
          fail(check.error);
          continue;
        }
        // "Don't ask for edits" skips the prompt, except for deletes, which always ask.
        const autoApprove = approvalMode === "edits" && c.name !== "delete_path";
        if (!autoApprove) setAct({ status: "waiting", detail: check.output, preview: previewFor(c.name, c.args) });
        const approved = autoApprove || await new Promise<boolean>((resolve) => {
          approvals.current.set(actId, resolve);
          if (signal.aborted) resolve(false);
          signal.addEventListener("abort", () => resolve(false), { once: true });
        });
        approvals.current.delete(actId);
        if (!approved) {
          setAct({ status: "declined", preview: undefined, detail: undefined });
          results.push({ id: c.id, name: c.name, output: "The student declined this change. Don't try it again; ask what they'd like instead.", status: "declined" });
          continue;
        }
        setAct({ status: "running", preview: undefined, detail: undefined });
      }
      const out = await runFolderTool(link, c.name, c.args);
      if (out.ok) {
        setAct({ status: "ok" });
        results.push({ id: c.id, name: c.name, output: out.output, status: "ok" });
      } else fail(out.error);
    }
    return results;
  }

  // The student edited the AI's code and runs it again (same data files; the AI isn't asked again).
  const rerunCache = useRef(new Map<string, RunFile>());
  async function rerunPython(code: string): Promise<RunResult> {
    const signal = new AbortController().signal;
    const files: RunFile[] = [];
    for (const f of [...(messages[msgKey] ?? []).flatMap((m) => m.attachments ?? []), ...(activeProject ? courseFiles[activeProject.id] ?? [] : [])]) {
      if (f.status === "failed" || !DATA_FILE.test(f.name) || files.some((x) => x.name === f.name)) continue;
      let got = rerunCache.current.get(f.id);
      if (!got) {
        const bytes = await downloadFile(f.id, signal);
        if (!bytes) continue;
        got = { name: f.name, bytes };
        rerunCache.current.set(f.id, got);
      }
      files.push({ name: got.name, bytes: got.bytes.slice(0) });
    }
    return runPython(code, files);
  }

  async function downloadFile(id: string, signal: AbortSignal): Promise<ArrayBuffer | null> {
    try {
      const res = await fetch(`/api/files/${id}`, { signal });
      if (!res.ok) return null;
      const { url, size } = (await res.json()) as { url: string; size?: number };
      if (size && size > INLINE_INDEX_BYTES) return null;
      const file = await fetch(url, { signal });
      return file.ok ? await file.arrayBuffer() : null;
    } catch {
      return null;
    }
  }

  function linkFolder(next: FolderLink) {
    saveFolder(next);
    setFolder(next);
    setFolderOnline(true);
    setFolderDialog(false);
    alertLine(`Connected to ${next.name}.`);
  }

  async function reconnectFolder() {
    if (!folder) return;
    const ok = (await permission(folder.handle, true).catch(() => "denied")) === "granted";
    setFolderOnline(ok);
    if (ok) setFolderDialog(false);
  }

  function unlinkFolder() {
    saveFolder(null);
    setFolder(null);
    setFolderOnline(false);
    setFolderDialog(false);
  }

  async function sendImage(prompt: string, key: string) {
    const replyTmp = tmpId();
    patchMessages(key, (m) => [...m, { id: replyTmp, role: "assistant", kind: "image", content: prompt, modelId: `${provider}-image`, status: "streaming" }]);
    let currentKey = key;
    startRun(key);
    // save_failed can come before or after the image was made, so don't claim the chat (or the image) was saved.
    const imageError = (code: string) => code === "save_failed" ? "The image couldn't be saved, so it may not show in this chat. Reopen the chat to check, or try again." : errorText(code, imageModel?.label ?? "Image model", theme.appName);
    const fail = (code: string) => patchMessages(currentKey, (list) => list.map((x) => (x.id === replyTmp ? { ...x, status: "error", error: imageError(code) } : x)));
    try {
      // A dropped connection must not leave "Creating image…" on screen. No automatic retry: Try again is a new click.
      const res = await fetch("/api/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, prompt, conversationId: active?.id, projectId: active ? undefined : filter }),
      }).catch(() => null);
      if (!res) return fail("offline_image");
      if (res.status === 403 && singleAIRefusalText(((await res.clone().json().catch(() => null)) as { error?: string } | null)?.error)) return fail("single_ai_chats_off");
      if (handleAuth(res)) return;
      const out = (await res.json().catch(() => ({}))) as { conversationId?: string; title?: string; error?: string; message?: Message };
      if (out.conversationId && !active) {
        adoptConversation(out.conversationId, out.title ?? prompt.slice(0, 60), key);
        currentKey = out.conversationId;
      }
      patchMessages(currentKey, (list) =>
        list.map((x) =>
          x.id !== replyTmp ? x
            : out.message ? out.message
            : { ...x, status: "error", error: imageError(out.error ?? "unknown") },
        ),
      );
    } catch {
      fail("unknown");
    } finally {
      endRun();
      loadUsage();
    }
  }

  // Try again on a failed image: one click sends the same prompt once more, in the chat the first answer created.
  // runRef is set synchronously by startRun, so a double click sends one request.
  function retryImage(failed: Message) {
    if (readOnly) return;
    if (runRef.current || archiveRef.current || !failed.content.trim()) return;
    const key = msgKey;
    patchMessages(key, (list) => list.filter((x) => x.id !== failed.id));
    void sendImage(failed.content, key);
  }

  // ---------------------------------------------------------------- UI pieces
  const sendButton = busy && !imageMode ? (
    <button type="button" onClick={() => abortRef.current?.abort()} aria-label="Stop"
      className={`grid shrink-0 place-items-center bg-brand text-on-brand transition hover:bg-brand-strong ${theme.sendClass}`}>
      <span className="h-3 w-3 rounded-[2px] bg-current" />
    </button>
  ) : (
    <button type="submit" disabled={(!input.trim() && !pending.some((p) => p.file)) || run !== null || archiving !== null || pending.some((p) => p.uploading) || savingModel} aria-label={imageMode ? "Create image" : "Send"}
      className={`grid shrink-0 place-items-center bg-brand text-on-brand transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-30 ${theme.sendClass}`}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
        <path d="M8 13V3M3.5 7.5L8 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );

  // Warn while there's still room to finish the session, in answers rather than dollars, and offer the cheapest model.
  const remainingNow = usage?.live ? (usage.available ?? usage.allowance - usage.spent - usage.reserved) : Infinity;
  const cheapest = modelsFor(generationProvider).filter((m) => MENU_MAIN[generationProvider].includes(m.id)).sort((a, b) => typicalAnswerMicros(a, usage?.typical) - typicalAnswerMicros(b, usage?.typical))[0];
  const perAnswer = currentModel ? typicalAnswerMicros(currentModel, usage?.typical) : 0;
  const cheapPerAnswer = cheapest ? typicalAnswerMicros(cheapest, usage?.typical) : 0;
  const offerCheaper = cheapest && cheapest.id !== modelId && remainingNow >= cheapPerAnswer;
  const lowBalance = usage?.live && currentModel && isLow(remainingNow, usage.allowance, perAnswer) && (
    <div role="status" className="mx-auto mb-2 flex max-w-3xl flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface-200 px-4 py-2.5 text-sm">
      <span className="min-w-0 flex-1">
        {remainingNow < perAnswer
          ? `Not enough budget left for a ${currentModel.short} answer.`
          : `Running low: ${answersText(answersLeft(remainingNow, currentModel, usage.typical))} with ${currentModel.short}.`}{" "}
        {offerCheaper && (
          <span className="text-ink-muted">
            {cheapest.short} is {timesCheaper(perAnswer, cheapPerAnswer) > 1 ? `about ${timesCheaper(perAnswer, cheapPerAnswer)}× cheaper` : "cheaper"} ({answersText(answersLeft(remainingNow, cheapest, usage.typical))}).
          </span>
        )}
      </span>
      {offerCheaper && (
        <button type="button" onClick={() => setModel(cheapest.id)} className="rounded-full bg-brand px-3 py-1 text-xs font-medium text-on-brand">
          Switch to {cheapest.short}
        </button>
      )}
    </div>
  );

  // Quiz progress for this chat: score kept by the server, and the concepts to come back to.
  const quiz = chatSettings.mode === "quiz" ? chatSettings.quiz : null;
  const toReview = missedConcepts(quiz).slice(0, 6);
  const quizPanel = quiz && quiz.asked > 0 && (
    <div role="status" className="mx-auto mb-2 flex max-w-3xl flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border border-line bg-surface-200 px-4 py-2.5 text-sm">
      <span className="font-medium tabular-nums">Score {quiz.correct}/{quiz.asked}</span>
      <span className="min-w-0 flex-1 text-ink-muted">
        {toReview.length ? <>To review: {toReview.map((c) => (c.wrong > 1 ? `${c.concept} (missed ${c.wrong}×)` : c.concept)).join(", ")}</> : "Nothing to review yet — nice."}
      </span>
      {toReview.length > 0 && (
        <button type="button" disabled={busy} onClick={() => send(`Quiz me again on what I missed: ${toReview.map((c) => c.concept).join(", ")}.`)}
          className="rounded-full bg-brand px-3 py-1 text-xs font-medium text-on-brand disabled:opacity-50">
          Practise what I missed
        </button>
      )}
    </div>
  );

  const placeholder = otherRunning ? "Another answer is still running. You can type; send when it finishes." : imageMode ? "Describe an image" : empty ? theme.placeholder : theme.replyPlaceholder;
  const installedTools = PLUGINS.filter((p) => p.tools.length && pluginConfigured(p) && extensions.ext.plugins.some((x) => x.id === p.id));
  const mentionList = mentionOptions(installedTools, mentions, mention);
  function pickMention(id: PluginId) {
    if (!mention) return;
    // Remove the typed "@word" and keep the plugin as a chip.
    setInput((prev) => withoutMention(prev, mention));
    setMentions((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setMention(null);
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>("textarea[data-composer]")?.focus());
  }
  // #146 PR 8b: the same menu and chips as before, now shared with Orbit (components/plugin-mentions.tsx).
  const mentionMenu = mention && (
    <MentionMenu mention={mention} options={mentionList} installedCount={installedTools.length} onPick={pickMention} onBrowse={() => { setMention(null); openPlugins("plugins"); }} />
  );
  const mentionChips = mentions.length > 0 && (
    <MentionChips mentions={mentions} onRemove={(id) => setMentions((prev) => prev.filter((x) => x !== id))} />
  );
  const textarea = (
    <textarea
      data-composer
      {...mentionAria("plugin-mentions", mention, mentionList)} // #146 PR 8b fix round 1: the highlighted option, for screen readers
      value={input}
      onChange={(e) => {
        setInput(e.target.value);
        setMention(mentionAt(e.target.value, e.target.selectionStart ?? e.target.value.length));
      }}
      onInput={(e) => { const t = e.currentTarget; t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight, 160)}px`; }}
      onBlur={() => setTimeout(() => setMention(null), 150)}
      onKeyDown={(e) => {
        const key = mentionKey(e.key, mention, mentionList.length);
        if (key === "close") { setMention(null); return; }
        if (key && mention) {
          e.preventDefault();
          if ("pick" in key) pickMention(mentionList[key.pick].id);
          else setMention({ ...mention, index: key.index });
          return;
        }
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          send(input);
        }
      }}
      rows={theme.inlineComposer ? 1 : empty ? 2 : 1}
      aria-label="Message"
      placeholder={placeholder}
      className="max-h-40 w-full min-w-0 flex-1 resize-none bg-transparent py-1.5 text-base text-ink outline-none placeholder:text-ink-subtle"
    />
  );
  const tools = (
    <ToolsMenu
      onUpload={() => fileInput.current?.click()}
      cloud={cloudSources}
      onManageApps={() => openPlugins("plugins")}
      plugins={installedTools.map((pl) => ({ id: pl.id, name: pl.name, enabled: extensions.ext.plugins.find((x) => x.id === pl.id)?.enabled !== false }))}
      onTogglePlugin={(id, on) => void extensions.enablePlugin(id as PluginId, on).then((ok) => { if (!ok) alertLine(SAVE_FAILED); })}
      imageLabel={imageModel?.label ?? null} imageMode={imageMode} onImageMode={setImageMode}
      mode={chatSettings.mode} onMode={(m) => setChatSettings({ mode: m })}
      courseOnly={chatSettings.courseOnly} onCourseOnly={(v) => setChatSettings({ courseOnly: v, ...(v ? { web: false } : {}) })}
      web={Boolean(chatSettings.web)} onWeb={(v) => setChatSettings({ web: v, ...(v ? { courseOnly: false } : {}) })}
      folderName={folder?.name ?? null} folderOffline={Boolean(folder) && !folderOnline}
      onFolder={FOLDER_ACCESS[provider] ? () => setFolderDialog(true) : undefined}
      disabled={busy}
    />
  );
  const pendingChips = pending.length > 0 && (
    <div className="mb-2 flex flex-wrap gap-2">
      {pending.map((p) => (
        <FileChip key={p.key} name={p.name} kind={p.file?.kind} state={p.uploading ? "uploading" : p.error ? "failed" : p.file!.status}
          detail={p.error ?? (p.uploading && p.progress != null ? `Uploading · ${p.progress}%` : p.file ? fileNote(p.file) : undefined)}
          onOpen={p.file ? () => setPreviewFileId(p.file!.id) : undefined}
          onRemove={() => setPending((prev) => prev.filter((x) => x.key !== p.key))} />
      ))}
    </div>
  );
  const voice = imageMode ? null : (
    <VoiceButton
      active={!orbitMode} // #146 PR 9b fix round 2: opening Orbit cancels a dictation here (mic released, nothing sent)
      disabled={busy}
      hint={activeProject?.name}
      onError={alertLine}
      onText={(t) => {
        setInput((prev) => (prev.trim() ? `${prev.trimEnd()} ${t}` : t));
        requestAnimationFrame(() => {
          const el = document.querySelector<HTMLTextAreaElement>("textarea[data-composer]");
          if (!el) return;
          el.focus();
          el.style.height = "auto";
          el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
        });
      }}
    />
  );
  const voiceChat = imageMode ? null : (
    <button ref={voiceButtonRef} type="button" onClick={() => setVoiceOpen(true)} disabled={busy} aria-label="Voice conversation" title="Talk with the AI (voice conversation)"
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-muted transition hover:bg-surface-300 hover:text-ink disabled:opacity-40">
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M3 9v2M6.5 6.5v7M10 4v12M13.5 6.5v7M17 9v2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
    </button>
  );
  const modelMenu = imageMode ? null : <ModelMenu provider={generationProvider} app={provider} value={modelId} onChange={setModel} disabled={busy || savingModel} />;

  const composer = (
    <form onSubmit={(e) => { e.preventDefault(); send(input, false, { fromComposer: true }); }} className="relative w-full"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files.length) attachFiles(Array.from(e.dataTransfer.files)); }}
      onPaste={(e) => { const imgs = Array.from(e.clipboardData.files); if (imgs.length) { e.preventDefault(); attachFiles(imgs); } }}>
      <input ref={fileInput} type="file" multiple accept={ACCEPT_ATTR} hidden onChange={(e) => { attachFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      {lowBalance}
      {quizPanel}
      {theme.inlineComposer ? (
        <div className={`chat-column relative mx-auto max-w-3xl py-2.5 pl-3 pr-3 transition ${theme.composerClass}`}>
          {mentionMenu}
          {(pendingChips || mentionChips) && <div className="px-2 pt-1">{mentionChips}{pendingChips}</div>}
          {/* Phones give the text its own row; from sm up everything shares one row. */}
          <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
            {tools}
            <div className="order-first flex min-w-0 basis-full px-1 sm:order-none sm:flex-1 sm:basis-0 sm:px-0">{textarea}</div>
            <div className="ml-auto flex min-w-0 items-center gap-1.5">
              {modelMenu}
              {voice}
              {voiceChat}
              {sendButton}
            </div>
          </div>
        </div>
      ) : (
        <div className={`chat-column relative mx-auto max-w-3xl p-2.5 pl-4 transition ${theme.composerClass}`}>
          {mentionMenu}
          {mentionChips}
          {pendingChips}
          {textarea}
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {tools}
            <div className="ml-auto flex min-w-0 items-center gap-1.5">
              {modelMenu}
              {voice}
              {voiceChat}
              {sendButton}
            </div>
          </div>
        </div>
      )}
    </form>
  );

  // #146 PR 10: in place of the composer in an old chat: one plain line naming its AI, and one way back to Orbit.
  const olderPanel = (
    <div className="chat-column mx-auto flex w-full max-w-3xl flex-col items-center gap-3 rounded-3xl border border-line bg-surface-100 px-4 py-3 text-center sm:flex-row sm:justify-between sm:text-left">
      <p className="text-[16px] text-ink">{olderChatText(THEMES[provider]?.appName)}</p>
      <button type="button" data-back-to-orbit onClick={backToOrbit}
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-brand px-5 py-2 text-[16px] font-medium text-on-brand transition hover:bg-brand-strong">
        {BACK_TO_ORBIT_TEXT}
      </button>
    </div>
  );
  // Fix round 1: an old chat that couldn't be read never looks empty: a lasting line, and Try again re-reads only it.
  const olderLoadError = readOnly && activeId && olderLoadFailed === activeId ? (
    <div role="alert" data-older-load-failed className="chat-column mx-auto mb-3 flex w-full max-w-3xl flex-col items-center gap-2 rounded-3xl border border-line-strong bg-surface-100 px-4 py-3 text-center sm:flex-row sm:justify-between sm:text-left">
      <p className="text-[16px] text-ink">{OLDER_LOAD_FAILED_TEXT}</p>
      <button type="button" onClick={() => { setOlderLoadFailed(null); setOlderRetry((n) => n + 1); }}
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-line-strong px-5 py-2 text-[16px] font-medium text-ink transition hover:bg-surface-200">
        Try again
      </button>
    </div>
  ) : null;

  const sidebarIcon = (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2.25" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M7.75 4v12" stroke="currentColor" strokeWidth="1.5" /></svg>
  );

  const settingsDialog = (
    <SettingsDialog
      open={settingsOpen !== null}
      tab={settingsOpen ?? undefined}
      onClose={() => setSettingsOpen(null)}
      email={email}
      appName={theme.appName}
      singleAI={singleAI}
      courses={projects[provider]}
      memoryVersion={memoryVersion}
      isAdmin={isAdmin}
      signOut={signOut}
      // #146 PR 8b: from Orbit, the Plugins page opens inside Orbit (Back returns to the same Orbit chat).
      // #146 PR 10: with the four chats off, always there (this screen has no Plugins page then).
      onPlugins={() => { if (orbitMode || readOnly) { setOrbitMode(true); setOrbitPlugins((r) => ({ tab: "plugins", n: (r?.n ?? 0) + 1 })); } else openPlugins(); }}
      // null = reload that app's chat list (now with the imported chats); Orbit reloads its own list (#146 PR 8d)
      onImported={(p) => { if (p === "orbit") window.dispatchEvent(new Event(ORBIT_IMPORTED_EVENT)); else setConvs((prev) => ({ ...prev, [p]: null })); }}
      onOpenCourse={(id) => {
        const p = projects[provider].find((x) => x.id === id);
        setSettingsOpen(null);
        if (p) openCourse(p);
      }}
    />
  );
  const railDots: Partial<Record<ProviderId | "orbit", "running" | "done">> = {
    ...Object.fromEntries(Object.values(finished).map((p) => [p, "done"])),
    ...(orbitDot ? { orbit: orbitDot } : {}),
    ...(run ? { [run.provider]: "running" } : {}),
  };

  const layout = olderLayout(singleAI, orbitMode); // #146 PR 10 fix round 1: Orbit's sidebar beside an old chat (md+)
  return (
    <>
    {(orbitMode || orbitLoaded || readOnly) && <div hidden={layout.orbitHidden}>
      <OrbitChat pluginsRequest={orbitPlugins} onUsage={() => setSettingsOpen("usage")} onMemory={(open) => { setMemoryVersion((v) => v + 1); if (open) setSettingsOpen("memory"); }}
        extensions={{ ext: extensions.ext, skills: activeSkills(extensions.ext),
          page: ({ tab, onTry }) => <PluginsPage key={tab} ext={extensions} appName="Orbit" orbit initialTab={tab} isAdmin={isAdmin} onTry={onTry} /> }} visible={orbitMode} dots={railDots} onActivity={setOrbitDot} userId={userId} onCourses={onCourses} courseLaunch={courseLaunch?.provider === "orbit" ? courseLaunch : null}
        account={(compact) => <AccountMenu compact={compact} isAdmin={isAdmin} email={email} onSettings={() => setSettingsOpen("general")} signOut={signOut} />}
        onSelectProvider={(p) => { setOrbitMode(false); pickProvider(p); }} singleAI={singleAI} onOpenOlder={openOlder} request={orbitRequest}
        olderOpenId={layout.olderOpen ? activeId ?? null : null} onShowOrbit={() => { cancelLaunch(); setOrbitMode(true); }}
        onOlderChanged={(id, patch) => setConvs((prev) => patchConvs(prev, id, patch))} />
    </div>}
    <div data-theme={singleAI ? provider : undefined} hidden={orbitMode} className={`${layout.chatClass} bg-surface-000 font-ui text-ink`}>
      {/* App rail (#146 PR 10: not rendered with the four chats off) */}
      {singleAI && <AppRail active={provider} dots={railDots} onOrbit={() => { cancelLaunch(); setOrbitMode(true); }} onProvider={pickProvider}
        account={<AccountMenu compact isAdmin={isAdmin} email={email} onSettings={() => setSettingsOpen("general")} signOut={signOut} />} />}

      {/* This app's projects + chats (#146 PR 10: not rendered with the four chats off; Orbit lists old chats) */}
      {singleAI && <aside className={`fixed inset-y-0 left-0 z-30 flex w-72 flex-col bg-surface-100 transition-transform md:static md:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} ${collapsed ? "md:hidden" : ""}`}>
        <div className="flex items-center gap-2.5 px-5 pb-3 pt-5">
          <ProviderLogo provider={provider} size={22} />
          <span className={theme.sidebarTitleClass}>{theme.appName}</span>
          <button onClick={() => setSidebarOpen(false)} className="ml-auto rounded-md p-1 text-ink-muted hover:text-ink md:hidden" aria-label="Close menu">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
          </button>
          <button onClick={() => toggleSidebar(true)} className="ml-auto hidden rounded-lg p-1.5 text-ink-muted hover:bg-surface-200 hover:text-ink md:block" aria-label="Collapse sidebar" title="Collapse sidebar">
            {sidebarIcon}
          </button>
        </div>
        <div className="px-3">
          <button onClick={newChat} className={`group/new flex w-full items-center gap-3 px-3 py-2.5 text-left text-[16px] text-brand transition hover:bg-surface-200 hover:text-brand-strong ${theme.itemClass}`}>
            {theme.newChatAccent ? (
              <span aria-hidden className="-ml-0.5 grid h-[22px] w-[22px] place-items-center rounded-full transition-transform group-hover/new:rotate-90">
                <svg viewBox="0 0 16 16" width="12" height="12"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </span>
            ) : (
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden>
                <path d="M11.5 4.5H5.5a1.5 1.5 0 0 0-1.5 1.5v8.5A1.5 1.5 0 0 0 5.5 16H14a1.5 1.5 0 0 0 1.5-1.5v-6M13.6 3.4a1.4 1.4 0 0 1 2 2L10 11l-2.6.6.6-2.6 5.6-5.6z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
            <span className="text-sidebar-new-chat group-hover/new:text-sidebar-new-chat-hover">New chat</span>
          </button>
          <button onClick={() => { setSearchOpen(true); setSidebarOpen(false); }} className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-[16px] transition hover:bg-surface-200 ${theme.itemClass}`}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><circle cx="9" cy="9" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M13 13l3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            Search chats
            <kbd className="ml-auto hidden font-sans text-xs text-ink-subtle md:inline">{isMac ? "⌘K" : "Ctrl K"}</kbd>
          </button>
          <button disabled={busy || archiving !== null} onClick={() => { setArchivesOpen(true); setSidebarOpen(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[16px] hover:bg-surface-200 disabled:opacity-60">Archived chats</button>
          {archiveStatus && <p role="status" className="px-3 py-2 text-xs text-ink-muted">{archiveStatus}</p>}
          {/* Close the phone menu first, so a course launch returns to the chat, not to the open menu (#145 COURSE-9). */}
          <button onClick={() => { setSidebarOpen(false); onCourses?.(); }} className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-[16px] transition hover:bg-surface-200 disabled:opacity-50 ${theme.itemClass}`}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M2.5 7.5 10 4l7.5 3.5L10 11 2.5 7.5zM5.5 9v3.6c0 1.2 2 2.4 4.5 2.4s4.5-1.2 4.5-2.4V9M17.5 7.5v4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Courses
          </button>
          <button onClick={() => openPlugins("plugins")} aria-current={page === "plugins" ? "page" : undefined}
            className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-[16px] transition ${page === "plugins" ? "bg-surface-300" : "hover:bg-surface-200"} ${theme.itemClass}`}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden>{[[3, 3], [11, 3], [3, 11], [11, 11]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="6" height="6" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.5" />)}</svg>
            Plugins
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
          <CourseChatTree storageKey="provider-course-tree" courses={courseProjects} folders={projects[provider]} chats={(appConvs ?? []).filter(c => !archivedCourseIds.has(c.projectId ?? ''))} activeId={activeId}
            onCourse={c => selectCourse(c.id)} onSection={f => selectCourse(f.id)} onChat={c => { setProjectFilter(prev => ({ ...prev, [provider]: c.sectionFolderId ?? c.projectId })); setInput(""); setActive(c.id); setPage("chat"); setSidebarOpen(false); }}
            renamingId={renaming} onRenameCommit={renameChat} renderChatAction={c => <ChatRowMenu title={c.title || "chat"} folders={projects[provider]} folderId={c.sectionFolderId ?? c.projectId}
              onRename={() => setRenaming(c.id)} onMove={id => moveToProject(c.id, id)} onArchive={run !== null || archiving !== null ? undefined : () => archiveChat(c.id)} onDelete={() => deleteChat(c.id)} />} />
          <FolderBrowser userId={userId} standaloneOnly onOpen={folder => {
            setProjects(prev => Object.fromEntries(PROVIDERS.map(p => [p, [folder, ...prev[p].filter(f => f.id !== folder.id)]])) as Record<ProviderId, Project[]>);
            selectCourse(folder.id);
          }}/>

          {/* Chats */}
          <SidebarSection storageKey="recents" title="Chats"
            actionVisible action={filter ? <button type="button" className="rounded-lg px-2 py-1 text-xs text-ink-muted transition hover:bg-surface-300 hover:text-ink" onClick={() => selectCourse(null)}>Show all</button> : undefined}>
            <nav className="space-y-0.5" aria-label={`${theme.appName} chats`}>
              {appConvs === null && <p className="px-3 py-2 text-sm text-ink-subtle">Loading…</p>}
              {appConvs !== null && visibleConvs.length === 0 && <p className="px-3 py-2 text-sm text-ink-subtle">No chats yet.</p>}
              {visibleConvs.map((c) => (
                <div key={c.id} className={`group flex items-center transition-colors ${theme.itemClass} ${c.id === activeId ? "bg-surface-300 font-medium" : "hover:bg-surface-200"}`}>
                  {renaming === c.id ? (
                    <input autoFocus defaultValue={c.title} aria-label="Chat name" maxLength={CHAT_TITLE_MAX_CHARS}
                      onBlur={(e) => renameChat(c.id, e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setRenaming(null); }}
                      className="min-w-0 flex-1 rounded-lg bg-surface-000 px-3 py-2 text-[16px] outline-none ring-1 ring-brand" />
                  ) : (
                    <button onClick={() => { setActive(c.id); setPage("chat"); setSidebarOpen(false); }} onDoubleClick={() => setRenaming(c.id)}
                      aria-current={c.id === activeId ? "page" : undefined} className="min-w-0 flex-1 truncate px-3 py-2 text-left text-[16px]">
                      <span className="flex min-w-0 items-center gap-2"><span className="truncate">{c.title || "Untitled"}</span>{run?.key === c.id ? <RunDot state="running" /> : finished[c.id] ? <RunDot state="done" /> : null}</span>
                    </button>
                  )}
                  <div className="pr-1.5">
                    <ChatRowMenu title={c.title || "chat"} folders={projects[provider]} folderId={c.projectId ?? null}
                      onRename={() => setRenaming(c.id)} onMove={(id) => moveToProject(c.id, id)} onArchive={run !== null || archiving !== null ? undefined : () => archiveChat(c.id)} onDelete={() => deleteChat(c.id)} />
                  </div>
                </div>
              ))}
            </nav>
          </SidebarSection>
        </div>

        <div className="shrink-0 px-3 py-2">
          <UsageShortcut onClick={() => { setSidebarOpen(false); setSettingsOpen("usage"); }} />
        </div>
        {/* Phone: account at the bottom of the menu (computers have it at the bottom of the app rail) */}
        <div className="border-t border-line px-3 py-2 md:hidden">
          <AccountMenu isAdmin={isAdmin} email={email} onSettings={() => { setSidebarOpen(false); setSettingsOpen("general"); }} signOut={signOut} />
        </div>
      </aside>}
      {singleAI && sidebarOpen && <div className="fixed inset-0 z-20 bg-black/50 md:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Main */}
      <main className="relative flex min-w-0 flex-1 flex-col">
        {page === "plugins" ? (
          <>
            <div className="flex items-center gap-1 px-4 pt-2.5 md:hidden">
              <button onClick={() => setSidebarOpen(true)} className="rounded-md p-1 text-ink-muted hover:text-ink" aria-label="Open menu">
                <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden><path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
              </button>
            </div>
            {collapsed && (
              <div className="absolute left-3 top-3 z-20 hidden items-center gap-1 md:flex">
                <button onClick={() => toggleSidebar(false)} className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-200 hover:text-ink" aria-label="Open sidebar" title="Open sidebar">{sidebarIcon}</button>
              </div>
            )}
            <PluginsPage key={pluginsTab} ext={extensions} appName={theme.appName} initialTab={pluginsTab} isAdmin={isAdmin}
              onTry={(prompt) => { newChat(); setInput(prompt); }} />
          </>
        ) : (<>
        <header className="flex min-h-14 items-center gap-2 px-4 py-2.5">
          {singleAI && collapsed && (
            <div className="hidden items-center gap-1 md:flex">
              <button onClick={() => toggleSidebar(false)} className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-200 hover:text-ink" aria-label="Open sidebar" title="Open sidebar">
                {sidebarIcon}
              </button>
              <button onClick={newChat} className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-200 hover:text-ink" aria-label="New chat" title="New chat">
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M11.5 4.5H5.5a1.5 1.5 0 0 0-1.5 1.5v8.5A1.5 1.5 0 0 0 5.5 16H14a1.5 1.5 0 0 0 1.5-1.5v-6M13.6 3.4a1.4 1.4 0 0 1 2 2L10 11l-2.6.6.6-2.6 5.6-5.6z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            </div>
          )}
          {singleAI && <button onClick={() => setSidebarOpen(true)} className="rounded-md p-1 text-ink-muted hover:text-ink md:hidden" aria-label="Open menu">
            <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden><path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
          </button>}
          {readOnly && <h1 ref={titleRef} tabIndex={-1} className="min-w-0 truncate text-[16px] font-medium">{active?.title || "Untitled"}</h1>}
          {activeProject && (
            <button onClick={() => openCourse(activeProject)} title={activeProjectIsFolder ? "Folder settings and files" : "Course workspace"}
              className="flex min-w-16 items-center gap-2 rounded-full px-2 py-1.5 text-sm text-ink-muted hover:bg-surface-200 hover:text-ink sm:min-w-0 sm:px-3">
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden className="shrink-0"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.5 1.5h4.5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
              <span className="truncate">{activeProject.name}</span>
            </button>
          )}
          {/* Phones get the icon-only Export with its menu opening rightwards, so the menu stays on screen and the folder
              chip keeps room for its name. Wider screens keep the labelled button. */}
          {canExport && (
            <div className="ml-auto shrink-0">
              <div className="sm:hidden"><ExportMenu compact label="Export" options={chatOptions()} /></div>
              <div className="hidden sm:block"><ExportMenu label="Export" options={chatOptions()} align="right" /></div>
            </div>
          )}
          {singleAI && <div className={`${canExport ? "" : "ml-auto "}shrink-0 md:hidden`}>
            <AppSwitcher active={provider} dots={railDots} onOrbit={() => { cancelLaunch(); setOrbitMode(true); }} onProvider={pickProvider} />
          </div>}
        </header>

        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center px-4 pb-[12vh]">
            {activeProject && (
              <div className="mb-6 w-full max-w-3xl rounded-2xl border border-line bg-surface-100 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="shrink-0 text-ink-muted"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.5 1.5h4.5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
                  <span className="font-medium">{activeProject.name}</span>
                  <span className="text-xs text-ink-subtle">
                    {courseFiles[activeProject.id] ? `${courseFiles[activeProject.id].length} ${activeProjectIsFolder ? "folder" : "course"} file${courseFiles[activeProject.id].length === 1 ? "" : "s"}` : "Loading files…"}
                    {activeProject.instructions.trim() ? " · has instructions" : ""}
                  </span>
                  <button onClick={() => openCourse(activeProject)} className="ml-auto rounded-full border border-line-strong px-3 py-1 text-xs font-medium hover:bg-surface-300">
                    {!activeProjectIsFolder ? "Open course workspace" : courseFiles[activeProject.id]?.length ? "Manage files" : "Add folder files"}
                  </button>
                </div>
                {courseFiles[activeProject.id]?.length ? (
                  <p className="mt-1.5 truncate text-xs text-ink-subtle">Answers can cite: {courseFiles[activeProject.id].map((f) => f.name).join(", ")}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-ink-subtle">Add lecture slides, readings or assignment specs and every chat in this {activeProjectIsFolder ? "folder" : "course"} can quote them by page.</p>
                )}
              </div>
            )}
            {readOnly ? <>{olderLoadError}{olderPanel}</> : <>
            <h1 className={`mb-8 flex items-center justify-center gap-3 text-center ${theme.greetingClass}`}>
              {theme.greetingLogo && !imageMode && chatSettings.mode === "chat" && <span className="shrink-0"><ProviderLogo provider={provider} size={32} /></span>}
              <span>{imageMode ? "What should I create?" : chatSettings.mode === "quiz" ? "What should I quiz you on?" : chatSettings.mode === "hints" ? "What are you working on?" : chatSettings.mode === "explain" ? "What should I explain?" : firstName && theme.greetingFor ? theme.greetingFor(firstName, new Date().getHours()) : theme.greeting}</span>
            </h1>
            {composer}
            {!imageMode && !input.trim() && pending.length === 0 && (
              <div className="no-scrollbar -mx-4 mt-5 flex min-w-0 max-w-[100vw] gap-2 self-stretch overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0">
                {STARTERS.map((st) => (
                  <button key={st.label} type="button" className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap transition ${theme.chipClass}`}
                    onClick={() => {
                      if (st.mode) setChatSettings({ mode: st.mode });
                      if (st.upload) fileInput.current?.click();
                      setInput(st.text);
                      requestAnimationFrame(() => {
                        const el = document.querySelector<HTMLTextAreaElement>("textarea[data-composer]");
                        el?.focus();
                        el?.setSelectionRange(st.text.length, st.text.length);
                      });
                    }}>
                    <span aria-hidden className="text-[16px] leading-none">{st.icon}</span>
                    {st.label}
                  </button>
                ))}
              </div>
            )}
            </>}
          </div>
        ) : (
          <>
            <div ref={scrollRef} onScroll={onThreadScroll} className="relative flex-1 overflow-y-auto">
              <div className="chat-column chat-transcript mx-auto max-w-3xl px-4 py-6">
                {/* #146 PR 10 fix round 4: not in an old chat, which can't be sent to (every saved message is shown). */}
                {!readOnly && active && (dropped[active.id] || chatSettings.summarized) && (
                  <p className="mb-6 rounded-xl bg-surface-200 px-4 py-2.5 text-center text-xs text-ink-muted">
                    {chatSettings.summaryIncomplete ? "Some earlier messages have not been summarized yet. Full history is saved; ask again or restate any important details." : chatSettings.summarized
                      ? `This chat is long: ${currentModel?.label ?? "the model"} gets a summary of older messages plus the recent ones.`
                      : `Older messages not included — this chat is longer than ${currentModel?.label ?? "the model"} is sent at once.`}
                  </p>
                )}
                <ul className="space-y-8">
                  {thread.map((m, idx) => {
                    const model = getModel(m.modelId);
                    // Mark where the chat moved to another model, so it's clear who wrote what.
                    const prevReply = thread.slice(0, idx).reverse().find((x) => x.role === "assistant" && x.kind === "text" && x.modelId);
                    const switched = m.role === "assistant" && m.kind === "text" && model && prevReply?.modelId && prevReply.modelId !== m.modelId;
                    if (m.role === "user") {
                      return (
                        <li key={m.id} className="group flex flex-col items-end gap-2">
                          {m.attachments && m.attachments.length > 0 && (
                            <div className="flex max-w-[80%] flex-wrap justify-end gap-2">
                              {m.attachments.map((a) => <FileChip key={a.id} name={a.name} kind={a.kind} state={a.status} detail={a.error ?? undefined} onOpen={() => setPreviewFileId(a.id)} />)}
                            </div>
                          )}
                          {activeProject && (() => {
                            const unsaved = (m.attachments ?? []).filter((a) => a.status !== "failed" && a.project_id !== activeProject.id);
                            return unsaved.length > 0 && (
                              <button type="button" onClick={() => saveToCourse(m.id, unsaved.map((a) => a.id))}
                                className="text-xs font-medium text-ink-muted underline-offset-[3px] hover:text-ink hover:underline">
                                Save {unsaved.length === 1 ? "file" : `${unsaved.length} files`} to {activeProject.name}
                              </button>
                            );
                          })()}
                          {m.content && (editing?.id === m.id ? (
                            <form className={`w-full max-w-[80%] ${theme.userBubbleClass}`} onSubmit={(e) => { e.preventDefault(); const t = editing.text.trim(); setEditing(null); if (t && t !== m.content) void send(t, true, { edit: true }); }}>
                              <textarea autoFocus value={editing.text} onChange={(e) => setEditing({ id: m.id, text: e.target.value })} rows={Math.min(10, editing.text.split("\n").length + 1)} aria-label="Edit message"
                                onKeyDown={(e) => { if (e.key === "Escape") setEditing(null); if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
                                className="block w-full resize-none bg-transparent leading-relaxed outline-none" />
                              <div className="mt-2 flex justify-end gap-2">
                                <button type="button" onClick={() => setEditing(null)} className="rounded-full border border-line-strong bg-surface-000 px-3.5 py-1.5 text-sm font-medium hover:bg-surface-200">Cancel</button>
                                <button type="submit" className="rounded-full bg-brand px-3.5 py-1.5 text-sm font-medium text-on-brand">Send</button>
                              </div>
                            </form>
                          ) : (
                            <>
                              <div className={`max-w-[80%] whitespace-pre-wrap leading-relaxed ${theme.userBubbleClass}`}>{m.content}</div>
                              <div className="-mt-1 flex gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
                                <CopyAnswer text={m.content} />
                                {!readOnly && idx === thread.map((x) => x.role).lastIndexOf("user") && active && !busy && m.kind === "text" && (
                                  <button type="button" onClick={() => setEditing({ id: m.id, text: m.content })} aria-label="Edit message" title="Edit message"
                                    className="grid h-8 w-8 place-items-center rounded-lg text-ink-muted transition hover:bg-surface-200 hover:text-ink">
                                    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden><path d="M10.8 2.7l2.5 2.5L6 12.5l-3.2.7.7-3.2zM9.5 4l2.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>
                                  </button>
                                )}
                              </div>
                            </>
                          ))}
                        </li>
                      );
                    }
                    return (
                      <li key={m.id} className="msg-in relative">
                        {theme.replyAvatar && m.kind === "text" && <span aria-hidden className={`absolute -left-11 top-0.5 hidden lg:block ${m.status === "streaming" && !m.content ? "pending-spin" : ""}`}><ProviderLogo provider={provider} size={26} /></span>}
                        {switched && (
                          <div role="separator" className="mb-4 flex items-center gap-3 text-xs text-ink-subtle">
                            <span className="h-px flex-1 bg-line" />
                            Switched to {model.label} · it has the chat so far
                            <span className="h-px flex-1 bg-line" />
                          </div>
                        )}
                        {/* Like the apps, text replies carry no name tag (a model switch shows a divider above); images say which model drew them. */}
                        {(m.kind === "image" || m.modelId?.endsWith("-image")) && (
                          <div className="mb-1.5 text-xs font-medium text-ink-subtle">{imageModel?.label ?? "Image"}</div>
                        )}
                        {m.activity && m.activity.length > 0 && (
                          <FolderActivity items={m.activity} onDecide={(id, ok, edits) => { if (edits) draftEdits.current.set(id, edits); approvals.current.get(id)?.(ok); }} onRun={codeOk && !readOnly ? rerunPython : undefined} />
                        )}
                        {m.kind === "image" ? (
                          m.status === "streaming" ? (
                            <ImagePending />
                          ) : m.imageUrl ? (
                            <a href={m.imageUrl} target="_blank" rel="noreferrer" className="block w-full max-w-sm">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={m.imageUrl} alt={m.content} className="w-full rounded-2xl border border-line" />
                            </a>
                          ) : m.status === "error" ? null : (
                            <p className="text-sm text-ink-subtle">Image unavailable.</p>
                          )
                        ) : (
                          <>
                          {/* PLUGINS-8: "Always search first" was on, but no search could run. Never shown beside web sources. */}
                          {m.webSkipped && !m.sources?.some((x) => x.kind === "web") && <p className="mb-2 text-xs text-ink-muted">Web search isn&apos;t set up, so this answer didn&apos;t search the web.</p>}
                          <WebSourcesRow sources={m.sources} text={m.content} />
                          <div className={`${theme.replyClass} ${m.status === "streaming" ? "md-streaming" : ""}`} aria-busy={m.status === "streaming"}>
                            {m.content && !(m.status === "error" && m.content === STUDY_WIDGET_ERROR_TEXT) ? <Markdown text={m.content} sources={m.sources} final={m.status !== "streaming"} interaction={{
                              storageScope: `${userId}:${activeId ?? "draft"}:${m.serverReplyId ?? m.id}`,
                              legacyStorageScope: `${activeId ?? "draft"}:${idx}`,
                            }} /> : m.status === "streaming" && <PendingIndicator provider={provider} />}
                            {m.status === "partial" && <span className="ml-1 text-xs text-ink-subtle">{m.finishReason==="length"?"[Reply reached its output limit]":"[Incomplete reply]"}</span>}
                          </div>
                          </>
                        )}
                        {!readOnly && m.kind==="text" && m.status==="partial" && m.finishReason==="length" && idx===thread.length-1 && (
                          <button onClick={()=>send("Continue your previous reply from where it stopped, without repeating the completed parts.")} disabled={busy} className="mt-2 text-sm font-medium text-ink-muted underline underline-offset-[3px]">Continue reply</button>
                        )}
                        {m.kind === "text" && m.sources && m.sources.length > 0 && (
                          <SourceList sources={m.sources} />
                        )}
                        {m.toolContextCompacted && <p className="mt-2 text-xs text-ink-subtle">Large source results were shortened for this answer. The AI can read further sections as needed.</p>}
                        {m.activity && m.status !== "streaming" && <PluginSources items={m.activity} />}
                        {m.remembered && m.remembered.length > 0 && (
                          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-subtle">
                            <span className="rounded-full bg-surface-200 px-2.5 py-1 font-medium text-ink-muted">Memory updated</span>
                            <span className="min-w-0">{m.remembered.join(" · ")}</span>
                            <button type="button" onClick={() => setSettingsOpen("memory")} className="font-medium underline underline-offset-[3px] hover:text-ink">Manage</button>
                          </p>
                        )}
                        {m.kind === "text" && (m.status === "complete" || m.status === "partial") && m.content.trim() && (
                          <div className="mt-1.5 -ml-1.5 flex items-center gap-0.5">
                            <CopyAnswer text={normalizeMath(cleanAnswer(m.content, m.sources)).replace(/\s?\[[SW]\d+\]/g, "")} />
                            <SpeakButton compact id={m.id} text={cleanAnswer(m.content, m.sources)} />
                            <ExportMenu compact options={answerOptions(m, idx)} />
                            {!readOnly && idx === thread.length - 1 && m.status === "complete" && (
                              <button type="button" onClick={() => send("", true)} disabled={busy} aria-label="Regenerate" title="Regenerate"
                                className="grid h-8 w-8 place-items-center rounded-lg text-ink-muted transition hover:bg-surface-200 hover:text-ink disabled:opacity-40">
                                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M13 8a5 5 0 1 1-1.5-3.55M13 2.5v2.8h-2.8" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                              </button>
                            )}
                          </div>
                        )}
                        {m.kind === "text" && m.status === "complete" && /couldn.t find this in your course files/i.test(m.content) ? (
                          <p className="mt-3 inline-flex rounded-full bg-surface-200 px-3 py-1 text-xs font-medium text-warning">Not found in your course files</p>
                        ) : m.kind === "text" && m.status === "complete" && m.sources && m.sources.length === 0 ? (
                          <p className="mt-3 text-xs text-ink-subtle">Not from your files: this answer didn&apos;t use any passage from them.</p>
                        ) : null}
                        <RelatedQuestions questions={readOnly ? [] : relatedFor(m)} disabled={run !== null || archiving !== null} onAsk={(q) => void send(q, false, { related: true })} />
                        {m.status === "error" && (
                          <div role="alert" className="mt-2 rounded-xl border border-danger/30 bg-danger-surface p-3 text-sm text-danger">
                            {m.error ?? (m.content === STUDY_WIDGET_ERROR_TEXT ? STUDY_WIDGET_ERROR_TEXT : `${model?.label ?? "The model"} didn't respond. Your chat is saved.`)}{" "}
                            {!readOnly && m.kind === "text" && m.error?.includes("budget left") && offerCheaper && (
                              <button onClick={() => setModel(cheapest.id)} disabled={busy} className="mr-3 font-medium underline underline-offset-[3px]">
                                Switch to {cheapest.short}
                              </button>
                            )}
                            {!readOnly && m.kind === "text" && m.retryPlan !== "unknown" && <button onClick={() => void tryAgain(m)} disabled={busy || retrying} className="font-medium underline underline-offset-[3px]">Try again</button>}
                            {!readOnly && m.kind === "image" && idx === thread.length - 1 && <button onClick={() => retryImage(m)} disabled={busy} className="font-medium underline underline-offset-[3px]">Try again</button>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <div ref={bottomRef} />
              </div>
            </div>
            <div className="relative px-3 pb-1">
              {awayFromBottom && (
                <button type="button" onClick={() => toBottom()} aria-label="Scroll to bottom"
                  className="absolute -top-12 left-1/2 z-10 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full border border-line bg-surface-000 text-ink shadow-menu transition hover:bg-surface-200">
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M8 3v10m0 0-4-4m4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              )}
              {readOnly ? olderPanel : composer}
            </div>
          </>
        )}
        {singleAI ? <p className="px-4 pb-3 pt-2 text-center text-xs text-ink-muted">
          {theme.disclaimer}
          {usage && !usage.liveProviders?.includes(generationProvider) && <span className="text-ink-subtle"> Demo mode: {currentModel?.providerLabel} replies are fake until its API key is added.</span>}
        </p> : <div className="pb-3" />}
        </>)}
      </main>

      <FolderDialog
        open={folderDialog}
        link={folder}
        needsPermission={Boolean(folder) && !folderOnline}
        onClose={() => setFolderDialog(false)}
        onLinked={linkFolder}
        onReconnect={reconnectFolder}
        onDisconnect={unlinkFolder}
        approvalMode={approvalMode}
        onApprovalMode={(m) => {
          setApprovalMode(m);
          saveApprovalMode(m);
        }}
      />
      {voiceOpen && (
        <VoiceMode
          open
          onClose={closeVoice}
          appName={theme.appName}
          modelLabel={currentModel?.label}
          reply={(() => {
            const r = [...thread].reverse().find((m) => m.role === "assistant" && m.kind === "text");
            return r ? { id: r.id, content: r.content, status: r.status, error: r.error } : null;
          })()}
          onSend={sendByVoice}
          onStop={() => abortRef.current?.abort()}
          hint={activeProject?.name}
        />
      )}
      {archivesOpen && <ArchivedChats key={provider} provider={provider} onClose={() => setArchivesOpen(false)} onRestored={chat => {
        setConvs(prev => ({ ...prev, [provider]: [chat, ...(prev[provider] ?? []).filter(c => c.id !== chat.id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) }));
      }} />}
      <SearchChats open={searchOpen} onClose={() => setSearchOpen(false)} appName={theme.appName} onNew={newChat}
        chats={(appConvs ?? []).map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt }))} onOpen={(id) => { setActive(id); setPage("chat"); }} />
      <MailDialog target={mailTarget} onClose={() => setMailTarget(null)} onPicked={(files) => void attachFiles(files)} />
      <NotionDialog open={appOpen === "notion"} onClose={() => setAppOpen(null)} onPicked={(files) => void attachFiles(files)} />
      <ZoteroDialog open={appOpen === "zotero"} onClose={() => setAppOpen(null)} onPicked={(files) => void attachFiles(files)} />
      <YouTubeDialog open={appOpen === "youtube"} onClose={() => setAppOpen(null)} isGemini={provider === "google"}
        onAdd={(url) => {
          if (provider !== "google") pickProvider("google");
          setInput((prev) => (provider === "google" && prev.trim() ? `${prev.trimEnd()}\n${url}\n` : `${url}\n`));
        }} />
      <GitHubDialog open={githubOpen} onClose={() => setGithubOpen(false)} onPicked={(files) => void attachFiles(files)} />
      <OneDriveDialog open={oneDriveOpen} onClose={() => setOneDriveOpen(false)} onPicked={(files) => void attachFiles(files)} />
      <ProjectDialog
        open={projectDialog !== null}
        initial={projectDialog?.editing}
        files={projectDialog?.editing ? courseFiles[projectDialog.editing.id] : undefined}
        uploading={courseUploading.filter((u) => u.folderId === projectDialog?.editing?.id).map((u) => u.name)}
        error={folderError && folderError.folderId === (projectDialog?.editing?.id ?? NEW_FOLDER) ? folderError.text : undefined}
        onClose={() => { setProjectDialog(null); openFolderRef.current = null; setFolderError(null); }}
        onSave={saveProject}
        onDelete={projectDialog?.editing ? () => deleteProject(projectDialog.editing!.id) : undefined}
        onUpload={projectDialog?.editing ? (list) => uploadCourseFiles(projectDialog.editing!, list) : undefined}
        onDeleteFile={projectDialog?.editing ? (fid) => deleteCourseFile(projectDialog.editing!, fid) : undefined}
        onOpenFile={(id) => setPreviewFileId(id)}
      />
      <DocumentPreview fileId={previewFileId} onClose={() => setPreviewFileId(null)} />
      {notice && (
        <div role="status" className="fixed inset-x-4 bottom-6 z-50 mx-auto w-fit max-w-md rounded-2xl bg-ink px-4 py-2 text-center text-sm text-surface-000 shadow-menu">{notice}</div>
      )}
    </div>
    {settingsDialog}
    </>
  );
}
