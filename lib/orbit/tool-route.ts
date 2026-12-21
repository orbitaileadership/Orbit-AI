import { getModel, type ModelOption, type ProviderId } from "@/config/models";
import { ORBIT_TOOLS } from "@/config/orbit";
import { supportsThinkingLevel, type ThinkingLevel } from "@/config/thinking";

// #146 PR 6: one free rule decides whether an Orbit question is a plain turn or a search tool turn (Noah's
// December 20 decision 5). No AI call. It runs in the server; the screen uses the same function only to show the
// privacy line before sending. The rule will miss some questions; "Search the web" in the Tools button forces it.

export type ToolRoute = { kind: "plain" } | { kind: "search"; forced: boolean };

// Clear intent only (review rounds 1–3, from tester bugs 1, R2-1 and R3-1): a link; an explicit ask to search, look
// something up, check online or find sources; news, "latest", "today's" or "right now" about the world; or a recent
// year or date with a factual question. A bare "search" ("Explain binary search"), "current" ("What is electric
// current?") or "this week" ("help me plan this week") is not a request to search.
const LINK = /\bhttps?:\/\/\S+|\bwww\.\S+\.\S+/i;
// Asks to search or look something up.
const SEARCH_ASK = new RegExp([
  String.raw`\blook (?:it|this|that|them) up\b`,
  String.raw`^\W*(?:please\s+)?(?:look up|search for)\s`,
  String.raw`\b(?:can|could|would|will) you (?:please )?(?:look up|search|google)\b`,
  String.raw`\bgoogle (?:it|this|that)\b`,
].join("|"), "i");
// Explicit web asks (the find-sources family): finding sources is a web ask ("Find sources for my essay…").
const WEB_ASK = new RegExp([
  String.raw`\b(?:can|could|would|will) you (?:please )?(?:check online|find (?:me )?(?:some )?sources)\b`,
  String.raw`\bsearch (?:the web|online|the internet|google)\b`,
  String.raw`\b(?:check|search|look) (?:it |this |that )?(?:online|on the web|on the internet)\b`,
  String.raw`\bfind (?:me )?(?:some )?(?:sources|articles|references|citations)\b`,
  String.raw`\b(?:cite|online) sources\b`,
].join("|"), "i");
const SAYS_WEB = /\b(?:the )?(?:web|online|internet)\b|\bgoogle\b/i;
// A web word is explicit only with an ask verb ("Search my notes online…", "google my professor's paper"); on its own
// it's a topic ("Explain how the internet works", "Is online learning effective?").
const GOOGLE_VERB = /(?:^\W*|\b(?:you|please|to|and|just|then)\s+)google\b/i;
const ASK_VERB = /\b(?:search(?:es|ing)?|look(?:ing)?|find|check(?:ing)?)\b/i;
// Study-context guard (review round 3 decision): a message about the student's own or course material stays plain
// unless it also says the web (above). Why conservative: a missed web ask costs the student one tap on "Search the
// web"; a false match sends their own-work words to Tavily and costs a tool turn. Not bare "study"/"studies" ("the
// latest studies on caffeine"), "deadline", "library", "article" or "news"; not "of course".
const STUDY_CONTEXT = new RegExp([
  String.raw`\b(?:notes?|slides?|lectures?|essays?|papers?|pdfs?|documents?|docs?|files?|uploads?|uploaded|syllabus|syllabi)\b`,
  String.raw`\b(?:study guides?|study groups?|labs?|textbooks?|readings?|chapters?|assignments?|homework|problem sets?)\b`,
  String.raw`\b(?:quiz(?:zes)?|midterms?|exams?|finals?|grades?|marks?|class(?:es)?|tutorials?|transcripts?)\b`,
  String.raw`(?<!\bof )\bcourses?\b`,
  String.raw`\b(?:profs?|professors?|instructors?)\b`,
].join("|"), "i");
const TA = /\bTAs?\b/; // case-sensitive: "TA", not "ta"
// Not world news: "news article", "news value", "news story for my assignment".
const NOT_WORLD_NEWS = String.raw`(?!\s+(?:values?|articles?|stor(?:y|ies)|reports?|writing|pieces?|criteria|releases?|anchors?|outlets?|media|cycle|genre|style|format|lede|leads?|headlines?|literacy|sources?|writers?))`;
const WORLD = new RegExp([
  // news and headlines only with a world subject
  String.raw`\b(?:in )?the (?:news|headlines)\b${NOT_WORLD_NEWS}`,
  String.raw`\b(?:news|headlines) (?:about|on|from|today|tonight|this (?:week|morning|month|year)|lately|right now)\b`,
  String.raw`\b(?:today['’]?s|latest|recent|breaking|world|local|current) (?:news|headlines)\b`,
  // "latest" only about the world (own material is caught by STUDY_CONTEXT first)
  String.raw`(?<!\b(?:my|our|your|his|her|their) )\blatest (?:[\w-]+\s+){0,3}?(?:news|updates?|research|version|release|results?|developments?|findings|studies|data|figures|numbers|scores?|polls?|headlines|on|in|about|from)\b`,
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
  // Order (review round 3): explicit web words with an ask verb, or a link (the plain path can't open one) → search; study context →
  // plain; then the other clear signals → search; else plain.
  const saysWeb = GOOGLE_VERB.test(text) || (SAYS_WEB.test(text) && ASK_VERB.test(text));
  if (LINK.test(text) || saysWeb || WEB_ASK.test(text)) return { kind: "search", forced: false };
  if (STUDY_CONTEXT.test(text) || TA.test(text)) return { kind: "plain" };
  const clear = SEARCH_ASK.test(text) || WORLD.test(text) || (RECENT_DATE.test(text) && FACTUAL_QUESTION.test(text));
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
