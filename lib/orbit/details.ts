import { isProvider } from "@/config/models";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import { isThinkingLevel } from "@/config/thinking";
import { parseAdaptiveRun, type AdaptiveRun } from "./adaptive-contracts";
import type { Decision } from "./voting";

export type OrbitDetails = Decision | AdaptiveRun;
export const isAdaptiveDetails = (details: OrbitDetails): details is AdaptiveRun => details.version === ADAPTIVE_ORBIT.version;
/** Client-safe version boundary: unknown/malformed records never become ballot assumptions. */
export function readOrbitDetails(value: unknown): OrbitDetails | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record.version === ADAPTIVE_ORBIT.version) { try { return parseAdaptiveRun(value); } catch { return null; } }
  if (!["orbit-v1", "orbit-v2"].includes(record.version as string) || !isProvider(record.lead) ||
    !(record.specialist === null || isProvider(record.specialist)) || typeof record.leadModelId !== "string" ||
    !(record.specialistModelId === null || typeof record.specialistModelId === "string") || typeof record.demo !== "boolean" || typeof record.tied !== "boolean" ||
    (record.thinkingLevel !== undefined && !isThinkingLevel(record.thinkingLevel)) || !Array.isArray(record.ballots) || record.ballots.length > 4 ||
    (record.unavailableProviders !== undefined && (!Array.isArray(record.unavailableProviders) || !record.unavailableProviders.every(isProvider)))) return null;
  if (record.ballots.some(ballot => !ballot || !isProvider(ballot.voter) || !isProvider(ballot.nominee) || typeof ballot.collaborate !== "boolean" || !(ballot.specialist === null || isProvider(ballot.specialist)))) return null;
  return value as Decision;
}
