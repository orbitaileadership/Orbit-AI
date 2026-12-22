// #146 PR 8b merge fix round: reviewer round 9 (R9-1) and second-model note 1 on Orbit's screen. Pure helpers, static
// markup and source checks (vitest has no DOM). Synthetic data only; no network.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RETRY_TEXT } from "@/lib/orbit/retry";
import { isRetryPluginNote, ORBIT_PLUGIN_TEXT, pluginQuizBlock, retryPluginNote } from "./orbit-plugins";
import { STUDY_TEXT, StudyModeGroup, studyErrorText } from "./orbit-study-mode";

const orbit = readFileSync(new URL("./orbit-chat.tsx", import.meta.url), "utf8");
const group = (quizBlocked: string | null) => renderToStaticMarkup(createElement(StudyModeGroup, { mode: "chat", onMode: () => {}, quizBlocked, itemClass: "x" }));

describe("R9-1: why Quiz me is unavailable in plugin and app chats", () => {
  it("a chat that has used plugins or Add from apps says so, without advice that wouldn't help", () => {
    expect(pluginQuizBlock({ used: true, chosen: false })).toBe(ORBIT_PLUGIN_TEXT.quizUsed);
    expect(pluginQuizBlock({ used: true, chosen: true })).toBe(ORBIT_PLUGIN_TEXT.quizUsed);
    expect(ORBIT_PLUGIN_TEXT.quizUsed).toBe("Quiz me isn't available in chats that have used plugins or Add from apps.");
    expect(ORBIT_PLUGIN_TEXT.quizUsed).not.toContain("Turn plugins off");
    const html = group(pluginQuizBlock({ used: true, chosen: false }));
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain("chats that have used plugins or Add from apps");
    expect(html).not.toContain("Turn plugins off in Tools");
  });
  it("plugins chosen but not yet used: turning them off in Tools makes Quiz me available again", () => {
    expect(pluginQuizBlock({ used: false, chosen: true })).toBe(ORBIT_PLUGIN_TEXT.quiz);
    expect(ORBIT_PLUGIN_TEXT.quiz).toContain("Turn plugins off in Tools.");
    expect(group(pluginQuizBlock({ used: false, chosen: true }))).toContain("Turn plugins off in Tools.");
    expect(pluginQuizBlock({ used: false, chosen: false })).toBeNull();
    expect(group(null)).not.toContain('aria-disabled="true"');
  });
  it("the screen passes the chat's history and the current choice separately", () => {
    expect(orbit).toContain("??pluginQuizBlock({used:appsChat,chosen:pluginsChosen})};");
    expect(orbit).not.toContain("appsChat||pluginsChosen?ORBIT_PLUGIN_TEXT.quiz:null");
  });
  it("the server's orbit_quiz_private refusal names plugins and Add from apps too", () => {
    expect(studyErrorText("orbit_quiz_private")).toBe(STUDY_TEXT.quizPrivate);
    expect(STUDY_TEXT.quizPrivate).toContain("chats with files, your folder or Only my course material.");
    expect(STUDY_TEXT.quizPrivate).toContain("chats that have used plugins or Add from apps.");
  });
});

describe("second-model note 1: Try again on a turn with no saved reply says the chosen plugins aren't used", () => {
  it("names plugins when they are chosen, with Python or the folder too when those are on", () => {
    expect(retryPluginNote({ noReply: true, plugins: true, tools: false })).toBe(ORBIT_PLUGIN_TEXT.retryNoPlugins);
    expect(retryPluginNote({ noReply: true, plugins: true, tools: true })).toBe(ORBIT_PLUGIN_TEXT.retryNoPluginsOrTools);
    expect(ORBIT_PLUGIN_TEXT.retryNoPlugins).toMatch(/without plugins/);
    expect(ORBIT_PLUGIN_TEXT.retryNoPluginsOrTools).toMatch(/without plugins, Run Python or the folder/);
  });
  it("no note for a retry of a saved reply (it runs its saved plugins) or with no plugin chosen", () => {
    expect(retryPluginNote({ noReply: false, plugins: true, tools: true })).toBeNull();
    expect(retryPluginNote({ noReply: true, plugins: false, tools: true })).toBeNull();
  });
  it("the screen sets it after 8c's note (so it wins when plugins are chosen) and clears it when the retry ends", () => {
    const set = orbit.indexOf("const pluginNote=retryPluginNote({noReply:Boolean(retrying&&\"questionId\" in retrying.target),plugins:pluginsChosen,tools:pythonOn||pythonOnce!==null||folderOn});if(pluginNote)setToolNote(pluginNote);");
    expect(set).toBeGreaterThan(orbit.indexOf("?RETRY_TEXT.noTools:\"\");"));
    const fin = orbit.indexOf("finally{", set);
    expect(orbit.indexOf("setToolNote(prev=>isRetryPluginNote(prev)?\"\":prev);", fin)).toBeGreaterThan(fin);
    expect(isRetryPluginNote(ORBIT_PLUGIN_TEXT.retryNoPlugins)).toBe(true);
    expect(isRetryPluginNote(ORBIT_PLUGIN_TEXT.retryNoPluginsOrTools)).toBe(true);
    expect(isRetryPluginNote(RETRY_TEXT.noTools)).toBe(false);
    expect(isRetryPluginNote("")).toBe(false);
  });
});
