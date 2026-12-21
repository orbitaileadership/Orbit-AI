import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { DOUBLE_TAP_MS, isDoubleTap, ORBIT_THINKING_OPTIONS, OrbitTools, THINKING_NOTE, placeMenu, thinkingLabel } from "./orbit-tools";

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
    expect(html).toMatch(/role="menuitem"[^>]*aria-label="Remove course Synthetic Biology 101"[^>]*>.*Remove course<\/span><\/button>/);
    for (const missing of [/search/i, /image/i, /python/i, /plugin/i, /folder/i, /study mode/i, /quiz/i, /voice/i, /dictat/i, /coming soon/i, /only use my course/i])
      expect(html).not.toMatch(missing);
  });

  it("doesn't repeat the course name as visible text (the course line above the box shows it)", () => {
    const html = render({ defaultOpen: true, course: { name: "Synthetic Biology 101" }, onClearCourse: noop });
    const visible = html.replace(/<[^>]*>/g, " ");
    expect(visible).not.toContain("Synthetic Biology 101");
    expect(visible).toContain("Remove course");
    expect(html.match(/Synthetic Biology 101/g)).toHaveLength(1); // only in the Remove item's aria-label
    expect(html).toMatch(/class="[^"]*min-h-11[^"]*"[^>]*aria-label="Remove course Synthetic Biology 101"/);
  });

  it("shows no course item in a saved chat, and disables Add files when full", () => {
    const html = render({ defaultOpen: true, course: { name: "Synthetic Course" }, canAddFiles: false });
    expect(html).not.toContain("Synthetic Course");
    expect(html).not.toContain("Remove course");
    expect(html.match(/role="menuitem"/g)).toHaveLength(1);
    expect(html).toMatch(/role="menuitem"[^>]*disabled=""/);
  });

  it("can be disabled while an answer runs", () => {
    expect(render({ disabled: true })).toMatch(/<button[^>]*disabled=""[^>]*aria-haspopup="menu"/);
  });

  it("keeps static text out of the menu's items and uses a unique label id", () => {
    const html = render({ defaultOpen: true, course: { name: "Synthetic Biology 101" }, onClearCourse: noop });
    expect(html).not.toMatch(/<div role="presentation"/);
    expect(html).not.toContain('id="orbit-thinking-label"');
    const id = /role="group" aria-labelledby="([^"]+)"/.exec(html)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`<p role="presentation" id="${id}"`);
  });

  it("ignores the second half of a double tap", () => {
    expect(DOUBLE_TAP_MS).toBe(400);
    expect(isDoubleTap(true, 2, 150)).toBe(true); // double click: second click keeps it open
    expect(isDoubleTap(true, 1, 150)).toBe(true); // double tap reported as two single taps
    expect(isDoubleTap(true, 1, 900)).toBe(false); // a later single tap closes
    expect(isDoubleTap(true, 0, 50)).toBe(false); // keyboard Enter/Space still toggles
    expect(isDoubleTap(false, 1, 50)).toBe(false); // a closed menu always opens
  });
});

describe("Where the Tools menu opens", () => {
  // Phone 375x600: 56px header, chat area to the bottom of the screen.
  const area = { top: 56, bottom: 600 };
  it("opens upward when the whole menu fits between the header and the button", () => {
    expect(placeMenu(area, { top: 480, bottom: 516 }, 300)).toEqual({ up: true, max: 408 });
  });
  it("opens downward when it only fits below, and never under the header", () => {
    const place = placeMenu(area, { top: 200, bottom: 236 }, 300);
    expect(place.up).toBe(false);
    expect(place.max).toBeGreaterThanOrEqual(300);
  });
  it("picks the bigger side and scrolls inside when it fits neither way", () => {
    expect(placeMenu(area, { top: 300, bottom: 336 }, 400)).toEqual({ up: false, max: 248 });
    const up = placeMenu(area, { top: 320, bottom: 356 }, 400);
    expect(up).toEqual({ up: true, max: 248 });
    expect(320 - 8 - up.max).toBeGreaterThanOrEqual(56); // its top edge stays below the header
  });
});

import { FOLDER_TEXT, PYTHON_TEXT } from "./orbit-tools";
describe("Run Python and Folder in Tools (#146 PR 8a)", () => {
  it("come after Create image and before Remove course and Thinking level, each with its state", () => {
    const html = render({ defaultOpen: true, course: { name: "Synthetic Course" }, onClearCourse: noop, onImage: noop, canImage: true, onSearch: noop, python: false, onPython: noop, folder: null, onFolder: noop });
    const at = (text: string) => html.indexOf(text);
    expect(at("Create image")).toBeLessThan(at(PYTHON_TEXT.item));
    expect(at(PYTHON_TEXT.item)).toBeLessThan(at(`>${FOLDER_TEXT.item}<`));
    expect(at(`>${FOLDER_TEXT.item}<`)).toBeLessThan(at("Remove course"));
    expect(at("Remove course")).toBeLessThan(at("Thinking level"));
    expect(html).toMatch(/role="menuitemcheckbox" aria-checked="false"[^>]*class="[^"]*min-h-11/);
    expect(html).toContain(PYTHON_TEXT.hintOff);
    expect(html).toContain(FOLDER_TEXT.hintOff);
  });
  it("show when Run Python is on and which folder is chosen", () => {
    const html = render({ defaultOpen: true, python: true, onPython: noop, folder: "Synthetic notes", onFolder: noop });
    expect(html).toMatch(/role="menuitemcheckbox" aria-checked="true"/);
    expect(html).toContain(PYTHON_TEXT.hintOn);
    expect(html).toContain(FOLDER_TEXT.hintOn("Synthetic notes"));
    expect(html).toMatch(/aria-haspopup="dialog"/);
  });
  it("aren't listed where they aren't offered (quiz chats pass no callbacks)", () => {
    const html = render({ defaultOpen: true, python: true, folder: "Synthetic notes" });
    expect(html).not.toMatch(/python/i);
    expect(html).not.toContain(FOLDER_TEXT.item + "<");
  });
});
