import { MAX_QUESTION, TOP_PIECES } from "@/config/ai";
import { embed } from "@/lib/embed";
import { whyRefused } from "@/lib/password";
import { supabase } from "@/lib/supabase";

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Finds the pieces of a course that are closest in meaning to a question. */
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
    return Response.json({ course, pieces: data });
  } catch {
    return fail("Orbit couldn't search. Try again.", 502);
  }
}
