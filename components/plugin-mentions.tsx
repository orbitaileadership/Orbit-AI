"use client";

import { PLUGIN_BY_ID, type PluginId, type PluginInfo } from "@/lib/plugins/catalog";
import { AppLogo } from "./app-logos";

// @-mentions: "@GitHub" in the message box makes the AI use that plugin for this message. Moved unchanged from the four
// chats (app/chat/chat-app.tsx) by #146 PR 8b so Orbit uses the same logic, menu and chips. `touch` (Orbit) only makes
// the chips 44px tall; the four chats render exactly as before. Fix round 1 added option ids and mentionAria (the
// highlighted option for screen readers), used by both screens.

export type Mention = { query: string; at: number; index: number };

/** Pure: the "@word" being typed just before the caret, or null. */
export function mentionAt(value: string, caret: number): Mention | null {
  const before = value.slice(0, caret);
  const m = /(^|\s)@([\w-]{0,30})$/.exec(before);
  return m ? { query: m[2].toLowerCase(), at: before.length - m[2].length - 1, index: 0 } : null;
}

/** Pure: the installed plugins the typed "@word" matches, not already chosen. */
export function mentionOptions(installed: readonly PluginInfo[], chosen: readonly PluginId[], mention: Mention | null): PluginInfo[] {
  return mention ? installed.filter((p) => !chosen.includes(p.id) && (p.name.toLowerCase().replace(/\s+/g, "").includes(mention.query.replace(/-/g, "")) || p.id.includes(mention.query))) : [];
}

/** Pure: the message with the typed "@word" removed (the plugin becomes a chip). */
export const withoutMention = (text: string, mention: Mention) =>
  (text.slice(0, mention.at) + text.slice(mention.at + 1 + mention.query.length)).replace(/\s{2,}/g, " ");

/**
 * Pure: what an arrow, Enter, Tab or Escape does while the list is open: "pick" the highlighted plugin, move the
 * highlight, "close" the list, or null (the key does what it normally does).
 */
export function mentionKey(key: string, mention: Mention | null, count: number): { pick: number } | { index: number } | "close" | null {
  if (mention && count) {
    if (key === "ArrowDown" || key === "ArrowUp") return { index: (mention.index + (key === "ArrowDown" ? 1 : -1) + count) % count };
    if (key === "Enter" || key === "Tab") return { pick: mention.index };
  }
  return mention && key === "Escape" ? "close" : null;
}

/** #146 PR 8b fix round 1: the id of an option in the list, for the message box's aria-activedescendant. */
export const mentionOptionId = (listId: string, id: PluginId) => `${listId}-${id}`;

/**
 * Pure (#146 PR 8b fix round 1): what the message box tells a screen reader while the list is open: which list it
 * controls and which option is highlighted (the options aren't focused; focus stays in the box). Nothing when closed.
 */
export function mentionAria(listId: string, mention: Mention | null, options: readonly PluginInfo[]): { "aria-controls"?: string; "aria-autocomplete"?: "list"; "aria-activedescendant"?: string } {
  if (!mention) return {};
  const on = options[mention.index];
  return { "aria-controls": listId, "aria-autocomplete": "list", ...(on ? { "aria-activedescendant": mentionOptionId(listId, on.id) } : {}) };
}

export function MentionMenu({ mention, options, installedCount, onPick, onBrowse, listId = "plugin-mentions" }: {
  mention: Mention; options: readonly PluginInfo[]; installedCount: number; onPick: (id: PluginId) => void; onBrowse: () => void; listId?: string;
}) {
  return (
    <div id={listId} role="listbox" aria-label="Plugins" className="model-menu absolute bottom-full left-0 z-40 mb-2 w-72 rounded-2xl border border-line bg-composer p-1.5 shadow-menu">
      <p className="px-3 pb-1 pt-1.5 text-xs font-medium text-ink-subtle">Use a plugin</p>
      {options.map((p, i) => (
        <button key={p.id} id={mentionOptionId(listId, p.id)} type="button" role="option" aria-selected={i === mention.index} onMouseDown={(e) => { e.preventDefault(); onPick(p.id); }}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${i === mention.index ? "bg-surface-300" : "hover:bg-surface-200"}`}>
          <AppLogo id={p.id} size={24} framed />
          <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{p.name}</span><span className="block truncate text-xs text-ink-subtle">{p.tagline}</span></span>
        </button>
      ))}
      {options.length === 0 && (
        <button type="button" onMouseDown={(e) => { e.preventDefault(); onBrowse(); }} className="block w-full rounded-xl px-3 py-2 text-left text-sm text-ink-muted hover:bg-surface-200">
          {installedCount ? "No matching plugin." : "No plugins installed yet."} <span className="font-medium text-ink underline underline-offset-[3px]">Browse plugins</span>
        </button>
      )}
    </div>
  );
}

export function MentionChips({ mentions, onRemove, touch = false }: { mentions: readonly PluginId[]; onRemove: (id: PluginId) => void; touch?: boolean }) {
  if (!mentions.length) return null;
  return (
    <div className="mb-1.5 flex flex-wrap gap-1.5">
      {mentions.map((id) => (
        <button key={id} type="button" onClick={() => onRemove(id)} aria-label={`Stop using ${PLUGIN_BY_ID.get(id)?.name}`}
          className={touch ? "flex min-h-11 items-center gap-1.5 rounded-full bg-surface-300 py-1 pl-1.5 pr-2.5 text-sm font-medium text-ink" : "flex items-center gap-1.5 rounded-full bg-surface-300 py-1 pl-1.5 pr-2.5 text-xs font-medium text-ink"}>
          <AppLogo id={id} size={16} /> {PLUGIN_BY_ID.get(id)?.name} <span aria-hidden className="text-ink-subtle">✕</span>
        </button>
      ))}
    </div>
  );
}
