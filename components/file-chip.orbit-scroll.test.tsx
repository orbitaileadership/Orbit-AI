import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FileChip } from "./file-chip";

// #146 PR 3 student test: on a phone, after a message with an attached file, any Orbit error (for example sending while
// offline) scrolls the whole page up: the header (menu button and AI switcher) leaves the screen and a blank area appears
// under the message box, and it stays that way after a successful retry.
// Cause: the chip's screen-reader status (`sr-only`, which is `position: absolute`) has no positioned parent inside the
// chat's scroll area, so it is laid out relative to <main> far below the screen and makes the page itself taller than the
// screen. PR 3's new `scrollIntoView` on the error line then scrolls the page to fit it.
// The fix may live in the chip (a positioned root, as below) or in how Orbit brings the error into view; update this test
// to match whichever fix is chosen.
const render = () => renderToStaticMarkup(<FileChip name="synthetic-notes.txt" kind="document" state="ready" />);

describe("FileChip inside a scrolling chat", () => {
  it("keeps its screen-reader status text", () => {
    expect(render()).toContain('role="status"');
  });

  it.fails("keeps its absolutely positioned status inside the chip, so it can't make the page taller than the screen", () => {
    const root = /^<div[^>]*class="([^"]*)"/.exec(render())?.[1] ?? "";
    expect(root.split(/\s+/)).toContain("relative");
  });
});
