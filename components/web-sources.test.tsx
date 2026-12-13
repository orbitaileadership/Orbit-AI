import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Source } from "./answer-text";
import { SourceList } from "./answer-text";
import { Markdown } from "./markdown";
import { badgeLetter, orderWebSources, popoverPosition, safeUrl, siteOf, splitVisible, titleOf, WebSourcesRow, webSourcesOf } from "./web-sources";

// Synthetic sources shaped like app/api/chat/route.ts saves them: fileName = domain, label = "<domain> — <title>".
const web = (n: number, url: string, title: string): Source => {
  const domain = new URL(url).hostname.replace(/^www\./, "");
  return { n, kind: "web", fileId: "", fileName: domain, page: null, label: `${domain} — ${title}`, excerpt: "synthetic", url };
};
const file: Source = { n: 1, fileId: "f", fileName: "notes.pdf", page: 3, label: "notes.pdf, p. 3", excerpt: "x" };
const many = (count: number) => Array.from({ length: count }, (_, i) => web(i + 1, `https://site${i + 1}.example.com/page`, `Page ${i + 1}`));
const cardLinks = (html: string) => (html.match(/<a [^>]*rel="noopener noreferrer"[^>]*aria-label=/g) ?? []).length;

describe("web source helpers", () => {
  it("badge letter comes from the registrable-looking name", () => {
    expect(badgeLetter("en.wikipedia.org")).toBe("W");
    expect(badgeLetter("www.statcan.gc.ca")).toBe("S");
    expect(badgeLetter("bbc.co.uk")).toBe("B");
    expect(badgeLetter("uwo.ca")).toBe("U");
    expect(badgeLetter("x.com")).toBe("X");
    expect(badgeLetter("localhost")).toBe("L");
    expect(badgeLetter("192.168.0.1")).toBe("1");
    expect(badgeLetter("https://www.nature.com/articles/1")).toBe("N");
    expect(badgeLetter("")).toBe("?");
    expect(badgeLetter("—")).toBe("?");
  });

  it("title strips only the saved domain prefix, with clean fallbacks", () => {
    expect(titleOf(web(1, "https://en.wikipedia.org/wiki/AVL_tree", "AVL tree"))).toBe("AVL tree");
    expect(titleOf(web(1, "https://a.example.com/", "Trees — Part 2 — Rotations"))).toBe("Trees — Part 2 — Rotations");
    expect(titleOf({ fileName: "a.example.com", label: "a.example.com — ", url: "https://a.example.com/x" })).toBe("a.example.com —");
    expect(titleOf({ fileName: "a.example.com", label: "Just a label", url: "https://a.example.com/x" })).toBe("Just a label");
    expect(titleOf({ fileName: "", label: "", url: "https://a.example.com/x" })).toBe("https://a.example.com/x");
    expect(titleOf({ fileName: "", label: "", url: undefined })).toBe("Web page");
  });

  it("site name falls back to the URL host, then a plain label", () => {
    expect(siteOf({ fileName: "nature.com", url: "https://www.nature.com/x" })).toBe("nature.com");
    expect(siteOf({ fileName: "", url: "https://www.nature.com/x" })).toBe("nature.com");
    expect(siteOf({ fileName: "", url: "not a url" })).toBe("Web page");
  });

  it("only http(s) URLs are links", () => {
    expect(safeUrl("https://a.example.com/x")).toBe("https://a.example.com/x");
    expect(safeUrl("http://a.example.com")).toBe("http://a.example.com/");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl("data:text/html,hi")).toBeNull();
    expect(safeUrl("not a url")).toBeNull();
    expect(safeUrl(undefined)).toBeNull();
  });

  it("cited sources come first in order of first citation, then the rest by number", () => {
    const s = many(5);
    expect(orderWebSources(s, "A [W3] b [W1] c [W3] d [W9] e [S2]").map((x) => x.n)).toEqual([3, 1, 2, 4, 5]);
    expect(orderWebSources([s[4], s[1], s[0]], "no citations").map((x) => x.n)).toEqual([1, 2, 5]);
    expect(orderWebSources(s, "Code `[W5]`\n```\nx[W4]\n```\nthen [W2]").map((x) => x.n)).toEqual([2, 1, 3, 4, 5]);
  });

  it("shows at most 4 cards and counts the rest", () => {
    expect(splitVisible([1, 2, 3])).toEqual({ visible: [1, 2, 3], more: 0 });
    expect(splitVisible([1, 2, 3, 4])).toEqual({ visible: [1, 2, 3, 4], more: 0 });
    expect(splitVisible([1, 2, 3, 4, 5])).toEqual({ visible: [1, 2, 3, 4], more: 1 });
    expect(splitVisible(Array.from({ length: 10 }, (_, i) => i)).more).toBe(6);
  });

  it("keeps only web sources", () => {
    expect(webSourcesOf([file, ...many(2)]).map((s) => s.kind)).toEqual(["web", "web"]);
    expect(webSourcesOf(undefined)).toEqual([]);
  });

  it("popover stays inside a phone viewport", () => {
    const vp = { width: 375, height: 812 };
    const size = { width: 288, height: 120 };
    expect(popoverPosition({ left: 360, top: 100, bottom: 118 }, size, vp)).toEqual({ left: 375 - 288 - 8, top: 124 });
    expect(popoverPosition({ left: 2, top: 100, bottom: 118 }, size, vp).left).toBe(8);
    expect(popoverPosition({ left: 100, top: 780, bottom: 798 }, size, vp).top).toBe(780 - 6 - 120);
  });
});

describe("Sources row", () => {
  it("renders a labelled row with badge, site, title and new-tab links", () => {
    const html = renderToStaticMarkup(<WebSourcesRow sources={[web(1, "https://en.wikipedia.org/wiki/AVL_tree", "AVL tree")]} text="Trees [W1]." />);
    expect(html).toContain('aria-label="Sources"');
    expect(html).toContain(">Sources</h3>");
    expect(html).toContain('href="https://en.wikipedia.org/wiki/AVL_tree"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('aria-label="AVL tree (en.wikipedia.org), opens in a new tab"');
    expect(html).toMatch(/aria-hidden="true"[^>]*>W<\/span>/);
    expect(html).not.toMatch(/more<\/button>/);
  });

  it.each([[3, 0], [4, 0], [5, 1], [10, 6]])("with %i sources shows up to 4 cards and +%i more", (count, more) => {
    const html = renderToStaticMarkup(<WebSourcesRow sources={many(count)} text="" />);
    // Cards in the row plus every source in the (hidden) full list.
    expect(cardLinks(html)).toBe(Math.min(count, 4));
    if (more) expect(html).toContain(`>+${more} more</button>`);
    else expect(html).not.toContain(" more</button>");
    for (let i = 1; i <= count; i++) expect(html).toContain(`href="https://site${i}.example.com/page"`);
  });

  it("the all-sources list is a collapsed region controlled by buttons with aria-expanded", () => {
    const html = renderToStaticMarkup(<WebSourcesRow sources={many(6)} text="" />);
    const id = /<ol id="([^"]+)" hidden=""/.exec(html)?.[1];
    expect(id).toBeTruthy();
    expect(html.match(new RegExp(`aria-expanded="false" aria-controls="${id}"`, "g"))?.length).toBe(2);
    expect(html).toContain("View all sources (6)");
    // Accessible name contains the visible "+N more" text (WCAG 2.5.3) whether expanded or not.
    expect(html).toContain('aria-label="+2 more sources"');
    expect(html).toContain(">+2 more</button>");
  });

  it("never links an unsafe URL", () => {
    const bad: Source = { n: 1, kind: "web", fileId: "", fileName: "evil.example", page: null, label: "evil.example — Bad", excerpt: "", url: "javascript:alert(1)" };
    const html = renderToStaticMarkup(<WebSourcesRow sources={[bad]} text="[W1]" />);
    expect(html).toContain("Bad");
    expect(html).not.toContain("javascript:");
    const md = renderToStaticMarkup(<Markdown sources={[bad]} text="Claim [W1]." />);
    expect(md).not.toContain("javascript:");
    expect(md).toContain('aria-label="Web source 1: evil.example"');
  });

  it("shows nothing without web sources", () => {
    for (const s of [undefined, [], [file]]) expect(renderToStaticMarkup(<WebSourcesRow sources={s} text="A [S1]" />)).toBe("");
  });

  it("the files list under the answer no longer includes web sources", () => {
    expect(renderToStaticMarkup(<SourceList sources={many(2)} />)).toBe("");
    const mixed = renderToStaticMarkup(<SourceList sources={[file, ...many(2)]} />);
    expect(mixed).toContain("From your files");
    expect(mixed).toContain("notes.pdf, p. 3");
    expect(mixed).not.toContain("From the web");
    expect(mixed).not.toContain("site1.example.com");
  });
});

describe("web citation chips", () => {
  const sources = [file, web(2, "https://en.wikipedia.org/wiki/AVL_tree", "AVL tree")];

  it("[W#] is a numbered button with a named, linked popover", () => {
    const html = renderToStaticMarkup(<Markdown sources={sources} text="Balanced [W2]." />);
    const btn = /<button[^>]*class="md-cite md-cite-web"[^>]*>2<\/button>/.exec(html)?.[0];
    expect(btn).toBeTruthy();
    expect(btn).toContain('aria-label="Web source 2: en.wikipedia.org"');
    expect(btn).toContain('aria-expanded="false"');
    const pop = /aria-controls="([^"]+)"/.exec(btn!)?.[1];
    expect(html).toContain(`id="${pop}"`);
    expect(html).toMatch(/role="group"[^>]*hidden=""/);
    expect(html).toContain("AVL tree");
    expect(html).toContain('href="https://en.wikipedia.org/wiki/AVL_tree"');
    expect(html).toContain("Open page");
    expect(html).not.toContain(">W2<");
  });

  it("while streaming (no sources yet) chips are plain numbers", () => {
    const html = renderToStaticMarkup(<Markdown text="Balanced [W2]" final={false} />);
    expect(html).toMatch(/<sup class="md-cite" aria-label="Web source 2">2<\/sup>/);
    expect(html).not.toContain("<button");
  });

  it("a final reply still drops a [W#] with no saved source", () => {
    const html = renderToStaticMarkup(<Markdown sources={sources} text="Claim [W7]." />);
    expect(html).not.toContain("md-cite");
  });

  it("mixed reply: file chips as before, web chips as buttons", () => {
    const html = renderToStaticMarkup(<Markdown sources={sources} text="File [S1] and web [W2]." />);
    expect(html).toMatch(/<sup title="notes.pdf, p. 3" class="md-cite">1<\/sup>/);
    expect(html).toMatch(/<button[^>]*md-cite-web[^>]*>2<\/button>/);
    const row = renderToStaticMarkup(<WebSourcesRow sources={sources} text="File [S1] and web [W2]." />);
    expect(row).not.toContain("notes.pdf");
  });
});
