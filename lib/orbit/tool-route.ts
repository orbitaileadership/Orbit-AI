import { getModel, type ModelOption, type ProviderId } from "@/config/models";
import { ORBIT_TOOLS } from "@/config/orbit";
import { supportsThinkingLevel, type ThinkingLevel } from "@/config/thinking";

// #146 PR 6: one free rule decides whether an Orbit question is a plain turn or a search tool turn (Noah's
// December 20 decision 5). No AI call. It runs in the server; the screen uses the same function only to show the
// privacy line before sending. The rule will miss some questions; "Search the web" in the Tools button forces it.

export type ToolRoute = { kind: "plain" } | { kind: "search"; forced: boolean };

// Clear intent only (review round 1, from tester bug 1): a link; an explicit ask to search, look something up, check
// online or find sources; news, "latest", "today's" or "right now" about the world; or a recent year or date with a
// factual question. A bare "search" ("Explain binary search"), "current" ("What is electric current?") or "this week"
// ("help me plan this week") is not a request to search.
const LINK = /\bhttps?:\/\/\S+|\bwww\.\S+\.\S+/i;
const ASK = new RegExp([
  String.raw`\blook (?:it|this|that|them) up\b`,
  String.raw`^\W*(?:please\s+)?(?:look up|search for)\s`,
  String.raw`\b(?:can|could|would|will) you (?:please )?(?:look up|search|google|check online|find (?:me )?(?:some )?sources)\b`,
  String.raw`\bsearch (?:the web|online|the internet|google)\b`,
  String.raw`\b(?:check|search|look) (?:it |this |that )?(?:online|on the web|on the internet)\b`,
  String.raw`\bgoogle (?:it|this|that)\b`,
  String.raw`\bfind (?:me )?(?:some )?(?:sources|articles|references|citations)\b`,
  String.raw`\b(?:cite|online) sources\b`,
].join("|"), "i");
const WORLD = new RegExp([
  String.raw`\b(?:news|headlines)\b`,
  String.raw`(?<!\b(?:my|our|your|his|her|their) )\blatest\b`,
  String.raw`\btoday['’]?s (?:news|headlines|weather|prices?|exchange rates?|scores?|games?|matches|events|date)\b`,
  String.raw`\b(?:current|currently) (?:news|events|headlines|weather|prices?|exchange rates?|scores?|standings|president|prime minister|ceo|leader)\b`,
  String.raw`\bwhat['’]?s (?:happening|going on) (?:today|right now|in the world)\b`,
  String.raw`\bright now\b`,
].join("|"), "i");
const RECENT_DATE = /\b20[2-3]\d\b|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?) \d{1,2}(?:st|nd|rd|th)?,? 20[2-3]\d\b/i;
const FACTUAL_QUESTION = /^\W*(?:who|what|when|where|which|how (?:many|much)|did|does|do|is|are|was|were|has|have)\b[^?]*\?/i;

/** Pure: plain turn, or a search turn. `web` is the student's "Search the web" choice, sent with the message. */
export function orbitToolRoute(i: { content: string; web?: boolean }): ToolRoute {
  if (i.web === true) return { kind: "search", forced: true };
  const text = i.content.replace(/`[^`]*`/g, " ").trim(); // code the student pasted isn't a request to search
  const clear = LINK.test(text) || ASK.test(text) || WORLD.test(text) || (RECENT_DATE.test(text) && FACTUAL_QUESTION.test(text));
  return clear ? { kind: "search", forced: false } : { kind: "plain" };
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
