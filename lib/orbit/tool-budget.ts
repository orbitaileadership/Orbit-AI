import { CONTEXT, SEMANTIC_MEMORY } from "@/config/context";
import { getModel, modelsFor, SUMMARY_MODEL, type ModelOption, type ProviderId } from "@/config/models";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import { WEB_SEARCH } from "@/config/search";
import { estimateTokens, reservationMicros } from "@/lib/chat/context";
import { createAdminClient } from "@/lib/supabase/admin";

// #146 PR 6: an Orbit tool turn's cost so far, read from the ledger, and whether the next paid call (and the final
// answer it may still need) fits in the turn's $0.15 and 8 calls. Every paid call in the turn carries the reply ID as
// parentRequestId, so this student's rows for this chat and reply are the turn, across every request it takes.
// Noah's December 20 decision 1: a finished (settled) call counts at its real cost; a call still reserved, or
// uncertain, counts at its full reservation; a released call counts nothing. Nothing comes from the browser.

export const TOOL_TURN_LIMIT_MICROS = ADAPTIVE_ORBIT.reservationBudgetMicros;
export const TOOL_TURN_MAX_CALLS = ADAPTIVE_ORBIT.maxCalls;
export const SEARCH_MICROS = Math.ceil(WEB_SEARCH.pricePerSearch * 1_000_000);
/** The most one search can add to the next request: every result at full length, plus its heading line. */
export const SEARCH_RESULT_TOKENS = Math.min(CONTEXT.toolInputTokens, Math.ceil((WEB_SEARCH.maxResults * (WEB_SEARCH.maxCharsPerResult + 300)) / 3));

export class ToolBudgetError extends Error {
  constructor(public code: "orbit_turn_budget" | "orbit_call_limit" | "orbit_budget_unreadable") { super(code); }
}

export type LedgerRow = { request_id: string; operation: string | null; state: string; reserved_micros: number | string; actual_micros: number | string | null };
export type TurnSpend = Readonly<{ micros: number; calls: number; answerRounds: number }>;

/** Pure: add up the turn's ledger rows. */
export function turnSpend(rows: readonly LedgerRow[]): TurnSpend {
  let micros = 0, calls = 0, answerRounds = 0;
  for (const row of rows) {
    const reserved = Number(row.reserved_micros), actual = Number(row.actual_micros ?? 0);
    if (!Number.isFinite(reserved) || reserved < 0 || !Number.isFinite(actual) || actual < 0) throw new ToolBudgetError("orbit_budget_unreadable");
    if (row.operation === "chat") answerRounds++; // every answer round, released ones too, so a round's ID is never reused
    if (row.state === "released") continue;
    calls++;
    micros += row.state === "settled" ? actual : reserved;
  }
  return Object.freeze({ micros, calls, answerRounds });
}

/** This student's ledger rows for this chat and reply. Can't be read → the call is refused. */
export async function readTurnSpend(userId: string, conversationId: string, replyId: string): Promise<TurnSpend> {
  try {
    const { data, error } = await createAdminClient().from("ledger").select("request_id,operation,state,reserved_micros,actual_micros")
      .eq("user_id", userId).eq("conversation_id", conversationId).eq("metadata->>parentRequestId", replyId);
    if (error || !Array.isArray(data)) throw new ToolBudgetError("orbit_budget_unreadable");
    return turnSpend(data as LedgerRow[]);
  } catch (error) {
    throw error instanceof ToolBudgetError ? error : new ToolBudgetError("orbit_budget_unreadable");
  }
}

/** Pure: refuse a call that would pass the turn's call limit or its $0.15, counting any headroom it must leave. */
export function checkCall(spend: TurnSpend, callMicros: number, headroomMicros = 0): void {
  if (spend.calls >= TOOL_TURN_MAX_CALLS) throw new ToolBudgetError("orbit_call_limit");
  if (!Number.isSafeInteger(Math.ceil(callMicros)) || callMicros < 0) throw new ToolBudgetError("orbit_turn_budget");
  if (spend.micros + callMicros + headroomMicros > TOOL_TURN_LIMIT_MICROS) throw new ToolBudgetError("orbit_turn_budget");
}

/**
 * Pure: does this request fit what the turn has left? With no `toolHeadroom` it is the final answer (search, files,
 * voice), as since fix round 6. #146 PR 8a: a request that offers the AI Python or folder tools may not be the last, so
 * it fits only if this call AND a final answer after it fit: one more call under the 8, and the final answer sized at
 * this request plus `toolHeadroom` tokens (the tool results still allowed, CONTEXT.toolInputTokens less what's in).
 */
export function answerFits(spend: TurnSpend, model: ModelOption, inputTokens: number, maxOutput: number, toolHeadroom?: number): boolean {
  try {
    if (toolHeadroom !== undefined && spend.calls + 1 >= TOOL_TURN_MAX_CALLS) return false;
    checkCall(spend, reservationMicros(model, inputTokens, maxOutput), toolHeadroom === undefined ? 0 : reservationMicros(model, inputTokens + Math.max(0, toolHeadroom), maxOutput));
    return true;
  } catch { return false; }
}

/** Pure: the largest request (input tokens) whose answer fits (with `toolHeadroom`: and a final answer after it). 0 = not even a tiny one. */
export function largestInput(spend: TurnSpend, model: ModelOption, maxOutput: number, ceiling: number, toolHeadroom?: number): number {
  if (!answerFits(spend, model, 0, maxOutput, toolHeadroom)) return 0;
  let lo = 0, hi = Math.max(0, Math.floor(ceiling));
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (answerFits(spend, model, mid, maxOutput, toolHeadroom)) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/** Pure: the most a due long-chat summary can reserve in one request (lib/chat/summary.ts: one batch per pass). */
export function summaryBoundMicros(provider: ProviderId): number {
  const pinned = getModel(SUMMARY_MODEL[provider]);
  const model = pinned?.enabled ? pinned : [...modelsFor(provider)].sort((a, b) => a.outputPrice - b.outputPrice)[0];
  if (!model) return Number.MAX_SAFE_INTEGER;
  return CONTEXT.summaryMaxPasses * reservationMicros(model, Math.ceil((CONTEXT.summaryBatchChars + 4_000) / 3), 700);
}

/**
 * #146 PR 8c: the most one older-message lookup (lib/chat/retrieval.ts) can reserve: one embedding request for the
 * question plus SEMANTIC_MEMORY.indexBatch older messages or memories, each at most sourceChars, priced as embed() prices
 * it (input tokens × 1.15 × inputPrice). Pure.
 */
export function lookupBoundMicros(): number {
  const one = estimateTokens("x".repeat(SEMANTIC_MEMORY.sourceChars));
  return Math.max(1, Math.ceil((1 + SEMANTIC_MEMORY.indexBatch) * one * 1.15 * SEMANTIC_MEMORY.inputPrice));
}
