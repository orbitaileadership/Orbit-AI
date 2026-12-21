import { describe, expect, it } from "vitest";
import { orbitToolRoute } from "@/lib/orbit/tool-route";

// #146 PR 6 student-tester: ordinary study questions a first-year student types. None asks for anything recent or
// checkable, so each should stay on the plain Orbit path (no search offered, no Tavily privacy line, no tool-turn cost).
describe("orbitToolRoute: plain study questions stay plain", () => {
  it.each([
    "Explain binary search",
    "How does a binary search tree work?",
    "What is electric current?",
    "Explain current and voltage in a series circuit",
  ])("%s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  // The "Plan my week" starter on Orbit's empty screen (components/orbit-chat.tsx STARTERS) sends this text.
  it("Orbit's own Plan my week starter is not a search question", () => {
    expect(orbitToolRoute({ content: "Using my course deadlines, help me plan this week." })).toEqual({ kind: "plain" });
  });
});

// Round 2: questions about the student's own notes or class, or with "right now" / "latest" / "news" used in an
// everyday sense. None asks Orbit to search the web, so none should send words to Tavily or cost a tool turn.
describe("orbitToolRoute round 2: own material and everyday wording stay plain", () => {
  it.each([
    "Can you search my notes for the Krebs cycle?",
    "Could you search my uploaded slides for the definition of entropy?",
    "look up the definition of entropy in my notes",
    "I'm so stressed right now, help me study for my midterm",
    "Explain the latest lecture slides",
    "Write a news article for my journalism assignment",
    "Explain the news value criteria in journalism",
  ])("%s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  // Asks the brief names as real web asks still offer search.
  it.each([
    "Search the web for recent CRISPR studies",
    "What's in the news today?",
    "https://example.test/article summarize this",
    "What's happening right now?",
    "Who won the 2026 World Cup?",
    "Can you look up when the add/drop deadline is?",
  ])("still searches: %s", (content) => {
    expect(orbitToolRoute({ content }).kind).toBe("search");
  });
});

// Round 3: the same kind of ask with other everyday words for the student's own work. "the slides" / "the lecture
// notes" / "the textbook" (no "my"), and "my essay", "my PDF", "my course outline", "my study guide", "my lab manual",
// aren't in the own-material list, and a year or date in a question about the student's own midterm or lecture
// trips the recent-date rule. None asks for the web, so none should send words to Tavily or cost a tool turn.
describe("orbitToolRoute round 3: other words for the student's own work stay plain", () => {
  it.each([
    "Could you search the slides for the formula for kinetic energy?",
    "Can you look up the Krebs cycle in the lecture notes?",
    "Can you search the textbook for Newton's third law?",
    "Can you look up the due date in my course outline?",
    "Can you search my essay for run-on sentences?",
    "Could you search my PDF for the word osmosis?",
    "Can you look up the answer in my study guide?",
    "Can you search my lab manual for the titration steps?",
    "What was on my 2025 midterm?",
    "What did we learn in the March 3, 2026 lecture?",
    "What's the latest version of the syllabus?",
  ])("%s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  // New first-year wording for real web asks that already offer search.
  it.each([
    "whats the news today",
    "any news on the TTC strike?",
    "What's the current price of bitcoin?",
    "Look online for practice problems on integrals",
    "What are the latest studies on caffeine and sleep?",
    "Who is the prime minister of Canada right now?",
  ])("still searches: %s", (content) => {
    expect(orbitToolRoute({ content }).kind).toBe("search");
  });
});

// Round 4: a web word (internet, online, web, Google) and an ask verb (find, check, look, search) anywhere in the
// message now mean search, even when they aren't about each other. These are questions about the internet or Google
// as a topic, or about the student's own essay, quiz or lecture; none asks Orbit to go online. Several name the
// student's own work, so a live send would put their essay or quiz words into a Tavily search and cost a tool turn.
describe("orbitToolRoute round 4: a web word as the topic, not the place to search, stays plain", () => {
  it.each([
    "Check my internet safety essay for grammar",
    "My online quiz is due tonight, can you check my answers?",
    "Explain the web search problem in my CS lecture",
    "Help me find a good thesis for my essay on the internet",
    "I need to find a topic for my online class discussion post",
    "Check my answer online quiz question 3: is mitochondria the powerhouse?",
    "Write an essay about how Google changed search",
    "How do search engines like Google work?",
    "Explain how Google search works",
    "Explain binary search and how Google uses it",
    "How does the internet find a website's IP address?",
    "Look at how the internet changed communication and write an intro",
    "Can you check if my explanation of the internet protocol is right?",
    "Find the time complexity of searching a web graph",
  ])("%s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  // The new everyday cases from the round 4 brief, and more first-year wording, that do stay plain.
  it.each([
    "Explain how the internet works",
    "What is web development?",
    "Is online learning effective?",
    "Is Google a good company?",
    "Compare online and in-person classes",
    "What is the world wide web?",
    "Explain the web of life in ecology",
    "Is it ok to use Google Docs for my notes?",
    "Should I take online courses next semester?",
    "Summarize the debate on online privacy for my essay",
    "Can you check my essay for grammar?",
    "Find the area of a circle with radius 5",
    "Can you find me a good study schedule?",
  ])("stays plain: %s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  // Real web asks from the round 4 brief, and more first-year wording, that offer search.
  it.each([
    "Summarize https://example.test/article for my class",
    "who is the prime minister right now",
    "Can you google when Western's reading week is?",
    "check online if the library is open",
    "search the internet for scholarships for first-year students",
    "what are the top headlines today",
  ])("still searches: %s", (content) => {
    expect(orbitToolRoute({ content }).kind).toBe("search");
  });

  // The find-sources group searches, but only when nothing sits between "find me" and "sources".
  it.each([
    "Find me scholarly sources on sleep deprivation",
    "Find me peer reviewed sources on sleep deprivation",
    "find me 3 sources on climate change",
  ])("find-sources wording with a word before 'sources' searches: %s", (content) => {
    expect(orbitToolRoute({ content }).kind).toBe("search");
  });
});

// Round 5: only phrase shapes count as a web ask now. These name the student's own notes, reading, essay or uploads,
// with "the internet", "the web" or "online" as part of a title or noun ("the internet section", "the web of
// causation", "the internet of things chapter", "the internet and society reading"), or "find … papers/studies" about
// their own files. Each matches a web phrase before the study guard, so a live send would put the student's own
// material into a Tavily search and cost a tool turn.
describe("orbitToolRoute round 5: the student's own material named with a web word stays plain", () => {
  it.each([
    "check the internet section of my notes for errors",
    "check the web of causation in my epidemiology notes",
    "search the web development notes for the CSS grid part",
    "search the internet of things chapter for sensor examples",
    "Look at the internet and society reading and summarize it",
    "Look at the internet: a history, chapter 3",
    "Can you find papers I uploaded last week?",
    "Find three studies in my reading list about sleep",
  ])("%s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  // Everyday questions about sources or the internet as a topic: none asks Orbit to go online.
  it.each([
    "What does it mean to cite sources in APA?",
    "Explain why online sources can be unreliable",
    "How do I find reliable sources online?",
    "How do I check online banking safely?",
    "Write a paragraph on why students search the internet for answers",
    "Write a story where a kid has to search the web for a lost dog",
  ])("topic, not a request: %s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  // Adversarial wording from the round 5 brief that already stays plain.
  it.each([
    "look at my notes on the internet chapter",
    "search for the meaning of 'online' in my reading",
    "google docs won't open my essay",
    "browse my slides then summarize",
    "Can you look at the web design rubric and tell me what I'm missing?",
    "Check online quiz 2 answers with me",
    "Look over the internet history timeline I wrote",
    "I searched online for hours and still don't get recursion, explain it",
    "Why do people google their symptoms instead of seeing a doctor?",
    "find me the sources section in my essay",
    "browse through the internet chapter with me",
  ])("stays plain: %s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  // Real web asks that offer search.
  it.each([
    "can you look online for cheap textbooks",
    "Search on Google for the best laptop for engineering students",
    "check the internet for when Western's add/drop deadline is",
    "google the boiling point of ethanol",
    "find me recent articles about AI in education",
    "look this up online: average rent in London Ontario",
    "search online, what's the population of Toronto",
    "Please browse the web and tell me who won the Nobel Prize in chemistry",
    "go online and find the bus schedule for route 2",
    "look on google for good study cafes near campus",
    "search google scholar for papers on sleep and memory",
    "could u search online for scholarships",
  ])("still searches: %s", (content) => {
    expect(orbitToolRoute({ content }).kind).toBe("search");
  });

});

// Decision round 5: own material and writing prompts stay plain. The feature session changed the order to "Search the
// web" → link → study guard → writing prompt → explicit web phrase → world signal → plain. These earlier search
// expectations conflict with it and flip to plain; the student can still turn on "Search the web" by hand. R5-3
// (longer-gap web asks) is accepted as plain by design.
describe("Decision round 5: own material and writing prompts stay plain", () => {
  it.each([
    "Find sources for my essay on climate change", // round 2; step 3: "my essay" is own material
    "Can you search my notes and also online for more on mitosis?", // round 3; step 3: "my notes" is own material
    "Find me some articles on climate change for my essay", // rounds 3 and 4; step 3: "my essay" is own material
    "Search my notes online for more chain rule examples", // round 4; step 3: "my notes" is own material
    "google my professor's research paper", // round 4; step 3: "professor", "paper" are course material
    "Can you check online for my course textbook price?", // round 4; step 3: "my course textbook" is course material
    "search online for my prof's office hours", // round 5; step 3: "prof" is in the study guard
    "Can you search for reviews of my prof online", // round 5 R5-3; step 3: "prof" (also a longer gap, accepted)
    "search up the latest iPhone price online", // round 5 R5-3; step 7: five words before "online", accepted by design
    "Find me five peer reviewed journal articles about microplastics", // round 5 R5-3; step 7: four words before "articles", accepted by design
  ])("%s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });
});

// Round 6 (tester, at 8b9b26d): the decision round 5 order, retested with new phrasings. R6-1: the student's own work
// named with a word the study guard doesn't list ("my draft", "my thesis", "my cover letter", "my deadlines", "the
// article I pasted", "articles I saved") still matches a web phrase or "look up", so a live send would put their own
// work into a Tavily search and cost a tool turn. R6-2: questions about searching, and editing tasks that quote a web
// phrase, start with a word the writing check doesn't list ("What happens…", "Tell me…", "Rewrite…", "Translate…").
describe("orbitToolRoute round 6: own work with other nouns stays plain (R6-1)", () => {
  it.each([
    "check my work online for mistakes",
    "Can you check my cover letter online?",
    "check my draft online for grammar",
    "Search my thesis online for plagiarism",
    "check my report online for plagiarism",
    "look online at my project proposal and give feedback",
    "Look up my deadlines for this week",
    "look up my timetable",
    "search my presentation online for typos",
    "check my answers online",
    "Can you google my thesis topic and compare it to my outline?",
    "check my resume on the web",
    "search my flashcards online for the Krebs cycle",
    "Summarize the article I pasted about the latest research on sleep",
    "Check this paragraph I wrote about the news today",
    "Please find articles I saved last week",
    "Can you find studies I bookmarked on caffeine?",
  ])("%s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });
});

describe("orbitToolRoute round 6: questions about searching and editing tasks stay plain (R6-2)", () => {
  it.each([
    "What happens when you search the web?",
    "Tell me why kids search online for answers",
    "Summarize why people search the internet for medical advice",
    "how can I search the web more effectively?",
    "Is it safe to check online banking on campus wifi?",
    "Teach me how to google effectively",
    "What's a good way to search online without getting distracted?",
    "Give me tips to look online for reliable info",
    "Rewrite this sentence: students search online for answers too often",
    "Translate to French: can you look it up online",
    "Proofread: I need you to find sources for the claim",
  ])("%s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });
});

describe("orbitToolRoute round 6: controls", () => {
  it.each([
    "I always google the answers, is that bad?",
    "What's the latest thing I asked you?",
    "What did we talk about right now?",
  ])("stays plain: %s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  it.each([
    "look up the latest Leafs score",
    "check online if the Weldon library is open on Sunday",
    "search the web for scholarships for first-year students",
    "Search online for cheap flights home for reading week",
    "google how to cook rice",
    "Who is the current prime minister of Canada?",
    "search the web: Ontario minimum wage 2026",
    "Can you look up when the drop deadline is?",
    "find me sources on climate change",
    "whats trending on tiktok right now",
    "look it up pls: tallest building in Canada",
    "Can you google the CEO of Shopify?",
    "check online for job postings at the campus bookstore",
    "what's the exchange rate right now",
    "look online for papers about sleep and memory",
  ])("still searches: %s", (content) => {
    expect(orbitToolRoute({ content }).kind).toBe("search");
  });
});

// Round 7 (decision round 6: the rule only suggests search, it never starts one). A wrong suggestion now costs nothing
// until the student accepts it, but a missed one means a student who literally typed "search the web for…" or
// "google the…" gets a plain answer and no offer. These start with an explicit web-search imperative and name no
// own material ("my", "our"); the study guard still catches a study word in the topic (R7-2).
describe("orbitToolRoute round 7: an explicit web-search request offers search even with a study word in the topic (R7-2)", () => {
  it.each([
    "search the web for the best free note taking app",
    "search online for exam tips",
    "search the web for how to compress files",
    "search online for free online courses on python",
    "look online for a used chemistry textbook",
    "google the final score of the Raptors game",
  ])("%s", (content) => {
    expect(orbitToolRoute({ content }).kind).toBe("search");
  });
});

describe("orbitToolRoute round 7: controls", () => {
  it.each([
    "check my lab report for grammar",
    "look up the definition of osmosis in my notes",
    "can you look over my CV",
    "search my readings for the word hegemony",
    "translate this to spanish: good morning",
    "look over my answers for the problem set",
    "search through my uploaded pdf for the definition",
    "google docs vs word for essays?",
    "search online for the cheapest calculator for my stats class",
  ])("stays plain (no suggestion): %s", (content) => {
    expect(orbitToolRoute({ content })).toEqual({ kind: "plain" });
  });

  it.each([
    "Search the web for scholarships for first year students",
    "google when the library closes tonight",
    "can you check online when reading week is",
    "look up the current price of bitcoin",
    "search the internet for summer internships in toronto",
    "what's the latest on the TTC strike",
    "Is the gym open today? check online",
  ])("suggests search: %s", (content) => {
    expect(orbitToolRoute({ content }).kind).toBe("search");
  });
});
