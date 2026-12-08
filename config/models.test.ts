import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL_ID, MENU_MAIN, MODELS, PROVIDERS, SUMMARY_MODEL, defaultModelFor, getModel, modelsFor } from "./models";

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

  it("makes Gemini 3.6 Flash the Gemini default and keeps 3.8 Flash under More models (#136)", () => {
    expect(defaultModelFor("google")).toBe("google-3-6-flash");
    expect(MENU_MAIN.google[0]).toBe("google-3-6-flash");
    expect(SUMMARY_MODEL.google).toBe("google-3-6-flash");
    expect(getModel("google-3-6-flash")?.description).toBe("Fast all-round help");
    expect(modelsFor("google").map((m) => m.id)).toContain("google-default");
    expect(MENU_MAIN.google).not.toContain("google-default");
    expect(DEFAULT_MODEL_ID).toBe("openai-default");
    expect({ openai: defaultModelFor("openai"), anthropic: defaultModelFor("anthropic"), xai: defaultModelFor("xai") })
      .toEqual({ openai: "openai-default", anthropic: "anthropic-default", xai: "xai-default" });
  });
});
