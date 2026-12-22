// #146 PR 8b student-tester round 1: what a student saw break in the browser. Synthetic data only.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OrbitChat } from "./orbit-chat";

const ext = { plugins: [{ id: "github", enabled: true }, { id: "wikipedia", enabled: true }], skills: [], personal: [] } as never;

describe("Orbit composer markup (tester round 1)", () => {
  it("has no form inside the composer form, so Open in Add from apps → GitHub or Zotero doesn't reload the page", () => {
    const html = renderToStaticMarkup(createElement(OrbitChat, { userId: "00000000-0000-4000-8000-0000000000a1", onSelectProvider: () => {}, extensions: { ext, skills: [], page: () => null } }));
    // Walk the markup and find the deepest <form> nesting.
    let depth = 0, max = 0;
    for (const m of html.matchAll(/<(\/?)form\b/g)) { depth += m[1] ? -1 : 1; max = Math.max(max, depth); }
    expect(max).toBe(1);
  });
});
