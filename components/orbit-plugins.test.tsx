// #146 PR 8b: plugins, skills and Add from apps on Orbit's screen. Pure helpers and static markup; synthetic data only.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { PLUGIN_BY_ID, PLUGINS } from "@/lib/plugins/catalog";
import { appSources } from "./app-sources";
import { FolderActivity } from "./folder-activity";
import { OrbitTools } from "./orbit-tools";
import { MentionChips, mentionAt, mentionKey, mentionOptions, withoutMention } from "./plugin-mentions";
import { ORBIT_PLUGIN_TEXT, orbitPluginOptions, OrbitPluginsPane, pluginErrorText, pluginPhaseText, pluginsForSend, PluginSuggestion, suggestPlugin, withPluginSuggestion } from "./orbit-plugins";
import { appsChatFromLoad, callsAllowed, noRoomText, toolErrorText, toolStepPhase, usedApps } from "./orbit-chat";
import { ORBIT_TOOLS } from "@/config/orbit";

const noop = () => {};
const ext = (ids: string[], enabled = true) => ({ plugins: ids.map(id => ({ id, enabled })), skills: [], personal: [] }) as never;
const options = orbitPluginOptions(ext(["github", "wikipedia", "youtube"]));
const tools = (extra: Partial<Parameters<typeof OrbitTools>[0]> = {}) => renderToStaticMarkup(createElement(OrbitTools, {
  onAddFiles: noop, addFilesHint: "Up to 3 files", canAddFiles: true, course: null, thinking: DEFAULT_THINKING_LEVEL, onThinking: noop, defaultOpen: true, ...extra,
}));

describe("what Orbit offers (items 16, 38)", () => {
  it("lists only installed plugins with tools, in catalog (Tools) order: never YouTube or Wolfram", () => {
    expect(options.map(p => p.id)).toEqual(["github", "wikipedia"]);
    expect(PLUGINS.some(p => (p.id as string) === "wolfram")).toBe(false);
  });
  it("Tools shows Add from apps after Add files and Plugins after Folder (D7), with Plugins' state", () => {
    const html = tools({ onApps: noop, onSearch: noop, onCourseOnly: noop, onImage: noop, onPython: noop, onFolder: noop, onPlugins: noop, plugins: [], course: { name: "Synthetic course" }, onClearCourse: noop });
    const order = ["Add files", "Add from apps", "Search the web", "Only my course material", "Create image", "Run Python", "Folder", "Plugins", "Remove course", "Thinking level"].map(t => html.indexOf(`>${t}`));
    expect(order.every(i => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain(">None<");
    expect(tools({ onPlugins: noop, plugins: ["GitHub"] })).toContain("On: GitHub");
  });
  it("neither item shows where it isn't offered (quiz chats pass no handler)", () => {
    const html = tools();
    expect(html).not.toContain("Add from apps");
    expect(html).not.toContain(">Plugins<");
  });
  it("Add from apps in Orbit lists the four chats' sources without YouTube (D6); the four chats keep it", () => {
    const orbit = appSources({ open: noop, mail: noop, googleDrive: noop, youtube: false }).map(a => a.id);
    expect(orbit).not.toContain("youtube");
    expect(orbit).toEqual(["github", "google-drive", "onedrive", "outlook", "outlook-calendar", "gmail", "google-calendar", "notion", "zotero"]);
    expect(appSources({ open: noop, mail: noop, googleDrive: noop, youtube: true }).map(a => a.id).at(-1)).toBe("youtube");
  });
});

describe("the suggestion (item 39)", () => {
  const enabled = ["github", "wikipedia"] as never[];
  it("suggests a switched-on plugin that clearly matches, the first in Tools order", () => {
    expect(suggestPlugin({ input: "What changed in my repository on GitHub? And on Wikipedia?", options, enabled, chosen: [] })).toBe("github");
    expect(suggestPlugin({ input: "What does Wikipedia say about osmosis?", options, enabled, chosen: [] })).toBe("wikipedia");
  });
  it("suggests nothing for a plugin that is off, already chosen, or when nothing matches", () => {
    expect(suggestPlugin({ input: "Search GitHub", options, enabled: ["wikipedia"] as never[], chosen: [] })).toBeNull();
    expect(suggestPlugin({ input: "Search GitHub", options, enabled, chosen: ["github"] as never[] })).toBeNull();
    expect(suggestPlugin({ input: "Explain osmosis", options, enabled, chosen: [] })).toBeNull();
    expect(suggestPlugin({ input: "Summarize https://youtu.be/synthetic", options, enabled, chosen: [] })).toBeNull();
  });
  it("shows one suggestion at a time: Python and search first (8a's order), then the plugin", () => {
    expect(withPluginSuggestion("python", "github" as never)).toBe("python");
    expect(withPluginSuggestion("search", "github" as never)).toBe("search");
    expect(withPluginSuggestion(null, "github" as never)).toBe("plugin");
    expect(withPluginSuggestion(null, null)).toBeNull();
  });
  it("is one 44px button that names the app", () => {
    const html = renderToStaticMarkup(createElement(PluginSuggestion, { plugin: "github", onAccept: noop }));
    expect(html).toContain("min-h-11");
    expect(html).toContain("Use GitHub for this?");
  });
});

describe("what a send carries (items 16, 17, 63)", () => {
  it("the chat's plugins, @mentions and an accepted suggestion, once each, in Tools order; mentions only of those", () => {
    expect(pluginsForSend({ chat: ["wikipedia"] as never[], mentions: ["github"] as never[], once: "wikipedia" as never, options })).toEqual({ plugins: ["github", "wikipedia"], mentions: ["github"] });
  });
  it("nothing on voice, Continue or a quiz", () => {
    expect(pluginsForSend({ chat: ["github"] as never[], mentions: [], once: null, options, blocked: true })).toEqual({ plugins: [], mentions: [] });
  });
  it("a plugin that is no longer installed is not sent", () => {
    expect(pluginsForSend({ chat: ["notion"] as never[], mentions: [], once: null, options }).plugins).toEqual([]);
  });
});

describe("@mention, shared with the four chats (item 17)", () => {
  it("finds the @word before the caret, matches installed plugins and removes the word when picked", () => {
    const m = mentionAt("Check @git", 10)!;
    expect(m).toEqual({ query: "git", at: 6, index: 0 });
    expect(mentionOptions(options, [], m).map(p => p.id)).toEqual(["github"]);
    expect(mentionOptions(options, ["github"] as never[], m)).toEqual([]);
    expect(withoutMention("Check @git now", m)).toBe("Check now");
    expect(mentionAt("email@school", 12)).toBeNull();
  });
  it("arrows move, Enter or Tab pick, Escape closes", () => {
    const m = { query: "", at: 0, index: 0 };
    expect(mentionKey("ArrowDown", m, 2)).toEqual({ index: 1 });
    expect(mentionKey("ArrowUp", m, 2)).toEqual({ index: 1 });
    expect(mentionKey("Enter", m, 2)).toEqual({ pick: 0 });
    expect(mentionKey("Escape", m, 0)).toBe("close");
    expect(mentionKey("Enter", null, 2)).toBeNull();
  });
  it("Orbit's chips are 44px and labelled; the four chats' chips are unchanged", () => {
    const orbit = renderToStaticMarkup(createElement(MentionChips, { mentions: ["github"], onRemove: noop, touch: true }));
    expect(orbit).toContain("min-h-11");
    expect(orbit).toContain('aria-label="Stop using GitHub"');
    const four = renderToStaticMarkup(createElement(MentionChips, { mentions: ["github"], onRemove: noop }));
    expect(four).toContain('class="flex items-center gap-1.5 rounded-full bg-surface-300 py-1 pl-1.5 pr-2.5 text-xs font-medium text-ink"');
  });
});

describe("plugin and app chats on the screen (items 25, 26, 40, 41, 61)", () => {
  const details = (tools: string[]) => ({ version: ORBIT_TOOLS.version, modelId: "xai-default", provider: "xai", demo: true, tools, status: "complete", rounds: 1, waiting: [], notices: [], ...(tools.includes("plugin") ? { plugins: ["github"] } : {}) });
  it("a chat is a plugin or app chat from its saved replies or the server's flag; an image or search chat isn't", () => {
    expect(usedApps([{ role: "assistant", orbit_details: details(["plugin"]) }])).toBe(true);
    expect(usedApps([{ role: "assistant", orbit_details: details(["app"]) }])).toBe(true);
    expect(usedApps([{ role: "assistant", orbit_details: details(["web_search"]) }])).toBe(false);
    // Review round 3: a reply that no longer parses (an unlisted plugin, no demo) still counts; a user row never does.
    expect(usedApps([{ role: "assistant", orbit_details: { ...details(["plugin"]), plugins: ["wolfram"] } }])).toBe(true);
    expect(usedApps([{ role: "assistant", orbit_details: { tools: ["app"] } }])).toBe(true);
    expect(usedApps([{ role: "user", orbit_details: { tools: ["plugin"] } }, { role: "assistant", orbit_details: null }, { role: "assistant", orbit_details: { tools: "plugin" } }])).toBe(false);
    expect(appsChatFromLoad({ messages: [], usedApps: true })).toBe(true);
    expect(appsChatFromLoad({ messages: [] })).toBe(false);
  });
  it("only the chosen plugins' calls are allowed; the status line says which app is in use", () => {
    expect(callsAllowed([{ name: "github_my_repos" }], { code: false, folder: false, plugins: ["github"] })).toBe(true);
    expect(callsAllowed([{ name: "notion_search" }], { code: false, folder: false, plugins: ["github"] })).toBe(false);
    expect(callsAllowed([{ name: "wolfram_query" }], { code: false, folder: false, plugins: ["github"] })).toBe(false);
    expect(toolStepPhase([{ name: "github_my_repos" }])).toBe("tool_plugin:github");
    expect(pluginPhaseText("tool_plugin:github")).toBe("Using GitHub…");
    expect(pluginPhaseText("tool_python")).toBeNull();
    expect(toolStepPhase([{ name: "read_file" }])).toBe("tool_folder");
  });
  it("refusals name plugins when they were on; without plugins, 8a's text stands", () => {
    const on = { search: false, python: false, folder: false, plugins: true };
    expect(toolErrorText("voice_tools", false, on)).toBe(ORBIT_PLUGIN_TEXT.voice);
    expect(toolErrorText("course_only_tools", false, on)).toBe(ORBIT_PLUGIN_TEXT.courseOnly);
    expect(toolErrorText("tools_quiz_chat", false, on)).toBe(ORBIT_PLUGIN_TEXT.quiz);
    expect(pluginErrorText("voice_tools", false)).toBeNull();
    expect(noRoomText(on)).toContain("turn off Plugins");
    expect(toolErrorText("budget", false, on)).toBe("You've used your AI allowance for now.");
    expect(toolErrorText("not_signed_in", false, on)).toBe("Please sign in again.");
  });
});

describe("old Wolfram steps still read (item 20a)", () => {
  const wolfram = { id: "w", name: "wolfram_query", label: 'Wolfram|Alpha · Computed "integrate x^2"', status: "ok" as const };
  const folder = { id: "f", name: "read_file", label: "Read notes.md", status: "ok" as const };
  const github = { id: "g", name: "github_my_repos", label: "GitHub · Listed your repositories", status: "ok" as const };
  const render = (items: Parameters<typeof FolderActivity>[0]["items"]) => renderToStaticMarkup(createElement(FolderActivity, { onDecide: noop, items }));
  it("alone: its saved label, never 'your folder', and no Retry, Connect or Install control", () => {
    const html = render([wolfram]);
    expect(html).toContain("Used tools");
    expect(html).not.toContain("your folder");
    expect(html).not.toMatch(/Run again|Retry|Connect|Install/);
  });
  it("mixed with a folder step and a GitHub step: the summary names GitHub and your folder only", () => {
    const html = render([wolfram, folder, github]);
    expect(html).toContain("Used GitHub and your folder");
    expect(html).toContain("3 steps");
  });
});

describe("the Plugins page inside Orbit (item 22)", () => {
  it("has a labelled Back to chat control and shows the existing page, which no longer lists Wolfram", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "");
    const { PluginsPage } = await import("./plugins-page");
    const page = (o: { tab: "plugins" | "skills"; onTry: (p: string) => void }) => createElement(PluginsPage, { ext: { ext: { plugins: [], skills: [], personal: [] } } as never, appName: "Orbit", initialTab: o.tab, onTry: o.onTry });
    const html = renderToStaticMarkup(createElement(OrbitPluginsPane, { page, tab: "plugins", onBack: noop, onTry: noop }));
    expect(html).toContain(ORBIT_PLUGIN_TEXT.pageBack);
    expect(html).toContain("min-h-11");
    expect(html).not.toContain("Wolfram");
    expect(html).not.toContain("WOLFRAM_APP_ID");
    // D6: YouTube says plainly it works in Gemini chats; nothing says Orbit watches videos.
    expect(PLUGIN_BY_ID.get("youtube")?.note).toContain("Gemini chats");
    expect(html).not.toMatch(/Orbit (?:can )?watch/i);
    vi.unstubAllEnvs();
  });
});
