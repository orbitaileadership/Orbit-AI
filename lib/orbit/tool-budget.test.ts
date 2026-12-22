import { beforeEach, describe, expect, it, vi } from "vitest";
import { getModel } from "@/config/models";

const admin = vi.hoisted(() => ({ result: { data: [] as unknown, error: null as unknown }, filters: [] as [string, unknown][] }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    const q = { select: () => q, eq: (c: string, v: unknown) => { admin.filters.push([c, v]); return q; }, then: (r: (v: unknown) => unknown) => Promise.resolve(admin.result).then(r) };
    return { from: () => q };
  },
}));
import { answerFits, checkCall, largestInput, readTurnSpend, TOOL_TURN_LIMIT_MICROS, TOOL_TURN_MAX_CALLS, ToolBudgetError, turnSpend } from "./tool-budget";

const row = (state: string, reserved: number, actual: number | null, operation = "chat") => ({ request_id: crypto.randomUUID(), operation, state, reserved_micros: reserved, actual_micros: actual });
const sonnet = getModel("anthropic-default")!;

describe("turnSpend (Noah's December 20 decision 1)", () => {
  it("counts a finished call at its real cost, a pending or uncertain one at its reservation, a released one at nothing", () => {
    const spend = turnSpend([row("settled", 40_000, 9_000), row("reserved", 30_000, null), row("uncertain", 5_000, null, "web_search"), row("released", 60_000, null)]);
    expect(spend.micros).toBe(9_000 + 30_000 + 5_000);
    expect(spend.calls).toBe(3);
    expect(spend.answerRounds).toBe(3);
  });
  it("refuses a malformed row rather than guessing", () => {
    expect(() => turnSpend([row("settled", Number.NaN, 0)])).toThrow(ToolBudgetError);
    expect(() => turnSpend([row("settled", 10, -1)])).toThrow(ToolBudgetError);
  });
});

describe("readTurnSpend", () => {
  beforeEach(() => { admin.filters = []; admin.result = { data: [], error: null }; });
  it("reads only this student's rows for this chat and reply", async () => {
    admin.result = { data: [row("settled", 1, 1)], error: null };
    await expect(readTurnSpend("u1", "c1", "r1")).resolves.toMatchObject({ micros: 1, calls: 1 });
    expect(admin.filters).toEqual([["user_id", "u1"], ["conversation_id", "c1"], ["metadata->>parentRequestId", "r1"]]);
  });
  it("refuses when the ledger can't be read", async () => {
    admin.result = { data: null, error: { message: "down" } };
    await expect(readTurnSpend("u1", "c1", "r1")).rejects.toMatchObject({ code: "orbit_budget_unreadable" });
  });
});

describe("checkCall and headroom", () => {
  const empty = turnSpend([]);
  it("refuses the ninth call", () => {
    const eight = turnSpend(Array.from({ length: TOOL_TURN_MAX_CALLS }, () => row("settled", 1, 1)));
    expect(() => checkCall(eight, 1)).toThrow(expect.objectContaining({ code: "orbit_call_limit" }));
  });
  it("refuses a call that would pass $0.15, counting headroom", () => {
    expect(() => checkCall(empty, TOOL_TURN_LIMIT_MICROS)).not.toThrow();
    expect(() => checkCall(empty, TOOL_TURN_LIMIT_MICROS + 1)).toThrow(expect.objectContaining({ code: "orbit_turn_budget" }));
    expect(() => checkCall(empty, TOOL_TURN_LIMIT_MICROS - 10, 11)).toThrow(expect.objectContaining({ code: "orbit_turn_budget" }));
  });
  it("largestInput is the largest request whose answer still fits", () => {
    const plain = largestInput(empty, sonnet, 4_000, 400_000);
    expect(answerFits(empty, sonnet, plain, 4_000)).toBe(true);
    expect(answerFits(empty, sonnet, plain + 1, 4_000)).toBe(plain === 400_000);
  });
  it("returns 0 when not even a tiny request fits", () => {
    const full = turnSpend([row("reserved", TOOL_TURN_LIMIT_MICROS, null)]);
    expect(largestInput(full, sonnet, 4_000, 10_000)).toBe(0);
  });
});

describe("tool headroom (#146 PR 8a, item 5)", () => {
  const empty = turnSpend([]);
  it("offers tools only if this call and a final answer after it both fit", () => {
    const plain = largestInput(empty, sonnet, 4_000, 400_000);
    const tools = largestInput(empty, sonnet, 4_000, 400_000, 10_000);
    expect(tools).toBeLessThan(plain);
    expect(answerFits(empty, sonnet, tools, 4_000, 10_000)).toBe(true);
    expect(answerFits(empty, sonnet, tools + 1, 4_000, 10_000)).toBe(false);
  });
  it("counts what the turn has already spent, pending or settled", () => {
    const spent = turnSpend([row("settled", 40_000, 30_000), row("reserved", 20_000, null)]);
    expect(largestInput(spent, sonnet, 4_000, 400_000, 10_000)).toBeLessThan(largestInput(empty, sonnet, 4_000, 400_000, 10_000));
  });
  it("leaves no tools when a round would use the eighth call, so the answer still has one", () => {
    const seven = turnSpend(Array.from({ length: TOOL_TURN_MAX_CALLS - 1 }, () => row("settled", 1, 1)));
    expect(answerFits(seven, sonnet, 100, 4_000)).toBe(true);
    expect(answerFits(seven, sonnet, 100, 4_000, 10_000)).toBe(false);
    expect(largestInput(seven, sonnet, 4_000, 10_000, 10_000)).toBe(0);
  });
  it("without headroom it is the same check as before", () => {
    expect(largestInput(empty, sonnet, 4_000, 400_000, undefined)).toBe(largestInput(empty, sonnet, 4_000, 400_000));
  });
});
