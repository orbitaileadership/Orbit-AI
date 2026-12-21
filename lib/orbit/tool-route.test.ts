import { describe, expect, it } from "vitest";
import { getModel, type ModelOption } from "@/config/models";
import { chooseToolModel, orbitToolRoute } from "./tool-route";

describe("orbitToolRoute (#146 PR 6)", () => {
  // Clear intent only (review round 1): a link, an explicit ask, news/latest/today's/right now about the world, or a
  // recent year or date with a factual question.
  it.each([
    "What happened in the news this week?",
    "Look it up: the latest synthetic library hours",
    "Can you look this up for me?",
    "Please search the web for synthetic library hours",
    "Search for reviews of the synthetic campus cafe",
    "Can you search for sources on photosynthesis?",
    "Check online whether the synthetic bookstore is open",
    "Find me sources about synthetic biology",
    "Find sources on the causes of the French Revolution",
    "Summarize https://example.com/synthetic-article",
    "What's the latest news on the synthetic transit strike?",
    "What's happening today in the synthetic city council?",
    "Is the synthetic library open right now?",
    "What is today's weather in London, Ontario?",
    "What is the current exchange rate?",
    "Who won the election in 2024?",
    "What changed in the tax rules on March 3, 2026?",
    // World news, "latest" and "right now" about the world.
    "What are the latest synthetic transit updates?",
    "Who is the synthetic prime minister right now?",
    // Review round 3: an explicit web word, or a link, wins over the study-context guard; "of course" isn't a course.
    "Of course, what's the latest news on the synthetic transit strike?",
    "Summarize https://example.test/article for my class",
    // Review round 4 (tester R4-1/R4-2): explicit web phrases only; find-sources allows up to three words before "sources".
    "Can you google when the synthetic reading week is?",
    "Find me scholarly sources on sleep deprivation",
    "find me 3 sources on climate change",
    // Round 7 (tester R7-2): a message that starts with an explicit web-search imperative, even with a study word.
    "can you search online for exam tips",
    "please google a good study timetable app",
  ])("searches for %j", content => expect(orbitToolRoute({ content })).toEqual({ kind: "search", forced: false }));

  it.each([
    "Explain the chain rule with an example",
    "Help me outline an essay on Hamlet",
    "Check the argument in my paragraph",
    "Check my latest draft for comma splices",
    "What does `const today = new Date()` do?",
    "Solve 3x + 4 = 19",
    "Explain binary search",
    "Search algorithms: compare BFS and DFS",
    "What is electric current?",
    "Explain current and voltage in a series circuit",
    "Plan my week",
    "Using my course deadlines, help me plan this week.",
    "Help me with breaking this essay into sections",
    "Write a 2024 word essay outline", // a year-like number with no factual question
    "Plan my 2026 study schedule",
    // Review round 2 (tester R2-1): the student's own material, and "right now" / "latest" / "news" in an everyday sense.
    "Can you search my notes for the Krebs cycle?",
    "Could you search my uploaded slides for the definition of entropy?",
    "look up the definition of entropy in my notes",
    "I'm so stressed right now, help me study for my midterm",
    "Explain the latest lecture slides",
    "Write a news article for my journalism assignment",
    "Explain the news value criteria in journalism",
    "Look it up in my notes",
    "Review the latest quiz results",
    // Review round 3 (tester R3-1): the study-context guard beats "right now", "latest" and dates.
    "Who's in my study group right now?",
    "What's the latest on my assignment grades?",
    "Is the exam on March 3, 2026?",
    // A web word without an ask verb is a topic, not a request to search.
    "Explain how the internet works",
    "What is web development?",
    "Is online learning effective?",
    "Compare online and in-person classes",
    // Review round 4 (tester R4-1): a web word as the topic, not the place to search.
    "Check my internet safety essay for grammar",
    "My online quiz is due tonight, can you check my answers?",
    "How do search engines like Google work?",
    "Write an essay about how Google changed search",
    "Can you check if my explanation of the internet protocol is right?",
    "Find my papers from last week",
    // Round 7: the web imperative step doesn't apply when the message names the student's own material.
    "search the web for the articles I saved on sleep",
    "google our group project topic",
  ])("answers %j without searching", content => expect(orbitToolRoute({ content })).toEqual({ kind: "plain" }));

  it("Search the web forces a search; only a literal true counts", () => {
    expect(orbitToolRoute({ content: "Explain the chain rule", web: true })).toEqual({ kind: "search", forced: true });
    expect(orbitToolRoute({ content: "Explain the chain rule", web: "true" as unknown as boolean })).toEqual({ kind: "plain" });
  });
});

// Decision round 5: own material and writing prompts stay plain. The order is now "Search the web" → link → study
// guard → writing prompt → explicit web phrase → world signal → plain, so these earlier search cases flip to plain.
// The student can still turn on "Search the web" by hand.
describe("Decision round 5: own material and writing prompts stay plain", () => {
  it.each([
    "Can you search my notes and the web for entropy?", // step 3: "my notes" is own material
    "Could you look up my textbook's topic online?", // step 3: "my textbook" is own material
    "Find sources for my essay on climate change", // step 3: "my essay" is own material
    "Search my notes online for more chain rule examples", // step 3: "my notes" is own material
    "google my professor's research paper", // step 3: "professor", "paper" are course material
    "Can you search my notes and also online for more on mitosis?", // step 3: "my notes" is own material
  ])("%s", content => expect(orbitToolRoute({ content })).toEqual({ kind: "plain" }));
});

describe("chooseToolModel", () => {
  const ids = (m: ModelOption | null) => m?.id ?? null;
  it("prefers Grok 4.7, then Claude Sonnet 5.5, then GPT-6.1 Sol", async () => {
    expect(ids(await chooseToolModel(() => true))).toBe("xai-default");
    expect(ids(await chooseToolModel(m => m.provider !== "xai"))).toBe("anthropic-default");
    expect(ids(await chooseToolModel(m => m.provider === "openai"))).toBe("openai-default");
  });
  it("returns null when none of them is available, so nothing is sent or charged", async () => {
    expect(await chooseToolModel(() => false)).toBeNull();
    expect(await chooseToolModel(async () => false)).toBeNull();
  });
  it("only picks a model that supports the student's thinking level", async () => {
    const chosen = await chooseToolModel(() => true, "high");
    if (chosen) expect(getModel(chosen.id)?.enabled).toBe(true);
    const { supportsThinkingLevel } = await import("@/config/thinking");
    if (chosen) expect(supportsThinkingLevel(chosen.apiModel)).toBe(true);
  });
});

describe("asksForPython (#146 PR 8a): a suggestion only, never a start", async () => {
  const { asksForPython } = await import("./tool-route");
  it.each([
    "Calculate the mean of 3, 4 and 5",
    "Can you compute the standard deviation of these marks?",
    "Plot this data for me",
    "Make a bar chart of my synthetic grades",
    "Draw a histogram of the exam scores",
    "Run this Python code",
    "What does this code print?",
    "Work out the average of 12, 15 and 18",
    "Run a linear regression on the synthetic data",
  ])("suggests Python for %j", content => expect(asksForPython(content)).toBe(true));
  it.each([
    "",
    "Explain graph theory",
    "Chart a career path in nursing",
    "What is a histogram?",
    "Help me plan my essay",
    "Summarize https://www.youtube.com/watch?v=synthetic",
    "What is in the news today?",
  ])("doesn't for %j", content => expect(asksForPython(content)).toBe(false));
});
