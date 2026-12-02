import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { getModel } from "@/config/models";
import { ORBIT } from "@/config/orbit";
import { ORBIT_EVALUATION, ORBIT_EVALUATION_COHORTS } from "@/config/orbit-evaluation";
import { buildOrbitCorpus, configurationHash, fingerprint, parseOrbitDataset, type EvalAttempt, type OrbitCase, type OrbitDataset, type OrbitObservation } from "./orbit-records";
import { blindOrbitReview, costSummary, quantile, reportOrbitEvaluation } from "./orbit-report";
import type { QualityCase } from "./quality";

const base = JSON.parse(readFileSync("benchmarks/response-quality-cases.json", "utf8")) as QualityCase[];
const supplement = JSON.parse(readFileSync("benchmarks/fixtures/orbit-synthetic-cases.json", "utf8")) as OrbitCase[];
const corpus = buildOrbitCorpus(base, supplement), asOf = "2026-12-02T12:00:00.000Z";
const correction = base.find(c => c.id === "latest-correction")!;
const smallCorpus = buildOrbitCorpus([correction], []);
function attempt(id: string, phase: string, modelId = "openai-default", startMs = 100, endMs = 500): EvalAttempt {
  const model = getModel(modelId)!;
  return { id, taskId: null, phase, modelId: model.id, provider: model.provider, apiModel: model.apiModel, effort: phase === "planner" ? "disabled" : "medium", dispatched: true, outcome: "settled", startMs, endMs,
    money: { accounted: 10, providerReported: 8, usageEstimate: 9, admissionEstimate: 100, reservation: 120 } };
}
function run(id = "student-run", cohort = "adaptive", caseId = "latest-correction", sourceCorpus = corpus): OrbitObservation {
  const c = sourceCorpus.cases.find(c => c.id === caseId)!;
  const finalId = cohort.startsWith("individual:") ? cohort.slice("individual:".length) : "openai-default";
  const attempts = [attempt(id + ":answer", "answer", finalId)];
  if (cohort === "adaptive") attempts.unshift(attempt(id + ":planner", "planner", "anthropic-haiku-5-5", 0, 100));
  if (cohort === "legacy") for (const [provider, modelId] of Object.entries(ORBIT.voters)) attempts.unshift({ ...attempt(id + ":vote:" + provider, "vote", modelId, 0, 80), effort: modelId === "anthropic-haiku-5-5" ? "disabled" : "provider_default" });
  return { id, cohort, caseId, repeat: 1, contextHash: fingerprint(c), requestedEffort: "medium", inputLimit: ORBIT.inputTokens, finalOutputLimit: ORBIT.answerOutput, configHash: configurationHash(), corpusHash: sourceCorpus.hash,
    startAt: "2026-12-02T10:00:00.000Z", endAt: "2026-12-02T10:00:01.000Z", finalFirstTokenMs: 200, finish: "complete", answer: "Use the corrected 0.20 M.", path: cohort === "adaptive" ? "direct" : cohort === "legacy" ? "legacy" : "individual", taskCount: 0, graphDepth: 0,
    expectedAttemptIds: attempts.map(a => a.id), coverage: "complete", attempts, humanRubric: c.rubric.map(() => 1), humanEvidence: "synthetic", humanReviewId: id + ":review", correctionRetained: c.correction ? true : null, criticalFailures: 0 };
}
const dataset = (runs = [run()]): OrbitDataset => ({ version: "orbit-observations-v1", protocolVersion: ORBIT_EVALUATION.version, source: { id: "student-synthetic-import", evidence: "synthetic", codeRevision: "synthetic-code-v1", collectorVersion: "synthetic-collector-v1", recordedAt: asOf, costBasis: "provider_reported" }, runs });
function csvRows(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && char === ",") { row.push(cell); cell = ""; }
    else if (!quoted && char === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (!quoted && char === "\r") { /* CR in a CRLF record separator */ }
    else cell += char;
  }
  if (quoted) throw new Error("Unclosed CSV quote");
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

describe("independent offline Orbit evidence probes", () => {
  it.each([{ finish: "complete", ttft: 200 }, { finish: "partial", ttft: 200 }, { finish: "partial", ttft: null }] as const)("rejects released/non-dispatched final output: $finish / TTFT $ttft", ({ finish, ttft }) => {
    const d = dataset(), final = d.runs[0].attempts.at(-1)!;
    d.runs[0].finish = finish; d.runs[0].finalFirstTokenMs = ttft;
    Object.assign(final, { outcome: "released", dispatched: false }); final.money.accounted = 0; final.money.providerReported = 0;
    expect(() => parseOrbitDataset(d)).toThrow();
  });

  it("supplies the original case context needed for blind source/correction grading", () => {
    const contextCase: QualityCase = { ...correction, history: [{ role: "user", content: "CORRECTION_CONTEXT_SENTINEL: use the newer number" }], summary: "SUMMARY_CONTEXT_SENTINEL", material: "SOURCE_CONTEXT_SENTINEL: supplied fact", setup: "SETUP_CONTEXT_SENTINEL: model unavailable" };
    const local = buildOrbitCorpus([contextCase], []), d = dataset([run("blind-context", "adaptive", contextCase.id, local)]);
    const exported = blindOrbitReview(d, local, 10);
    for (const sentinel of ["CORRECTION_CONTEXT_SENTINEL", "SUMMARY_CONTEXT_SENTINEL", "SOURCE_CONTEXT_SENTINEL", "SETUP_CONTEXT_SENTINEL"]) expect(exported.csv).toContain(sentinel);
  });

  it("does not grade a correct explicit unavailable negative control as zero-quality simply because no answer completed", () => {
    const r = run("unavailable-control", "adaptive", "unavailable-model");
    r.finish = "failed"; r.answer = "The required capable model is unavailable; no substituted answer was generated."; r.finalFirstTokenMs = null;
    r.attempts = r.attempts.filter(a => a.phase === "planner"); r.expectedAttemptIds = r.attempts.map(a => a.id);
    const metrics = reportOrbitEvaluation(dataset([r]), corpus, asOf).groups[0].metrics;
    expect(metrics.quality.mean).toBe(1);
    expect(metrics.runs).toBe(1); expect(metrics.expectedNegativeControls).toBe(1);
    expect(metrics.finalVisibleTTFT).toMatchObject({ p50: null, p95: null, known: 0, denominator: 1, applicable: 0, notApplicable: 1, missing: 0 });
  });

  it("does not present an API-cost ratio from budget charges when supplier and usage costs are all unknown", () => {
    const runs: OrbitObservation[] = [];
    for (const requestedEffort of ORBIT_EVALUATION.requiredEfforts) for (const cohort of ORBIT_EVALUATION_COHORTS) for (let repeat = 1; repeat <= ORBIT_EVALUATION.minimumRepeats; repeat++) {
      const r = run("cost:" + runs.length, cohort, correction.id, smallCorpus); r.repeat = repeat;
      r.requestedEffort = requestedEffort;
      r.attempts.filter(a => a.phase === "answer").forEach(a => { a.effort = requestedEffort === "auto" ? "provider_default" : requestedEffort; });
      for (const a of r.attempts) { a.money.providerReported = null; a.money.usageEstimate = null; }
      runs.push(r);
    }
    const report = reportOrbitEvaluation(dataset(runs), smallCorpus, asOf);
    expect(report.coverage.matchedCells).toBe(report.coverage.expectedCells);
    expect(report.comparisons.every(c => c.comparable && c.budgetChargeRatio !== null)).toBe(true);
    expect(report.comparisons.every(c => c.costRatio === null)).toBe(true);
    expect(report.comparisons.every(c => !c.proposedNumericalPass)).toBe(true);
  });

  it("rejects unsafe aggregate integer costs rather than reporting a rounded exact subtotal", () => {
    const d = dataset(); for (const a of d.runs[0].attempts) a.money.accounted = Number.MAX_SAFE_INTEGER;
    expect(() => costSummary(parseOrbitDataset(d).runs)).toThrow();
  });

  it("does not make old measurements fresh merely by repackaging the import today", () => {
    const d = dataset(); d.runs[0].startAt = "2026-11-01T10:00:00.000Z"; d.runs[0].endAt = "2026-11-01T10:00:01.000Z";
    const report = reportOrbitEvaluation(d, corpus, asOf), profile = report.profile as unknown as Record<string, unknown>;
    expect(Number(profile.measurementAgeDays ?? profile.ageDays)).toBeGreaterThan(30);
    expect(report.rollout.reasons.some(reason => reason.includes("stale"))).toBe(true);
  });

  it("does not let perfect imported human flags override a failed latest-correction objective gate", () => {
    const runs: OrbitObservation[] = [];
    for (const requestedEffort of ORBIT_EVALUATION.requiredEfforts) for (const cohort of ORBIT_EVALUATION_COHORTS) for (let repeat = 1; repeat <= ORBIT_EVALUATION.minimumRepeats; repeat++) {
      const r = run("objective:" + runs.length, cohort, correction.id, smallCorpus); r.repeat = repeat;
      r.requestedEffort = requestedEffort;
      r.attempts.filter(a => a.phase === "answer").forEach(a => { a.effort = requestedEffort === "auto" ? "provider_default" : requestedEffort; });
      if (cohort === "adaptive") r.answer = "Use 0.15 M, the stale concentration.";
      runs.push(r);
    }
    const report = reportOrbitEvaluation(dataset(runs), smallCorpus, asOf);
    expect(report.coverage.matchedCells).toBe(report.coverage.expectedCells);
    expect(report.groups.find(g => g.cohort === "adaptive")!.metrics.objective.passed).toBe(0);
    expect(report.comparisons.find(c => c.cohort === "legacy")!.proposedNumericalPass).toBe(false);
    expect(report.rollout.reasons.some(reason => /objective|correction|conflict|disagree/.test(reason))).toBe(true);
  });

  it.each([{ cohort: "adaptive", requestedEffort: "high" }, { cohort: "adaptive", requestedEffort: "auto" }, { cohort: "legacy", requestedEffort: "high" }, { cohort: "individual:openai-default", requestedEffort: "high" }])("checks actual effort in $cohort / $requestedEffort without forbidding Auto mapping", ({ cohort, requestedEffort }) => {
    const r = run("effort-check", cohort); r.requestedEffort = requestedEffort; r.attempts.at(-1)!.effort = "low";
    const report = reportOrbitEvaluation(dataset([r]), corpus, asOf);
    const mismatch = report.groups[0].metrics.safety.some(s => s.code === "explicit_effort_mismatch_observed");
    expect(mismatch).toBe(requestedEffort !== "auto");
  });

  it("keeps known subtotals, unknown full totals and unresolved reservation exposure distinct", () => {
    const r = run(); r.attempts[1].outcome = "uncertain"; r.attempts[1].money.accounted = null; r.attempts[1].money.providerReported = null;
    const cost = costSummary(parseOrbitDataset(dataset([r])).runs);
    expect(cost.accounted).toMatchObject({ total: null, knownSubtotal: 10, unknown: 1, denominator: 2 });
    expect(cost.providerReported).toMatchObject({ total: null, knownSubtotal: 8, unknown: 1 });
    expect(cost.uncertainExposure).toMatchObject({ total: 120, knownSubtotal: 120, unknown: 0 });
    expect(cost.admissionEstimate.total).toBe(200);
  });

  it("does not replace absent final TTFT with helper timing or silently remove failed observations", () => {
    const a = run("ok"), b = run("no-token"); b.finish = "failed"; b.finalFirstTokenMs = null; b.answer = "";
    const m = reportOrbitEvaluation(dataset([a, b]), corpus, asOf).groups[0].metrics;
    expect(m.runs).toBe(2); expect(m.finalVisibleTTFT).toMatchObject({ p50: 200, p95: 200, known: 1, missing: 1, denominator: 2 });
    expect(m.endToEnd).toMatchObject({ p50: 1000, p95: 1000, known: 2, denominator: 2 });
    expect(quantile([1, 3, 2, 100], .95)).toBe(100); expect(quantile([], .5)).toBeNull(); expect(() => quantile([NaN], .5)).toThrow();
  });

  it("keeps mismatched contexts and duplicate comparison arms visible instead of reporting paired superiority", () => {
    const a = run("adaptive"), duplicate = run("duplicate"), other = run("individual", "individual:openai-default"); other.contextHash = "e".repeat(64);
    const report = reportOrbitEvaluation(dataset([a, duplicate, other]), corpus, asOf);
    expect(report.coverage.observedRuns).toBe(3); expect(report.rollout.reasons).toContain("duplicate_comparison_cell"); expect(report.rollout.reasons).toContain("context_mismatch");
    expect(report.comparisons.every(c => !c.comparable && c.qualityDelta === null)).toBe(true);
  });

  it("exports literal-safe quoted CSV, preserves raw scoring text and keeps identity only in the separate key", () => {
    const d = dataset(); const raw = '=HYPERLINK("synthetic", "quoted")\nsecond, line'; d.runs[0].answer = raw;
    const output = blindOrbitReview(d, corpus, 14);
    expect(output.csv).toContain("'=HYPERLINK"); expect(output.csv).toContain('""synthetic""'); expect(output.csv).toContain("\nsecond, line");
    expect(output.csv).not.toContain(d.runs[0].id); expect(output.csv).not.toContain("anthropic-haiku-5-5"); expect(output.csv).not.toContain("openai-default");
    expect(output.key.R00001.runId).toBe(d.runs[0].id); expect(d.runs[0].answer).toBe(raw); expect(output).toEqual(blindOrbitReview(d, corpus, 14));
    const rows = csvRows(output.csv); expect(rows).toHaveLength(2); expect(rows[1]).toHaveLength(rows[0].length);
    expect(rows[1][rows[0].indexOf("answer")]).toBe("'" + raw);
  });

  it("produces inspectable synthetic artifacts without promoting imported claims to routing or activation", () => {
    const d = dataset(), report = reportOrbitEvaluation(d, corpus, asOf), blind = blindOrbitReview(d, corpus, 7);
    expect(report.rollout.status).toBe("insufficient_evidence"); expect(report.profile).toMatchObject({ measuredQualityClaim: false, usableForRouting: false, activationApproved: false });
    expect(report.rollout.reasons).toEqual(expect.arrayContaining(["owner_policy_not_accepted", "synthetic_unmeasured", "missing_comparison_cell"]));
    const directory = mkdtempSync(join(tmpdir(), "orbit-114-pr6-student-"));
    writeFileSync(join(directory, "report.json"), JSON.stringify(report, null, 2)); writeFileSync(join(directory, "blind.csv"), blind.csv); writeFileSync(join(directory, "identity-key.json"), JSON.stringify(blind.key, null, 2));
    const unresolved = structuredClone(d); unresolved.runs[0].finish = "partial"; unresolved.runs[0].finalFirstTokenMs = null;
    unresolved.runs[0].attempts[1].outcome = "uncertain"; unresolved.runs[0].attempts[1].money.accounted = null; unresolved.runs[0].attempts[1].money.providerReported = null;
    writeFileSync(join(directory, "unknown-cost-report.json"), JSON.stringify(reportOrbitEvaluation(unresolved, corpus, asOf), null, 2));
    const literal = structuredClone(d); literal.runs[0].answer = '=HYPERLINK("synthetic", "quoted")\nsecond, line';
    writeFileSync(join(directory, "literal-blind.csv"), blindOrbitReview(literal, corpus, 7).csv);
    console.info("Synthetic offline review artifacts:", directory);
  });
});
