// #146 PR 8a (tester bug 8, fix round 5): a folder or app step keeps its dot or logo, its cut-off label and its status
// on one row that never wraps; only a failed step's reason goes below that row, in full and wrapping. Shared by the four
// chats and Orbit. Synthetic data, no network.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FolderActivity } from "./folder-activity";
import { PLUGINS } from "@/lib/plugins/catalog";

const reason = "The folder helper couldn't open synthetic-notes/week-12/very-long-lecture-file-name-about-osmosis.md because it was moved.";
const longPath = `Read ${"synthetic-notes/week-12/".repeat(3)}osmosis-lecture-notes.md`.slice(0, 80);

/** Each `<tag ...>…</tag>` element whose opening tag matches `open`, with its balanced inner markup. */
function elements(html: string, tag: string, open: RegExp) {
  const out: { attrs: string; inner: string; rest: string }[] = [];
  const re = new RegExp(`<${tag}(\\s[^>]*)?>`, "g");
  for (let m; (m = re.exec(html)); ) {
    if (!open.test(m[0])) continue;
    const tags = new RegExp(`<${tag}(\\s[^>]*)?>|</${tag}>`, "g");
    tags.lastIndex = re.lastIndex;
    let depth = 1;
    let t: RegExpExecArray | null = null;
    while (depth && (t = tags.exec(html))) depth += t[0].startsWith("</") ? -1 : 1;
    const end = t ? tags.lastIndex : html.length;
    out.push({ attrs: m[0], inner: html.slice(re.lastIndex, end - `</${tag}>`.length), rest: html.slice(end) });
  }
  return out;
}
const classes = (attrs: string) => (/class="([^"]*)"/.exec(attrs)?.[1] ?? "").split(" ");
const render = (items: Parameters<typeof FolderActivity>[0]["items"]) =>
  renderToStaticMarkup(createElement(FolderActivity, { onDecide: () => {}, items }));

function expectOneLineRow(row: { attrs: string; inner: string }) {
  const c = classes(row.attrs);
  expect(c).toEqual(expect.arrayContaining(["flex", "min-w-0", "items-center"]));
  expect(c).not.toContain("flex-wrap");
  expect(row.inner).toMatch(/<span class="min-w-0 truncate">[^<]+<\/span>/);
  expect(row.inner).toMatch(/<span class="shrink-0 text-ink-subtle">· [^<]+<\/span>/);
  expect(row.inner).not.toContain("—");
}

describe("folder step rows (tester bug 8)", () => {
  it("keeps dot, label and status on one non-wrapping row, with the error reason below it", () => {
    const html = render([
      { id: "a1", name: "list_files", label: "Folder · List files", status: "running" },
      { id: "a2", name: "read_file", label: `Folder · ${longPath}`, status: "error", detail: reason },
      { id: "a3", name: "read_file", label: `Folder · ${longPath}`, status: "ok" },
    ]);
    const rows = elements(html, "span", /data-step-row/);
    expect(rows).toHaveLength(3);
    rows.forEach(expectOneLineRow);
    // The label may be split into verb, folder part and file name (tester bug 9), but it still reads as the whole path.
    expect(rows[1].inner.replace(/<[^>]*>/g, "")).toBe(`${longPath}· Failed`);

    // Each step stacks its row and the reason; the step itself doesn't wrap either.
    const steps = elements(html, "li", /flex-col/);
    expect(steps).toHaveLength(3);
    for (const li of steps) expect(classes(li.attrs)).not.toContain("flex-wrap");

    // The reason is the row's next sibling, in full, wrapping, never cut off or hidden in a hover title.
    const failed = steps.find((li) => li.inner.includes("—"))!;
    const after = elements(failed.inner, "span", /data-step-row/)[0].rest;
    const error = /^<span class="([^"]*)">— ([^<]*)<\/span>$/.exec(after)!;
    expect(error).not.toBeNull();
    expect(error[2]).toBe(reason.replace(/'/g, "&#x27;"));
    expect(error[1].split(" ")).toEqual(expect.arrayContaining(["whitespace-normal", "break-words", "text-danger"]));
    expect(error[1]).not.toContain("truncate");
    expect(html).not.toContain("title=");
  });

  it("keeps an app step's logo, label and status on one non-wrapping row", () => {
    const tool = PLUGINS[0].tools[0].name as string;
    const html = render([{ id: "g1", name: tool, label: `${PLUGINS[0].name} · ${longPath}`, status: "connect" }]);
    const rows = elements(html, "span", /data-step-row/);
    expect(rows).toHaveLength(1);
    expectOneLineRow(rows[0]);
    expect(rows[0].inner).toContain("<svg");
  });

  // Tester bug 9, reviewer round 6: flex shrink is weighted by size, so a file name that shrinks at all loses its first
  // characters while part of the folder still shows. jsdom can't lay out, so this checks the structure that prevents it:
  // the folder part is the only part that shrinks, and the file name doesn't shrink but is capped at the whole space
  // (`max-w-full` of the path wrapper) and cut from its start. Measured in headless Chromium at 300–1280 (handoff).
  it("lets only the folder part shrink; the file name is capped at the whole space and cut from its start", () => {
    const dir = "synthetic-notes/week-03/";
    const labels = [`Read ${dir}abc-defghijklmnop.txt`, `Read ${dir}notes (1).txt`, `Move ${dir}draft.md → synthetic-notes/archive/draft-final.md`];
    const html = render([
      { id: "r0", name: "list_files", label: "Folder · Looked in the folder", status: "running" },
      ...labels.map((l, i) => ({ id: `r${i + 1}`, name: l.startsWith("Move") ? "move_path" : "read_file", label: `Folder · ${l}`, status: "ok" as const })),
    ]);
    const rows = elements(html, "span", /data-step-row/);
    expect(rows).toHaveLength(4);
    expect(elements(rows[0].inner, "span", /data-step-path/)).toHaveLength(0);
    labels.forEach((label, i) => {
      const row = rows[i + 1];
      const cut = label.lastIndexOf("/");
      const verb = elements(row.inner, "span", /whitespace-pre/)[0];
      expect(classes(verb.attrs)).toContain("shrink-0");
      expect(verb.inner).toBe(label.slice(0, label.indexOf(" ") + 1));
      const [path] = elements(row.inner, "span", /data-step-path/);
      expect(classes(path.attrs)).toEqual(expect.arrayContaining(["flex", "min-w-0", "flex-1"]));
      // The path wrapper holds exactly two parts: the folder part, then the file name.
      const folder = /^<span class="([^"]*)">([^<]*)<\/span>/.exec(path.inner)!;
      expect(folder[1].split(" ").sort()).toEqual(["min-w-0", "truncate"]);
      expect(folder[2].replace(/&gt;/g, ">")).toBe(label.slice(verb.inner.length, cut + 1));
      const [file] = elements(path.inner, "span", /data-step-file/);
      expect(path.inner).toBe(`${folder[0]}<span${file.attrs.slice(5)}${file.inner}</span>`);
      const c = classes(file.attrs);
      expect(c).toEqual(expect.arrayContaining(["shrink-0", "max-w-full", "truncate", "[direction:rtl]"]));
      expect(c.filter((x) => /^(shrink|min-w|flex-)/.test(x) && x !== "shrink-0")).toEqual([]);
      expect(file.inner).toBe(`<span dir="ltr">${label.slice(cut + 1)}</span>`);
    });
  });
});
