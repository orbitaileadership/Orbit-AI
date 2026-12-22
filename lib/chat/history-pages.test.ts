import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fakeSupabase } from "@/test/fake-supabase";
import { readAllMessages } from "./history-pages";
import { HISTORY_PAGE_ROWS } from "@/config/context";

// The shared full-chat read (lib/chat/history-pages.ts) against a fake that caps each read like PostgREST.
const chat = "c1";
const rows = (n: number, owner = "u1", start = 1) => Array.from({ length: n }, (_, i) => ({ id: `${owner}-${i}`, conversation_id: chat, user_id: owner, seq: start + i, content: `Synthetic ${i}` }));
const client = (messages: Record<string, unknown>[], cap = 1_000) => {
  const fake = fakeSupabase({ messages }, { messages: cap }, { honorLimit: true });
  const selects = { count: 0 };
  const from = fake.client.from;
  fake.client.from = ((t: string) => { if (t === "messages") selects.count++; return from(t); }) as typeof from;
  return { db: fake.client as unknown as SupabaseClient, selects, fake };
};

describe("readAllMessages", () => {
  it("the page size is within the database's 1,000-row cap", () => {
    expect(HISTORY_PAGE_ROWS).toBeGreaterThan(0);
    expect(HISTORY_PAGE_ROWS).toBeLessThanOrEqual(1_000);
  });

  it("reads all 2,200 rows in seq order, stopping on an empty page", async () => {
    const { db, selects } = client([...rows(2_200)].reverse());
    const r = await readAllMessages<{ seq: number; id: string }>(db, chat, "u1", "id, seq");
    expect(r.error).toBeNull();
    expect(r.data!.map((m) => m.seq)).toEqual(rows(2_200).map((m) => m.seq));
    expect(selects.count).toBe(4); // 1,000 + 1,000 + 200 + an empty page
  });

  it("a short page does not end the read: a cap below the page size still gets every row", async () => {
    const { db } = client(rows(2_200), 300);
    expect((await readAllMessages<{ seq: number }>(db, chat, "u1", "seq")).data).toHaveLength(2_200);
  });

  it("never returns another student's rows when an owner is given", async () => {
    const { db } = client([...rows(1_500), ...rows(1_500, "u2", 1)]);
    const r = await readAllMessages<{ seq: number; user_id: string }>(db, chat, "u1", "seq, user_id");
    expect(r.data).toHaveLength(1_500);
    expect(r.data!.every((m) => m.user_id === "u1")).toBe(true);
  });

  it("an error on a later page fails the whole read, never a partial list", async () => {
    const { db, fake } = client(rows(2_200));
    let reads = 0;
    const from = fake.client.from;
    (db as unknown as { from: unknown }).from = (t: string) => {
      const q = from(t) as unknown as { then: unknown };
      if (++reads === 2) q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { message: "synthetic failure" } }).then(ok);
      return q;
    };
    const r = await readAllMessages<{ seq: number }>(db, chat, "u1", "seq");
    expect(r).toEqual({ data: null, error: { message: "synthetic failure" } });
  });

  it("a chat under 1,000 rows comes back whole; an empty chat is empty", async () => {
    expect((await readAllMessages<{ seq: number }>(client(rows(40)).db, chat, "u1", "seq")).data).toHaveLength(40);
    expect((await readAllMessages<{ seq: number }>(client([]).db, chat, "u1", "seq")).data).toEqual([]);
  });

  it("a reply that repeats rows (a filter it ignored) can't loop or duplicate", async () => {
    const page = rows(3);
    const chain = { select: () => chain, eq: () => chain, gt: () => chain, order: () => chain, limit: () => Promise.resolve({ data: page, error: null }) };
    const db = { from: () => chain } as unknown as SupabaseClient;
    expect((await readAllMessages<{ seq: number }>(db, chat, "u1", "seq")).data).toHaveLength(3);
  });
});
