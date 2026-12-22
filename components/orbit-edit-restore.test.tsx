// #146 PR 8c, fix round 4: a refused Edit reopens its edit box with the typed words, exactly once (tester R4-2, review
// round 4 problem 2); the history-read refusal on a later tool round says what may have been charged (review round 4,
// problem 1); and chat switching is unavailable while a request is pending, which is why a refusal always arrives in
// the chat it was sent from (tester round 4, R3-1 correction). The repository has no DOM test environment, so this
// checks the static render, the pure text and the wiring in components/orbit-chat.tsx. Synthetic data only.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EditQuestion } from "./orbit-study-mode";
import { orbitErrorText } from "./orbit-chat";
import { RETRY_TEXT } from "@/lib/orbit/retry";

const noop = () => {};
const source = () => readFileSync("components/orbit-chat.tsx", "utf8");
const edit = (extra: Partial<Parameters<typeof EditQuestion>[0]> = {}) =>
  renderToStaticMarkup(createElement(EditQuestion, { text: "Synthetic old question", maxChars: 15_000, disabled: false, onSave: noop, ...extra }));

describe("a refused Edit in the open chat (tester R4-2)", () => {
  it("reopens the edit box with the typed words", () => {
    const html = edit({ restore: { text: "Synthetic edited question ✨", key: 1 }, onRestoreUsed: noop });
    expect(html).toContain(`aria-label="${RETRY_TEXT.box}"`);
    expect(html).toContain("Synthetic edited question ✨");
    expect(html).not.toContain("Synthetic old question");
    expect(html).toContain(RETRY_TEXT.save);
  });
  it("every refusal before the edit is accepted restores the words: a stream error, and 402, 409, 503, offline and Stop", () => {
    const s = source();
    expect(s).toMatch(/const restoreEdit=\(\)=>\{if\(retrying\?\.edit!==undefined\)setRestoredEdit\(\{text:content,key:\+\+editRestores\.current\}\);\};/);
    // A stream error before `replaced`.
    expect(s).toMatch(/else if\(ev\.t==="error"&&retrying&&!accepted\)\{terminal=true;refused=true;setMessages\(before\);if\(ev\.code==="budget"\)setUsageLink\(true\);restoreEdit\(\);/);
    // Every refused response (402, 409, 503 …), a lost connection and Stop end in the catch before acceptance.
    expect(s).toContain("else if(!accepted&&retrying){setMessages(before);restoreEdit();}");
  });
});

describe("the restored words are used once (review round 4, problem 2)", () => {
  it("the box reports it has taken the words, and Cancel does too", () => {
    const box = readFileSync("components/orbit-study-mode.tsx", "utf8");
    expect(box).toContain("useEffect(() => { if (restore) onRestoreUsed?.(); }, [restore, onRestoreUsed]);");
    expect(box).toMatch(/const close = \(\) => \{[^\n]*onRestoreUsed\?\.\(\); \};/);
    expect(source()).toMatch(/<EditQuestion[^\n]*restore=\{restoredEdit\?\?undefined\} onRestoreUsed=\{\(\)=>setRestoredEdit\(null\)\}/);
  });
  it("any send, retry or Create image clears them, and so does opening another chat", () => {
    const s = source();
    expect(s).toContain("setBusy(true);setRestoredEdit(null);showError(\"\");"); // send: a message, Regenerate, Try again, Edit, voice
    expect(s).toContain("setBusy(true);setCreating(true);setRestoredEdit(null);"); // Create image
    expect(s).toMatch(/const token=\+\+view\.current;setRestoredEdit\(null\);/); // openChat
  });
  it("after Cancel, then Regenerate or a new message, the box mounts closed again (the restore is cleared)", () => {
    // The box is unmounted while the request is pending and mounted again after it. With the restore cleared it is the
    // closed Edit button, with the saved question's words, not the old edit's.
    const html = edit({ restore: undefined });
    expect(html).toContain(">Edit</button>");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("Synthetic edited question");
  });
});

describe("history_unavailable text (review round 4, problem 1)", () => {
  it("before an answer started: nothing was charged", () => {
    expect(orbitErrorText("history_unavailable", "start")).toMatch(/no answer was started and nothing was charged/);
  });
  it("on a later Run Python or folder round: the reply may be partly saved and may have used allowance; reopen the chat", () => {
    const text = orbitErrorText("history_unavailable", "finish");
    expect(text).toMatch(/may be partly saved/);
    expect(text).toMatch(/completed calls may use allowance/);
    expect(text).toMatch(/Reopen the chat/);
    expect(text).not.toMatch(/nothing was charged/);
  });
});

describe("chat switching while a request is pending (tester round 4, R3-1 correction)", () => {
  it("chat rows, New chat, Search chats and the course tree are disabled while busy, and disabled rows look dimmed", () => {
    const s = source();
    expect(s).toMatch(/<button data-orbit-chat-row=\{c\.id\} onClick=\{\(\)=>openListed\(c\)\} disabled=\{busy\|\|loading\}[^\n]*\n\s*className="[^"]*disabled:opacity-50"/);
    expect(s).toMatch(/<button onClick=\{newChat\} disabled=\{busy\}[^>]*disabled:opacity-50/);
    expect(s).toMatch(/<button type="button" disabled=\{busy\|\|loading\} onClick=\{\(\)=>\{setSearchOpen\(true\);/);
    expect(s).toMatch(/<CourseChatTree [^\n]*disabled=\{busy\|\|loading\}/);
    const tree = readFileSync("components/course-chat-tree.tsx", "utf8");
    expect(tree).toMatch(/<button disabled=\{disabled\} type="button" aria-current=[^\n]*disabled:opacity-50/);
  });
});

describe("tester round 5", () => {
  it("B5-2: the course and section names are dimmed when disabled, like the chat rows", async () => {
    const { CourseChatTree } = await import("./course-chat-tree");
    const html = renderToStaticMarkup(createElement(CourseChatTree, { storageKey: "test-course-tree-r5", disabled: true,
      courses: [{ id: "course", name: "Synthetic Biology 101" }], folders: [{ id: "section", name: "Synthetic Lab Section", parent_course_id: "course" }],
      chats: [{ id: "chat", title: "Synthetic course chat", projectId: "course", sectionFolderId: "section" }],
      activeId: null, onCourse: noop, onSection: noop, onChat: noop }));
    for (const name of ["Synthetic Biology 101", "Synthetic Lab Section"]) {
      const button = html.match(new RegExp(`<button[^>]*>${name}</button>`))?.[0] ?? "";
      expect(button).toContain("disabled");
      expect(button).toContain("disabled:opacity-50");
    }
  });
  it("B5-1: a reopened edit box scrolls itself fully into view (nearest) after the chat's own scrolls", () => {
    const src = readFileSync("components/orbit-study-mode.tsx", "utf8");
    expect(src).toMatch(/if \(restored === undefined\) return;\s*const frame = requestAnimationFrame\(\(\) => wrap\.current\?\.scrollIntoView\?\.\(\{ block: "nearest" \}\)\);\s*return \(\) => cancelAnimationFrame\(frame\);\s*\}, \[restored\]\);/);
    expect(src).toMatch(/<div ref=\{wrap\} className="w-full max-w-\[85%\] rounded-2xl/);
    // The reopened box still renders (no layout in this test environment; checked at 375×812 in a browser).
    expect(edit({ restore: { text: "Synthetic edited question", key: 2 }, onRestoreUsed: noop })).toContain("Synthetic edited question");
  });
});
