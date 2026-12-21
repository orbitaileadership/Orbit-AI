import { CONTEXT } from "@/config/context";
import { getModel, modelsFor, SUMMARY_MODEL, type ModelOption, type ProviderId } from "@/config/models";
import { ADAPTIVE_ORBIT } from "@/config/orbit";
import { WEB_SEARCH } from "@/config/search";
import { reservationMicros } from "@/lib/chat/context";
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
 * Pure: what must stay free after an answer round that offers tools, so the final answer can still finish: a search
 * the AI may ask for (if it hasn't run yet) and one more answer on the same AI, at this call's size plus the most
 * the tool results can add. A round that offers no tools is the final answer and needs no headroom.
 */
export function toolHeadroom(model: ModelOption, inputTokens: number, maxOutput: number, o: { searchCanRun: boolean; toolTokensUsed: number }): number {
  const resultTokens = Math.max(0, Math.min(SEARCH_RESULT_TOKENS, CONTEXT.toolInputTokens - o.toolTokensUsed));
  return (o.searchCanRun ? SEARCH_MICROS : 0) + reservationMicros(model, inputTokens + resultTokens, maxOutput);
}

/** Pure: does this answer round fit, with or without tools offered? */
export function answerFits(spend: TurnSpend, model: ModelOption, inputTokens: number, maxOutput: number, tools: { searchCanRun: boolean; toolTokensUsed: number } | null): boolean {
  try {
    checkCall(spend, reservationMicros(model, inputTokens, maxOutput), tools ? toolHeadroom(model, inputTokens, maxOutput, tools) : 0);
    return true;
  } catch { return false; }
}

/** Pure: the largest request (input tokens) that fits this round, with or without tools. 0 = not even a tiny one. */
export function largestInput(spend: TurnSpend, model: ModelOption, maxOutput: number, tools: { searchCanRun: boolean; toolTokensUsed: number } | null, ceiling: number): number {
  if (!answerFits(spend, model, 0, maxOutput, tools)) return 0;
  let lo = 0, hi = Math.max(0, Math.floor(ceiling));
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (answerFits(spend, model, mid, maxOutput, tools)) lo = mid; else hi = mid - 1;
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
