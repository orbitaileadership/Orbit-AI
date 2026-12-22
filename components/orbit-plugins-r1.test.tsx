// #146 PR 8b fix round 1: the reviewer's findings 2–8 and 15 on Orbit's screen (and the shared pieces the four chats
// use). Pure helpers, static markup and source checks (vitest has no DOM). Synthetic data only; no network.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLUGIN_BY_ID } from "@/lib/plugins/catalog";
import { runToolStep } from "@/lib/chat/tool-loop";
import { FolderActivity, type Activity } from "./folder-activity";
import { mentionAria, MentionMenu, mentionOptionId } from "./plugin-mentions";
import { focusAfterDialogClose, ORBIT_PLUGIN_TEXT, orbitPluginOptions, pluginPhaseText, pluginsOffered } from "./orbit-plugins";
import { callPhase, savedActivity, voiceButtonState, VOICE_TOOLS_TEXT } from "./orbit-chat";

const noop = () => {};
const orbit = readFileSync(new URL("./orbit-chat.tsx", import.meta.url), "utf8");
const voice = (extra: { tools?: boolean; plugins?: boolean }) => voiceButtonState({ supported: true, busy: false, loading: false, quiz: false, dictation: "idle", ...extra });

afterEach(() => { vi.unstubAllEnvs(); vi.doUnmock("@/lib/connectors/github-connect"); });

describe("finding 2: Talk with Orbit gives the plugin reason in plugin chats (item 61)", () => {
  it("a chosen plugin, or a plugin or app chat, disables voice with the plugin reason", () => {
    expect(voice({ plugins: true })).toMatchObject({ disabled: true, reason: ORBIT_PLUGIN_TEXT.voice });
  });
  it("Run Python or the folder keep 8a's reason; nothing chosen leaves voice on", () => {
    expect(voice({ tools: true })).toMatchObject({ disabled: true, reason: VOICE_TOOLS_TEXT });
    expect(voice({ tools: true, plugins: true }).reason).toBe(VOICE_TOOLS_TEXT);
    expect(voice({})).toMatchObject({ disabled: false, reason: null });
  });
  it("the screen passes plugins and app chats as their own cause, not as Python or the folder", () => {
    expect(orbit).toContain("tools:pythonOn||folderOn||folderChat,plugins:appsChat||pluginsChosen}");
  });
});

describe("finding 3 and 4: leaving and opening the Plugins page (item 22)", () => {
  it("picking a chat, New chat or a course closes the Plugins page", () => {
    const body = (start: string, end: string) => orbit.slice(orbit.indexOf(start), orbit.indexOf(end, orbit.indexOf(start)));
    expect(body("async function openChat(", "try {")).toContain("setPluginsPage(null)");
    expect(body("function newChat(){", "}\n")).toContain("setPluginsPage(null)");
    expect(body("const openFolder=", "};\n")).toContain("setPluginsPage(null)");
  });
  it("opening it (Settings → Plugins & skills, Tools, the @ list) closes the phone drawer and asks for focus on Back", () => {
    const open = orbit.slice(orbit.indexOf("const openPluginsPage="), orbit.indexOf("const closePluginsPage="));
    expect(open).toContain("setSidebar(false)");
    expect(open).toContain("setBackFocus(");
    expect(orbit).toContain('focusAfterDialogClose(document,()=>document.querySelector<HTMLElement>("[data-orbit-plugins-back]")?.focus())');
  });
  it("focuses Back now, and again just after the dialog that opened it closes (which puts focus on its opener)", () => {
    const listeners: (() => void)[] = [], queued: { run: () => void; ms: number }[] = [];
    const doc = { addEventListener: vi.fn((_: string, f: () => void) => { listeners.push(f); }), removeEventListener: vi.fn() };
    const focus = vi.fn();
    focusAfterDialogClose(doc as never, focus, (run, ms) => { queued.push({ run, ms }); });
    expect(doc.addEventListener).toHaveBeenCalledWith("close", expect.any(Function), { capture: true, once: true });
    queued.filter(q => q.ms === 0).forEach(q => q.run());
    expect(focus).toHaveBeenCalledTimes(1);
    listeners[0]();
    queued.filter(q => q.ms === 0).at(-1)!.run();
    expect(focus).toHaveBeenCalledTimes(2);
    queued.find(q => q.ms === 1000)!.run();
    expect(doc.removeEventListener).toHaveBeenCalledWith("close", listeners[0], { capture: true });
  });
});

describe("finding 5: the Plugins page inside Orbit says suggest-only, and offers no YouTube Try asking (item 22, D6)", () => {
  const sheet = async (id: "youtube" | "wikipedia", orbitPage: boolean) => {
    vi.resetModules();
    for (const k of ["NEXT_PUBLIC_GOOGLE_CLIENT_ID", "NEXT_PUBLIC_MICROSOFT_CLIENT_ID", "NEXT_PUBLIC_NOTION_CLIENT_ID", "NEXT_PUBLIC_GITHUB_CLIENT_ID"]) vi.stubEnv(k, "");
    vi.doMock("@/lib/connectors/github-connect", async (orig) => ({ ...(await orig<object>()), githubConnectReadyNow: () => false }));
    const { PluginSheet } = await import("./plugins-page");
    const ext = { ext: { plugins: [{ id, enabled: true }], skills: [], personal: [] }, synced: true, installPlugin: noop, enablePlugin: noop, installSkill: noop, saveSkill: noop, deleteSkill: noop };
    return renderToStaticMarkup(createElement(PluginSheet, { plugin: PLUGIN_BY_ID.get(id)!, ext: ext as never, status: "yes", onClose: noop, onChanged: noop, onTry: noop, onToast: noop, orbit: orbitPage }));
  };
  it("in Orbit a plugin's sheet says Orbit is suggest-only, not that the AI uses it on its own", async () => {
    const { ORBIT_PAGE_TEXT } = await import("./plugins-page");
    const html = await sheet("wikipedia", true);
    expect(ORBIT_PAGE_TEXT.use).toContain("suggest-only");
    expect(html).toContain("suggest-only");
    expect(html).not.toContain("The AI uses it when it helps");
    expect(html).toContain("Try asking");
  });
  it("in Orbit YouTube has no Try asking; the four chats keep their wording and YouTube's Try asking", async () => {
    expect(await sheet("youtube", true)).not.toContain("Try asking");
    const four = await sheet("youtube", false);
    expect(four).toContain("Try asking");
    const wiki = await sheet("wikipedia", false);
    expect(wiki).toContain("The AI uses it when it helps. Type @ to pick it for a message.");
    expect(wiki).not.toContain("suggest-only");
  });
});

describe("finding 6: \"Using <app>…\" names the call that is running (item 40)", () => {
  it("in a GitHub-then-Wikipedia round the line moves from GitHub to Wikipedia as each call starts", async () => {
    const phases: string[] = [];
    let n = 0;
    await runToolStep([{ id: "c1", name: "github_repo_overview", args: { repo: "octocat/Hello-World" } }, { id: "c2", name: "wikipedia_search", args: { query: "osmosis" } }], {
      signal: new AbortController().signal, newId: () => `a${++n}`,
      // What the Orbit screen does with each activity patch (components/orbit-chat.tsx).
      activity: (_id, base, change) => { if (change.status === "running") phases.push(callPhase(base.name)); },
      plugin: { ids: ["github", "wikipedia"], run: async () => ({ ok: true, output: "Synthetic result." }), edits: () => undefined },
      approve: async () => true, resultForModel: () => "",
    });
    expect(phases).toEqual(["tool_plugin:github", "tool_plugin:wikipedia"]);
    expect(phases.map(pluginPhaseText)).toEqual(["Using GitHub…", "Using Wikipedia…"]);
    expect(callPhase("run_python")).toBe("tool_python");
    expect(callPhase("read_file")).toBe("tool_folder");
    expect(orbit).toContain('if(change.status==="running"){runningPhase=callPhase(base.name);setPhase(runningPhase);}');
  });
});

describe("finding 7: the write card's buttons are 44px (item 42; shared with the four chats)", () => {
  it("Send and Don't send, and an action card's confirm and Cancel, are at least 44px", () => {
    const email: Activity = { id: "e1", name: "gmail_send", label: "Send an email", status: "waiting", email: { to: "prof@example.test", cc: "", subject: "Extension", body: "Synthetic body." } };
    const html = renderToStaticMarkup(createElement(FolderActivity, { items: [email], onDecide: noop }));
    for (const label of ["Send to prof@example.test", "Don&#x27;t send"]) expect(html).toMatch(new RegExp(`<button[^>]*class="min-h-11 [^"]*"[^>]*>${label}</button>`));
    const action: Activity = { id: "a1", name: "google_drive_rename", label: "Rename", status: "waiting", action: { title: "Rename this file?", confirm: "Rename", fields: [{ key: "name", label: "Name", value: "notes.md" }] } as never };
    const card = renderToStaticMarkup(createElement(FolderActivity, { items: [action], onDecide: noop }));
    for (const label of ["Rename", "Cancel"]) expect(card).toMatch(new RegExp(`<button[^>]*class="min-h-11 [^"]*"[^>]*>${label}</button>`));
  });
});

describe("finding 8: a reopened reply shows its saved steps, read-only (items 18, 64)", () => {
  it("turns a saved tool_log into finished activity lines, including an old Wolfram step", () => {
    const list = savedActivity("r1", [
      { name: "github_repo_overview", label: "Opened octocat/Hello-World", status: "ok", links: [{ title: "Hello-World", url: "https://github.com/octocat/Hello-World" }] },
      { name: "wolfram_query", label: 'Computed "integrate x^2"', status: "ok" },
      { name: "run_python", label: "Ran Python", status: "ok", code: "print(4)", output: "4" },
      { name: "gmail_send", label: "Send an email", status: "waiting" },
      null, { label: "no name" },
    ])!;
    expect(list.map(a => [a.id, a.name, a.status])).toEqual([["r1-0", "github_repo_overview", "ok"], ["r1-1", "wolfram_query", "ok"], ["r1-2", "run_python", "ok"], ["r1-3", "gmail_send", "error"]]);
    expect(list[0].links).toHaveLength(1);
    expect(list[2]).toMatchObject({ code: "print(4)", stdout: "4" });
    expect(savedActivity("r1", undefined)).toBeUndefined();
    expect(savedActivity("r1", [])).toBeUndefined();
  });
  it("shows \"Used GitHub · 1 step\" for an app step and \"Used tools\" for an old Wolfram step, with nothing to answer", () => {
    const gh = renderToStaticMarkup(createElement(FolderActivity, { items: savedActivity("r1", [{ name: "github_repo_overview", label: "Opened octocat/Hello-World", status: "ok" }])!, onDecide: noop }));
    expect(gh).toContain("Used GitHub");
    expect(gh).toContain("1 step");
    const old = renderToStaticMarkup(createElement(FolderActivity, { items: savedActivity("r2", [{ name: "wolfram_query", label: 'Computed "2+2"', status: "ok" }])!, onDecide: noop }));
    expect(old).toContain("Used tools");
    expect(old).not.toContain("your folder");
    for (const control of ["Run again", "Retry", "Connect", "Install", "Send", "Apply"]) expect(old).not.toContain(`>${control}<`);
  });
  it("the screen reads the GET's toolLog into each reply when a chat opens", () => {
    expect(orbit).toContain("const activity=savedActivity(message.id,toolLog)");
  });
});

describe("finding 15: plugins in course-only chats, and the @ list for screen readers", () => {
  it("Plugins and the @ list are offered only outside quiz chats and course-only", () => {
    expect(pluginsOffered({ quiz: false, courseOnly: false })).toBe(true);
    expect(pluginsOffered({ quiz: true, courseOnly: false })).toBe(false);
    expect(pluginsOffered({ quiz: false, courseOnly: true })).toBe(false);
    expect(orbit).toContain("onPlugins={pluginsOffered({quiz:quizHere,courseOnly})&&extensions?");
    expect(orbit).toContain("setMention(pluginsOffered({quiz:quizHere,courseOnly})?mentionAt(");
  });
  it("turning on Only my course material turns chosen plugins off, and says so", () => {
    const choose = orbit.slice(orbit.indexOf("const chooseTool="), orbit.indexOf("const chooseCodeTool="));
    expect(choose).toContain("if(pluginsOff){setChatPlugins([]);setMentions([]);setMention(null);setPluginOnce(null);}");
    expect(choose).toContain("ORBIT_PLUGIN_TEXT.courseOff");
  });
  it("the message box names the list and the highlighted option; the options carry those ids", () => {
    const options = orbitPluginOptions({ plugins: [{ id: "github", enabled: true }, { id: "wikipedia", enabled: true }], skills: [], personal: [] } as never);
    const mention = { query: "", at: 0, index: 1 };
    expect(mentionAria("orbit-plugin-mentions", mention, options)).toEqual({ "aria-controls": "orbit-plugin-mentions", "aria-autocomplete": "list", "aria-activedescendant": "orbit-plugin-mentions-wikipedia" });
    expect(mentionAria("orbit-plugin-mentions", null, options)).toEqual({});
    expect(mentionAria("x", mention, [])).toEqual({ "aria-controls": "x", "aria-autocomplete": "list" });
    const html = renderToStaticMarkup(createElement(MentionMenu, { listId: "orbit-plugin-mentions", mention, options, installedCount: 2, onPick: noop, onBrowse: noop }));
    expect(html).toContain('id="orbit-plugin-mentions"');
    expect(html).toContain(`id="${mentionOptionId("orbit-plugin-mentions", "wikipedia")}"`);
    expect(html).toMatch(/id="orbit-plugin-mentions-wikipedia"[^>]*aria-selected="true"/);
  });
});
