import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdaptiveActivityPanel } from "./orbit-activity";
import { LeadChip } from "./orbit-chat";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import { ACTIVITY_REASONS, ACTIVITY_STAGES, type AdaptiveActivity, type AdaptiveRun } from "@/lib/orbit/adaptive-contracts";

const activity = (patch: Partial<AdaptiveActivity> = {}): AdaptiveActivity => ({ id: "attempt:1", taskId: null, stage: "planner", status: "complete", reason: "configured_policy", provider: "anthropic", modelId: "anthropic-haiku-5-5", effort: "disabled", durationMs: 25, ...patch });
const run = (activities: AdaptiveActivity[], patch: Partial<AdaptiveRun> = {}): AdaptiveRun => ({ version: ADAPTIVE_ORBIT.version, path: "tasks", status: "running", requestedReasoning: "auto", activities, ...patch });
const render = (value: AdaptiveRun) => renderToStaticMarkup(createElement(AdaptiveActivityPanel, { run: value, answered: false }));

describe("code-only adaptive activity presentation", () => {
  it("uses one keyboard-native disclosure with a labelled ordered history and recorded timing", () => {
    const html = render(run([activity()]));
    expect(html).toContain("<details"); expect(html).toContain("<summary"); expect(html).toContain('aria-label="Recorded Orbit activity"');
    expect(html).toContain("Plan the response"); expect(html).toContain("Provider: Anthropic"); expect(html).toContain("effort disabled (bounded helper policy)"); expect(html).toContain("Reported duration: 25 ms");
    expect(html).toContain("not proof that every row was billed"); expect(html).toContain("starts no model call");
    expect(html).not.toContain("<details open");
  });
  it.each(ACTIVITY_STAGES)("gives %s a fixed role without invented task subject", stage => {
    const html = render(run([activity({ stage, taskId: ["task", "verification", "escalation"].includes(stage) ? "task-1" : null })]));
    expect(html).not.toContain("undefined"); expect(html).not.toContain("Calculate"); expect(html).toContain("Generation status: running");
  });
  it.each(ACTIVITY_REASONS)("explains fixed reason %s", reason => {
    const html = render(run([activity({ reason })]));
    expect(html).not.toContain("undefined"); expect(html).not.toContain(`>${reason}<`);
  });
  it.each(["pending", "running"] as const)("does not pretend %s has a final duration", status => {
    const html = render(run([activity({ status, durationMs: 0 })]));
    expect(html).toContain("Duration recorded when this step ends"); expect(html).not.toContain("Reported duration:");
  });
  it("keeps zero and long per-step durations separate rather than summing parallel steps", () => {
    const html = render(run([activity({ durationMs: 0 }), activity({ id: "attempt:2", durationMs: 12345 })]));
    expect(html).toContain("0 ms"); expect(html).toContain("12.3 s"); expect(html).toContain("may overlap"); expect(html).not.toContain("Total duration");
  });
  it("keeps failed required work and its matching recovery distinct without claiming a recheck", () => {
    const html = render(run([
      activity({ id: "task:1", taskId: "task-1", stage: "task", status: "failed", reason: "targeted_check" }),
      activity({ id: "check:1", taskId: "task-1", stage: "verification", status: "failed", reason: "targeted_check" }),
      activity({ id: "recovery:1", taskId: "task-1", stage: "escalation", reason: "deterministic_check_passed", effort: "provider_default" }),
    ]));
    expect(html).toContain("Task 1"); expect(html).toContain("· failed"); expect(html).toContain("Recovery accepted for Task 1");
    expect(html).toContain("No later completed model check is recorded"); expect(html).toContain("does not prove correctness"); expect(html).toContain("effort provider default");
  });
  it("recognizes a later targeted pass after structural recovery for that task only", () => {
    const html = render(run([
      activity({ id: "task:1", taskId: "task-1", stage: "task", status: "failed", reason: "deterministic_check_failed" }),
      activity({ id: "recovery:1", taskId: "task-1", stage: "escalation" }),
      activity({ id: "check:1", taskId: "task-1", stage: "verification", reason: "targeted_check" }),
    ]));
    expect(html).toContain("A later targeted check completed for this task only"); expect(html).not.toContain("No later completed model check is recorded");
  });
  it("does not let an unrelated task check verify a replacement", () => {
    const html = render(run([
      activity({ id: "task:1", taskId: "task-1", stage: "task", status: "failed" }),
      activity({ id: "task:2", taskId: "task-2", stage: "task" }),
      activity({ id: "recovery:1", taskId: "task-1", stage: "escalation" }),
      activity({ id: "check:2", taskId: "task-2", stage: "verification" }),
    ]));
    expect(html).toContain("No later completed model check is recorded");
  });
  it("keeps no-model skipped steps truthful and useful", () => {
    const html = render(run([activity({ stage: "task", taskId: "task-1", status: "skipped", reason: "dependency_failed", modelId: null, provider: null, effort: null, durationMs: 0 })], { status: "failed" }));
    expect(html).toContain("No model recorded"); expect(html).toContain("effort not recorded"); expect(html).toContain("required dependency did not succeed"); expect(html).toContain("incomplete"); expect(html).not.toContain("free");
  });
  it.each([false, true])("explains empty %s-demo history without inventing participation", demo => {
    const html = render(run([], { path: "direct", demo, status: demo ? "complete" : "running" }));
    expect(html).toContain(demo ? "No call activity exists" : "No activity has been recorded yet"); expect(html).not.toContain("Answered by");
  });
  it("rejects unknown/private fields through the actual message reader instead of dumping them", () => {
    const privateValue = { ...run([activity()]), privateThoughts: "PRIVATE_SENTINEL_DO_NOT_RENDER" };
    const html = renderToStaticMarkup(createElement(LeadChip, { decision: privateValue, status: "partial", content: "" }));
    expect(html).toBe("");
  });
});
