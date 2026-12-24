import { EMBEDDING, SPENDING_LIMIT_MICROS } from "@/config/ai";
import { supabase } from "@/lib/supabase";

export class SpendingLimitError extends Error {}

/** OpenAI won't accept this text, usually because there is too much of it. Trying again won't help. */
export class RefusedTextError extends Error {}

/** Turns each text into a list of 1,536 numbers that stands for its meaning. This costs money. */
export async function embed(texts: string[]): Promise<number[][]> {
  const db = supabase();

  // 1. Hold the most this could cost. A token is at least one byte, so bytes are a safe upper limit.
  const bytes = texts.reduce((sum, text) => sum + Buffer.byteLength(text), 0);
  const hold = await db.rpc("reserve_ai", {
    p_purpose: "embed",
    p_micros: Math.ceil(bytes * EMBEDDING.microsPerToken),
    p_limit_micros: SPENDING_LIMIT_MICROS,
  });
  if (hold.error) {
    // Log only codes, never the whole error: it can quote the student's file.
    console.error("Couldn't check the spending limit. Supabase answered", hold.status, hold.error.code);
    throw new Error("Couldn't check the spending limit");
  }
  if (!hold.data) throw new SpendingLimitError();

  // 2. Ask OpenAI. If the connection drops, the full hold stays counted, because we may have been charged.
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: EMBEDDING.model, input: texts }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    console.error("OpenAI answered", response.status);
    // OpenAI doesn't charge for a request it refused (400s), so give the hold back.
    if (response.status < 500) await db.rpc("settle_ai", { p_id: hold.data, p_micros: 0 });
    if (response.status === 400) throw new RefusedTextError();
    throw new Error(`OpenAI answered ${response.status}`);
  }

  // 3. Record the real cost.
  const result: { data: { index: number; embedding: number[] }[]; usage: { total_tokens: number } } =
    await response.json();
  const cost = Math.ceil(result.usage.total_tokens * EMBEDDING.microsPerToken);
  await db.rpc("settle_ai", { p_id: hold.data, p_micros: cost });

  // OpenAI can answer out of order, so sort the lists back into the order of the texts.
  const lists = result.data.sort((a, b) => a.index - b.index).map((item) => item.embedding);
  if (lists.length !== texts.length || lists.some((list) => list.length !== EMBEDDING.size)) {
    throw new Error("OpenAI sent back the wrong number of lists");
  }
  return lists;
}
