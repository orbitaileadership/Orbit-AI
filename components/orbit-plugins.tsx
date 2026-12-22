"use client";

import { useState, type ReactNode } from "react";
import { pickFromGoogleDrive } from "@/lib/connectors/google-drive";
import { ConnectorError } from "@/lib/connectors/types";
import { PLUGIN_BY_ID, PLUGINS, type PluginId, type PluginInfo } from "@/lib/plugins/catalog";
import { pluginConfigured } from "@/lib/plugins/connect";
import type { Extensions } from "@/lib/plugins/state";
import { AppLogo } from "./app-logos";
import { appSources, type AppDialog } from "./app-sources";
import { NotionDialog, Shell, ZoteroDialog } from "./connector-dialogs";
import { GitHubDialog } from "./github-dialog";
import { MailDialog, type MailTarget } from "./mail-dialog";
import { OneDriveDialog } from "./onedrive-dialog";

// #146 PR 8b: plugins, skills and connected apps in Orbit. Suggest-only: a switched-on plugin alone adds nothing to an
// Orbit question. The student chooses plugins under Tools → Plugins (this chat), with an @mention (this message), or by
// accepting "Use <app> for this?" (this message). The server checks every choice; it never takes tool definitions from
// the browser. Skills (switched on in the Plugins page) go with every Orbit question except in quiz chats.

export const ORBIT_PLUGIN_TEXT = {
  item: "Plugins",
  none: "None",
  chooser: "Plugins for this chat",
  chooserHint: "Orbit uses a plugin only when you choose it here, @mention it, or accept a suggestion.",
  noneInstalled: "No plugins with tools are installed and connected yet.",
  openPage: "Open Plugins page",
  done: "Done",
  apps: "Add from apps",
  appsHint: "Files from Drive, OneDrive, GitHub, mail, calendars, Notion or Zotero",
  suggestion: (name: string) => `Use ${name} for this?`,
  once: (name: string) => `${name}: this message`,
  removeOnce: (name: string) => `Don't use ${name} for this message`,
  chip: (name: string) => `Plugin: ${name}`,
  remove: (name: string) => `Stop using ${name} in this chat`,
  using: (name: string) => `Using ${name}…`,
  quiz: "Plugins and Add from apps aren't available in quiz chats. Turn plugins off in Tools.",
  // Reviewer round 9 (R9-1): a chat that has used plugins or apps stays private, so turning plugins off doesn't help.
  quizUsed: "Quiz me isn't available in chats that have used plugins or Add from apps.",
  // Second-model note 1: Try again on a turn that saved no reply goes without plugins (the server refuses them there).
  retryNoPlugins: "Trying again without plugins. Send your question again to use them.",
  retryNoPluginsOrTools: "Trying again without plugins, Run Python or the folder. Send your question again to use them.",
  courseOnly: "Plugins can't be used with Only my course material. Turn one of them off and send again.",
  courseOff: "Plugins are off while Only my course material is on.",
  voice: "Voice isn't available while a plugin is chosen, or in a chat that has used plugins or apps.",
  noRoomName: "Plugins",
  pageBack: "Back to chat",
} as const;

/**
 * What Orbit gets from the app's one plugin store (app/chat/chat-app.tsx useExtensions, claimed for this student first,
 * #153): the installed plugins, the switched-on skills, and the existing Plugins page to show inside Orbit.
 */
export type OrbitExtensions = {
  ext: Extensions;
  skills: readonly { name: string; description: string; instructions: string }[];
  page: (o: { tab: "plugins" | "skills"; onTry: (prompt: string) => void }) => ReactNode;
};

/** Pure: installed plugins that have tools and are set up here, in catalog order (the order Tools lists them). */
export function orbitPluginOptions(ext: Extensions): PluginInfo[] {
  return PLUGINS.filter((p) => p.tools.length > 0 && pluginConfigured(p) && ext.plugins.some((x) => x.id === p.id));
}

// The free rule: words that clearly ask for one app. Only a suggestion; nothing runs until the student accepts.
const RULES: Partial<Record<PluginId, RegExp>> = {
  "google-calendar": /\b(?:my calendar|google calendar|what'?s (?:due|on)|due (?:this|next) week|my (?:schedule|events?)|am i free)\b/i,
  "outlook-calendar": /\b(?:my calendar|outlook calendar|what'?s (?:due|on)|due (?:this|next) week|my (?:schedule|events?)|am i free)\b/i,
  gmail: /\b(?:my (?:e-?mails?|inbox)|gmail|emails? (?:from|to|about))\b/i,
  outlook: /\b(?:my (?:e-?mails?|inbox)|outlook|emails? (?:from|to|about))\b/i,
  "google-drive": /\b(?:my (?:google )?drive|google drive|google docs?)\b/i,
  onedrive: /\b(?:onedrive|one drive)\b/i,
  github: /\b(?:github|my repo(?:sitory)?|pull requests?)\b/i,
  notion: /\bnotion\b/i,
  zotero: /\b(?:zotero|my (?:library|references))\b/i,
  wikipedia: /\bwikipedia\b/i,
  arxiv: /\barxiv\b/i,
  "semantic-scholar": /\b(?:semantic scholar|well-cited papers?|academic papers? (?:on|about))\b/i,
  crossref: /\b(?:crossref|doi:?\s*10\.\d+)\b/i,
};

/**
 * Pure: the one "Use <app> for this?" to show, or null. Only a switched-on plugin (installed, set up, with tools) that
 * the student hasn't chosen yet, and whose rule clearly matches; with several, the first in Tools order.
 */
export function suggestPlugin(i: { input: string; options: readonly PluginInfo[]; enabled: readonly PluginId[]; chosen: readonly PluginId[]; disabled?: boolean }): PluginId | null {
  const text = i.input.trim();
  if (!text || i.disabled) return null;
  return i.options.find((p) => i.enabled.includes(p.id) && !i.chosen.includes(p.id) && RULES[p.id]?.test(text))?.id ?? null;
}

/**
 * Pure: the one suggestion shown. Python and search keep 8a's order (composerSuggestion); "Use <app> for this?" shows
 * only when neither does, so a message never shows two.
 */
export const withPluginSuggestion = (shown: "python" | "search" | null, plugin: PluginId | null): "python" | "search" | "plugin" | null => shown ?? (plugin ? "plugin" : null);

/**
 * Pure (#146 PR 8b fix round 1): whether Tools → Plugins and the @ list are offered: never in a quiz chat, and not while
 * Only my course material is on (the server refuses plugins there, so they aren't offered only to be refused on send).
 */
export const pluginsOffered = (i: { quiz: boolean; courseOnly: boolean }) => !i.quiz && !i.courseOnly;

/**
 * Pure: why Quiz me is disabled for plugins, or null. A chat that has used plugins or Add from apps can't become a quiz
 * chat at all; plugins chosen but not yet used can be turned off in Tools.
 */
export function pluginQuizBlock(i: { used: boolean; chosen: boolean }): string | null {
  return i.used ? ORBIT_PLUGIN_TEXT.quizUsed : i.chosen ? ORBIT_PLUGIN_TEXT.quiz : null;
}

/** Pure: the note for Try again on a turn that saved no reply when plugins are chosen (they aren't sent), or null. */
export function retryPluginNote(i: { noReply: boolean; plugins: boolean; tools: boolean }): string | null {
  if (!i.noReply || !i.plugins) return null;
  return i.tools ? ORBIT_PLUGIN_TEXT.retryNoPluginsOrTools : ORBIT_PLUGIN_TEXT.retryNoPlugins;
}

/** Pure: true for a retry note that should go once the retry has ended. */
export const isRetryPluginNote = (note: string) => note === ORBIT_PLUGIN_TEXT.retryNoPlugins || note === ORBIT_PLUGIN_TEXT.retryNoPluginsOrTools;

/** Pure: the plugins a send carries: the chat's, the @mentions and an accepted suggestion, each once, in Tools order. */
export function pluginsForSend(i: { chat: readonly PluginId[]; mentions: readonly PluginId[]; once: PluginId | null; options: readonly PluginInfo[]; blocked?: boolean }): { plugins: PluginId[]; mentions: PluginId[] } {
  if (i.blocked) return { plugins: [], mentions: [] };
  const wanted = new Set([...i.chat, ...i.mentions, ...(i.once ? [i.once] : [])]);
  const plugins = i.options.filter((p) => wanted.has(p.id)).map((p) => p.id);
  return { plugins, mentions: i.mentions.filter((m) => plugins.includes(m)) };
}

/** Pure: the status line while a plugin call runs ("Using Gmail…"); null for any other phase. */
export function pluginPhaseText(phase: string): string | null {
  const id = phase.startsWith("tool_plugin:") ? phase.slice("tool_plugin:".length) : "";
  const name = PLUGIN_BY_ID.get(id as PluginId)?.name;
  return name ? ORBIT_PLUGIN_TEXT.using(name) : null;
}

/** Pure: a refusal that names plugins when the send carried them (else null: the 8a text stands). */
export function pluginErrorText(code: unknown, pluginsOn: boolean): string | null {
  if (!pluginsOn) return null;
  return code === "tools_quiz_chat" ? ORBIT_PLUGIN_TEXT.quiz : code === "course_only_tools" ? ORBIT_PLUGIN_TEXT.courseOnly : code === "voice_tools" ? ORBIT_PLUGIN_TEXT.voice : null;
}

/** "Use <app> for this?" (44px). Accepting uses the plugin for this message only; focus stays in the box. */
export function PluginSuggestion({ plugin, onAccept }: { plugin: PluginId; onAccept: () => void }) {
  const name = PLUGIN_BY_ID.get(plugin)?.name ?? plugin;
  return <button type="button" onClick={onAccept} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-200 px-3 text-sm font-medium text-ink transition hover:bg-surface-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
    <AppLogo id={plugin} size={16} />
    {ORBIT_PLUGIN_TEXT.suggestion(name)}
  </button>;
}

/** Tools → Plugins: which installed, connected plugins this chat may use, and a way to open the Plugins page. */
export function OrbitPluginChooser({ open, options, chosen, onChange, onOpenPage, onClose }: {
  open: boolean; options: readonly PluginInfo[]; chosen: readonly PluginId[]; onChange: (ids: PluginId[]) => void; onOpenPage: () => void; onClose: () => void;
}) {
  return (
    <Shell open={open} onClose={onClose} title={ORBIT_PLUGIN_TEXT.chooser} size="short">
      <p className="mt-1 text-sm text-ink-muted">{ORBIT_PLUGIN_TEXT.chooserHint}</p>
      <ul className="mt-3 max-h-[50dvh] space-y-1 overflow-y-auto" aria-label={ORBIT_PLUGIN_TEXT.chooser}>
        {options.map((p) => {
          const on = chosen.includes(p.id);
          return <li key={p.id}>
            <button type="button" role="checkbox" aria-checked={on} onClick={() => onChange(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id])}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <AppLogo id={p.id} size={24} framed />
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-ink">{p.name}</span><span className="block truncate text-sm text-ink-muted">{p.tagline}</span></span>
              <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${on ? "border-brand bg-brand text-on-brand" : "border-line-strong"}`}>{on ? "✓" : ""}</span>
            </button>
          </li>;
        })}
        {!options.length && <li className="px-3 py-2 text-sm text-ink-muted">{ORBIT_PLUGIN_TEXT.noneInstalled}</li>}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={onOpenPage} className="min-h-11 rounded-full border border-line-strong px-4 text-sm font-medium hover:bg-surface-300">{ORBIT_PLUGIN_TEXT.openPage}</button>
        <button type="button" onClick={onClose} className="ml-auto min-h-11 rounded-full bg-brand px-5 text-sm font-medium text-on-brand">{ORBIT_PLUGIN_TEXT.done}</button>
      </div>
    </Shell>
  );
}

/**
 * Tools → Add from apps: the four chats' sources and pickers, without YouTube (D6). A picked file is uploaded like
 * any attachment by `onPicked`; Orbit marks it as an app file (D5: an app use, so no automatic memories).
 */
export function OrbitAppsPicker({ open, onClose, onPicked, onError }: { open: boolean; onClose: () => void; onPicked: (files: File[]) => void; onError: (text: string) => void }) {
  const [dialog, setDialog] = useState<AppDialog | null>(null);
  const [mail, setMail] = useState<MailTarget>(null);
  const pick = (go: () => void) => { onClose(); go(); };
  const sources = appSources({
    open: (d) => pick(() => setDialog(d)), mail: (t) => pick(() => setMail(t)), youtube: false,
    googleDrive: () => pick(() => void pickFromGoogleDrive(onError).then((files) => { if (files.length) onPicked(files); })
      .catch((e) => onError(e instanceof ConnectorError ? e.message : "Couldn't open Google Drive. Try again."))),
  });
  return <>
    <Shell open={open} onClose={onClose} title={ORBIT_PLUGIN_TEXT.apps} size="short">
      <div className="mt-2 max-h-[60dvh] overflow-y-auto">
        {(["Files", "Mail & calendar", "Notes & research"] as const).map((g) => {
          const apps = sources.filter((c) => c.group === g);
          return apps.length ? <div key={g}>
            <p className="px-3 pb-1 pt-2 text-sm font-medium text-ink-muted">{g}</p>
            {apps.map((c) => (
              <button key={c.id} type="button" disabled={Boolean(c.setup)} title={c.setup} onClick={c.onPick}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-60">
                <AppLogo id={c.id} />
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-ink">{c.name}</span><span className="block text-sm text-ink-muted">{c.setup ? "Coming soon" : c.hint}</span></span>
              </button>
            ))}
          </div> : null;
        })}
      </div>
    </Shell>
    <MailDialog target={mail} onClose={() => setMail(null)} onPicked={onPicked} />
    <NotionDialog open={dialog === "notion"} onClose={() => setDialog(null)} onPicked={onPicked} />
    <ZoteroDialog open={dialog === "zotero"} onClose={() => setDialog(null)} onPicked={onPicked} />
    <GitHubDialog open={dialog === "github"} onClose={() => setDialog(null)} onPicked={onPicked} />
    <OneDriveDialog open={dialog === "onedrive"} onClose={() => setDialog(null)} onPicked={onPicked} />
  </>;
}

/**
 * #146 PR 8b fix round 1: focus the Plugins page's Back button once the dialog that opened it (Settings, Tools →
 * Plugins) has closed. Closing a modal dialog puts focus back on its opener, and Settings does it again in its close
 * handler, so this focuses on the next task and once more just after the next dialog close within a second. Returns a
 * function that stops waiting.
 */
export function focusAfterDialogClose(doc: Pick<Document, "addEventListener" | "removeEventListener">, focus: () => void,
  later: (run: () => void, ms: number) => unknown = (run, ms) => setTimeout(run, ms)): () => void {
  const onClose = () => { later(focus, 0); };
  const stop = () => doc.removeEventListener("close", onClose, { capture: true });
  doc.addEventListener("close", onClose, { capture: true, once: true });
  later(focus, 0);
  later(stop, 1000);
  return stop;
}

/**
 * The Plugins page inside Orbit (#145 PLUGINS-7, COURSE-7): the same page as the four chats, with Back returning to the
 * same Orbit chat. "Try asking" puts the prompt in a new Orbit chat's message box (onTry), never a provider chat.
 */
export function OrbitPluginsPane({ page, tab, onBack, onTry }: { page: OrbitExtensions["page"]; tab: "plugins" | "skills"; onBack: () => void; onTry: (prompt: string) => void }) {
  return <section aria-label="Plugins and skills" className="flex min-h-0 flex-1 flex-col">
    <div className="px-3 pb-1 sm:px-4">
      <button type="button" data-orbit-plugins-back autoFocus onClick={onBack} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-muted hover:bg-surface-200 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
        <span aria-hidden>‹</span>{ORBIT_PLUGIN_TEXT.pageBack}
      </button>
    </div>
    {page({ tab, onTry })}
  </section>;
}
