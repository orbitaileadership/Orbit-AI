import { ADAPTIVE_EXECUTION, ADAPTIVE_ORBIT } from "@/config/orbit";
import { enumValue, exactObject, referenceId } from "./adaptive-plan";

export type TaskResult = Readonly<{ taskId: string; status: "complete" | "insufficient"; answer: string; evidenceIds: readonly string[] }>;
export type TaskAnalysis = Readonly<{ kind: "untrusted_analysis"; taskId: string; result: TaskResult }>;
export const CHECK_REASONS = ["constraint_mismatch", "unsupported_claim", "calculation", "inconsistency", "missing_information"] as const;
export type Verification = Readonly<{ taskId: string; verdict: "pass" | "deficient" | "insufficient"; reason: typeof CHECK_REASONS[number] | null }>;
const invalid = (code: string): never => { throw new Error(code); };
function decode(text: string, chars: number, code: string): unknown {
  if (typeof text !== "string" || text.length > chars) return invalid(code);
  try { return JSON.parse(text); } catch { return invalid(code); }
}
/** These checks establish structural validity, never semantic correctness or source truth. */
export function parseTaskResult(text: string, taskId: string, suppliedEvidenceIds: readonly string[]): TaskResult {
  try {
    const r = exactObject(decode(text, ADAPTIVE_EXECUTION.analysisChars, "orbit_invalid_task_output"), ["taskId", "status", "answer", "evidenceIds"]);
    if (referenceId(r.taskId) !== taskId || typeof r.answer !== "string" || !r.answer.trim() || !Array.isArray(r.evidenceIds) || r.evidenceIds.length > ADAPTIVE_ORBIT.maxReferences) return invalid("orbit_invalid_task_output");
    const evidenceIds = r.evidenceIds.map(referenceId);
    if (new Set(evidenceIds).size !== evidenceIds.length || evidenceIds.some(id => !suppliedEvidenceIds.includes(id))) return invalid("orbit_invalid_task_output");
    const result = Object.freeze({ taskId, status: enumValue(r.status, ["complete", "insufficient"]), answer: r.answer, evidenceIds: Object.freeze(evidenceIds) });
    if (JSON.stringify(result).length > ADAPTIVE_EXECUTION.analysisChars) return invalid("orbit_invalid_task_output");
    return result;
  } catch { return invalid("orbit_invalid_task_output"); }
}
export function parseVerification(text: string, taskId: string): Verification {
  try {
    const v = exactObject(decode(text, ADAPTIVE_EXECUTION.verifierChars, "orbit_verification_invalid"), ["taskId", "verdict", "reason"]);
    const verdict = enumValue(v.verdict, ["pass", "deficient", "insufficient"]);
    const reason = v.reason === null ? null : enumValue(v.reason, CHECK_REASONS);
    if (referenceId(v.taskId) !== taskId || (verdict === "pass" ? reason !== null : reason === null) || (verdict === "insufficient") !== (reason === "missing_information")) return invalid("orbit_verification_invalid");
    return Object.freeze({ taskId, verdict, reason });
  } catch { return invalid("orbit_verification_invalid"); }
}
