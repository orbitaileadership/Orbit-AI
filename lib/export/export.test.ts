import { describe, expect, it } from "vitest";
import type { Source } from "@/components/answer-text";
import { answerMarkdown, chatMarkdown, cleanAnswer, fileSlug, markdownTables, normalizeMath, toCsv, toPlainText, type ExportMessage } from "./export";

const src: Source[] = [
  { n: 1, fileId: "f", fileName: "lec3.pdf", page: 4, label: "lec3.pdf, p. 4", excerpt: "x" },
  { n: 1, fileId: "", fileName: "", page: null, label: "Khan Academy: Variance", excerpt: "y", kind: "web", url: "https://khanacademy.org/v" },
];

describe("answer export", () => {
  it("keeps equations and real references, drops quiz markers and made-up citations", () => {
    const md = answerMarkdown({ role: "assistant", content: "Variance is \\(\\sigma^2\\) [S1] and see [S9] [W1].\n[[quiz: right | variance]]\n\\[ s^2 = \\frac{1}{n-1}\\sum (x_i-\\bar x)^2 \\]", sources: src });
    expect(md).toContain("Variance is $\\sigma^2$ [S1] and see [W1].");
    expect(md).toContain("$$s^2 = \\frac{1}{n-1}\\sum (x_i-\\bar x)^2$$");
    expect(md).not.toContain("quiz");
    expect(md).toContain("- [S1] lec3.pdf, p. 4");
    expect(md).toContain("- [W1] Khan Academy: Variance — <https://khanacademy.org/v>");
  });

  it("leaves code alone", () => {
    expect(normalizeMath("```\nprint('\\(x\\)')\n```")).toBe("```\nprint('\\(x\\)')\n```");
  });

  it("includes Python code and output", () => {
    const md = answerMarkdown({ role: "assistant", content: "Mean is 4.", runs: [{ code: "print(4)", stdout: "4", files: ["plot.png"] }] });
    expect(md).toContain("```python\nprint(4)\n```");
    expect(md).toContain("Files made: plot.png");
  });

  it("exports a whole chat", () => {
    const md = chatMarkdown("Stats review", [
      { role: "user", content: "what is variance", attachments: ["lec3.pdf"] },
      { role: "assistant", content: "Spread [S1].", sources: src.slice(0, 1), author: "Claude Sonnet" },
    ], new Date("2026-10-12"));
    expect(md).toMatch(/^# Stats review\n\n_Exported 2026-10-12_\n\n## You\n\nwhat is variance\n\n_Attached: lec3.pdf_\n\n## Claude Sonnet\n\nSpread \[S1\]\./);
  });
});

describe("plain text", () => {
  it("removes Markdown but keeps math and links", () => {
    expect(toPlainText("## Key idea\n**Bold** and _it_ with $x^2$\n- [docs](https://a.b)\n```python\nx = 1\n```")).toBe("Key idea\nBold and it with $x^2$\n• docs (https://a.b)\nx = 1\n");
  });
});

describe("tables to CSV", () => {
  it("finds tables and writes safe CSV", () => {
    const t = markdownTables("Intro\n\n| Term | Value |\n|---|---:|\n| **mean** | 4.2 |\n| a, b | =SUM(A1) |\n| neg | -3.5 |\n\nAfter");
    expect(t).toEqual([[["Term", "Value"], ["mean", "4.2"], ["a, b", "=SUM(A1)"], ["neg", "-3.5"]]]);
    expect(toCsv(t[0])).toBe('﻿Term,Value\r\nmean,4.2\r\n"a, b",\'=SUM(A1)\r\nneg,-3.5\r\n');
  });

  it("ignores tables inside code", () => {
    expect(markdownTables("```\n| a | b |\n|---|---|\n```")).toEqual([]);
  });

  it("names files", () => {
    expect(fileSlug("What is variance? (Ch. 3)")).toBe("what-is-variance-ch-3");
    expect(fileSlug("!!!")).toBe("orbit-answer");
  });
});

describe("Related follow-up line (#138 PR 2) is never exported or copied", () => {
  const body = "Variance is spread [W1].\n\n| Front | Back |\n|---|---|\n| Variance | Spread |";
  const withMarker = `${body}\n\n[[related: What is standard deviation? | How is variance computed? | Why square the differences?]]`;
  const leaks = (s: string) => /\[\[|related\s*:|standard deviation|square the differences/i.test(s);
  const msg = (content: string): ExportMessage => ({ role: "assistant", content, sources: src });

  it("cleanAnswer, answer and chat Markdown, plain text and tables match the reply without the marker", () => {
    expect(cleanAnswer(withMarker, src)).toBe(cleanAnswer(body, src));
    expect(leaks(cleanAnswer(withMarker, src))).toBe(false);
    expect(answerMarkdown(msg(withMarker))).toBe(answerMarkdown(msg(body)));
    const date = new Date("2026-12-12T12:00:00Z");
    const chat = (c: string) => chatMarkdown("Rates", [{ role: "user", content: "What is variance?" }, msg(c)], date);
    expect(chat(withMarker)).toBe(chat(body));
    expect(leaks(toPlainText(answerMarkdown(msg(withMarker))))).toBe(false);
    expect(markdownTables(cleanAnswer(withMarker, src))).toEqual(markdownTables(cleanAnswer(body, src)));
  });

  it("a cut-off marker in a partial reply is hidden too", () => {
    expect(cleanAnswer(`${body}\n\n[[related: What is stan`, src)).toBe(cleanAnswer(body, src));
  });
});
