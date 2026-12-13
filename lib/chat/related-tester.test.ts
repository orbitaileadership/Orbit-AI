import { describe, expect, it } from "vitest";
import { hideRelatedMarkers, parseRelated } from "./related";
import { prepareMarkdown } from "@/components/markdown";
import { cleanAnswer } from "@/lib/export/export";

// Student-tester cases for #138 PR 2 (synthetic text only). These document bugs found in round 1 of PR 2 testing.
const ANSWER = "Photosynthesis makes glucose [W1].";

describe("Related marker written over several lines", () => {
  const text = `${ANSWER}\n\n[[related:\nWhat is chlorophyll? |\nWhere does the Calvin cycle happen? |\nWhy are leaves green?]]`;

  it("never leaves question text, pipes or ]] in the answer, copy or export", () => {
    for (const shown of [hideRelatedMarkers(text, true), parseRelated(text).clean, cleanAnswer(text, []), prepareMarkdown(text, [], true)]) {
      expect(shown).not.toContain("]]");
      expect(shown).not.toContain("Why are leaves green?");
    }
  });
});

describe("Related marker with one bulleted question per line and no pipes (round 2)", () => {
  it("never merges the lines into one long question", () => {
    const text = `${ANSWER}\n\n[[related:\n- What is chlorophyll?\n- Where does the Calvin cycle happen?\n- Why are leaves green?\n]]`;
    const { clean, questions } = parseRelated(text);
    expect(clean).toBe(ANSWER);
    for (const q of questions) expect(q).not.toMatch(/\?.+\?/); // one question per entry, never "A? - B? - C?"
  });
});

describe("Related marker text inside code", () => {
  it("is left alone in a fenced code block (the student's code example is not deleted)", () => {
    const text = "MediaWiki-style syntax:\n\n```\n[[related: Page A | Page B]]\n```\n\nDone.";
    expect(prepareMarkdown(text, [], true)).toContain("[[related: Page A | Page B]]");
    expect(cleanAnswer(text, [])).toContain("[[related: Page A | Page B]]");
  });

  it("is left alone in inline code and does not become Related questions", () => {
    const text = "Write `[[related: Page A]]` on the page.";
    expect(prepareMarkdown(text, [], true)).toContain("`[[related: Page A]]`");
    expect(parseRelated(text).questions).toEqual([]);
  });
});
