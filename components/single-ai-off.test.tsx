// #146 PR 10: what students see with the four separate chats switched off (singleAI false) and on (as before). The
// repository has no DOM test environment, so this checks static renders, the pure helpers and the source of the old-chat
// screen. vitest.config.mts runs main's tests with the switch on; every test here passes singleAI explicitly.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Course, CourseItem } from "@/lib/courses/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/app/login/actions", () => ({ signOut: vi.fn() }));

import { ChatApp } from "@/app/chat/chat-app";
import { OrbitChat, olderAppName, olderChats, NOT_ENABLED_TEXT } from "./orbit-chat";
import { CourseQuiz } from "./course-quiz";
import { AssignmentWorkspace } from "./assignment-workspace";
import { IMPORT_TARGETS, ImportHistory, importIntroText } from "./import-history";
import { planLines } from "./settings-dialog";
import { courseAi, syllabusAfterText } from "./course-workspace";
import { NEW_ORBIT_CHAT_TEXT, olderChatText, SINGLE_AI_OFF, SINGLE_AI_OFF_TEXT, singleAIRefusalText } from "@/lib/chat/single-ai-text";

const noop = () => {};
const item: CourseItem = { id: "s1", title: "Synthetic Midterm", kind: "exam", due: null, weight: "", details: "", sourceId: null, status: "todo", folderId: "f1" } as CourseItem;
const course: Course = { id: "c1", name: "Synthetic Biology", instructions: "", syllabus_id: null, updated_at: "2026-09-01T00:00:00Z",
  course_data: { name: "Synthetic Biology", term: "Fall 2026", instructor: "", schedule: "", officeHours: "", items: [item] } } as Course;
const APPS = ["ChatGPT", "Claude", "Gemini", "Grok"];

describe("the old-chat screen (ChatApp) with the four chats off", () => {
  const off = renderToStaticMarkup(createElement(ChatApp, { email: "student@example.test", userId: "u", singleAI: false }));
  const on = renderToStaticMarkup(createElement(ChatApp, { email: "student@example.test", userId: "u", singleAI: true }));
  it("renders no app rail, switcher, chat list or menu button (no hidden tab stops)", () => {
    expect(off).not.toContain('aria-label="AI apps"');
    expect(off).not.toContain('aria-label="Open menu"');
    expect(off).not.toContain('aria-label="Collapse sidebar"');
    expect(off).not.toContain("<aside");
    expect(on).toContain('aria-label="AI apps"');
    expect(on).toContain("<aside");
  });
  it("renders no composer, model menu, voice, Tools or starters, only the read-only line and one 44px way back to Orbit", () => {
    expect(off).not.toContain("data-composer");
    expect(off).not.toContain('aria-label="Voice conversation"');
    expect(off).not.toContain("Quiz me");
    expect(off).toContain(olderChatText("ChatGPT"));
    const buttons = [...off.matchAll(/<button[^>]*data-new-orbit-chat[^>]*>([\s\S]*?)<\/button>/g)];
    expect(buttons).toHaveLength(1);
    expect(buttons[0][0]).toMatch(/min-h-11/);
    expect(buttons[0][0]).toMatch(/min-w-11/);
    expect(buttons[0][1]).toBe(NEW_ORBIT_CHAT_TEXT);
    expect(on).toContain("data-composer");
    expect(on).not.toContain("data-new-orbit-chat");
  });
  it("uses Orbit's neutral tokens (no per-AI data-theme) and no AI disclaimer", () => {
    expect(off).not.toMatch(/data-theme="/);
    expect(on).toContain('data-theme="openai"');
    expect(off).not.toContain("ChatGPT can make mistakes");
  });
  it("keeps the read-only line plain text (no role)", () => {
    expect(off).toMatch(new RegExp(`<p class="[^"]*">${olderChatText("ChatGPT")}</p>`));
  });
});

describe("the old-chat screen's controls (source)", () => {
  const src = readFileSync("app/chat/chat-app.tsx", "utf8");
  it("never sends from an old chat: send, model change and image retry stop first", () => {
    expect(src).toContain('if (readOnly) return; // #146 PR 10: an old chat never sends');
    expect(src).toContain("if (readOnly) return; // #146 PR 10: no model change");
    expect(src).toMatch(/function retryImage\(failed: Message\) \{\n\s+if \(readOnly\) return;/);
  });
  it("renders no Edit, Continue, Regenerate, Try again, Switch model, Related or Run again in an old chat", () => {
    for (const gate of [
      '{!readOnly && idx === thread.map((x) => x.role).lastIndexOf("user")', // Edit message
      '{!readOnly && m.kind==="text" && m.status==="partial" && m.finishReason==="length"', // Continue reply
      '{!readOnly && idx === thread.length - 1 && m.status === "complete" && (', // Regenerate
      '{!readOnly && m.kind === "text" && m.retryPlan !== "unknown"', // Try again
      '{!readOnly && m.kind === "image" && idx === thread.length - 1', // image Try again
      '{!readOnly && m.kind === "text" && m.error?.includes("budget left")', // Switch to a cheaper model
      "questions={readOnly ? [] : relatedFor(m)}", // Related questions
      "onRun={codeOk && !readOnly ? rerunPython : undefined}", // Python Run again
      "{readOnly ? olderPanel : composer}",
    ]) expect(src).toContain(gate);
  });
  it("maps the server's refusal to its own text, never a resend or a sign-out redirect", () => {
    expect(src).toContain('case "single_ai_chats_off": return singleAIRefusalText(code)!;');
    expect(src).toMatch(/if \(res\.status === 403\) \{[\s\S]{0,300}retryPlan: "unknown"[\s\S]{0,40}return;[\s\S]{0,20}\}\s+\}\s+if \(handleAuth\(res\)\) return;/);
  });
});

describe("the refusal text", () => {
  it("names what happened and what to do, for the refusal code only", () => {
    expect(singleAIRefusalText(SINGLE_AI_OFF)).toBe(SINGLE_AI_OFF_TEXT);
    expect(SINGLE_AI_OFF_TEXT).toMatch(/wasn’t sent/);
    expect(SINGLE_AI_OFF_TEXT).toMatch(/new chat in Orbit/);
    expect(singleAIRefusalText("budget")).toBeNull();
    expect(singleAIRefusalText(undefined)).toBeNull();
  });
  it("names the old chat's own AI, or none", () => {
    expect(olderChatText("Claude")).toBe("This is an older Claude chat. It’s read-only now.");
    expect(olderChatText()).toBe("This is an older chat. It’s read-only now.");
  });
});

describe("Orbit with the four chats off", () => {
  const off = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn(), singleAI: false }));
  const on = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn(), singleAI: true }));
  it("renders no app rail or phone switcher", () => {
    expect(off).not.toContain('aria-label="AI apps"');
    expect(off).not.toContain('aria-label="Orbit mode"');
    for (const app of APPS) expect(off).not.toContain(`aria-label="${app}"`);
    expect(on).toContain('aria-label="AI apps"');
  });
  it("keeps New chat, Search chats and Archived chats", () => {
    for (const label of ["New chat", "Search chats", "Archived chats"]) expect(off).toContain(label);
  });
  it("lists only the four AIs' old chats as older, each with its own app name", () => {
    const rows = olderChats([
      { id: "a", title: "Synthetic ChatGPT chat", modelId: "openai-default", projectId: null, updatedAt: "2026-11-01T00:00:00Z", app: "openai" },
      { id: "b", title: "Synthetic Grok chat", modelId: "xai-default", projectId: "course", updatedAt: "2026-11-01T00:00:00Z", app: "xai" },
      { id: "c", title: "Synthetic Orbit chat", modelId: "openai-default", projectId: null, updatedAt: "2026-11-01T00:00:00Z", app: "orbit" },
    ]);
    expect(rows.map(r => r.id)).toEqual(["a", "b"]);
    expect(rows.map(olderAppName)).toEqual(["ChatGPT", "Grok"]);
    expect(olderChats(null)).toEqual([]);
  });
  it("loads older chats and every archived chat only with the switch off (source)", () => {
    const src = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(src).toContain('singleAI?null:fetch("/api/conversations?provider=older")');
    expect(src).toContain('provider={singleAI?"orbit":"all"}');
    expect(src).toContain('aria-label="Older chats"');
    expect(src).toMatch(/aria-label=\{`\$\{c\.title\|\|"Untitled"\}, older \$\{olderAppName\(c\)\} chat`\}/);
  });
  it("keeps main's Orbit-off text, which stays true (the four chats stay on when Orbit is off)", () => {
    expect(NOT_ENABLED_TEXT).toContain("ChatGPT, Claude, Gemini or Grok");
  });
});

describe("courses with the four chats off", () => {
  it("quiz: no AI picker, and the start button says Orbit", () => {
    const off = renderToStaticMarkup(createElement(CourseQuiz, { course, ai: "openai", onAi: noop, onCourse: noop, onLaunch: noop, onSessionSaved: noop, singleAI: false }));
    expect(off).not.toContain("Choose quiz AI");
    expect(off).not.toContain("Study with");
    expect(off).not.toContain("selected AI");
    expect(off).toContain("Start in Orbit");
    for (const app of APPS) expect(off).not.toContain(`aria-label="${app}"`);
    const on = renderToStaticMarkup(createElement(CourseQuiz, { course, ai: "openai", onAi: noop, onCourse: noop, onLaunch: noop, onSessionSaved: noop, singleAI: true }));
    expect(on).toContain("Choose quiz AI");
    expect(on).toContain("Start in selected AI");
  });
  it("assignment: no AI picker", () => {
    const props = { course, item, userId: "u", ai: "openai", onAi: noop, openFile: noop, onLaunch: noop, onCourse: noop };
    expect(renderToStaticMarkup(createElement(AssignmentWorkspace, { ...props, singleAI: false }))).not.toContain("Choose an AI for this section");
    expect(renderToStaticMarkup(createElement(AssignmentWorkspace, { ...props, singleAI: true }))).toContain("Choose an AI for this section");
  });
  it("the course's AI can only be Orbit", () => {
    for (const ai of ["openai", "anthropic", "google", "xai", "orbit", "anything"]) expect(courseAi(ai, false)).toBe("orbit");
    expect(courseAi("anthropic", true)).toBe("anthropic");
    expect(courseAi("anthropic")).toBe("anthropic");
  });
  it("the syllabus drop names only Orbit", () => {
    expect(syllabusAfterText(false)).toBe("then chat about it with Orbit.");
    expect(syllabusAfterText(true)).toBe("then chat about it with Orbit, ChatGPT, Claude, Gemini or Grok.");
  });
  it("sends Orbit as the quiz and chat provider (source)", () => {
    expect(readFileSync("components/course-quiz.tsx", "utf8")).toContain("provider: singleAI ? ai : 'orbit' });");
    expect(readFileSync("components/assignment-workspace.tsx", "utf8")).toContain("provider: singleAI ? ai : 'orbit', prompt:");
  });
});

describe("import and settings with the four chats off", () => {
  it("import says chats go to Orbit and never offers another app (source: no select when off)", () => {
    const off = renderToStaticMarkup(createElement(ImportHistory, { onImported: noop, singleAI: false }));
    expect(off).toContain(importIntroText(false));
    expect(off).not.toContain("with any model");
    expect(renderToStaticMarkup(createElement(ImportHistory, { onImported: noop, singleAI: true }))).toContain(importIntroText(true));
    const src = readFileSync("components/import-history.tsx", "utf8");
    expect(src).toContain('const dest: ImportTarget = singleAI ? target : "orbit";');
    expect(src).toContain("{singleAI && <label");
    expect(src).toContain("body: JSON.stringify({ provider: dest, source");
    expect(IMPORT_TARGETS).toEqual(["openai", "anthropic", "google", "xai", "orbit"]); // main's list is unchanged
  });
  it("the plan lists no separate apps, still says which companies' AIs Orbit uses, and promises no unlimited use", () => {
    const off = planLines(false).join(" ");
    for (const app of APPS) expect(off).not.toContain(app);
    expect(off).toContain("OpenAI, Anthropic, Google and xAI");
    expect(off).not.toMatch(/unlimited|each app/i);
    expect(planLines(true)[0]).toBe("Monthly AI usage shared across ChatGPT, Claude, Gemini, Grok and Orbit");
  });
});
