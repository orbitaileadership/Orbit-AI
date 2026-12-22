import { previewFor, type Activity } from "@/components/folder-activity";
import type { RunFile, RunResult } from "@/lib/code/runner";
import type { ApprovalMode, ToolOutcome } from "@/lib/folder/browser-fs";
import type { StepResult } from "@/lib/folder/run";
import { describeCall, isFolderTool, isWriteTool } from "@/lib/folder/tools";
import type { ToolCall } from "@/lib/providers/types";
import { pluginOfTool, type PluginId } from "@/lib/plugins/catalog";
import type { PluginResult } from "@/lib/plugins/run";
import { runPluginCall } from "@/lib/plugins/step";

// Reading one turn's response in the browser (#146 PR 6, moved from app/chat/chat-app.tsx).
// The four chats keep their own outer loop (app/chat/chat-app.tsx): when the model asks for tools, the screen runs
// them and sends the results back to continue the same reply. Search is only passed on: the server runs it and never
// accepts results from the browser.
// #146 PR 8a: the Orbit screen runs its Python and folder rounds through runToolStep below. Orbit never offers the AI a
// search tool, so its screen never sends the search step.

/** One line of a turn's newline-delimited JSON response. */
export type TurnEvent = { t?: string; [key: string]: unknown };
/** The model asked for tools and is waiting for their results. */
export type ToolTurn = { replyId: string; text: string; calls: ToolCall[] };

/** Read one response to the end, passing every event on. Returns the tool round the model asked for, if any. */
export async function readTurn(body: ReadableStream<Uint8Array>, onEvent: (ev: TurnEvent) => void): Promise<ToolTurn | null> {
  let toolTurn: ToolTurn | null = null;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      if (!line.trim()) continue;
      const ev = JSON.parse(line) as TurnEvent;
      if (ev.t === "tool_calls") toolTurn = { replyId: ev.replyId as string, text: (ev.text as string | undefined) ?? "", calls: (ev.calls as ToolCall[] | undefined) ?? [] };
      else onEvent(ev);
    }
  }
  return toolTurn;
}

/** What the activity line says while the server runs a search the model asked for. */
export const SEARCH_STEP_DETAIL = "Request sent; the server will supply search results.";

/** The search step: a placeholder only. The next authenticated round performs the search and replaces it. */
export function searchStepResult(call: ToolCall): StepResult {
  return { id: call.id, name: call.name, output: "Search requested. Await server-provided results.", status: "ok" };
}

/** #146 PR 8a: what a tool step needs from the screen that runs it. Python and the folder are optional: a call to a tool
 * the screen doesn't have comes back as an error result (never run), and the server refuses calls it didn't offer. */
export type ToolStepDeps = {
  signal: AbortSignal;
  /** Show or update the call's line under the reply (the four chats' activity component). */
  activity: (id: string, base: Activity, patch: Partial<Activity>) => void;
  /** A unique id for a call's activity line. */
  newId: (call: ToolCall) => string;
  /** Runs the program in the browser sandbox (lib/code/runner.ts) with the chat's data files. */
  python?: (code: string, signal: AbortSignal) => Promise<{ result: RunResult; missing: string[] }>;
  /** The student's connected folder (lib/folder/browser-fs.ts runFolderTool), and their "Don't ask for edits" choice. */
  folder?: { run: (name: string, args: Record<string, unknown>, dryRun: boolean) => Promise<ToolOutcome>; approvalMode: ApprovalMode; onDenied?: () => void };
  /**
   * #146 PR 8b: the plugins the student chose for this send, run with their own sign-in (lib/plugins/run.ts). A call to
   * any other plugin's tool is an error result, never run. `edits` reads the student's changes to a confirmation card.
   */
  plugin?: { ids: readonly PluginId[]; run: (name: string, args: Record<string, unknown>) => Promise<PluginResult>; edits: (id: string) => Record<string, string> | undefined };
  /** Waits for the student's Apply / Skip on a change; false when they decline or Stop is pressed. */
  approve: (id: string, signal: AbortSignal) => Promise<boolean>;
  /** Python's result for the AI (lib/code/runner.ts resultForModel). */
  resultForModel: (r: RunResult) => string;
};

export const STOPPED_OUTPUT = "Stopped by the student.";
export const DECLINED_OUTPUT = "The student declined this change. Don't try it again; ask what they'd like instead.";

/**
 * #146 PR 8a: run one round of the AI's tool calls in the browser, in order. Python runs in the sandbox (nothing to
 * approve). Folder reads run straight away; a change is checked first (dry run), then waits for the student's Apply or
 * Skip, unless they chose "Don't ask for edits" (a delete always asks). A declined change is told to the AI as declined
 * and nothing is written. After Stop, the remaining calls come back as stopped.
 */
export async function runToolStep(calls: readonly ToolCall[], deps: ToolStepDeps): Promise<StepResult[]> {
  const results: StepResult[] = [];
  for (const c of calls) {
    const id = deps.newId(c);
    const base: Activity = { id, name: c.name, label: describeCall(c.name, c.args), status: "running" };
    const set = (patch: Partial<Activity>) => deps.activity(id, base, patch);
    const fail = (error: string) => {
      set({ status: "error", detail: error, preview: undefined });
      results.push({ id: c.id, name: c.name, output: `Error: ${error}`, status: "error" });
      if (/didn't allow access/.test(error)) deps.folder?.onDenied?.();
    };
    if (deps.signal.aborted) { results.push({ id: c.id, name: c.name, output: STOPPED_OUTPUT, status: "declined" }); continue; }
    if (c.name === "run_python" && deps.python) {
      const src = typeof c.args.code === "string" ? c.args.code : "";
      set({ status: "running", code: src });
      const { result: r, missing } = await deps.python(src, deps.signal);
      set({ status: r.ok ? "ok" : "error", stdout: [r.stdout, r.stderr].filter((x) => x.trim()).join("\n").trim(), detail: r.error ?? undefined, outputs: r.files });
      const note = missing.length ? `\n\nCouldn't load these data files: ${missing.join(", ")}.` : "";
      results.push({ id: c.id, name: c.name, output: deps.resultForModel(r) + note, status: r.ok ? "ok" : "error" });
      continue;
    }
    const plugin = deps.plugin, app = pluginOfTool(c.name);
    if (app && plugin?.ids.includes(app)) {
      // #146 PR 8b: the same plugin step as the four chats: actions wait for the student's OK; Connect when signed out.
      results.push(await runPluginCall(c, { set, run: plugin.run, wait: () => deps.approve(id, deps.signal), edits: () => plugin.edits(id) }));
      continue;
    }
    const folder = deps.folder;
    if (!isFolderTool(c.name) || !folder) { fail(!folder && isFolderTool(c.name) ? "No folder is connected." : `Unknown tool ${c.name}.`); continue; }
    set({ status: "running" });
    if (isWriteTool(c.name)) {
      const check = await folder.run(c.name, c.args, true);
      if (!check.ok) { fail(check.error); continue; }
      const autoApprove = folder.approvalMode === "edits" && c.name !== "delete_path";
      if (!autoApprove) set({ status: "waiting", detail: check.output, preview: previewFor(c.name, c.args) });
      const approved = autoApprove || await deps.approve(id, deps.signal);
      if (!approved) {
        set({ status: "declined", preview: undefined, detail: undefined });
        results.push({ id: c.id, name: c.name, output: deps.signal.aborted ? STOPPED_OUTPUT : DECLINED_OUTPUT, status: "declined" });
        continue;
      }
      set({ status: "running", preview: undefined, detail: undefined });
    }
    const out = await folder.run(c.name, c.args, false);
    if (out.ok) { set({ status: "ok" }); results.push({ id: c.id, name: c.name, output: out.output, status: "ok" }); }
    else fail(out.error);
  }
  return results;
}

/** #146 PR 8a: the student's own data files for Python (/data), downloaded once per reply through /api/files (owner-checked). */
export async function loadDataFiles(files: readonly { id: string; name: string }[], cache: Map<string, RunFile>, signal: AbortSignal,
  download: (id: string, signal: AbortSignal) => Promise<ArrayBuffer | null>): Promise<{ files: RunFile[]; missing: string[] }> {
  const out: RunFile[] = [], missing: string[] = [];
  for (const f of files) {
    let got = cache.get(f.id);
    if (!got) {
      const bytes = await download(f.id, signal);
      if (!bytes) { missing.push(f.name); continue; }
      got = { name: f.name, bytes };
      cache.set(f.id, got);
    }
    out.push({ name: got.name, bytes: got.bytes.slice(0) }); // the worker takes its own copy
  }
  return { files: out, missing };
}

/** #146 PR 8a: one of the student's own stored files, through /api/files (owner-checked); null if it can't be read or is too big for /data. */
export async function downloadDataFile(id: string, signal: AbortSignal, maxBytes: number): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(`/api/files/${id}`, { signal });
    if (!res.ok) return null;
    const { url, size } = (await res.json()) as { url: string; size?: number };
    if (size && size > maxBytes) return null;
    const file = await fetch(url, { signal });
    return file.ok ? await file.arrayBuffer() : null;
  } catch {
    return null;
  }
}
