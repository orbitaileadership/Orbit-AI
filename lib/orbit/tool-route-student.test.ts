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
    "Find sources for my essay on climate change",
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
    "Can you search my notes and also online for more on mitosis?",
    "Look online for practice problems on integrals",
    "What are the latest studies on caffeine and sleep?",
    "Who is the prime minister of Canada right now?",
    "Find me some articles on climate change for my essay",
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
    "Search my notes online for more chain rule examples",
    "google my professor's research paper",
    "Summarize https://example.test/article for my class",
    "Find me some articles on climate change for my essay",
    "who is the prime minister right now",
    "Can you google when Western's reading week is?",
    "check online if the library is open",
    "search the internet for scholarships for first-year students",
    "Can you check online for my course textbook price?",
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
