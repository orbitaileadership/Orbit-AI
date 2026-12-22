// #146 PR 8a fix round 4 (tester bug 8): a failed folder step's reason is shown in full, wrapping on a phone, never cut
// off with the text only in a hover title. Shared by the four chats and Orbit. Synthetic data, no network.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FolderActivity } from "./folder-activity";

const reason = "The folder helper couldn't open synthetic-notes/week-12/very-long-lecture-file-name-about-osmosis.md because it was moved.";

describe("folder step errors wrap (tester bug 8)", () => {
  it("shows the whole reason on its own wrapping line, and keeps the step label on one line", () => {
    const html = renderToStaticMarkup(createElement(FolderActivity, { onDecide: () => {}, items: [
      { id: "a1", name: "list_files", label: "Folder · List files", status: "running" },
      { id: "a2", name: "read_file", label: "Folder · Read week-12 notes", status: "error", detail: reason },
    ] }));
    const error = /<span class="([^"]*)">— ([^<]*)<\/span>/.exec(html)!;
    expect(error[2]).toBe(reason.replace(/'/g, "&#x27;"));
    expect(error[1].split(" ")).toEqual(expect.arrayContaining(["whitespace-normal", "break-words", "basis-full", "text-danger"]));
    expect(error[1]).not.toContain("truncate");
    expect(html).not.toContain("title=");
    expect(html).toContain('<span class="min-w-0 truncate">Read week-12 notes</span>');
  });
});
