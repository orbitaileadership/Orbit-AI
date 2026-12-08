import { describe, expect, it } from "vitest";
import { MENU_MAIN, SUMMARY_MODEL, defaultModelFor, getModel, type ProviderId } from "./models";
import { ADAPTIVE_MODEL_POLICY, ADAPTIVE_PLANNERS, ORBIT } from "./orbit";
import { supportsThinkingLevel } from "./thinking";

describe("Orbit voting model configuration", () => {
  it("uses the selected low-cost model for each provider", () => {
    expect(ORBIT.voters).toEqual({
      openai: "openai-luna",
      anthropic: "anthropic-haiku-5-5",
      google: "google-3-1-flash-lite",
      xai: "xai-grok-4-3",
    });

    for (const [provider, id] of Object.entries(ORBIT.voters)) {
      const model = getModel(id);
      expect(model, `${provider} voter should be configured`).toBeDefined();
      expect(model?.enabled).toBe(true);
      expect(model?.provider).toBe(provider);
    }
  });

  it("keeps final-answer candidates independent from voting models", () => {
    expect(ORBIT.candidates).toEqual({
      openai: "openai-default",
      anthropic: "anthropic-default",
      google: "google-3-6-flash",
      xai: "xai-default",
    });
  });
});

describe("Orbit model references (config integrity)", () => {
  const providerOf = (id: string) => id.split("-")[0] as ProviderId;
  const refs: [string, string, ProviderId][] = [
    ...Object.entries(ORBIT.voters).map(([p, id]) => [`voters.${p}`, id, p as ProviderId] as [string, string, ProviderId]),
    ...Object.entries(ORBIT.candidates).map(([p, id]) => [`candidates.${p}`, id, p as ProviderId] as [string, string, ProviderId]),
    ...ADAPTIVE_MODEL_POLICY.map(p => [`ADAPTIVE_MODEL_POLICY ${p.modelId}`, p.modelId, providerOf(p.modelId)] as [string, string, ProviderId]),
    ...ADAPTIVE_PLANNERS.map(id => [`ADAPTIVE_PLANNERS ${id}`, id, providerOf(id)] as [string, string, ProviderId]),
  ];

  it.each(refs)("%s (%s) exists, is enabled and belongs to %s", (_where, id, provider) => {
    const model = getModel(id);
    expect(model, id).toBeDefined();
    expect(model?.enabled, id).toBe(true);
    expect(model?.provider, id).toBe(provider);
  });

  it("every answer candidate and advanced adaptive model supports explicit thinking", () => {
    const ids = [...Object.values(ORBIT.candidates), ...ADAPTIVE_MODEL_POLICY.filter(p => p.floor === "advanced").map(p => p.modelId)];
    for (const id of ids) expect(supportsThinkingLevel(getModel(id)!.apiModel), id).toBe(true);
  });
});

// Regression for #136: Gemini 3.8 Flash mostly failed or stalled on our key (Nov 1–Dec 7 2026: 8 ok / 20 failed).
describe("Gemini role holders (#136)", () => {
  it("uses Gemini 3.6 Flash, with thinking, for Orbit's Google lead, the adaptive policy and the Gemini default", () => {
    const googlePolicy = ADAPTIVE_MODEL_POLICY.filter(p => getModel(p.modelId)?.provider === "google");
    expect(googlePolicy.map(p => p.modelId)).toEqual(["google-3-6-flash"]);
    const roles = {
      orbitCandidate: ORBIT.candidates.google,
      adaptivePolicy: googlePolicy[0].modelId,
      geminiDefault: defaultModelFor("google"),
      geminiMenuFirst: MENU_MAIN.google[0],
      geminiSummary: SUMMARY_MODEL.google,
    };
    for (const [role, id] of Object.entries(roles)) {
      const model = getModel(id);
      expect(model?.apiModel, role).toBe("gemini-3.6-flash");
      expect(model?.apiModel, role).not.toBe("gemini-3.8-flash");
      expect(supportsThinkingLevel(model!.apiModel), role).toBe(true);
    }
  });
});
