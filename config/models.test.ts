import { describe, expect, it } from "vitest";
import { MENU_MAIN, MODELS, PROVIDERS, SUMMARY_MODEL, getModel } from "./models";

describe("model menu configuration", () => {
  it("lists only enabled models of the same app in each main menu and summary slot", () => {
    for (const provider of PROVIDERS) {
      for (const id of [...MENU_MAIN[provider], SUMMARY_MODEL[provider]]) {
        const model = getModel(id);
        expect(model?.enabled, id).toBe(true);
        expect(model?.provider, id).toBe(provider);
      }
    }
  });

  it("keeps Gemini models Google has retired for new keys out of the app", () => {
    const retired = MODELS.filter((m) => ["gemini-4-argon", "gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.5-flash-lite"].includes(m.apiModel));
    expect(retired).toHaveLength(4);
    for (const m of retired) expect(m.enabled, m.apiModel).toBe(false);
  });
});
