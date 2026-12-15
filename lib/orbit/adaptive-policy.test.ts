import { afterEach, describe, expect, it, vi } from "vitest";
import { getModel } from "@/config/models";
import { ADAPTIVE_MODEL_POLICY, ADAPTIVE_ORBIT, ORBIT } from "@/config/orbit";
import { selectAdaptiveModel, type AdaptiveReasoning } from "./adaptive-policy";
import type { Assessment } from "./adaptive-plan";

const simple: Assessment = { complexity: "simple", domain: "general", ambiguity: "low", information: "sufficient", capabilities: ["text"] };
const availability = { modelIds: ADAPTIVE_MODEL_POLICY.map(p => p.modelId), disabledProviders: [] };
afterEach(() => vi.unstubAllEnvs());
describe("adaptive server policy", () => {
  it("declares approved all-phase limits without changing the legacy contract", () => {
    expect(ADAPTIVE_ORBIT).toMatchObject({ maxTasks: 3, maxDepth: 3, concurrency: 2, maxCalls: 8, maxVerifications: 1, maxEscalations: 1, inputTokens: 8000, finalOutputTokens: 4000, deadlineMs: 240000, reservationBudgetMicros: 150000 });
    expect(ORBIT.version).toBe("orbit-v2");
    vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", ""); expect(ADAPTIVE_ORBIT.enabled()).toBe(false);
    vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "true"); expect(ADAPTIVE_ORBIT.enabled()).toBe(false);
    vi.stubEnv("ORBIT_ADAPTIVE_ENABLED", "on"); expect(ADAPTIVE_ORBIT.enabled()).toBe(true);
  });
  it("selects a cheap configured basic model for an unsplit simple question", () => {
    expect(selectAdaptiveModel(simple, availability)).toMatchObject({ model: { id: "anthropic-haiku-5-5" }, thinkingLevel: null, reasoningReason: "auto_provider_default", policyBasis: "configured_prior" });
  });
  it.each([{ complexity: "complex" }, { complexity: "moderate" }, { ambiguity: "high" }, { information: "missing" }, { capabilities: ["text", "reasoning"] }])("applies capability floors before cost %#", patch => {
    const selected = selectAdaptiveModel({ ...simple, ...patch } as Assessment, availability);
    expect(ADAPTIVE_MODEL_POLICY.find(p => p.modelId === selected.model.id)?.floor).toBe("advanced");
  });
  it("sends Medium and advanced turns to Grok 4.7, not Gemini 3.6 Flash, when all models are available (#141)", () => {
    const complex = { ...simple, complexity: "complex" } as Assessment;
    expect(ADAPTIVE_MODEL_POLICY.map(p => p.modelId)).not.toContain("google-default");
    expect(selectAdaptiveModel(simple, availability, "medium")).toMatchObject({ model: { id: "xai-default", apiModel: "grok-4.7" }, thinkingLevel: "medium", reasoningReason: "explicit_effort" });
    expect(selectAdaptiveModel(complex, availability)).toMatchObject({ model: { id: "xai-default", apiModel: "grok-4.7" }, thinkingLevel: "high", reasoningReason: "auto_effort" });
    expect(selectAdaptiveModel(complex, availability, "medium")).toMatchObject({ model: { id: "xai-default", apiModel: "grok-4.7" }, thinkingLevel: "medium", reasoningReason: "explicit_effort" });
  });
  it("keeps Gemini 3.6 Flash eligible when it is the only advanced model available (#136, #141)", () => {
    const complex = { ...simple, complexity: "complex" } as Assessment;
    const googleOnly = { modelIds: ["openai-luna", "anthropic-haiku-5-5", "google-3-6-flash"], disabledProviders: [] };
    const othersDisabled = { modelIds: availability.modelIds, disabledProviders: ["openai", "anthropic", "xai"] as const };
    for (const only of [googleOnly, othersDisabled]) {
      expect(selectAdaptiveModel(complex, only)).toMatchObject({ model: { id: "google-3-6-flash", apiModel: "gemini-3.6-flash" }, thinkingLevel: "high" });
      expect(selectAdaptiveModel(complex, only, "medium")).toMatchObject({ model: { id: "google-3-6-flash" }, thinkingLevel: "medium", reasoningReason: "explicit_effort" });
      expect(selectAdaptiveModel(simple, only, "medium")).toMatchObject({ model: { id: "google-3-6-flash" }, thinkingLevel: "medium" });
    }
    expect(selectAdaptiveModel(simple, googleOnly)).toMatchObject({ model: { id: "anthropic-haiku-5-5" }, thinkingLevel: null });
    expect(selectAdaptiveModel(simple, availability)).toMatchObject({ model: { id: "anthropic-haiku-5-5" }, thinkingLevel: null });
  });
  it("fails explicitly rather than reducing capability to fit available cheap models", () => {
    expect(() => selectAdaptiveModel({ ...simple, complexity: "complex" }, { modelIds: ["openai-luna"], disabledProviders: [] })).toThrow("orbit_no_capable_model");
  });
  it("requires a server allowlisted, enabled and available model/provider", () => {
    expect(() => selectAdaptiveModel(simple, { modelIds: ["openai-astra"], disabledProviders: [] })).toThrow();
    expect(() => selectAdaptiveModel(simple, { modelIds: [], disabledProviders: [] })).toThrow();
    expect(() => selectAdaptiveModel(simple, { modelIds: ["openai-default"], disabledProviders: ["openai"] })).toThrow();
    const model = getModel("openai-default")!; const previous = model.enabled;
    try { model.enabled = false; expect(() => selectAdaptiveModel(simple, { modelIds: [model.id], disabledProviders: [] })).toThrow(); }
    finally { model.enabled = previous; }
  });
  it.each(["low", "medium", "high"] as const)("honors explicit %s without mapping or dropping it", reasoning => {
    expect(selectAdaptiveModel(simple, availability, reasoning)).toMatchObject({ thinkingLevel: reasoning, reasoningReason: "explicit_effort" });
    expect(() => selectAdaptiveModel(simple, { modelIds: ["openai-luna"], disabledProviders: [] }, reasoning)).toThrow("orbit_no_capable_model");
  });
  it("uses proportional Auto effort on supported models and rejects unsupported capabilities", () => {
    const only = { modelIds: ["openai-default"], disabledProviders: [] };
    for (const [complexity, expected] of [["simple", "low"], ["moderate", "medium"], ["complex", "high"]] as const) {
      expect(selectAdaptiveModel({ ...simple, complexity }, only).thinkingLevel).toBe(expected);
    }
    expect(() => selectAdaptiveModel({ ...simple, capabilities: ["web"] } as unknown as Assessment, availability)).toThrow();
    expect(() => selectAdaptiveModel(simple, availability, "ignore" as AdaptiveReasoning)).toThrow("orbit_invalid_reasoning");
  });
  it("respects lower model input/output ceilings", () => {
    const model = getModel("openai-default")!, saved = { contextTokens: model.contextTokens, maxOutputTokens: model.maxOutputTokens };
    try {
      model.contextTokens = 3000; model.maxOutputTokens = 1000;
      expect(selectAdaptiveModel(simple, { modelIds: [model.id], disabledProviders: [] })).toMatchObject({ inputTokens: 2000, maxOutputTokens: 1000 });
    } finally { Object.assign(model, saved); }
  });
});
