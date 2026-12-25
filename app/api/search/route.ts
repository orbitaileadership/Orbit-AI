import { MAX_QUESTION, TOP_PIECES } from "@/config/ai";
import { answer, type Piece } from "@/lib/answer";
import { embed } from "@/lib/embed";
import { whyRefused } from "@/lib/password";
import { supabase } from "@/lib/supabase";

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Finds the pieces of a course that are closest in meaning to a question, then has an AI answer from them. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const refused = whyRefused(request, body?.password);
  if (refused) return refused;

  const course = typeof body?.course === "string" ? body.course.trim() : "";
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  // Blank includes invisible characters.
  if (/^[\s\p{Cc}\p{DI}\u2800]*$/u.test(course)) return fail("Type a course like COMPSCI 1020.", 400);
  if (!question) return fail("Type a question.", 400);
  if (question.length > MAX_QUESTION) return fail(`Keep the question to ${MAX_QUESTION} characters or fewer.`, 400);

  try {
    const db = supabase(); // first, so a missing setting stops the search before OpenAI is paid
    const [numbers] = await embed([question]);
    const { data, error, status } = await db
      .rpc("search_course", { p_code: course, p_question: JSON.stringify(numbers), p_count: TOP_PIECES })
      .abortSignal(AbortSignal.timeout(10_000)); // stop waiting for a stuck database after 10 seconds
    if (error) {
      // Log only codes, never the whole error: it can quote the question.
      console.error("Couldn't search. Supabase answered", status, error.code);
      return fail("Orbit couldn't search. Try again.", 502);
    }
    return new Response(reply(course, question, data, request.signal), {
      headers: { "Content-Type": "application/x-ndjson" },
    });
  } catch {
    return fail("Orbit couldn't search. Try again.", 502);
  }
}

/** Sends the pieces first, then the answer as it's written, one line of JSON at a time. "done" means it's all there. */
function reply(course: string, question: string, pieces: Piece[], stop: AbortSignal) {
  async function* lines() {
    yield { course, pieces };
    if (pieces.length === 0) return; // nothing to answer from, so don't pay for an answer
    try {
      for await (const text of answer(question, pieces, stop)) yield { text };
      yield { done: true };
    } catch (error) {
      // Log only the kind of error, never its message: it can quote the answer.
      console.error("The answer didn't finish.", error instanceof Error ? error.name : "");
    }
  }
  const encoder = new TextEncoder();
  const source = lines();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await source.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(JSON.stringify(value) + "\n"));
    },
  });
}
