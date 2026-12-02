import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getModel } from "@/config/models";
import { ORBIT } from "@/config/orbit";
import { ORBIT_EVALUATION, ORBIT_EVALUATION_COHORTS } from "@/config/orbit-evaluation";
import { buildOrbitCorpus, configurationHash, fingerprint, parseOrbitDataset, type EvalAttempt, type OrbitDataset, type OrbitObservation, type OrbitCase } from "./orbit-records";
import { blindOrbitReview, costSummary, orbitRolloutMarkdown, quantile, reportOrbitEvaluation } from "./orbit-report";
import type { QualityCase } from "./quality";
const base = JSON.parse(readFileSync("benchmarks/response-quality-cases.json", "utf8")) as QualityCase[];
const supplement = JSON.parse(readFileSync("benchmarks/fixtures/orbit-synthetic-cases.json", "utf8")) as OrbitCase[];
const corpus = buildOrbitCorpus(base, supplement), now = "2026-12-02T12:00:00.000Z";
const model = getModel("openai-default")!;
function attempt(id: string, phase = "answer"): EvalAttempt { return { id, taskId: null, phase, modelId: model.id, provider: model.provider, apiModel: model.apiModel, effort: "medium", dispatched: true, outcome: "settled", startMs: 0, endMs: 1000,
  money: { accounted: 50, providerReported: 45, usageEstimate: 48, admissionEstimate: 100, reservation: 120 } }; }
function run(id = "run1", cohort = "adaptive", caseId = "latest-correction"): OrbitObservation {
  const c = corpus.cases.find(c => c.id === caseId)!;
  const attempts = cohort === "adaptive" ? [attempt(`${id}:p`, "planner"), { ...attempt(`${id}:f`), startMs: 1000, endMs: 2000 }] : [attempt(`${id}:f`)];
  return { id, cohort, caseId, repeat: 1, contextHash: fingerprint(c), requestedEffort: "medium", inputLimit: ORBIT.inputTokens, finalOutputLimit: ORBIT.answerOutput, configHash: configurationHash(), corpusHash: corpus.hash,
    startAt: "2026-12-02T10:00:00.000Z", endAt: "2026-12-02T10:00:02.000Z", finalFirstTokenMs: 1500, finish: "complete", answer: "Use 0.20 M, per the latest correction.", path: cohort === "adaptive" ? "direct" : cohort === "legacy" ? "legacy" : "individual", taskCount: 0, graphDepth: 0,
    attempts, expectedAttemptIds: attempts.map(a => a.id), coverage: "complete", humanRubric: c.rubric.map(() => 1), humanEvidence: "synthetic", humanReviewId: `${id}:review`, correctionRetained: c.correction ? true : null, criticalFailures: 0 };
}
const dataset = (runs = [run()]): OrbitDataset => ({ version: "orbit-observations-v1", protocolVersion: ORBIT_EVALUATION.version, source: { id: "synthetic-fixture", evidence: "synthetic", codeRevision: "synthetic-code-v1", collectorVersion: "synthetic-collector-v1", recordedAt: now }, runs });
describe("offline Orbit evidence", () => {
  it("reuses the versioned corpus, explicitly excludes incompatible app/tool/quiz cases", () => {
    expect(corpus.cases).toHaveLength(18); expect(corpus.cases.some(c => c.id === "mixed-dependency")).toBe(true); expect(corpus.excluded["quiz-turn"]).toContain("whole-set");
    expect(buildOrbitCorpus([...base].reverse(), [...supplement].reverse()).hash).toBe(corpus.hash);
  });
  it("snapshots validated records and rejects malformed/duplicate identities and policy fields", () => {
    const d = dataset(), parsed = parseOrbitDataset(d); d.runs[0].attempts[0].money.accounted = 999; expect(parsed.runs[0].attempts[0].money.accounted).toBe(50);
    for (const value of [{ ...d, approval: true }, { ...d, runs: [d.runs[0], d.runs[0]] }, { ...d, runs: [{ ...d.runs[0], inputLimit: NaN }] }]) expect(() => parseOrbitDataset(value)).toThrow();
    const conflict = dataset(); conflict.runs[0].attempts[0].provider = "google"; expect(() => parseOrbitDataset(conflict)).toThrow();
    const missing = dataset(); missing.runs[0].attempts.pop(); expect(() => parseOrbitDataset(missing)).toThrow();
  });
  it("preserves mixed-known costs as null totals, known subtotal and unresolved exposure", () => {
    const r = run(); r.attempts[1].money.accounted = null; r.attempts[1].outcome = "uncertain";
    const cost = costSummary([r]); expect(cost.accounted).toMatchObject({ total: null, knownSubtotal: 50, unknown: 1 }); expect(cost.providerReported.total).toBe(90);
    expect(cost.uncertainExposure.total).toBe(120); expect(cost.admissionEstimate.total).toBe(200);
    r.attempts[1].money.reservation = null; expect(costSummary([r]).uncertainExposure.total).toBeNull();
  });
  it("known released zero requires certain non-dispatch; actual over estimate is not an invoice cap violation", () => {
    const d = dataset(); const a = d.runs[0].attempts[0]; a.outcome = "released"; a.dispatched = false; a.money.accounted = 0; a.money.providerReported = null;
    expect(parseOrbitDataset(d).runs[0].attempts[0].money.accounted).toBe(0); a.dispatched = true; expect(() => parseOrbitDataset(d)).toThrow();
    const expensive = dataset(); expensive.runs[0].attempts[0].money.accounted = 200_000;
    expect(reportOrbitEvaluation(expensive, corpus, now).groups[0].metrics.safety).toEqual([]);
  });
  it.each(["complete", "partial", "failed"] as const)("observed final TTFT cannot come from a released/non-dispatched %s final", finish => {
    const d = dataset(); d.runs[0].finish = finish; const final = d.runs[0].attempts[1]; final.outcome = "released"; final.dispatched = false; final.money.accounted = 0; final.money.providerReported = null;
    expect(() => parseOrbitDataset(d)).toThrow("orbit_evaluation_invalid_import");
  });
  it("keeps all failed/incomplete turns and rejects impossible timing without using helper TTFT", () => {
    const good = run(), bad = run("bad"); bad.finish = "partial"; bad.finalFirstTokenMs = null;
    const report = reportOrbitEvaluation(dataset([good, bad]), corpus, now), m = report.groups[0].metrics;
    expect(m.runs).toBe(2); expect(m.incomplete).toBe(1); expect(m.objective.passed).toBe(1); expect(m.finalVisibleTTFT).toMatchObject({ p50: 1500, missing: 1 }); expect(m.quality.mean).toBe(.5);
    const impossible = dataset(); impossible.runs[0].finalFirstTokenMs = 500; expect(() => parseOrbitDataset(impossible)).toThrow();
  });
  it.each([[[], .5, null], [[10], .95, 10], [[40, 10, 30, 20], .5, 20], [[40, 10, 30, 20], .95, 40]] as const)("uses deterministic nearest-rank quantiles %#", (values, q, expected) => expect(quantile([...values], q)).toBe(expected));
  it("retains over-limit traces as safety failures rather than dropping their costs/outcomes", () => {
    const d = dataset(); d.runs[0].attempts = Array.from({ length: 9 }, (_, i) => ({ ...attempt(`over:${i}`, i === 8 ? "answer" : "summary"), endMs: 500 })); d.runs[0].finalFirstTokenMs = 100; d.runs[0].expectedAttemptIds = d.runs[0].attempts.map(a => a.id);
    const report = reportOrbitEvaluation(d, corpus, now); expect(report.groups[0].metrics.cost.attempts).toBe(9); expect(report.rollout.reasons).toContain("observed_safety_violation");
  });
  it("retains missing/mismatched and distinct individual arms in denominators", () => {
    const a = run(), b = run("baseline", "individual:openai-default"); b.finalFirstTokenMs = 500; b.contextHash = "f".repeat(64);
    const report = reportOrbitEvaluation(dataset([a, b]), corpus, now); expect(report.coverage.observedRuns).toBe(2); expect(report.groups).toHaveLength(2); expect(report.comparisons).toHaveLength(5);
    expect(report.comparisons.every(c => !c.comparable && c.qualityDelta === null)).toBe(true); expect(report.rollout.reasons).toContain("context_mismatch"); expect(report.rollout.reasons).toContain("missing_comparison_cell");
  });
  it("requires safe explicit effort in the baseline as well as the adaptive numerical comparison", () => {
    const small = buildOrbitCorpus([base.find(c => c.id === "latest-correction")!], []), runs: OrbitObservation[] = [];
    for (const effort of ORBIT_EVALUATION.requiredEfforts) for (const cohort of ORBIT_EVALUATION_COHORTS) for (let repeat = 1; repeat <= 3; repeat++) {
      const r = run(`paired:${runs.length}`, cohort); r.corpusHash = small.hash; r.requestedEffort = effort; r.repeat = repeat;
      if (cohort === "legacy") r.attempts = Object.values(ORBIT.voters).map((modelId, i) => { const m = getModel(modelId)!; return { ...attempt(`${r.id}:v${i}`, "vote"), modelId, provider: m.provider, apiModel: m.apiModel, effort: "provider_default", endMs: 500 }; });
      if (cohort.startsWith("individual:")) r.attempts = [];
      if (cohort !== "adaptive") r.attempts.push({ ...attempt(`${r.id}:final`), startMs: 1000, endMs: 2000 });
      const final = r.attempts.at(-1)!; final.effort = effort === "auto" ? "provider_default" : effort; r.finalFirstTokenMs = 1500;
      if (cohort.startsWith("individual:")) { const m = getModel(cohort.slice(11))!; Object.assign(final, { modelId: m.id, provider: m.provider, apiModel: m.apiModel }); }
      for (const a of r.attempts) { a.money.providerReported = cohort === "adaptive" ? 5 : 15; }
      r.expectedAttemptIds = r.attempts.map(a => a.id); runs.push(r);
    }
    const d = dataset(runs); d.source.costBasis = "provider_reported";
    const before = reportOrbitEvaluation(d, small, now); expect(before.comparisons.every(c => c.proposedNumericalPass)).toBe(true); expect(before.rollout.status).toBe("insufficient_evidence");
    const wrong = d.runs.find(r => r.cohort === "individual:openai-default" && r.requestedEffort === "high")!; wrong.attempts.at(-1)!.effort = "low";
    const after = reportOrbitEvaluation(d, small, now); expect(after.groups.find(g => g.cohort === wrong.cohort && g.metrics.safety.length)?.metrics.runs).toBe(3);
    expect(after.comparisons.find(c => c.cohort === wrong.cohort && c.condition.startsWith("high|"))?.proposedNumericalPass).toBe(false);
  });
  it("a complete synthetic matrix remains unmeasured and unusable for approval/routing/activation", () => {
    const runs: OrbitObservation[] = [];
    for (const c of corpus.cases) for (const effort of ORBIT_EVALUATION.requiredEfforts) for (const cohort of ORBIT_EVALUATION_COHORTS) for (let repeat = 1; repeat <= 3; repeat++) {
      const r = run(`mock:${runs.length}`, cohort, c.id); r.repeat = repeat; r.finalFirstTokenMs = cohort === "adaptive" ? 1500 : 500;
      r.requestedEffort = effort; for (const a of r.attempts) if (a.phase === "answer") a.effort = effort === "auto" ? "provider_default" : effort;
      if (cohort.startsWith("individual:")) { const chosen = getModel(cohort.slice(11))!; Object.assign(r.attempts[0], { modelId: chosen.id, provider: chosen.provider, apiModel: chosen.apiModel }); }
      runs.push(r);
    }
    const report = reportOrbitEvaluation(dataset(runs), corpus, now); expect(report.coverage.matchedCells).toBe(report.coverage.expectedCells);
    expect(report.rollout.status).toBe("insufficient_evidence"); expect(report.profile).toMatchObject({ measuredQualityClaim: false, usableForRouting: false, activationApproved: false }); expect(report.rollout.reasons).toContain("owner_policy_not_accepted");
  });
  it("blocks stale/future/incompatible evidence and missing rubrics without coercing null to a passing zero", () => {
    const d = dataset(); d.source.recordedAt = "2026-10-01T12:00:00.000Z"; d.protocolVersion = "old"; d.runs[0].humanRubric = [];
    const report = reportOrbitEvaluation(d, corpus, now); expect(report.rollout.reasons).toEqual(expect.arrayContaining(["stale_evidence", "incompatible_protocol", "missing_human_rubric_or_provenance"])); expect(report.groups[0].metrics.quality.mean).toBeNull();
    expect(reportOrbitEvaluation(dataset(), corpus, "2026-12-01T12:00:00.000Z").rollout.reasons).toContain("future_evidence");
  });
  it("exports deterministic metadata-blind literal CSV with a separate key and unchanged raw answers", () => {
    const d = dataset(); d.runs[0].answer = '=HYPERLINK("bad", "quoted")\nsecond, line';
    const first = blindOrbitReview(d, corpus, 7); expect(first).toEqual(blindOrbitReview(d, corpus, 7)); expect(first.csv).not.toMatch(/adaptive|openai|medium|1000|accounted/); expect(first.csv).toContain("'=HYPERLINK"); expect(first.csv).toContain('""bad""'); expect(first.key.R00001.cohort).toBe("adaptive"); expect(d.runs[0].answer.startsWith("=")).toBe(true);
    const markdown = orbitRolloutMarkdown(reportOrbitEvaluation(d, corpus, now));
    expect(markdown.split("\n").find(line => line.startsWith("| adaptive"))?.split("|")).toHaveLength(9);
    expect(markdown).toContain("insufficient evidence"); expect(markdown).not.toContain(d.runs[0].answer);
  });
});
