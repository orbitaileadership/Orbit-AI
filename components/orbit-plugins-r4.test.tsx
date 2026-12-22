// #146 PR 8b fix round 4: the screen side of the second-model review's findings. Pure helpers and a source check (vitest
// has no DOM). Synthetic data only; no network.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appsChatFromLoad, ERRORS_FOR_TEST, usedApps } from "./orbit-chat";

describe("fix round 4", () => {
  it("problem 3: skills_too_long names skills and where to turn them off", () => {
    expect(ERRORS_FOR_TEST.skills_too_long).toBe("Your skills are too long for this question. Turn some off in Plugins & skills.");
  });
  it("problem 1: an accepted send with app files or plugins keeps the chat an apps chat, whatever later details say", () => {
    const src = readFileSync(new URL("./orbit-chat.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/chatId=ev\.conversationId;if\(appFiles\.length\|\|plugins\.length\)setSavedAppsChat\(ev\.conversationId\);/);
  });
  it("problem 2: a question's app marker isn't a reply: the screen relies on the server's usedApps for it", () => {
    const messages = [{ role: "user", orbit_details: null }, { role: "assistant", orbit_details: null }];
    expect(usedApps(messages)).toBe(false);
    expect(appsChatFromLoad({ messages, usedApps: true })).toBe(true);
  });
});
