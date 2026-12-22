import { isProvider, type ProviderId } from "@/config/models";
import { ADAPTIVE_ORBIT, ORBIT_TOOLS } from "@/config/orbit";
import { isThinkingLevel, type ThinkingLevel } from "@/config/thinking";
import { isPluginId, PLUGIN_BY_ID, pluginOfTool, type PluginId } from "@/lib/plugins/catalog";
import { parseAdaptiveRun, type AdaptiveRun } from "./adaptive-contracts";
import type { Decision } from "./voting";

/** #146 PR 6: a tool turn: one AI, the tools it was offered, and any calls the reply is waiting for. No content. */
export type ToolTurnStatus = "running" | "waiting" | "complete" | "partial" | "failed";
// files_partial (#146 PR 7a): only part of the attached files was read (passages that didn't fit, a large PDF's text
// only, opening passages only, or a file that couldn't be read).
// course_scan_unread (#146 PR 7b): a scanned course file in a course-only chat wasn't read for this question.
// Older records (without it) still parse.
export const TOOL_NOTICES = ["tools_withheld", "history_trimmed", "summary_skipped", "results_shortened", "files_partial", "course_scan_unread"] as const;
export type ToolNotice = (typeof TOOL_NOTICES)[number];
// Fix round 6: no "not_used" state. Orbit offers the AI no search tool; only "Search the web" searches.
export const SEARCH_STATES = ["ok", "empty", "failed", "unavailable", "skipped"] as const;
export type SearchState = (typeof SEARCH_STATES)[number];
// Why a saved partial reply stopped, so a reload shows the same note and Continue as the live reply (review round 2).
export const TOOL_FINISH_REASONS = ["length", "unknown"] as const;
export type ToolFinishReason = (typeof TOOL_FINISH_REASONS)[number];
/** #146 PR 7a: a file whose scanned or picture pages were only partly read (page cap or the question's $0.15). */
export type PagesRead = Readonly<{ file: string; read: readonly number[]; skipped: readonly number[] }>;
// #146 PR 8a: what the student chose for the turn. web_search: Search the web (the server searches; the AI is never
// offered a search tool). run_python: Run Python. folder: their computer folder. Older records hold [] or ["web_search"].
// #146 PR 8b: plugin: the student chose plugins (Tools → Plugins, @mention or an accepted suggestion; `plugins` lists
// them). app: this turn's files came from Add from apps (D5). Both make the chat one that stays on one AI and saves no
// memories. Older records (without them) still parse.
export const TOOL_KINDS = ["web_search", "run_python", "folder", "plugin", "app"] as const;
export type ToolKind = (typeof TOOL_KINDS)[number];
// The calls a reply can wait for: Python and the folder tools (the same names as lib/folder/tools.ts FOLDER_TOOLS,
// listed here so this client-safe file stays small; a test keeps them in step). web_search stays for older records.
export const WAITING_NAMES = ["web_search", "run_python", "list_files", "read_file", "search_files", "write_file", "edit_file", "make_folder", "move_path", "delete_path"] as const;
export type WaitingName = (typeof WAITING_NAMES)[number];
/** #146 PR 8b: a waiting call is one of WAITING_NAMES, or a tool of a plugin the turn chose (checked against `plugins`). */
export type WaitingCallName = WaitingName | (string & {});
export type ToolTurnDetails = Readonly<{
  version: typeof ORBIT_TOOLS.version; modelId: string; provider: ProviderId; demo: boolean;
  tools: readonly ToolKind[]; status: ToolTurnStatus; rounds: number;
  waiting: readonly Readonly<{ id: string; name: WaitingCallName; argsHash: string }>[];
  notices: readonly ToolNotice[]; search?: SearchState; finishReason?: ToolFinishReason;
  pagesRead?: readonly PagesRead[]; // optional: older records still parse
  steps?: string; // #146 PR 8a: a waiting reply's hash of the tool rounds already checked (lib/chat/turn.ts stepsHash)
  // #146 PR 8a (review round 1): a waiting reply's hash of the text its latest round streamed (lib/chat/turn.ts
  // roundTextHash), and the thinking level its rounds keep. Optional: older records still parse.
  textHash?: string; thinkingLevel?: ThinkingLevel;
  plugins?: readonly PluginId[]; // #146 PR 8b: the plugins the turn chose (with tools). Optional: older records still parse.
}>;
export type OrbitDetails = Decision | AdaptiveRun | ToolTurnDetails;
export const isAdaptiveDetails = (details: OrbitDetails): details is AdaptiveRun => details.version === ADAPTIVE_ORBIT.version;
export const isToolDetails = (details: OrbitDetails): details is ToolTurnDetails => details.version === ORBIT_TOOLS.version;
const STATUSES: readonly string[] = ["running", "waiting", "complete", "partial", "failed"];
const shortId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200;
const pageList = (v: unknown): v is number[] => Array.isArray(v) && v.length <= 500 && v.every(p => Number.isSafeInteger(p) && p > 0);
const HASH = /^[a-f0-9]{64}$/;
/** #146 PR 8b: a list of currently listed plugins that have tools, each once. */
const isPluginList = (v: unknown): v is PluginId[] => Array.isArray(v) && v.length <= PLUGIN_BY_ID.size && new Set(v).size === v.length &&
  v.every(id => isPluginId(id) && (PLUGIN_BY_ID.get(id)?.tools.length ?? 0) > 0);
/** A waiting call's name: Python, a folder tool, an older search, or a tool of one of the turn's chosen plugins. */
const waitingName = (name: unknown, plugins: readonly PluginId[]) => (WAITING_NAMES as readonly unknown[]).includes(name) ||
  (typeof name === "string" && plugins.includes(pluginOfTool(name) as PluginId));
const isPagesRead = (v: unknown): v is PagesRead[] => Array.isArray(v) && v.length <= 20 &&
  v.every(e => e && typeof e === "object" && shortId(e.file) && pageList(e.read) && pageList(e.skipped));

/** Strict: a malformed tool record is null, never a partial guess. */
export function parseToolDetails(value: unknown): ToolTurnDetails | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (r.plugins !== undefined && !isPluginList(r.plugins)) return null;
  const plugins = (r.plugins ?? []) as PluginId[];
  // Chosen plugins are recorded with the plugin kind, and the kind only with them.
  if (Array.isArray(r.tools) && r.tools.includes("plugin") !== plugins.length > 0) return null;
  if (r.version !== ORBIT_TOOLS.version || !shortId(r.modelId) || !isProvider(r.provider) || typeof r.demo !== "boolean" ||
    !STATUSES.includes(r.status as string) || !Number.isSafeInteger(r.rounds) || (r.rounds as number) < 0 || (r.rounds as number) > ADAPTIVE_ORBIT.maxCalls ||
    !Array.isArray(r.tools) || r.tools.length > TOOL_KINDS.length || new Set(r.tools).size !== r.tools.length || !r.tools.every(t => (TOOL_KINDS as readonly unknown[]).includes(t)) ||
    !Array.isArray(r.waiting) || r.waiting.length > 8 || !r.waiting.every(w => w && typeof w === "object" && shortId(w.id) && waitingName(w.name, plugins) && typeof w.argsHash === "string" && HASH.test(w.argsHash)) ||
    (r.steps !== undefined && (typeof r.steps !== "string" || !HASH.test(r.steps))) ||
    (r.textHash !== undefined && (typeof r.textHash !== "string" || !HASH.test(r.textHash))) || (r.thinkingLevel !== undefined && !isThinkingLevel(r.thinkingLevel)) ||
    !Array.isArray(r.notices) || r.notices.length > TOOL_NOTICES.length || !r.notices.every(n => (TOOL_NOTICES as readonly unknown[]).includes(n)) ||
    (r.search !== undefined && !(SEARCH_STATES as readonly unknown[]).includes(r.search)) ||
    (r.finishReason !== undefined && !(TOOL_FINISH_REASONS as readonly unknown[]).includes(r.finishReason)) ||
    (r.pagesRead !== undefined && !isPagesRead(r.pagesRead))) return null;
  return Object.freeze({ version: ORBIT_TOOLS.version, modelId: r.modelId, provider: r.provider, demo: r.demo, tools: Object.freeze([...r.tools]) as readonly ToolKind[],
    status: r.status as ToolTurnStatus, rounds: r.rounds as number,
    waiting: Object.freeze(r.waiting.map(w => Object.freeze({ id: w.id as string, name: w.name as WaitingCallName, argsHash: w.argsHash as string }))),
    ...(r.plugins !== undefined ? { plugins: Object.freeze([...plugins]) } : {}),
    notices: Object.freeze([...r.notices]) as readonly ToolNotice[], ...(r.search !== undefined ? { search: r.search as SearchState } : {}),
    ...(r.finishReason !== undefined ? { finishReason: r.finishReason as ToolFinishReason } : {}),
    ...(r.steps !== undefined ? { steps: r.steps as string } : {}),
    ...(r.textHash !== undefined ? { textHash: r.textHash as string } : {}), ...(r.thinkingLevel !== undefined ? { thinkingLevel: r.thinkingLevel as ThinkingLevel } : {}),
    ...(r.pagesRead !== undefined ? { pagesRead: Object.freeze((r.pagesRead as PagesRead[]).map(e => Object.freeze({ file: e.file, read: Object.freeze([...e.read]), skipped: Object.freeze([...e.skipped]) }))) } : {}) });
}

/** Client-safe version boundary: unknown/malformed records never become ballot assumptions. */
export function readOrbitDetails(value: unknown): OrbitDetails | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record.version === ADAPTIVE_ORBIT.version) { try { return parseAdaptiveRun(value); } catch { return null; } }
  if (record.version === ORBIT_TOOLS.version) return parseToolDetails(value);
  if (!["orbit-v1", "orbit-v2"].includes(record.version as string) || !isProvider(record.lead) ||
    !(record.specialist === null || isProvider(record.specialist)) || typeof record.leadModelId !== "string" ||
    !(record.specialistModelId === null || typeof record.specialistModelId === "string") || typeof record.demo !== "boolean" || typeof record.tied !== "boolean" ||
    (record.thinkingLevel !== undefined && !isThinkingLevel(record.thinkingLevel)) || !Array.isArray(record.ballots) || record.ballots.length > 4 ||
    (record.unavailableProviders !== undefined && (!Array.isArray(record.unavailableProviders) || !record.unavailableProviders.every(isProvider)))) return null;
  if (record.ballots.some(ballot => !ballot || !isProvider(ballot.voter) || !isProvider(ballot.nominee) || typeof ballot.collaborate !== "boolean" || !(ballot.specialist === null || isProvider(ballot.specialist)))) return null;
  return value as Decision;
}
