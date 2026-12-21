import { getModel, type ModelOption, type ProviderId } from "@/config/models";
import { ORBIT_TOOLS } from "@/config/orbit";
import { supportsThinkingLevel, type ThinkingLevel } from "@/config/thinking";

// #146 PR 6: one free rule decides whether an Orbit question is a plain turn or a search tool turn (Noah's
// December 20 decision 5). No AI call. It runs in the server; the screen uses the same function only to show the
// privacy line before sending. The rule will miss some questions; "Search the web" in the Tools button forces it.

export type ToolRoute = { kind: "plain" } | { kind: "search"; forced: boolean };

// A link, an explicit ask, or something recent or checkable.
const LINK = /\bhttps?:\/\/\S+|\bwww\.\S+\.\S+/i;
const ASK = /\b(look (?:it |this |that )?up|search (?:for|the web|online|the internet)|search\b|google (?:it|this)|find (?:me )?(?:sources|articles|references|links)|browse|on the web|online sources?|cite sources)\b/i;
const RECENT = /\b(this (?:week|month|year|semester|term|weekend)|today|tonight|tomorrow|yesterday|latest|newest|recent(?:ly)?|current(?:ly)?|right now|news|breaking|up[- ]to[- ]date|as of|(?:19|20)\d{2})\b/i;

/** Pure: plain turn, or a search turn. `web` is the student's "Search the web" choice, sent with the message. */
export function orbitToolRoute(i: { content: string; web?: boolean }): ToolRoute {
  if (i.web === true) return { kind: "search", forced: true };
  const text = i.content.replace(/`[^`]*`/g, " "); // code the student pasted isn't a request to search
  return LINK.test(text) || ASK.test(text) || RECENT.test(text) ? { kind: "search", forced: false } : { kind: "plain" };
}

/** What the company behind each AI is called in the privacy line. */
export const COMPANY: Record<ProviderId, string> = { openai: "OpenAI", anthropic: "Anthropic", google: "Google", xai: "xAI" };

/**
 * The AI that answers a search tool turn: the first in ORBIT_TOOLS.searchModels that is enabled, available
 * (the caller's strict check: key present and not paused) and supports the student's thinking level. null = none,
 * so nothing is sent or charged. Chosen once, before any paid call; never swapped afterwards.
 */
export async function chooseToolModel(available: (model: ModelOption) => boolean | Promise<boolean>, thinkingLevel?: ThinkingLevel): Promise<ModelOption | null> {
  for (const id of ORBIT_TOOLS.searchModels) {
    const model = getModel(id);
    if (!model?.enabled) continue;
    if (thinkingLevel && !supportsThinkingLevel(model.apiModel)) continue;
    if (await available(model)) return model;
  }
  return null;
}
