import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { STUDY_WIDGET_ERROR_TEXT } from "@/lib/courses/quiz-output";
import { RelatedQuestions, relatedFor } from "./related-questions";
import { WebSourcesRow } from "./web-sources";
import type { Source } from "./answer-text";

// Synthetic replies only.
const Q = ["What is a red-black tree?", "How does a rotation work?", "When is a B-tree better?"];
const reply = (over: Partial<{ kind: string; status: string; content: string }> = {}) => ({
  kind: "text", status: "complete", content: `AVL trees stay balanced [W1].\n\n[[related: ${Q.join(" | ")}]]`, ...over,
});
const noop = () => {};

describe("relatedFor", () => {
  it("a completed reply with a valid marker gives its questions", () => {
    expect(relatedFor(reply())).toEqual(Q);
  });

  it.each([
    ["an old reply without the marker", reply({ content: "AVL trees stay balanced [W1]." })],
    ["a malformed marker", reply({ content: "Answer.\n\n[[related: One? | Two?" })],
    ["an empty marker", reply({ content: "Answer.\n\n[[related: ]]" })],
    ["a streaming reply", reply({ status: "streaming" })],
    ["a partial (cut-off) reply", reply({ status: "partial" })],
    ["an error reply", reply({ status: "error" })],
    ["an image reply", reply({ kind: "image" })],
    ["the study-widget error text", reply({ content: STUDY_WIDGET_ERROR_TEXT })],
    ["an empty reply", reply({ content: "" })],
  ])("none for %s", (_, m) => {
    expect(relatedFor(m)).toEqual([]);
  });
});

describe("RelatedQuestions", () => {
  it("renders a labelled region with one plain-text button per question", () => {
    const html = renderToStaticMarkup(<RelatedQuestions questions={Q} onAsk={noop} />);
    expect(html).toContain('aria-label="Related"');
    expect(html).toContain(">Related</h3>");
    expect(html.match(/<button type="button"/g)).toHaveLength(3);
    for (const q of Q) expect(html).toContain(`<span class="min-w-0 flex-1 break-words">${q}</span>`);
    expect(html).not.toContain('aria-disabled="');
    expect(html).not.toContain("<a ");
  });

  it("escapes question text (no HTML or Markdown is interpreted)", () => {
    const html = renderToStaticMarkup(<RelatedQuestions questions={["Is 2 & 3 < 5?"]} onAsk={noop} />);
    expect(html).toContain("Is 2 &amp; 3 &lt; 5?");
  });

  it("is marked unavailable while a reply is running (focus stays, nothing is sent)", () => {
    const html = renderToStaticMarkup(<RelatedQuestions questions={Q} disabled onAsk={noop} />);
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(3);
    // Visibly unavailable (existing opacity utility), still focusable (no disabled attribute).
    expect(html.match(/<button type="button" aria-disabled="true" class="[^"]*aria-disabled:opacity-75/g)).toHaveLength(3);
    expect(html).not.toContain(" disabled=");
  });

  it("renders nothing without questions", () => {
    expect(renderToStaticMarkup(<RelatedQuestions questions={[]} onAsk={noop} />)).toBe("");
  });
});

describe("Sources row ignores the Related line", () => {
  it("a [W#] inside the marker never reorders the cards", () => {
    const web = (n: number): Source => ({ n, kind: "web", fileId: "", fileName: `site${n}.example.com`, page: null, label: `site${n}.example.com — Page ${n}`, excerpt: "", url: `https://site${n}.example.com/` });
    const html = renderToStaticMarkup(<WebSourcesRow sources={[web(1), web(2)]} text={"Answer with no citations.\n\n[[related: About [W2] here?]]"} />);
    expect(html.indexOf("site1.example.com")).toBeLessThan(html.indexOf("site2.example.com"));
  });
});
