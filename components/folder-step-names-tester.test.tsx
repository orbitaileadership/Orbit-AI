// #146 PR 8a, student-tester round 5 (bug 9): two folder steps for files in the same long folder must still be told
// apart on a phone. At 320 and 375 wide both rows were cut off at the end ("Read synthetic-notes/week-03/l…"), so the
// student couldn't see which file failed. Expectation: each row keeps the file's own name readable (not inside the
// cut-off text); only the folder part may be shortened. Synthetic data, no network.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FolderActivity } from "./folder-activity";

const dir = "synthetic-notes/week-03/";
const okName = "lecture-recording-transcript-cleaned.txt";
const badName = "lecture-recording-transcript-denied-copy.txt";

/** The class list of the innermost element whose own text contains `text`. */
function innermostClasses(html: string, text: string): string[] {
  const at = html.indexOf(text);
  expect(at).toBeGreaterThan(-1);
  const before = html.slice(0, at);
  const open = before.lastIndexOf("<");
  const tag = before.slice(open);
  return (/class="([^"]*)"/.exec(tag)?.[1] ?? "").split(" ");
}

describe("folder steps in the same long folder (tester round 5, bug 9)", () => {
  it("shows each file's own name, so a done and a failed read can be told apart", () => {
    const html = renderToStaticMarkup(
      createElement(FolderActivity, {
        onDecide: () => {},
        items: [
          // A step still running keeps the list open (a closed list renders no rows).
          { id: "s0", name: "list_files", label: "Folder · List files", status: "running" },
          { id: "s1", name: "read_file", label: `Folder · Read ${dir}${okName}`, status: "ok" },
          { id: "s2", name: "read_file", label: `Folder · Read ${dir}${badName}`, status: "error", detail: "The browser didn't allow access to the folder. Connect the folder again and retry." },
        ],
      }),
    );
    for (const name of [okName, badName]) expect(innermostClasses(html, name)).not.toContain("truncate");
  });
});
