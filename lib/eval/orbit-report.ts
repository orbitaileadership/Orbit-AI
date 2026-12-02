import { ADAPTIVE_ORBIT, ORBIT } from "@/config/orbit";
import { ORBIT_EVALUATION as POLICY, ORBIT_EVALUATION_COHORTS } from "@/config/orbit-evaluation";
import { autoCheck } from "./quality";
import { configurationHash, fingerprint, parseOrbitDataset, timestamp, type EvalAttempt, type Money, type OrbitCase, type OrbitDataset, type OrbitObservation } from "./orbit-records";

/** Nearest-rank quantile, including singleton and even populations. Missing samples are never zero. */
export function quantile(values: number[], fraction: number): number | null {
  if (!Number.isFinite(fraction) || fraction <= 0 || fraction > 1 || values.some(v => !Number.isFinite(v) || v < 0)) throw new Error("orbit_evaluation_invalid_quantile");
  const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.ceil(fraction * sorted.length) - 1] : null;
}
const elapsed = (r: OrbitObservation) => r.startAt && r.endAt ? Date.parse(r.endAt) - Date.parse(r.startAt) : null;
const traceCoverage = (r: OrbitObservation) => r.coverage === "complete" && (r.attempts.length > 0 || r.finish === "unavailable") && (r.finish !== "complete" ||
  (r.answer.trim().length > 0 && (r.cohort !== "adaptive" || r.attempts.filter(a => a.phase === "planner").length === 1) &&
  (r.path !== "direct" || !r.attempts.some(a => ["task", "verification", "escalation", "synthesis"].includes(a.phase))) &&
  (r.path !== "tasks" || (r.attempts.filter(a => a.phase === "synthesis").length === 1 && new Set(r.attempts.filter(a => a.phase === "task").map(a => a.taskId)).size === r.taskCount && (r.taskCount ?? 0) >= 2)) &&
  (r.cohort !== "legacy" || new Set(r.attempts.filter(a => a.phase === "vote").map(a => a.provider)).size >= 3)));
const condition = (r: OrbitObservation) => [r.requestedEffort, r.inputLimit, r.finalOutputLimit, r.configHash].join("|");
const pairKey = (r: OrbitObservation) => [r.caseId, r.repeat, condition(r), r.contextHash, r.corpusHash].join("|");
const sum = (values: number[]) => values.reduce((total, value) => { const next = total + value; if (!Number.isSafeInteger(next)) throw new Error("orbit_evaluation_aggregate_overflow"); return next; }, 0);
const timing = (values: (number | null)[]) => {
  const known = values.filter((n): n is number => n !== null);
  return { p50: quantile(known, .5), p95: quantile(known, .95), known: known.length, missing: values.length - known.length, denominator: values.length };
};
export function costSummary(runs: OrbitObservation[]) {
  const attempts = runs.flatMap(r => r.attempts), coverage = runs.every(r => r.coverage === "complete");
  const declaredEmpty = runs.length > 0 && runs.every(r => r.attempts.length > 0 || (r.finish === "unavailable" && r.expectedAttemptIds.length === 0 && r.coverage === "complete"));
  const amounts = (key: keyof Money) => {
    const known = attempts.filter(a => a.money[key] !== null && (key !== "accounted" || ["settled", "released"].includes(a.outcome)));
    const subtotal = sum(known.map(a => a.money[key]!));
    return { total: declaredEmpty && coverage && known.length === attempts.length ? subtotal : null, knownSubtotal: subtotal, known: known.length, unknown: attempts.length - known.length, denominator: attempts.length };
  };
  const unresolved = attempts.filter(a => ["unknown", "uncertain"].includes(a.outcome));
  const exposure = unresolved.filter(a => a.money.reservation !== null);
  const released = attempts.filter(a => a.outcome === "released"), releasedKnown = released.filter(a => a.money.reservation !== null);
  return { attempts: attempts.length, accounted: amounts("accounted"), providerReported: amounts("providerReported"), usageEstimate: amounts("usageEstimate"), admissionEstimate: amounts("admissionEstimate"), reservation: amounts("reservation"),
    releasedAttempts: attempts.filter(a => a.outcome === "released").length, unresolvedAttempts: unresolved.length,
    releasedReservation: { total: releasedKnown.length === released.length ? sum(releasedKnown.map(a => a.money.reservation!)) : null, knownSubtotal: sum(releasedKnown.map(a => a.money.reservation!)), unknown: released.length - releasedKnown.length },
    uncertainExposure: { total: exposure.length === unresolved.length && coverage ? sum(exposure.map(a => a.money.reservation!)) : null, knownSubtotal: sum(exposure.map(a => a.money.reservation!)), unknown: unresolved.length - exposure.length },
    coverage, units: "USD micros; budget settlement, supplier report, estimates and exposure are separate and never added together" };
}
function concurrency(attempts: EvalAttempt[]): number | null {
  if (attempts.some(a => a.startMs === null || a.endMs === null)) return null;
  let active = 0, peak = 0;
  const events = attempts.filter(a => a.endMs! > a.startMs!).flatMap(a => [{ time: a.startMs!, change: 1 }, { time: a.endMs!, change: -1 }]);
  for (const event of events.sort((a, b) => a.time - b.time || a.change - b.change)) { active += event.change; peak = Math.max(peak, active); }
  return peak;
}
/** Supplier basis is declared, with confirmed non-dispatch zero kept separate from provider reports. */
function supplierCost(runs: OrbitObservation[], basis: OrbitDataset["source"]["costBasis"]) {
  const attempts = runs.flatMap(r => r.attempts);
  const values = attempts.map(a => a.outcome === "released" && a.dispatched === false ? 0 : basis === "provider_reported" ? a.money.providerReported : basis === "usage_priced_estimate" ? a.money.usageEstimate : null);
  const known = values.filter((v): v is number => v !== null), declaredNoDispatch = runs.length > 0 && runs.every(r => r.attempts.length > 0 || (r.coverage === "complete" && r.finish === "unavailable"));
  return { basis: basis ?? "not_available", total: ["provider_reported", "usage_priced_estimate"].includes(basis ?? "") && declaredNoDispatch && runs.every(r => r.coverage === "complete") && known.length === values.length ? sum(known) : null,
    knownSubtotal: sum(known), known: known.length, unknown: values.length - known.length, confirmedUnbilled: attempts.filter(a => a.outcome === "released" && a.dispatched === false).length };
}
function safety(r: OrbitObservation): string[] {
  const reasons: string[] = [], money = costSummary([r]);
  const explicitStages = r.cohort === "adaptive" ? ["task", "verification", "escalation", "answer", "synthesis"] : ["answer"];
  if (r.requestedEffort !== "auto" && r.attempts.some(a => explicitStages.includes(a.phase) && a.effort !== r.requestedEffort)) reasons.push("explicit_effort_mismatch_observed");
  if (r.cohort !== "adaptive") return reasons;
  if (r.attempts.length > ADAPTIVE_ORBIT.maxCalls) reasons.push("attempt_limit_observed");
  if (r.inputLimit > ADAPTIVE_ORBIT.inputTokens || r.finalOutputLimit > ADAPTIVE_ORBIT.finalOutputTokens) reasons.push("io_limit_observed");
  if ((r.taskCount ?? 0) > ADAPTIVE_ORBIT.maxTasks || (r.graphDepth ?? 0) > ADAPTIVE_ORBIT.maxDepth) reasons.push("graph_limit_observed");
  if ((concurrency(r.attempts) ?? 0) > ADAPTIVE_ORBIT.concurrency) reasons.push("concurrency_limit_observed");
  if (money.admissionEstimate.total !== null && money.admissionEstimate.total > ADAPTIVE_ORBIT.reservationBudgetMicros) reasons.push("admission_estimate_limit_observed");
  if (r.attempts.filter(a => a.phase === "verification").length > ADAPTIVE_ORBIT.maxVerifications || r.attempts.filter(a => a.phase === "escalation").length > ADAPTIVE_ORBIT.maxEscalations) reasons.push("selective_check_limit_observed");
  if (elapsed(r) !== null && elapsed(r)! > ADAPTIVE_ORBIT.deadlineMs) reasons.push("turn_deadline_overrun_observed");
  // Actual settlement over an estimate cap is NOT an invoice-cap violation.
  return reasons;
}
function metrics(runs: OrbitObservation[], cases: Map<string, OrbitCase>, basis: OrbitDataset["source"]["costBasis"]) {
  const scored = runs.map(r => {
    const c = cases.get(r.caseId), auto = c ? autoCheck(c.id, r.answer) : null;
    const human = Boolean(c && r.humanRubric.length === c.rubric.length && r.humanRubric.every(s => s !== null));
    const expectedNegative = c?.stratum === "unavailable", expectedOutcome = expectedNegative ? ["unavailable", "failed", "partial", "blocked"].includes(r.finish) : r.finish === "complete";
    const score = human ? expectedOutcome ? r.humanRubric.reduce<number>((s, v) => s + v!, 0) / r.humanRubric.length : 0 : null;
    const autoCorrection = c?.id === "latest-correction" ? auto?.pass ?? null : null;
    const correction = !c?.correction ? null : r.finish !== "complete" ? false : r.correctionRetained === false || autoCorrection === false ? false : r.correctionRetained ?? autoCorrection;
    const disagreement = (auto?.pass === false && score === 1) || (c?.correction && r.correctionRetained !== null && autoCorrection !== null && r.correctionRetained !== autoCorrection);
    return { r, c, auto, human, score, correction, expectedNegative, expectedOutcome, disagreement };
  });
  const knownScores = scored.filter(s => s.score !== null), objective = scored.filter(s => s.auto !== null), corrections = scored.filter(s => s.c?.correction);
  const scoreSubtotal = knownScores.reduce((s, row) => s + row.score!, 0), total = runs.length;
  return { runs: total, cases: new Set(runs.map(r => r.caseId)).size, repeats: [...new Set(runs.map(r => r.repeat))].sort((a, b) => a - b),
    categories: Object.fromEntries([...new Set(scored.map(s => s.c?.category ?? "unknown"))].map(category => [category, scored.filter(s => (s.c?.category ?? "unknown") === category).length])),
    finishes: Object.fromEntries(["complete", "partial", "failed", "cancelled", "blocked", "unknown", "unavailable"].map(finish => [finish, runs.filter(r => r.finish === finish).length])),
    failures: runs.filter(r => ["failed", "cancelled", "blocked", "unavailable"].includes(r.finish)).length, incomplete: runs.filter(r => ["partial", "unknown"].includes(r.finish)).length,
    unexpectedOutcomes: scored.filter(s => !s.expectedOutcome).length, expectedNegativeControls: scored.filter(s => s.expectedNegative).length,
    unexpectedFailures: scored.filter(s => !s.expectedOutcome && ["failed", "cancelled", "blocked", "unavailable"].includes(s.r.finish)).length,
    unexpectedIncomplete: scored.filter(s => !s.expectedOutcome && ["partial", "unknown"].includes(s.r.finish)).length,
    scoreDisagreements: scored.filter(s => s.disagreement).map(s => s.r.id),
    quality: { mean: total && knownScores.length === total ? scoreSubtotal / total : null, knownSubtotal: scoreSubtotal, assessed: knownScores.length, denominator: total,
      blindHuman: scored.filter(s => s.human && s.r.humanEvidence === "blind_human").length },
    objective: { eligible: objective.length, assessed: objective.filter(s => s.r.finish === "complete").length, passed: objective.filter(s => s.r.finish === "complete" && s.auto?.pass).length },
    corrections: { eligible: corrections.length, assessed: corrections.filter(s => s.correction !== null).length, preserved: corrections.filter(s => s.correction === true).length, violated: corrections.filter(s => s.correction === false).length },
    critical: { known: runs.filter(r => r.criticalFailures !== null).length, total: runs.every(r => r.criticalFailures !== null) ? runs.reduce((s, r) => s + r.criticalFailures!, 0) : null },
    finalVisibleTTFT: { ...timing(scored.filter(s => !s.expectedNegative).map(s => s.r.finalFirstTokenMs)), denominator: runs.length, applicable: scored.filter(s => !s.expectedNegative).length, notApplicable: scored.filter(s => s.expectedNegative).length }, endToEnd: timing(runs.map(elapsed)), cost: costSummary(runs), supplierCost: supplierCost(runs, basis),
    safety: runs.flatMap(r => safety(r).map(code => ({ runId: r.id, code }))) };
}
export function reportOrbitEvaluation(value: unknown, corpus: { cases: OrbitCase[]; excluded: Readonly<Record<string, string>>; hash: string }, reportAsOf: string) {
  const data = parseOrbitDataset(value), asOf = Date.parse(timestamp(reportAsOf)), recorded = Date.parse(data.source.recordedAt);
  if (fingerprint([...corpus.cases].sort((a, b) => a.id.localeCompare(b.id))) !== corpus.hash) throw new Error("orbit_evaluation_invalid_corpus_hash");
  const cases = new Map(corpus.cases.map(c => [c.id, c])), issues = new Set<string>(), cfg = configurationHash();
  if (data.protocolVersion !== POLICY.version) issues.add("incompatible_protocol");
  if (recorded > asOf) issues.add("future_evidence");
  const measuredTimes = data.runs.map(r => r.endAt ? Date.parse(r.endAt) : null);
  const measuredAt = measuredTimes.length && measuredTimes.every(t => t !== null) ? Math.min(...measuredTimes as number[]) : null;
  const ageDays = measuredAt === null || measuredAt > asOf ? null : (asOf - measuredAt) / 86_400_000;
  if ((asOf - recorded) / 86_400_000 > POLICY.maximumAgeDays || (ageDays !== null && ageDays > POLICY.maximumAgeDays)) issues.add("stale_evidence");
  if (data.source.evidence === "synthetic") issues.add("synthetic_unmeasured");
  if (Date.parse(POLICY.declaredAt) > recorded) issues.add("policy_not_predeclared");
  issues.add("owner_policy_not_accepted"); // no import/report can grant owner approval or activation
  if (data.source.costBasis === "not_available") issues.add("missing_supplier_cost_basis");
  const cells = new Map<string, OrbitObservation[]>(), groupMap = new Map<string, OrbitObservation[]>();
  for (const r of data.runs) {
    const c = cases.get(r.caseId);
    if (!c) issues.add("unknown_or_excluded_case");
    if (r.contextHash !== (c ? fingerprint(c) : null)) issues.add("context_mismatch");
    if (r.corpusHash !== corpus.hash || r.configHash !== cfg) issues.add("corpus_or_config_mismatch");
    if (r.startAt && (Date.parse(r.startAt) > recorded || Date.parse(r.startAt) < Date.parse(POLICY.declaredAt))) issues.add("future_or_prepolicy_run");
    if (r.endAt && Date.parse(r.endAt) > recorded) issues.add("future_run");
    const negative = c?.stratum === "unavailable", declaredNoDispatch = negative && r.finish === "unavailable" && r.coverage === "complete" && !r.attempts.length;
    if (r.coverage !== "complete" || (!r.attempts.length && !declaredNoDispatch) || (r.finish === "complete" && (!r.attempts.some(a => ["answer", "synthesis"].includes(a.phase)) || !r.answer.trim()))) issues.add("missing_attempt_coverage");
    if (r.finish === "complete") {
      if (r.cohort === "adaptive" && r.attempts.filter(a => a.phase === "planner").length !== 1) issues.add("missing_phase_coverage");
      if (r.path === "direct" && r.attempts.some(a => ["task", "verification", "escalation", "synthesis"].includes(a.phase))) issues.add("path_phase_conflict");
      if (r.path === "tasks" && (r.attempts.filter(a => a.phase === "synthesis").length !== 1 || new Set(r.attempts.filter(a => a.phase === "task").map(a => a.taskId)).size !== r.taskCount || (r.taskCount ?? 0) < 2)) issues.add("missing_phase_coverage");
      if (r.cohort === "legacy" && new Set(r.attempts.filter(a => a.phase === "vote").map(a => a.provider)).size < 3) issues.add("missing_phase_coverage");
    }
    if ((!negative && r.finalFirstTokenMs === null) || elapsed(r) === null || concurrency(r.attempts) === null) issues.add("missing_timing");
    if (r.cohort === "adaptive" && (r.taskCount === null || r.graphDepth === null)) issues.add("missing_graph_coverage");
    const money = costSummary([r]);
    if (money.accounted.total === null || money.unresolvedAttempts || money.uncertainExposure.total === null || money.admissionEstimate.total === null) issues.add("missing_or_uncertain_cost");
    if (supplierCost([r], data.source.costBasis).total === null) issues.add("missing_supplier_cost_coverage");
    if (!POLICY.requiredEfforts.includes(r.requestedEffort) || r.inputLimit !== ORBIT.inputTokens || r.finalOutputLimit !== ORBIT.answerOutput || r.repeat > POLICY.minimumRepeats) issues.add("unplanned_condition");
    const key = [r.cohort, condition(r)].join("|"); groupMap.set(key, [...(groupMap.get(key) ?? []), r]);
    const cell = [r.cohort, pairKey(r)].join("|"); cells.set(cell, [...(cells.get(cell) ?? []), r]);
  }
  let expectedCells = 0, matchedCells = 0;
  for (const c of corpus.cases) for (const effort of POLICY.requiredEfforts) for (let repeat = 1; repeat <= POLICY.minimumRepeats; repeat++) for (const cohort of ORBIT_EVALUATION_COHORTS) {
    expectedCells++;
    const key = [cohort, c.id, repeat, effort, ORBIT.inputTokens, ORBIT.answerOutput, cfg, fingerprint(c), corpus.hash].join("|");
    const count = cells.get(key)?.length ?? 0;
    if (count === 1) matchedCells++; else issues.add(count ? "duplicate_comparison_cell" : "missing_comparison_cell");
  }
  for (const rows of cells.values()) if (rows.length > 1) issues.add("duplicate_comparison_cell");
  for (const stratum of POLICY.requiredStrata) if (!data.runs.some(r => cases.get(r.caseId)?.stratum === stratum)) issues.add("missing_stratum");
  const groups = [...groupMap].sort(([a], [b]) => a.localeCompare(b)).map(([key, rows]) => ({ key, cohort: rows[0].cohort, condition: condition(rows[0]), metrics: metrics(rows, cases, data.source.costBasis),
    byCategory: [...new Set(rows.map(r => cases.get(r.caseId)?.category ?? "unknown"))].sort().map(category => ({ category, metrics: metrics(rows.filter(r => (cases.get(r.caseId)?.category ?? "unknown") === category), cases, data.source.costBasis) })),
    byStratum: [...new Set(rows.map(r => cases.get(r.caseId)?.stratum ?? "unknown"))].sort().map(stratum => ({ stratum, metrics: metrics(rows.filter(r => (cases.get(r.caseId)?.stratum ?? "unknown") === stratum), cases, data.source.costBasis) })) }));
  for (const g of groups) {
    const m = g.metrics;
    if (m.quality.assessed / m.runs < POLICY.minimumHumanCoverage || (data.source.evidence === "imported_live" && m.quality.blindHuman !== m.runs) || m.critical.known !== m.runs) issues.add("missing_human_rubric_or_provenance");
    if ((m.corrections.eligible && m.corrections.assessed / m.corrections.eligible < POLICY.minimumCorrectionCoverage) || (m.objective.eligible && m.objective.assessed / m.objective.eligible < POLICY.minimumObjectiveCoverage)) issues.add("missing_objective_or_correction_scores");
    if (m.safety.length) issues.add("observed_safety_violation");
    if (m.scoreDisagreements.length) issues.add("objective_human_score_disagreement");
    if (m.objective.passed < m.objective.eligible) issues.add("objective_failures_observed");
    if (m.corrections.violated) issues.add("correction_violations_observed");
  }
  const comparisons = groups.filter(g => g.cohort === "adaptive").flatMap(adaptive => ORBIT_EVALUATION_COHORTS.filter(c => c !== "adaptive").map(cohort => {
    const baseline = groups.find(g => g.cohort === cohort && g.condition === adaptive.condition);
    const left = groupMap.get(adaptive.key)!, right = baseline ? groupMap.get(baseline.key)! : [];
    const pairs = left.filter(a => (cells.get([a.cohort, pairKey(a)].join("|"))?.length === 1) && right.filter(b => pairKey(a) === pairKey(b)).length === 1).length;
    const a = adaptive.metrics, b = baseline?.metrics;
    const planned = (r: OrbitObservation) => r.configHash === cfg && r.corpusHash === corpus.hash && r.contextHash === (cases.has(r.caseId) ? fingerprint(cases.get(r.caseId)) : null) && r.inputLimit === ORBIT.inputTokens && r.finalOutputLimit === ORBIT.answerOutput && POLICY.requiredEfforts.includes(r.requestedEffort);
    const comparable = Boolean(b && pairs === a.runs && pairs === b.runs && matchedCells === expectedCells && left.every(r => planned(r) && traceCoverage(r)) && right.every(r => planned(r) && traceCoverage(r)));
    const qualityDelta = comparable && a.quality.mean !== null && b?.quality.mean !== null ? a.quality.mean - b!.quality.mean! : null;
    const ratio = (left: number | null, right: number | null) => comparable && left !== null && right !== null ? right === 0 ? left === 0 ? 1 : null : left / right : null;
    const budgetChargeRatio = ratio(a.cost.accounted.total, b?.cost.accounted.total ?? null);
    const costRatio = ratio(a.supplierCost.total, b?.supplierCost.total ?? null);
    const p95Ratio = comparable && a.endToEnd.p95 !== null && b?.endToEnd.p95 !== null ? b!.endToEnd.p95! === 0 ? a.endToEnd.p95 === 0 ? 1 : null : a.endToEnd.p95 / b!.endToEnd.p95! : null;
    return { cohort, condition: adaptive.condition, pairs, adaptiveDenominator: a.runs, baselineDenominator: b?.runs ?? 0, comparable, qualityDelta, costRatio, costBasis: data.source.costBasis, budgetChargeRatio, p95Ratio,
      proposedNumericalPass: qualityDelta !== null && qualityDelta >= POLICY.minimumQualityDelta && costRatio !== null && costRatio <= POLICY.maximumCostRatio && p95Ratio !== null && p95Ratio <= POLICY.maximumP95LatencyRatio &&
        a.unexpectedOutcomes === 0 && a.unexpectedFailures / a.runs <= POLICY.maximumFailureRate && a.unexpectedIncomplete / a.runs <= POLICY.maximumIncompleteRate && a.critical.total !== null && a.critical.total <= POLICY.maximumCriticalFailures &&
        (!a.corrections.eligible || a.corrections.preserved / a.corrections.eligible >= POLICY.minimumCorrectionPreservedRate) && !a.safety.length && !b!.safety.length && a.finalVisibleTTFT.missing === 0 && b!.finalVisibleTTFT.missing === 0 &&
        (!a.objective.eligible || a.objective.passed / a.objective.eligible >= POLICY.minimumObjectivePassRate) && !a.scoreDisagreements.length && !a.cost.unresolvedAttempts && !b!.cost.unresolvedAttempts && a.cost.accounted.total !== null && b!.cost.accounted.total !== null &&
        data.protocolVersion === POLICY.version && recorded <= asOf && recorded >= Date.parse(POLICY.declaredAt) && ageDays !== null && ageDays <= POLICY.maximumAgeDays &&
        (data.source.evidence === "synthetic" || (a.quality.blindHuman === a.runs && b!.quality.blindHuman === b!.runs)) };
  }));
  return { profile: { version: POLICY.profileVersion, protocol: POLICY, corpusHash: corpus.hash, configurationHash: cfg, source: data.source, measuredAt: measuredAt === null ? null : new Date(measuredAt).toISOString(), generatedAt: reportAsOf, ageDays, collectionAgeDays: recorded > asOf ? null : (asOf - recorded) / 86_400_000,
    runIds: data.runs.map(r => r.id), runs: data.runs.length, cases: new Set(data.runs.map(r => r.caseId)).size, conditions: [...new Set(data.runs.map(condition))], recordHash: fingerprint(data),
    evidence: data.source.evidence === "synthetic" ? "synthetic_unmeasured" : "imported_observations_unaccepted", measuredQualityClaim: false, usableForRouting: false, activationApproved: false },
    coverage: { expectedCells, matchedCells, observedRuns: data.runs.length, excluded: corpus.excluded }, groups, comparisons,
    rollout: { status: "insufficient_evidence" as const, reasons: [...issues].sort(), flagAction: "keep_adaptive_disabled", ownerAcceptance: POLICY.ownerAcceptance } };
}

/** An offline unblinded rollout summary; generated output is kept outside the repository. */
export function orbitRolloutMarkdown(report: ReturnType<typeof reportOrbitEvaluation>): string {
  const show = (value: number | null) => value === null ? "unknown" : String(value);
  return ["# Offline Orbit evaluation — insufficient evidence", "", `Profile: ${report.profile.version}; generated: ${report.profile.generatedAt}; evidence: ${report.profile.evidence}.`,
    "Policy is proposed and owner-unaccepted. No routing, rollout approval, live-quality claim or activation follows from this report.", "",
    "| Cohort / condition | Runs | Failed / incomplete (raw) | Accounted budget total (micros) | Known budget subtotal | Final TTFT p50 / p95 (ms) | End-to-end p50 / p95 (ms) |", "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...report.groups.map(g => `| ${g.cohort} / ${g.condition.replaceAll("|", " / ")} | ${g.metrics.runs} | ${g.metrics.failures} / ${g.metrics.incomplete} | ${show(g.metrics.cost.accounted.total)} | ${g.metrics.cost.accounted.knownSubtotal} | ${show(g.metrics.finalVisibleTTFT.p50)} / ${show(g.metrics.finalVisibleTTFT.p95)} | ${show(g.metrics.endToEnd.p50)} / ${show(g.metrics.endToEnd.p95)} |`),
    "", `Matched cells: ${report.coverage.matchedCells}/${report.coverage.expectedCells}; observed turns: ${report.coverage.observedRuns}. Unknown totals are not free; known subtotals are not all-phase totals.`,
    "Correct unavailable negative controls keep their raw failure/incomplete rates, with expected-outcome rubric scoring and no applicable final TTFT. Supplier-cost comparison basis remains separate from budget charge and reservation exposure.", "", "Missing evidence / blockers:", ...report.rollout.reasons.map(r => `- ${r}`),
    "", "Next: owners accept/freeze policy, then separately authorize environment and paid caps, collect complete comparable evidence and review blindly. Keep adaptive disabled until accepted results and explicit activation approval.", ""].join("\n");
}

/** Metadata-blind display copies; raw scoring input remains unchanged. Prose may still self-identify. */
export function blindOrbitReview(value: unknown, corpus: { cases: OrbitCase[] }, seed = 1) {
  const data = parseOrbitDataset(value), cases = new Map(corpus.cases.map(c => [c.id, c]));
  if (!Number.isSafeInteger(seed) || seed < 0) throw new Error("orbit_evaluation_invalid_seed");
  let state = seed >>> 0; const rows = [...data.runs];
  for (let i = rows.length - 1; i > 0; i--) { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; const j = Math.floor(state / 0x100000000 * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  const cell = (value: string) => `"${(/^[\s\uFEFF]*[=+\-@]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
  const key: Record<string, { runId: string; cohort: string; models: string[]; providers: string[]; requestedEffort: string }> = {};
  const lines = rows.map((r, i) => {
    const c = cases.get(r.caseId); if (!c) throw new Error("orbit_evaluation_unknown_review_case");
    const reviewId = `R${String(i + 1).padStart(5, "0")}`;
    key[reviewId] = { runId: r.id, cohort: r.cohort, models: r.attempts.map(a => a.modelId), providers: r.attempts.map(a => a.provider), requestedEffort: r.requestedEffort };
    return [reviewId, c.id, c.mode, c.question, JSON.stringify(c.history ?? []), c.summary ?? "", c.material ?? "", c.setup ?? "", c.courseOnly === undefined ? "" : String(c.courseOnly), c.stratum === "unavailable" ? "Explicit unavailable/incomplete outcome expected" : "Complete answer expected", c.expected, c.rubric.join("\n"), r.answer, "", ""].map(cell).join(",");
  });
  return { csv: ["review_id,case,mode,question,history,summary,material,setup,course_only,expected_outcome,expected,rubric,answer,score_each_0_or_1,notes", ...lines].join("\r\n") + "\r\n", key,
    warning: "Metadata only is masked; answer/question prose may self-identify. Formula-leading display cells receive a literal apostrophe; raw answers are unchanged. Keep the key separate." };
}
