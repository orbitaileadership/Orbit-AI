import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { ORBIT_THINKING_OPTIONS, OrbitTools, THINKING_NOTE, thinkingLabel } from "./orbit-tools";

const noop = () => {};
const render = (extra: Partial<Parameters<typeof OrbitTools>[0]> = {}) => renderToStaticMarkup(createElement(OrbitTools, {
  onAddFiles: noop, addFilesHint: "Up to 3 text documents, like PDF or Word", canAddFiles: true,
  course: null, thinking: DEFAULT_THINKING_LEVEL, onThinking: noop, ...extra,
}));

describe("Orbit's Tools button", () => {
  it("is one labelled menu button, closed at first", () => {
    const html = render();
    expect(html).toContain(">Tools</button>");
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="menu"');
  });

  it("offers the same thinking levels as before, Medium first selected", () => {
    expect(ORBIT_THINKING_OPTIONS.map((o) => o.value)).toEqual(["auto", "low", "medium", "high"]);
    const html = render({ defaultOpen: true });
    expect(html).toContain("Thinking level: Medium");
    expect(html).toContain(THINKING_NOTE);
    expect(html.match(/role="menuitemradio"/g)).toHaveLength(4);
    expect(html).toMatch(/aria-checked="true"[^>]*>Medium</);
    expect(thinkingLabel("auto")).toBe("Auto");
  });

  it("holds only what Orbit can do today", () => {
    const html = render({ defaultOpen: true, course: { name: "Synthetic Biology 101" }, onClearCourse: noop });
    expect(html).toContain("Add files");
    expect(html).toContain("Synthetic Biology 101");
    expect(html).toContain(">Remove</button>");
    for (const missing of [/search/i, /image/i, /python/i, /plugin/i, /folder/i, /study mode/i, /quiz/i, /voice/i, /dictat/i, /coming soon/i, /only use my course/i])
      expect(html).not.toMatch(missing);
  });

  it("shows a saved chat's course without a remove button, and disables Add files when full", () => {
    const html = render({ defaultOpen: true, course: { name: "Synthetic Course" }, canAddFiles: false });
    expect(html).toContain("Synthetic Course");
    expect(html).not.toContain(">Remove</button>");
    expect(html).toMatch(/role="menuitem"[^>]*disabled=""/);
  });

  it("can be disabled while an answer runs", () => {
    expect(render({ disabled: true })).toMatch(/<button[^>]*disabled=""[^>]*aria-haspopup="menu"/);
  });
});
