import { getModel, type ModelOption, type ProviderId } from "@/config/models";
import { ORBIT_TOOLS } from "@/config/orbit";
import { supportsThinkingLevel, type ThinkingLevel } from "@/config/thinking";

// #146 PR 6: one free rule decides whether an Orbit question is a plain turn or a search tool turn (Noah's
// December 20 decision 5). No AI call. It runs in the server; the screen uses the same function only to show the
// privacy line before sending. The rule will miss some questions; "Search the web" in the Tools button forces it.

export type ToolRoute = { kind: "plain" } | { kind: "search"; forced: boolean };

// Clear intent only (review rounds 1 and 2, from tester bugs 1 and R2-1): a link; an explicit ask to search, look
// something up, check online or find sources; news, "latest", "today's" or "right now" about the world; or a recent
// year or date with a factual question. A bare "search" ("Explain binary search"), "current" ("What is electric
// current?") or "this week" ("help me plan this week") is not a request to search. Neither is asking Orbit to search the
// student's own material ("Can you search my notes for…") unless the message also says the web, online or internet.
const LINK = /\bhttps?:\/\/\S+|\bwww\.\S+\.\S+/i;
// Asks to search or look something up. These stay plain when aimed at the student's own material (OWN_MATERIAL).
const SEARCH_ASK = new RegExp([
  String.raw`\blook (?:it|this|that|them) up\b`,
  String.raw`^\W*(?:please\s+)?(?:look up|search for)\s`,
  String.raw`\b(?:can|could|would|will) you (?:please )?(?:look up|search|google)\b`,
  String.raw`\bgoogle (?:it|this|that)\b`,
].join("|"), "i");
// Asks that are about the web whatever they mention: finding sources is a web ask ("Find sources for my essay…").
const WEB_ASK = new RegExp([
  String.raw`\b(?:can|could|would|will) you (?:please )?(?:check online|find (?:me )?(?:some )?sources)\b`,
  String.raw`\bsearch (?:the web|online|the internet|google)\b`,
  String.raw`\b(?:check|search|look) (?:it |this |that )?(?:online|on the web|on the internet)\b`,
  String.raw`\bfind (?:me )?(?:some )?(?:sources|articles|references|citations)\b`,
  String.raw`\b(?:cite|online) sources\b`,
].join("|"), "i");
const SAYS_WEB = /\b(?:the )?(?:web|online|internet)\b|\bgoogle\b/i;
const OWN_THING = String.raw`(?:notes?|slides?|lectures?|readings?|files?|documents?|docs|course (?:material|materials|content)|materials?|syllabus|textbooks?|assignments?|quiz(?:zes)?|class(?:es)?|chapters?|transcripts?|uploads?)`;
const OWN_MATERIAL = new RegExp([
  String.raw`\b(?:my|our)\s+(?:[\w-]+\s+){0,2}?${OWN_THING}\b`,
  String.raw`\b(?:the|these|those|this) (?:uploaded|attached) (?:[\w-]+\s+){0,1}?${OWN_THING}\b`,
  String.raw`\b(?:uploaded|attached) ${OWN_THING}\b`,
].join("|"), "i");
// Not world news: "news article", "news value", "news story for my assignment".
const NOT_WORLD_NEWS = String.raw`(?!\s+(?:values?|articles?|stor(?:y|ies)|reports?|writing|pieces?|criteria|releases?|anchors?|outlets?|media|cycle|genre|style|format|lede|leads?|headlines?|literacy|sources?|writers?))`;
const WORLD = new RegExp([
  // news and headlines only with a world subject
  String.raw`\b(?:in )?the (?:news|headlines)\b${NOT_WORLD_NEWS}`,
  String.raw`\b(?:news|headlines) (?:about|on|from|today|tonight|this (?:week|morning|month|year)|lately|right now)\b`,
  String.raw`\b(?:today['’]?s|latest|recent|breaking|world|local|current) (?:news|headlines)\b`,
  // "latest" only about the world, never about the student's own material ("Explain the latest lecture slides")
  String.raw`(?<!\b(?:my|our|your|his|her|their) )\blatest (?:(?!${OWN_THING}\b)[\w-]+\s+){0,3}?(?:news|updates?|research|version|release|results?|developments?|findings|studies|data|figures|numbers|scores?|polls?|headlines|on|in|about|from)\b`,
  String.raw`\bthe latest\s*[?.!]*$`,
  String.raw`\btoday['’]?s (?:news|headlines|weather|prices?|exchange rates?|scores?|games?|matches|events|date)\b`,
  String.raw`\b(?:current|currently) (?:news|events|headlines|weather|prices?|exchange rates?|scores?|standings|president|prime minister|ceo|leader)\b`,
  String.raw`\bwhat['’]?s (?:happening|going on) (?:today|right now|in the world)\b`,
  // "right now" only inside a world question, never on its own ("I'm so stressed right now")
  String.raw`\bwho(?:['’]s| is| are)\b[^?.!]*\bright now\b`,
  String.raw`\b(?:prices?|weather|temperature|scores?|standings|exchange rates?|traffic|stocks?|markets?|open|closed|happening|going on|trending)\b[^.!?]{0,40}\bright now\b`,
].join("|"), "i");
const RECENT_DATE = /\b20[2-3]\d\b|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?) \d{1,2}(?:st|nd|rd|th)?,? 20[2-3]\d\b/i;
const FACTUAL_QUESTION = /^\W*(?:who|what|when|where|which|how (?:many|much)|did|does|do|is|are|was|were|has|have)\b[^?]*\?/i;

/** Pure: plain turn, or a search turn. `web` is the student's "Search the web" choice, sent with the message. */
export function orbitToolRoute(i: { content: string; web?: boolean }): ToolRoute {
  if (i.web === true) return { kind: "search", forced: true };
  const text = i.content.replace(/`[^`]*`/g, " ").trim(); // code the student pasted isn't a request to search
  const searchAsk = SEARCH_ASK.test(text) && (!OWN_MATERIAL.test(text) || SAYS_WEB.test(text));
  const clear = LINK.test(text) || WEB_ASK.test(text) || searchAsk || WORLD.test(text) || (RECENT_DATE.test(text) && FACTUAL_QUESTION.test(text));
  return clear ? { kind: "search", forced: false } : { kind: "plain" };
}

// Continue on a cut-off tool answer (review round 2): the student's bubble and saved message are just "Continue"; the
// server gives the AI the full instruction as a system note, only after the Continue checks pass. Never saved.
export const CONTINUE_MESSAGE = "Continue";
export const CONTINUE_INSTRUCTION = "The student pressed Continue: continue your previous reply from where it stopped, without repeating the completed parts.";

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
