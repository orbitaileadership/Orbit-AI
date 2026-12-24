import { EMBEDDING } from "@/config/ai";

/** OpenAI won't accept this text, usually because there is too much of it. Trying again won't help. */
export class RefusedTextError extends Error {}

/** Turns each text into a list of 1,536 numbers that stands for its meaning. This costs money. */
export async function embed(texts: string[]): Promise<number[][]> {
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: EMBEDDING.model, input: texts }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    console.error("OpenAI answered", response.status);
    if (response.status === 400) throw new RefusedTextError();
    throw new Error(`OpenAI answered ${response.status}`);
  }

  const result: { data: { index: number; embedding: number[] }[] } = await response.json();
  // OpenAI can answer out of order, so sort the lists back into the order of the texts.
  const lists = result.data.sort((a, b) => a.index - b.index).map((item) => item.embedding);
  if (lists.length !== texts.length || lists.some((list) => list.length !== EMBEDDING.size)) {
    throw new Error("OpenAI sent back the wrong number of lists");
  }
  return lists;
}
