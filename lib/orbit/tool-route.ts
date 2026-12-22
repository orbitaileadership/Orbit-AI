import { getModel, type ModelOption, type ProviderId } from "@/config/models";
import { ORBIT_TOOLS } from "@/config/orbit";
import { supportsThinkingLevel, type ThinkingLevel } from "@/config/thinking";

// #146 PR 6: one free rule decides whether Orbit OFFERS a search for what the student typed (Noah's December 20
// decision 5). No AI call. Fix round 6 decision: the rule only suggests. The screen shows "Search the web for this?"
// when it matches; nothing is searched unless the student turns on "Search the web" (the server takes the search path
// only for web: true or an accepted Continue on a tool reply, app/api/orbit/route.ts).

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
// Explicit web asks (review round 4 decision, tester R4-1/R4-2): phrase shapes only, never a web word found anywhere in
// the message. Topic mentions of the web, internet, online, Google or search engines don't count ("Check my internet
// safety essay", "How do search engines like Google work?").
// The web as the place to search: "search/look/check/browse … online | on the web | the internet | on google", within
// four words of the verb, and not modifying a noun after it ("online quiz", "the internet protocol").
const WEB_PLACE_FOLLOWER = String.raw`(?=\s*(?:$|[.,!?;:)]|(?:for|if|and|or|to|about|on|whether|what|when|where|who|how|why|which|so|please|now|too|instead|first)\b))`;
const WEB_PLACE = new RegExp(
  String.raw`\b(?:search(?:es|ing)?|look(?:ing)?|check(?:ing)?|brows(?:e|ing))\b(?:\s+[\w'’-]+){0,4}?\s+(?:online|on the web|on the internet|on google|the web|the internet|google)` + WEB_PLACE_FOLLOWER,
  "i",
);
const WEB_ASK = new RegExp([
  String.raw`\b(?:search|look|check) (?:the web|the internet|online|google)\b(?!\s+(?:quiz(?:zes)?|class(?:es)?|courses?|exams?|tests?|assignments?|lectures?|homework|portal|submissions?|docs?|drive)\b)`,
  String.raw`\bgo online and\b`,
  String.raw`\b(?:can|could|would|will) you (?:please )?check online\b`,
  // find-sources as an imperative only (decision round 5): at the start, or after "can/could/would/will you",
  // "please" or "I need you to"; up to three words between "find (me)" and the sources word, none of them the
  // student's own ("find me 3 sources", "Find me peer reviewed sources"; not "find my papers"). Bare "cite sources" or
  // "online sources" is a topic ("What does it mean to cite sources in APA?"), not a request.
  String.raw`(?:^\W*|\b(?:can|could|would|will) (?:you|u) (?:please )?|\bplease |\bi need you to )find (?:me )?(?:(?!(?:my|our|your|the|this|that|these|those)\b)[\w'’-]+\s+){0,3}?(?:sources|articles|references|citations|studies|papers)\b`,
].join("|"), "i");
// "google" as an imperative verb ("google my professor's paper", "can you google …"), never Google the company or
// product ("Is Google a good company?", "Google Docs").
const GOOGLE_VERB = /(?:^\W*|\b(?:you|please|to|and|just|then)\s+)google\b(?!\s+(?:docs?|drive|sheets|slides|forms|maps|scholar|classroom|chrome|calendar|meet|search|is|was|has|uses?|changed|works?)\b|['’]s\b)/i;
// Round 7 (tester R7-2): a message that STARTS with an explicit web-search imperative ("search the web for …", "search
// online for …", "google the …", "look online for …", optionally after "please" or "can/could you") suggests search even
// with a study word in the topic ("search online for exam tips"). Why this is safe now: since decision round 6 the rule
// only shows a "Search the web for this?" button, so a wrong suggestion costs a tap and nothing goes to Tavily unless the
// student accepts. Still not when the message names the student's own material: "my"/"our", or "I/we" + pasted, saved,
// uploaded, bookmarked, attached or wrote ("search the web for the articles I saved on sleep").
const WEB_IMPERATIVE = /^\W*(?:(?:please|pls)\s+)?(?:(?:can|could|would|will) (?:you|u) (?:please\s+)?)?(?:search (?:the web|online|the internet|on the internet|on the web|on google|google) for|google (?:the|a|an)|look (?:online|on the web|on the internet) for)\b/i;
const OWN_WORDS = /\b(?:my|our)\b|\b(?:i|we)(?:['’]ve|\s+have|\s+had|\s+just|\s+already)*\s+(?:pasted|saved|bookmarked|uploaded|attached|wrote|shared|sent)\b/i;
// Study-context guard (decision round 5, superseding rounds 3–4): a message about the student's own or course
// material stays plain on the free rule, even with "online", "the web", "google" or "find sources" in it; the student
// can still turn on "Search the web" by hand. Why conservative: a missed web ask costs the student one tap on "Search the
// web"; a false match sends their own-work words to Tavily and costs a tool turn. Not bare "study"/"studies" ("the
// latest studies on caffeine"), "deadline", "library", "article" or "news"; not "of course".
const STUDY_CONTEXT = new RegExp([
  String.raw`\b(?:notes?|slides?|lectures?|essays?|papers?|pdfs?|documents?|docs?|files?|uploads?|uploaded|syllabus|syllabi)\b`,
  String.raw`\b(?:study guides?|study groups?|labs?|textbooks?|chapters?|assignments?|homework|problem sets?|reading lists?)\b`,
  String.raw`\breadings?\b(?!\s+(?:week|break)\b)`, // not "reading week"`
  String.raw`\b(?:quiz(?:zes)?|midterms?|exams?|finals?|grades?|marks?|class(?:es)?|tutorials?|transcripts?)\b`,
  String.raw`(?<!\bof )\bcourses?\b`,
  String.raw`\b(?:profs?|professors?|instructors?)\b`,
  // Round 6 (tester R6-1): more of the student's own work and plans, named without a course word.
  String.raw`\b(?:drafts?|thesis|theses|outlines?|cover letters?|resum[eé]s?|cvs?|flashcards?|timetables?|deadlines|paragraphs?|proposals?|presentations?)\b`,
  String.raw`\b(?:my|our)\s+(?:[\w'’-]+\s+){0,2}?(?:work|answers?|projects?|reports?|schedule|calendar)\b`,
  // "the article I pasted", "articles I saved", "studies I bookmarked"
  String.raw`\b(?:articles?|stud(?:y|ies)|papers?|links?|pages?|sources?|posts?|websites?|sites?)\s+(?:i|we)\s+(?:pasted|saved|bookmarked|uploaded|shared|sent|attached|wrote|found|read)\b`,
].join("|"), "i");
const TA = /\bTAs?\b/; // case-sensitive: "TA", not "ta"
// Not the student's own: a bare plural asked "for" with no my/the/this ("look online for cheap textbooks", "search
// google scholar for papers on sleep"). Removed before the guard runs; the rest of the message is still checked.
const GENERIC_MATERIAL = /\bfor (?:(?!(?:my|our|your|his|her|their|the|this|that|these|those)\b)[\w'’-]+\s+){0,2}?(?:textbooks|papers)\b(?!\s+(?:i|we)\b)/gi;
// Writing and explaining prompts (decision round 5): "Write …", "Explain …", "Describe …", "Define …", "Compare …",
// "What does … mean", "Why …", "How does/do/is …" ask Orbit to write or explain, even when the topic is the web
// ("How do I find reliable sources online?", "Write a story where a kid has to search the web").
// Round 6 (tester R6-2): also questions about searching and editing tasks ("What happens…", "Tell me…", "Summarize…",
// "How can I…", "Is it safe…", "Teach me…", "What's a good way…", "Give me tips…", "Rewrite…", "Translate…", "Proofread…").
const WRITING = /^\W*(?:(?:write|rewrite|explain|describe|define|compare|why|summari[sz]e|translate|proofread|teach me|tell me)\b|what does\b[^?.!]*\bmean\b|how (?:does|do|is|can i|can we|should i)\b|what happens\b|is it (?:safe|ok|okay|bad|wrong|normal|possible)\b|what(?:['’]?s| is) (?:a|the) (?:good|best|better|right) way\b|give me (?:some )?(?:tips|advice|ideas|examples)\b)/i;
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

/** Pure: plain, or search (forced = "Search the web" is on). A non-forced search only shows the suggestion button. */
export function orbitToolRoute(i: { content: string; web?: boolean }): ToolRoute {
  if (i.web === true) return { kind: "search", forced: true };
  const text = i.content.replace(/`[^`]*`/g, " ").trim(); // code the student pasted isn't a request to search
  // Order (decision round 5, superseding rounds 3–4; round 7 adds the web imperative): "Search the web" (above) →
  // search; a link (the plain path can't open one) → search; a message starting with an explicit web-search imperative
  // and naming nothing of the student's own → search; the student's own or course material → plain; a writing or
  // explaining prompt → plain; an explicit web phrase → search; news, latest, right now or a recent date about the world → search; else plain.
  if (LINK.test(text)) return { kind: "search", forced: false };
  if (WEB_IMPERATIVE.test(text) && !OWN_WORDS.test(text)) return { kind: "search", forced: false };
  const guarded = text.replace(GENERIC_MATERIAL, " ");
  if (STUDY_CONTEXT.test(guarded) || TA.test(guarded)) return { kind: "plain" };
  if (WRITING.test(text)) return { kind: "plain" };
  if (WEB_PLACE.test(text) || WEB_ASK.test(text) || GOOGLE_VERB.test(text) || SEARCH_ASK.test(text)) return { kind: "search", forced: false };
  const world = WORLD.test(text) || (RECENT_DATE.test(text) && FACTUAL_QUESTION.test(text));
  return world ? { kind: "search", forced: false } : { kind: "plain" };
}

// Continue on a cut-off tool answer (review round 2): the student's bubble and saved message are just "Continue"; the
// server gives the AI the full instruction as a system note, only after the Continue checks pass. Never saved.
export const CONTINUE_MESSAGE = "Continue";
export const CONTINUE_INSTRUCTION = "The student pressed Continue: continue your previous reply from where it stopped, without repeating the completed parts.";

/** What the company behind each AI is called in the privacy line. */
export const COMPANY: Record<ProviderId, string> = { openai: "OpenAI", anthropic: "Anthropic", google: "Google", xai: "xAI" };

/** What a file's saved row says about how it can be read (files: kind, status, mime, visual_pages). No content. */
export type FileFacts = Readonly<{ kind: string; status: string; mime?: string | null; visual_pages?: readonly number[] | null }>;

/**
 * #146 PR 7a: does this file question need an AI that reads PDF pages as pictures? True for a scanned file (needs_ocr)
 * or a PDF with picture or diagram pages (visual_pages). Decided from the saved rows only, before any paid call, and
 * on purpose for any such PDF in the turn (not only pages this question might pick): Grok can't read PDF pages, so it
 * is never chosen when it could only be told it "can't see" them. Pure.
 */
export function needsPageReader(files: readonly FileFacts[]): boolean {
  return files.some(f => f.kind === "document" && (f.status === "needs_ocr" || (f.mime === "application/pdf" && (f.visual_pages?.length ?? 0) > 0)));
}

/**
 * The order a tool turn tries AIs in: the voice order for a voice-conversation turn (#146 PR 9b; it comes first, plan
 * section 4 row 2), page readers for scanned or picture PDFs, else the search order. Pure.
 */
export function toolOrder(files: readonly FileFacts[] = [], voice = false): readonly string[] {
  return voice ? ORBIT_TOOLS.voiceModels : needsPageReader(files) ? ORBIT_TOOLS.pageModels : ORBIT_TOOLS.searchModels;
}

/**
 * The AI that answers a tool turn: the first in toolOrder(files) that is enabled, available (the caller's strict
 * check: key present and not paused) and supports the student's thinking level (not for voice). null = none, so nothing is sent or
 * charged. Chosen once, before any paid call; never swapped afterwards. The privacy line's preview (GET) and the
 * question (POST) both use this function, so the AI named before sending is the AI the server uses.
 */
export async function chooseToolModel(available: (model: ModelOption) => boolean | Promise<boolean>, thinkingLevel?: ThinkingLevel, files: readonly FileFacts[] = [], voice = false): Promise<ModelOption | null> {
  for (const id of toolOrder(files, voice)) {
    const model = getModel(id);
    if (!model?.enabled) continue;
    // A voice turn ignores the thinking level (#146 PR 9b): it never skips a voice AI, and it is never sent.
    if (thinkingLevel && !voice && !supportsThinkingLevel(model.apiModel)) continue;
    if (await available(model)) return model;
  }
  return null;
}

// #146 PR 8a: the free rule for "Run Python for this?" (suggest-only, the feature session's decision on #146). No AI
// call, and it never starts Python: a message it matches, sent without accepting, is a plain Orbit turn. Clear asks
// only: make a chart, plot or graph of something; calculate or compute something; run or test code, or ask what code
// prints. "Explain graph theory" or "chart a career path" is not a request to run code.
const PY_CHART = /\b(?:plot|graph|chart|visuali[sz]e)\s+(?:this|these|that|the|my|it|them|a|an|how|y|x|f)\b|\b(?:make|draw|create|generate|give me|show me|produce)\s+(?:me\s+)?(?:a|an|the)\s+(?:[\w-]+\s+){0,2}?(?:plot|graph|chart|histogram|scatter ?plot|box ?plot|heat ?map)\b|\bhistogram of\b|\bscatter ?plot of\b/i;
const PY_CALC = /\b(?:calculate|compute)\b|\bwork out (?:the )?(?:mean|median|average|standard deviation|variance|correlation|regression|probability|total)\b|\b(?:run|do|fit) (?:a |an )?(?:linear |logistic )?(?:regression|t-test|anova|chi-square test)\b/i;
const PY_CODE = /\b(?:run|execute|test)\s+(?:this|the|my|that)\s+(?:python\s+)?(?:code|script|program|snippet|function)\b|\bwhat (?:does|will|would) (?:this|the|my) (?:python\s+)?(?:code|script|program|snippet) (?:print|output|return)\b|\bdoes (?:this|my) (?:python\s+)?(?:code|script|program) work\b/i;
const NOT_CODE_CHART = /\bchart (?:a|my|your) (?:career|course|path|plan)\b/i;

/** Pure: does what's typed clearly ask to calculate, plot or run code? Only a suggestion; never starts Python. */
export function asksForPython(content: string): boolean {
  const text = content.trim();
  if (!text || NOT_CODE_CHART.test(text)) return false;
  return PY_CHART.test(text) || PY_CALC.test(text) || PY_CODE.test(text);
}
