import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LeadChip } from "./orbit-chat";
import { OrbitVotePanel } from "./orbit-vote-panel";
import { readOrbitDetails } from "@/lib/orbit/details";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import type { AdaptiveRun } from "@/lib/orbit/adaptive-contracts";
const details = (status: AdaptiveRun["status"] = "complete"): AdaptiveRun => ({ version: ADAPTIVE_ORBIT.version, path: "direct", status, requestedReasoning: "high", demo: false, activities: [
  { id: "planner:1", taskId: null, stage: "planner", status: "complete", reason: "configured_policy", modelId: "anthropic-haiku-5-5", provider: "anthropic", effort: "disabled", durationMs: 10 },
  { id: "answer:1", taskId: null, stage: "answer", status: "complete", reason: "direct_request", modelId: "openai-default", provider: "openai", effort: "high", durationMs: 20 },
] });
describe("minimal adaptive attribution", () => {
  it("renders actual completed author/effort without ballot assumptions", () => {
    const html = renderToStaticMarkup(createElement(LeadChip, { decision: details(), status: "complete", content: "Synthetic visible answer" }));
    expect(html).toContain("Adaptive Orbit"); expect(html).toContain("Answered by"); expect(html).toContain("GPT-6.1 Sol"); expect(html).toContain("effort high"); expect(html).not.toContain("vote");
  });
  it.each(["partial", "streaming", "error"])("does not infer saved completeness from metadata when message is %s", status => {
    const html = renderToStaticMarkup(createElement(LeadChip, { decision: details(), status, content: "Synthetic text" }));
    expect(html).not.toContain("Answered by"); expect(html).toContain("incomplete");
  });
  it("renders a zero-call demo without attributing a provider answer", () => {
    const demo: AdaptiveRun = { ...details(), demo: true, activities: [] };
    const html = renderToStaticMarkup(createElement(LeadChip, { decision: demo, status: "complete", content: "Synthetic demo" }));
    expect(html).toContain("no provider calls"); expect(html).not.toContain("Answered by");
  });
  it("attributes a task run to its actual synthesis author without claiming every task was verified", () => {
    const run: AdaptiveRun = { ...details(), path: "tasks", activities: [details().activities[0],
      ...["task-1", "task-2"].map((taskId, i) => ({ ...details().activities[1], id: `work:${i}`, taskId, stage: "task" as const, reason: "deterministic_check_passed" as const })),
      { ...details().activities[1], stage: "synthesis", reason: "integration_needed" },
    ] };
    const html = renderToStaticMarkup(createElement(LeadChip, { decision: run, status: "complete", content: "Synthetic integrated answer" }));
    expect(html).toContain("coordinated tasks"); expect(html).toContain("Answered by"); expect(html).toContain("GPT-6.1 Sol"); expect(html).not.toContain("independently verified");
  });
  it.each(["preparing", "planning", "adaptive_summarizing", "adaptive_answering"])("keeps %s status neutral about votes", phase => {
    const html = renderToStaticMarkup(createElement(OrbitVotePanel, { phase, decision: null, message: "Synthetic status" }));
    expect(html).not.toContain("Each AI nominates"); expect(html).toContain('role="status"'); expect(html).toContain('aria-live="polite"');
  });
  it.each([null, {}, { version: "future-version" }, { ...details(), activities: [{ prompt: "private content" }] }, { ...details(), requestedReasoning: "max" }])("rejects unknown/malformed saved data %#", data => {
    expect(readOrbitDetails(data)).toBeNull();
  });
});
