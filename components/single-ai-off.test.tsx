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
import { OrbitChat, OLDER_PAGE, addOlderPage, olderAppName, olderChats, NOT_ENABLED_TEXT, type OlderChat } from "./orbit-chat";
import { olderLayout, patchConvs } from "@/app/chat/single-ai";
import { CourseQuiz } from "./course-quiz";
import { AssignmentWorkspace } from "./assignment-workspace";
import { IMPORT_TARGETS, ImportHistory, importIntroText } from "./import-history";
import { planLines } from "./settings-dialog";
import { courseAi, syllabusAfterText } from "./course-workspace";
import { BACK_TO_ORBIT_TEXT, OLDER_LOAD_FAILED_TEXT, olderChatText, SINGLE_AI_OFF, SINGLE_AI_OFF_TEXT, singleAIRefusalText } from "@/lib/chat/single-ai-text";

const noop = () => {};
const item: CourseItem = { id: "s1", title: "Synthetic Midterm", kind: "exam", due: null, weight: "", details: "", sourceId: null, status: "todo", folderId: "f1" } as CourseItem;
const course: Course = { id: "c1", name: "Synthetic Biology", instructions: "", syllabus_id: null, updated_at: "2026-09-01T00:00:00Z",
  course_data: { name: "Synthetic Biology", term: "Fall 2026", instructor: "", schedule: "", officeHours: "", items: [item] } } as Course;
const APPS = ["ChatGPT", "Claude", "Gemini", "Grok"];

describe("the old-chat screen (ChatApp) with the four chats off", () => {
  // Fix round 1: with the switch off Orbit renders too (its sidebar sits beside an old chat), so the old-chat screen's
  // own markup is the part from its layer on.
  const whole = renderToStaticMarkup(createElement(ChatApp, { email: "student@example.test", userId: "u", singleAI: false }));
  const off = whole.slice(whole.indexOf('<div class="fixed inset-0 z-40 flex md:left-72'));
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
    const buttons = [...off.matchAll(/<button[^>]*data-back-to-orbit[^>]*>([\s\S]*?)<\/button>/g)];
    expect(buttons).toHaveLength(1);
    expect(buttons[0][0]).toMatch(/min-h-11/);
    expect(buttons[0][0]).toMatch(/min-w-11/);
    expect(buttons[0][1]).toBe(BACK_TO_ORBIT_TEXT);
    expect(on).toContain("data-composer");
    expect(on).not.toContain("data-back-to-orbit");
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
    expect(src).toContain('singleAI?null:fetch("/api/conversations?provider=older").catch(()=>Response.error())');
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

// Fix round 1 (reviewer round 1, must-fix 1 to 5).
const chat = (n: number, app = "openai"): OlderChat => ({ id: `old-${n}`, title: `Synthetic old chat ${n}`, modelId: "m", projectId: null, updatedAt: "2026-11-01T00:00:00Z", app });

describe("fix 1: Settings and Sign out at every size with the switch off", () => {
  const account = (compact: boolean) => createElement("span", { "data-account": compact ? "compact" : "full" }, "student1@example.test");
  const wrappers = (html: string) => [...html.matchAll(/<(\w+) class="([^"]*)"[^>]*><span data-account="(compact|full)"/g)].map(m => m[2].split(/\s+/));
  it("Orbit's sidebar account menu is not phone-only with the switch off, and stays as on main with it on", () => {
    const off = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn(), account, singleAI: false }));
    const on = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn(), account, singleAI: true }));
    expect(wrappers(off)).toHaveLength(1);
    expect(wrappers(off)[0]).not.toContain("md:hidden");
    expect(wrappers(on).some(c => c.includes("md:hidden"))).toBe(true); // the phone copy, beside the rail's compact one
  });
  it("the old-chat screen keeps Orbit's sidebar (with its account menu) rendered beside it", () => {
    const whole = renderToStaticMarkup(createElement(ChatApp, { email: "student@example.test", userId: "u", singleAI: false }));
    const layer = whole.indexOf('<div class="fixed inset-0 z-40 flex md:left-72');
    expect(layer).toBeGreaterThan(0);
    const orbit = whole.slice(0, layer);
    expect(orbit).toContain('aria-label="Orbit chats"');
    expect(orbit).toContain("student@example.test"); // AccountMenu
    expect(orbit).not.toMatch(/^<div hidden/);
  });
});

describe("fix 2: an old chat sits beside Orbit's sidebar, and Back to Orbit keeps Orbit as it was", () => {
  it("layout: switch on as on main; switch off Orbit always shows and an old chat covers only its chat area at md+", () => {
    expect(olderLayout(true, true)).toEqual({ orbitHidden: false, olderOpen: false, chatClass: "flex h-dvh" });
    expect(olderLayout(true, false)).toEqual({ orbitHidden: true, olderOpen: false, chatClass: "flex h-dvh" });
    expect(olderLayout(false, false)).toEqual({ orbitHidden: false, olderOpen: true, chatClass: "fixed inset-0 z-40 flex md:left-72" });
    expect(olderLayout(false, true).olderOpen).toBe(false);
  });
  it("with an old chat open, Orbit hides only its chat area and keeps its sidebar, New chat and Older chats", () => {
    const html = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn(), singleAI: false, olderOpenId: "old-1" }));
    expect(html).toMatch(/<main hidden=""/);
    expect(html).toContain("<aside");
    expect(html).toContain("New chat");
    expect(html).toContain('aria-label="Orbit chats"');
    const shown = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn(), singleAI: false }));
    expect(shown).not.toMatch(/<main hidden=""/);
  });
  it("Back to Orbit only shows Orbit (a 'show' request), never a new chat (source)", () => {
    const app = readFileSync("app/chat/chat-app.tsx", "utf8");
    const back = app.slice(app.indexOf("function backToOrbit()"), app.indexOf("function openOlder("));
    expect(back).toContain('kind: "show"');
    expect(back).not.toMatch(/newChat|kind: "new"/);
    expect(app).toContain("onClick={backToOrbit}");
    const orbit = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(orbit).toContain('if(kind==="new"&&!busy&&!loading)newChat();');
    // Picking Orbit's own open chat beside an old chat just shows it again (no reload that would drop its files).
    expect(orbit).toContain("if(olderOpenId){onShowOrbit?.();if(chat.id===active)return;}");
    expect(orbit).toContain("function newChat(){showOrbit();");
  });
});

describe("fix 3: every old chat is reachable (Load more)", () => {
  it("adds a full page and asks for the next offset; a short page ends it; nothing is listed twice", () => {
    const first = Array.from({ length: OLDER_PAGE }, (_, i) => chat(i));
    const one = addOlderPage([], first, 0);
    expect(one.older).toHaveLength(200);
    expect(one.next).toBe(200);
    const two = addOlderPage(one.older, [chat(199), chat(200, "anthropic"), chat(201, "orbit")], 200);
    expect(two.older.map(c => c.id).slice(-1)).toEqual(["old-200"]);
    expect(two.older).toHaveLength(201);
    expect(two.next).toBeNull();
    expect(addOlderPage([], null, 0)).toEqual({ older: [], next: null });
  });
  it("Load more is a 44px named button that fetches the next offset, and Search covers every loaded row (source)", () => {
    const orbit = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(orbit).toMatch(/data-older-more[\s\S]{0,160}aria-label="Load more older chats"\s+className="[^"]*min-h-11/);
    expect(orbit).toContain("fetch(`/api/conversations?provider=older&offset=${from}`)");
    expect(orbit).toContain("chats={[...chats.filter(c=>!archivedCourseIds.has(c.projectId??'')),...older]");
  });
});

describe("fix 4: an old chat that fails to load says so and can be read again", () => {
  const app = readFileSync("app/chat/chat-app.tsx", "utf8");
  it("with the switch off a failed read leaves a lasting alert; with it on, the toast as on main", () => {
    expect(app.match(/if \(readOnly\) setOlderLoadFailed\(id\); else alertLine\("Could not open this chat\. Reopen it to try again\."\);/g)).toHaveLength(2);
    expect(app).toMatch(/<div role="alert" data-older-load-failed[\s\S]{0,300}\{OLDER_LOAD_FAILED_TEXT\}/);
    expect(OLDER_LOAD_FAILED_TEXT).toMatch(/still saved/);
  });
  it("Try again (44px) only re-reads that chat", () => {
    expect(app).toMatch(/onClick=\{\(\) => \{ setOlderLoadFailed\(null\); setOlderRetry\(\(n\) => n \+ 1\); \}\}\s+className="[^"]*min-h-11[^"]*"\>\s+Try again/);
    expect(app).toContain("}, [active, messages, handleAuth, quizLaunch, readOnly, olderRetry]);");
  });
});

describe("fix 5: focus moves to the old chat's title when it opens", () => {
  it("the title heading is focusable (tabIndex -1) and openOlder asks for focus", () => {
    const whole = renderToStaticMarkup(createElement(ChatApp, { email: "student@example.test", userId: "u", singleAI: false }));
    expect(whole).toMatch(/<h1 tabindex="-1" class="min-w-0 truncate/);
    const app = readFileSync("app/chat/chat-app.tsx", "utf8");
    const open = app.slice(app.indexOf("function openOlder("), app.indexOf("newChatRef.current = () => newChat();"));
    expect(open).toContain("setTitleFocus((n) => n + 1)");
    expect(app).toContain("useEffect(() => { if (titleFocus) requestAnimationFrame(() => titleRef.current?.focus()); }, [titleFocus]);");
  });
});

// Fix round 2 (reviewer round 2, R2-1 to R2-4).
describe("R2-4: on a phone the closed Orbit sidebar behind an old chat has no Tab stops", () => {
  const aside = (html: string) => html.match(/<aside class="([^"]*)"/)?.[1].split(/\s+/) ?? [];
  it("is visibility-hidden below md only, with an old chat open; usable from md; unchanged otherwise", () => {
    const open = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn(), singleAI: false, olderOpenId: "old-1" }));
    expect(aside(open)).toContain("max-md:invisible");
    expect(aside(open).some(c => c === "invisible" || c.startsWith("md:invisible"))).toBe(false);
    const none = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn(), singleAI: false }));
    expect(aside(none)).not.toContain("max-md:invisible");
    const on = renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn(), singleAI: true }));
    expect(aside(on)).not.toContain("max-md:invisible");
    // An opened phone sidebar is never hidden (source).
    expect(readFileSync("components/orbit-chat.tsx", "utf8")).toContain('${olderOpenId&&!sidebar?" max-md:invisible":""}');
  });
});

describe("R2-1: renaming or moving the open old chat updates its header and Export", () => {
  it("patchConvs patches that chat in whichever list holds it, and leaves the rest alone", () => {
    const row = { id: "old-1", title: "Synthetic old title", modelId: "m", projectId: null as string | null, sectionFolderId: null as string | null, updatedAt: "" };
    const other = { ...row, id: "old-2", title: "Other" };
    const convs: Record<"openai" | "anthropic" | "google" | "xai", (typeof row)[] | null> = { openai: [row, other], anthropic: null, google: [], xai: [] };
    const renamed = patchConvs(convs, "old-1", { title: "Synthetic new title" });
    expect(renamed.openai?.map(c => c.title)).toEqual(["Synthetic new title", "Other"]);
    expect(renamed.anthropic).toBeNull();
    const moved = patchConvs(renamed, "old-1", { projectId: "course-1", sectionFolderId: "sec-1" });
    expect(moved.openai?.[0]).toMatchObject({ title: "Synthetic new title", projectId: "course-1", sectionFolderId: "sec-1" });
    expect(patchConvs(convs, "missing", { title: "x" })).toBe(convs);
  });
  it("Orbit tells ChatApp about a renamed (or restored) or moved old chat, and ChatApp patches its lists (source)", () => {
    const orbit = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(orbit).toContain("setOlder(prev=>prev.map(named));if(isOlder)onOlderChanged?.(id,{title:to});");
    expect(orbit).toContain("if(older.some(c=>c.id===id))onOlderChanged?.(id,{projectId:place.projectId,sectionFolderId:place.sectionFolderId});");
    const app = readFileSync("app/chat/chat-app.tsx", "utf8");
    expect(app).toContain("onOlderChanged={(id, patch) => setConvs((prev) => patchConvs(prev, id, patch))}");
  });
});

describe("R2-3: Ctrl+K from an old chat opens Search over it; Ctrl+Shift+O goes to Orbit", () => {
  it("only a new chat switches to Orbit (source)", () => {
    const app = readFileSync("app/chat/chat-app.tsx", "utf8");
    expect(app).toContain('if (action && !singleAI) { e.preventDefault(); if (action === "new") setOrbitMode(true); setOrbitRequest((r) => ({ kind: action, n: (r?.n ?? 0) + 1 })); return; }');
    const orbit = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(orbit).toContain("open={searchOpen&&(visible||Boolean(olderOpenId))}");
  });
});

describe("R2-2: the message box gets focus after the render that shows it commits", () => {
  it("new and show bump a counter; an effect on it focuses; archiving or deleting the open old chat does too (source)", () => {
    const orbit = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(orbit).toContain('if(kind==="new"&&!busy&&!loading)newChat();setBoxFocus(n=>n+1);};});');
    expect(orbit).toContain("boxFocused.current=boxFocus;if(!busy)messageBox.current?.focus();},[boxFocus,loading,busy]);"); // fix round 3
    expect(orbit.match(/if\(id===olderOpenId\)\{onShowOrbit\?\.\(\);setBoxFocus\(n=>n\+1\);\}/g)).toHaveLength(2);
    const answer = orbit.slice(orbit.indexOf("answerRequest.current=kind=>"), orbit.indexOf("const boxFocused=useRef(0);"));
    expect(answer).not.toContain("requestAnimationFrame");
  });
});

// Fix round 3 (reviewer round 3, R3-1 and R3-2).
describe("R3-1: focus after archiving or deleting the open old chat waits for loading, once", () => {
  it("the effect waits for loading, handles each request once, and never focuses during a running turn (source)", () => {
    const orbit = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(orbit).toContain("useEffect(()=>{if(!boxFocus||boxFocus===boxFocused.current||loading)return;boxFocused.current=boxFocus;if(!busy)messageBox.current?.focus();},[boxFocus,loading,busy]);");
    expect(orbit).not.toContain("useEffect(()=>{if(boxFocus)messageBox.current?.focus();},[boxFocus]);");
    expect(orbit).toContain("const boxFocused=useRef(0);");
  });
});

describe("R3-2: an old chat in a standalone folder shows its folder chip", () => {
  it("openOlder reads that app's folders once when the list loader never ran for it; a failure leaves no chip (source)", () => {
    const app = readFileSync("app/chat/chat-app.tsx", "utf8");
    const open = app.slice(app.indexOf("function openOlder("), app.indexOf("newChatRef.current = () => newChat();"));
    expect(open).toContain("if (convs[p] === null && !olderProjects.current.has(p)) {");
    expect(open).toContain("olderProjects.current.add(p);");
    expect(open).toContain("void fetch(`/api/projects?provider=${p}`)");
    expect(open).toContain("if (!r.ok) return;");
    expect(open).toContain("setProjects((prev) => ({ ...prev, [p]: data.projects ?? [] }));");
    expect(open).toContain("}).catch(() => {});");
    // Only openOlder (switch off) adds it; the switch-on paths keep main's list loader.
    expect(app.match(/olderProjects\.current/g)).toHaveLength(2);
  });
});

// Fix round 4 (second-model review).
describe("fix round 4: the old-chat layer sits above Orbit's sidebar", () => {
  it("has z-40: above the z-30 sidebar, below the z-50 toast inside it; dialogs use the top layer", () => {
    expect(olderLayout(false, false).chatClass.split(" ")).toContain("z-40");
    expect(olderLayout(true, false).chatClass).toBe("flex h-dvh"); // switch on as on main
    expect(readFileSync("components/orbit-chat.tsx", "utf8")).toContain('<aside className={`fixed inset-y-0 left-0 z-30');
    for (const f of ["components/search-chats.tsx", "components/archived-chats.tsx"]) expect(readFileSync(f, "utf8")).toContain("<dialog ref={ref}");
    const whole = renderToStaticMarkup(createElement(ChatApp, { email: "student@example.test", userId: "u", singleAI: false }));
    expect(whole).toContain('<div class="fixed inset-0 z-40 flex md:left-72');
  });
});

describe("fix round 4: read-only copy", () => {
  it("an old chat shows no long-chat notice that suggests replying (switch on keeps it)", () => {
    const app = readFileSync("app/chat/chat-app.tsx", "utf8");
    expect(app).toContain("{!readOnly && active && (dropped[active.id] || chatSettings.summarized) && (");
  });
  it("Archived chats with every chat (switch off) doesn't promise to continue; the per-app text stays", async () => {
    const { ArchivedChats } = await import("./archived-chats");
    const all = renderToStaticMarkup(createElement(ArchivedChats, { provider: "all", onClose: noop, onRestored: noop }));
    const orbit = renderToStaticMarkup(createElement(ArchivedChats, { provider: "orbit", onClose: noop, onRestored: noop }));
    expect(all).toContain("Restore a chat to see it in your chat list again.");
    expect(all).not.toContain("continue where you left off");
    expect(orbit).toContain("Restore a chat to continue where you left off.");
  });
});

describe("fix round 4: a failed first read of Older chats says so, with Try again", () => {
  it("a lasting alert and a 44px Try again under Older chats (source)", () => {
    const orbit = readFileSync("components/orbit-chat.tsx", "utf8");
    expect(orbit).toContain('fetch("/api/conversations?provider=older").catch(()=>Response.error())');
    expect(orbit).toContain("}catch{setOlderFailed(true);}");
    expect(orbit).toContain("{!singleAI&&(older.length>0||olderFailed)&&<SidebarSection");
    expect(orbit).toMatch(/<div role="alert" data-older-list-failed[\s\S]{0,200}They’re still saved\.[\s\S]{0,400}className="[^"]*min-h-11[^"]*">Try again<\/button>/);
  });
});
