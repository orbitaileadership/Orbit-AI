import { describe, expect, it } from "vitest";
import { hideRelatedMarkers, parseRelated, relatedMarker, RELATED_MAX_CHARS, tidyQuestion } from "./related";

// Synthetic replies only.
const ANSWER = "AVL trees stay balanced by rotations [W1]. Lookups are O(log n) [W2].";
const MARKER = "[[related: How does a left rotation work? | What is a red-black tree? | When is a B-tree better?]]";
const FULL = `${ANSWER}\n\n${MARKER}`;
const Q3 = ["How does a left rotation work?", "What is a red-black tree?", "When is a B-tree better?"];

const leaks = (s: string) => /\[\[|related\s*:|\]\]/i.test(s) || Q3.some((q) => s.includes(q)) || /left rotation|red-black|B-tree/.test(s);

describe("parseRelated", () => {
  it("exactly 3 questions, in order, and the text without the marker", () => {
    expect(parseRelated(FULL)).toEqual({ clean: ANSWER, questions: Q3 });
  });

  it("missing marker: no questions, text unchanged", () => {
    expect(parseRelated(ANSWER)).toEqual({ clean: ANSWER, questions: [] });
  });

  it.each([
    ["no closing ]]", `${ANSWER}\n\n[[related: One? | Two? | Three?`],
    ["empty body", `${ANSWER}\n\n[[related: ]]`],
    ["only separators", `${ANSWER}\n\n[[related: | | ]]`],
    ["nested [[", `${ANSWER}\n\n[[related: One? [[Two?]] | Three?]]`],
    ["no closing ]] mid-text", `${ANSWER}\n[[related: One? | Two?\nMore text.`],
  ])("malformed (%s): no questions, no marker syntax visible, no throw", (_, text) => {
    const r = parseRelated(text);
    expect(r.questions).toEqual([]);
    expect(r.clean).not.toMatch(/\[\[|related\s*:|\]\]/i);
    expect(r.clean.startsWith(ANSWER)).toBe(true);
  });

  it("a wrong keyword is not the marker: no questions (the text is left as the model wrote it)", () => {
    expect(parseRelated(`${ANSWER}\n\n[[relatd: One? | Two?]]`).questions).toEqual([]);
  });

  it("fewer than 3 keeps the valid ones; more than 3 keeps the first 3 valid", () => {
    expect(parseRelated(`${ANSWER}\n[[related: Only one?]]`).questions).toEqual(["Only one?"]);
    expect(parseRelated(`${ANSWER}\n[[related: One? | | Two?]]`).questions).toEqual(["One?", "Two?"]);
    expect(parseRelated(`${ANSWER}\n[[related: A? | B? | C? | D? | E?]]`).questions).toEqual(["A?", "B?", "C?"]);
  });

  it("drops blank, duplicate, over-long, link and HTML entries", () => {
    const long = `${"x".repeat(RELATED_MAX_CHARS)}?`;
    const text = `${ANSWER}\n[[related: What is X? |   | what is x? | ${long} | See https://evil.example | <b>bold</b> | www.example.com | Why Y? | How Z?]]`;
    expect(parseRelated(text).questions).toEqual(["What is X?", "Why Y?", "How Z?"]);
  });

  it("strips citation tags, Markdown, bullets and quotes from questions", () => {
    const text = `${ANSWER}\n[[related: - **What is X?** [W1] | 2. "Why _Y_?" [S3] | \`How\` Z?]]`;
    expect(parseRelated(text).questions).toEqual(["What is X?", "Why Y?", "How Z?"]);
  });

  it("two markers: both hidden, the last one (end of reply) is used", () => {
    const text = `${ANSWER}\n[[related: Old one?]]\nMore.\n${MARKER}`;
    const r = parseRelated(text);
    expect(r.questions).toEqual(Q3);
    expect(r.clean).toBe(`${ANSWER}\nMore.`);
  });

  it("is case and space tolerant in the keyword", () => {
    expect(parseRelated(`${ANSWER}\n[[ Related : One? ]]`).questions).toEqual(["One?"]);
  });

  it("canonical marker round-trips", () => {
    expect(parseRelated(`${ANSWER}\n\n${relatedMarker(Q3)}`).questions).toEqual(Q3);
    expect(relatedMarker([])).toBe("");
  });

  it("tidyQuestion rejects text without letters or digits", () => {
    expect(tidyQuestion(" ?! ")).toBeNull();
    expect(tidyQuestion("what next?")).toBe("What next?");
  });
});

describe("hideRelatedMarkers", () => {
  it("hides a complete marker", () => {
    expect(hideRelatedMarkers(FULL, true).trim()).toBe(ANSWER);
    expect(hideRelatedMarkers("a [[related: x?]] b", true)).toBe("a b");
  });

  it("hides every unfinished prefix while streaming, at every 1-character split", () => {
    for (let i = 0; i <= FULL.length; i++) {
      const shown = hideRelatedMarkers(FULL.slice(0, i));
      expect(leaks(shown), `prefix ${i}: ${JSON.stringify(shown)}`).toBe(false);
      expect(ANSWER.startsWith(shown.trimEnd()) || shown.trimEnd() === ANSWER).toBe(true);
    }
    expect(hideRelatedMarkers(FULL, true).trim()).toBe(parseRelated(FULL).clean);
  });

  it("hides the marker under random chunkings (accumulated text checked at each step)", () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let run = 0; run < 50; run++) {
      let acc = "";
      let i = 0;
      while (i < FULL.length) {
        const n = 1 + Math.floor(rand() * 12);
        acc += FULL.slice(i, i + n);
        i += n;
        expect(leaks(hideRelatedMarkers(acc))).toBe(false);
      }
      expect(hideRelatedMarkers(acc, true).trim()).toBe(parseRelated(FULL).clean);
    }
  });

  it("leaves ordinary brackets alone", () => {
    const code = "```python\nm = [[1, 2], [3, 4]]\n```";
    expect(hideRelatedMarkers(code, true)).toBe(code);
    expect(hideRelatedMarkers(code)).toBe(code);
    expect(hideRelatedMarkers("See the list [W1] and [[wiki link]].", true)).toBe("See the list [W1] and [[wiki link]].");
    // A final sentence ending in "[" is kept; while streaming it may be the start of a marker.
    expect(hideRelatedMarkers("Open bracket: [", true)).toBe("Open bracket: [");
    expect(hideRelatedMarkers("Open bracket: [")).toBe("Open bracket:");
  });

  it("a cut-off (partial) reply ending inside a marker shows no marker and lists nothing", () => {
    const cut = `${ANSWER}\n\n[[related: How does a left rot`;
    expect(hideRelatedMarkers(cut, true).trim()).toBe(ANSWER);
    expect(parseRelated(cut)).toEqual({ clean: ANSWER, questions: [] });
    expect(hideRelatedMarkers(`${ANSWER}\n\n[[rel`, true).trim()).toBe(ANSWER);
  });
});

describe("round 1 fixes: multi-line markers, code, debris", () => {
  const ML = `${ANSWER}\n\n[[related:\nHow does a left rotation work? |\nWhat is a red-black tree? |\nWhen is a B-tree better?]]`;

  it("a marker over several lines is hidden and parsed as one", () => {
    expect(parseRelated(ML)).toEqual({ clean: ANSWER, questions: Q3 });
    expect(hideRelatedMarkers(ML, true).trim()).toBe(ANSWER);
  });

  it("a multi-line marker never leaks at any 1-character split while streaming", () => {
    for (let i = 0; i <= ML.length; i++) {
      const shown = hideRelatedMarkers(ML.slice(0, i));
      expect(leaks(shown), `prefix ${i}: ${JSON.stringify(shown)}`).toBe(false);
    }
  });

  it("an unclosed multi-line marker at the end of a final reply is hidden to the end", () => {
    const cut = `${ANSWER}\n\n[[related:\nHow does a left rotation work? |\nWhat is a red`;
    expect(parseRelated(cut)).toEqual({ clean: ANSWER, questions: [] });
  });

  it("a marker body longer than the limit is not hunted for a far-away ]]", () => {
    const far = `${ANSWER}\n[[related: open\n${"text ".repeat(200)}\nlater ]] end`;
    const r = parseRelated(far);
    expect(r.questions).toEqual([]);
    expect(r.clean).toContain("later ]] end"); // ordinary text after the unclosed line stays
    expect(r.clean).not.toContain("[[related");
  });

  it("markers inside fenced or inline code stay as written and give no questions", () => {
    const fenced = "Wiki syntax:\n\n```\n[[related: Page A | Page B]]\n```\n\nDone.";
    expect(hideRelatedMarkers(fenced, true)).toBe(fenced);
    expect(hideRelatedMarkers(fenced)).toBe(fenced);
    expect(parseRelated(fenced)).toEqual({ clean: fenced, questions: [] });
    const inline = "Write `[[related: Page A]]` on the page.";
    expect(hideRelatedMarkers(inline, true)).toBe(inline);
    expect(parseRelated(inline).questions).toEqual([]);
    // A real marker after the code is still found.
    expect(parseRelated(`${fenced}\n\n${MARKER}`)).toEqual({ clean: fenced, questions: Q3 });
  });

  it.each([
    ["trailing punctuation", `${ANSWER}\n\n${MARKER}.`],
    ["a bullet", `${ANSWER}\n\n- ${MARKER}`],
    ["a bold label", `${ANSWER}\n\n**Related:** ${MARKER}`],
    ["a heading label", `${ANSWER}\n\n### Follow-up questions: ${MARKER}`],
    ["a label line above", `${ANSWER}\n\n**Related:**\n${MARKER}`],
    ["a numbered bullet and emphasis", `${ANSWER}\n\n1. *${MARKER}*`],
  ])("removes the whole marker line with %s", (_, text) => {
    expect(parseRelated(text)).toEqual({ clean: ANSWER, questions: Q3 });
  });

  it("keeps real text that shares the marker's line", () => {
    expect(parseRelated(`Intro ${MARKER} and more text.`)).toEqual({ clean: "Intro and more text.", questions: Q3 });
    expect(parseRelated(`${MARKER} Trailing sentence.`).clean).toBe("Trailing sentence.");
  });
});

describe("round 2: one question per line without pipes", () => {
  it("splits on line breaks when the body has no |, tidying bullets and numbering", () => {
    expect(parseRelated(`${ANSWER}\n\n[[related:\n- How does a left rotation work?\n2. What is a red-black tree?\n* When is a B-tree better?\n- extra one?\n]]`))
      .toEqual({ clean: ANSWER, questions: Q3 });
  });
  it("still splits on | when present, even over several lines", () => {
    expect(parseRelated(`${ANSWER}\n[[related:\nHow does a left rotation work? |\nWhat is a red-black tree? | When is a B-tree better?]]`).questions).toEqual(Q3);
  });
  it("dedupes and drops blank lines in the line form", () => {
    expect(parseRelated(`${ANSWER}\n[[related:\n- One?\n\n- one?\n- Two?]]`).questions).toEqual(["One?", "Two?"]);
  });
});
