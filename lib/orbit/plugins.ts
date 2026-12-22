import { isUuid } from "@/lib/api";
import { isPluginId, PLUGIN_BY_ID, type PluginId } from "@/lib/plugins/catalog";

// #146 PR 8b: what an Orbit request may say about plugins and connected apps. Pure; the route checks every field with
// these before any read, write or charge, and the engine (lib/chat/turn.ts) offers only these plugins' tool
// definitions, from the catalog, never from the browser.

/** A plugin Orbit can offer: listed in the catalog, with tools (so never YouTube, and never the removed Wolfram|Alpha). */
export const orbitPlugin = (id: unknown): id is PluginId => isPluginId(id) && (PLUGIN_BY_ID.get(id)?.tools.length ?? 0) > 0;

/**
 * The plugins the student chose for this message (Tools → Plugins for the chat, an @mention, or an accepted "Use <app>
 * for this?"). Absent → none. Anything else that isn't a list of distinct plugins with tools is malformed (null), so a
 * stale "wolfram" or a "youtube" is refused (400), never dropped or offered.
 */
export function orbitPluginChoice(value: unknown): PluginId[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > PLUGIN_BY_ID.size || new Set(value).size !== value.length || !value.every(orbitPlugin)) return null;
  return [...value];
}

/** The @mentioned plugins: each one of the chosen plugins (null otherwise). */
export function orbitMentionChoice(value: unknown, plugins: readonly PluginId[]): PluginId[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || new Set(value).size !== value.length || !value.every(id => orbitPlugin(id) && plugins.includes(id))) return null;
  return [...value];
}

/**
 * D5: the files on this message that came from Add from apps (their IDs, each one of the message's attachments). The
 * browser can only make the turn stricter with this (an app use: one AI, no memories), never looser. null = malformed.
 */
export function appFileChoice(value: unknown, attachmentIds: readonly string[]): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.length || new Set(value).size !== value.length || !value.every(id => isUuid(id) && attachmentIds.includes(id))) return null;
  return [...value];
}

/** The no-room note for the AI (Orbit only): it names what the student turned on, plugins by name. */
export function orbitWithheldNote(on: { python: boolean; folder: boolean; plugins: readonly PluginId[] }) {
  const names = [...(on.python ? ["Run Python"] : []), ...(on.folder ? ["their folder"] : []), ...on.plugins.map(id => PLUGIN_BY_ID.get(id)?.name ?? id)];
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0] ?? "tools";
  return `The student turned on ${list}, but there wasn't room within this question's limit to use tools, so none are available for this answer. Say so in one sentence, and answer as well as you can without them.`;
}
