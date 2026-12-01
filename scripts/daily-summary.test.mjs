import { describe, expect, it } from "vitest";
import { excerpt, slackEscape, summarize } from "./daily-summary.mjs";

const pr = (over = {}) => ({
  number: 104, title: "Use brand colour for sidebar New chat", html_url: "https://github.com/o/r/pull/104",
  merged_at: "2026-12-01T16:52:03Z", additions: 108, deletions: 2, changed_files: 5, labels: [],
  body: "## What students can do\n\nThe **New chat** button now uses the [Orbit](https://x) brand colour.\n\n🤖 Generated with Codex",
  ...over,
});

describe("excerpt", () => {
  it("takes the first sentence line, skipping headings and stripping Markdown", () => {
    expect(excerpt(pr().body)).toBe("The New chat button now uses the Orbit brand colour.");
  });
  it("keeps underscores inside names", () => {
    expect(excerpt("Adds `developer_instructions` and title_link support")).toBe("Adds developer_instructions and title_link support");
  });
  it("skips quotes, tables and code fences, and strips bullets", () => {
    expect(excerpt("> note\n| a | b |\n```\n- Adds a calendar view")).toBe("Adds a calendar view");
  });
  it("shortens long lines and handles empty bodies", () => {
    expect(excerpt("x".repeat(300), 20)).toHaveLength(20);
    expect(excerpt(null)).toBe("");
    expect(excerpt("## Only a heading")).toBe("");
  });
});

describe("slackEscape", () => {
  it("escapes the characters Slack treats as markup", () => {
    expect(slackEscape("a < b & c > d")).toBe("a &lt; b &amp; c &gt; d");
  });
});

describe("summarize", () => {
  it("returns null when nothing merged", () => {
    expect(summarize([], { date: "Tue, Dec 1" })).toBeNull();
  });
  it("lists each PR oldest first with link, size and what changed", () => {
    const text = summarize([pr({ number: 105, merged_at: "2026-12-01T18:00:00Z", title: "Later" }), pr()], { date: "Tue, Dec 1" });
    expect(text.split("\n")[0]).toBe("*Orbit daily summary · Tue, Dec 1* · 2 PRs merged to main");
    expect(text.indexOf("#104")).toBeLessThan(text.indexOf("#105"));
    expect(text).toContain("<https://github.com/o/r/pull/104|#104 Use brand colour for sidebar New chat> · +108 −2 · 5 files");
    expect(text).toContain("The New chat button now uses the Orbit brand colour.");
  });
  it("marks needs-human PRs and counts them in the header", () => {
    const text = summarize([pr({ labels: [{ name: "needs-human" }], changed_files: 1 })], { date: "Tue, Dec 1" });
    expect(text).toContain("1 PR merged to main (1 approved by a human)");
    expect(text).toContain("1 file · :raising_hand: needs-human");
  });
  it("escapes PR titles so they can't inject Slack links", () => {
    const text = summarize([pr({ title: "<https://evil.example|click> & more" })], { date: "Tue, Dec 1" });
    expect(text).toContain("#104 &lt;https://evil.example|click&gt; &amp; more>");
  });
});
