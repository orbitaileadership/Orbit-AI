import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import type { AdaptiveRun } from "@/lib/orbit/adaptive-contracts";
import { LeadChip } from "./orbit-chat";

const sentinel = "PRIVATE_SENTINEL_DO_NOT_RENDER";
const run = (): AdaptiveRun => ({ version: ADAPTIVE_ORBIT.version, path: "tasks", status: "complete", requestedReasoning: "auto", demo: false, activities: [
  { id: "p", taskId: null, stage: "planner", status: "complete", reason: "configured_policy", modelId: "anthropic-haiku-5-5", provider: "anthropic", effort: "disabled", durationMs: 0 },
  { id: "t1", taskId: sentinel, stage: "task", status: "complete", reason: "deterministic_check_passed", modelId: "openai-default", provider: "openai", effort: "provider_default", durationMs: 12345 },
  { id: "t2", taskId: "task-2", stage: "task", status: "complete", reason: "deterministic_check_passed", modelId: "google-3-6-flash", provider: "google", effort: "low", durationMs: 12345 },
  { id: "s", taskId: null, stage: "synthesis", status: "complete", reason: "integration_needed", modelId: "openai-default", provider: "openai", effort: "high", durationMs: 10 },
] });
const render = (decision: unknown, status = "complete", content = "Synthetic safe answer") => renderToStaticMarkup(createElement(LeadChip, { decision: decision as AdaptiveRun, status, content }));

describe("student activity privacy and saved-state boundaries", () => {
  it("uses generic task labels without exposing raw opaque task IDs or answer content", () => {
    const html = render(run(), "complete", sentinel);
    expect(html).toContain("Task 1"); expect(html).toContain("Task 2"); expect(html).not.toContain(sentinel);
    expect(html).toContain("Provider: Anthropic"); expect(html).toContain("Provider: Google");
    expect(html).toContain("effort disabled"); expect(html).toContain("effort provider default"); expect(html).toContain("effort low");
    expect(html).not.toContain("Total duration"); expect(html).toContain("may overlap");
  });

  it.each(["partial", "error", "streaming"])("does not call generated-complete metadata a saved complete answer when the message is %s", status => {
    const html = render(run(), status);
    expect(html).toContain("Generation status: complete"); expect(html).not.toContain("Answered by"); expect(html).not.toContain("The answer is complete.");
    expect(html).toContain(status === "streaming" ? "still being received" : "incomplete or unconfirmed");
  });

  it("does not attribute an empty saved message as a completed answer", () => {
    const html = render(run(), "complete", " "); expect(html).not.toContain("Answered by"); expect(html).toContain("incomplete or unconfirmed");
  });

  it.each(["prompt", "privateThoughts", "workerAnalysis"])("rejects a private %s field rather than serializing it into activity", field => {
    expect(render({ ...run(), [field]: sentinel })).toBe("");
    const value = run();
    expect(render({ ...value, activities: [{ ...value.activities[0], [field]: sentinel }, ...value.activities.slice(1)] })).toBe("");
  });
});
