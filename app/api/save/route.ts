import { MAX_PIECES } from "@/config/ai";
import { MAX_CHARS, type Chunk } from "@/lib/chunk";
import { embed, RefusedTextError } from "@/lib/embed";
import { isTeamPassword } from "@/lib/password";
import { supabase } from "@/lib/supabase";

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Saves a file's pieces to Course Memory (RAG). */
export async function POST(request: Request) {
  if (process.env.LIVE_MODELS !== "on") {
    return fail("Saving uses paid AI, which is turned off. Set LIVE_MODELS=on to allow it.", 403);
  }
  // Other websites can't send JSON here, so they can't spend your money.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return fail("Send JSON.", 415);
  }

  const body = await request.json().catch(() => null);

  // Until login exists, only the team can save: with `npm run dev` on their own computer, or with the password.
  const onOwnComputer =
    process.env.NODE_ENV === "development" &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.get("host") ?? "");
  if (!onOwnComputer && !isTeamPassword(body?.password)) return fail("That password isn't right.", 401);

  const course = clean(body?.course).trim().replace(/\s+/g, " ").toUpperCase();
  const fileName = clean(body?.fileName).trim();
  const sent: Partial<Chunk>[] = Array.isArray(body?.chunks) ? body.chunks : [];
  const chunks = sent.map((chunk) => ({ page: chunk?.page, content: clean(chunk?.content) }));

  if (!/^[A-Z]{2,10} \d{4}[A-Z]?$/.test(course)) return fail("Type a course like COMPSCI 1020.", 400);
  if (chunks.some((chunk) => !chunk.content.trim())) {
    return fail("Orbit can't read part of that file, so it wasn't saved.", 400);
  }
  if (!fileName || fileName.length > 255 || !chunks.length || !chunks.every(isValid)) {
    return fail("Choose the file again, then save.", 400);
  }
  if (chunks.length > MAX_PIECES) return fail(`That file is too long. The limit is ${MAX_PIECES} pieces.`, 413);

  let db: ReturnType<typeof supabase>;
  let lists: number[][];
  try {
    db = supabase(); // first, so a missing setting stops the save before OpenAI is paid
    lists = await embed(chunks.map((chunk) => chunk.content));
  } catch (error) {
    if (error instanceof RefusedTextError) {
      return fail("OpenAI wouldn't accept that file. It may be too long. Nothing was added to the course.", 422);
    }
    return fail("Orbit couldn't save that file. Nothing was added to the course. Try again.", 502);
  }

  const { data: version, error, status } = await db.rpc("save_course_file", {
    p_code: course,
    p_file: fileName,
    p_chunks: chunks.map((chunk, i) => ({ ...chunk, chunkIndex: i, embedding: JSON.stringify(lists[i]) })),
  });
  if (error) {
    // Log only codes, never the whole error: it can quote the student's file.
    console.error("Couldn't save the pieces. Supabase answered", status, error.code);
    // With a code, the database refused. Without one, its answer got lost and the pieces may be saved.
    return error.code
      ? fail("Orbit couldn't save that file. Nothing was added to the course. Try again.", 502)
      : fail("Orbit couldn't tell if that file was saved. Check the course before trying again.", 502);
  }
  return Response.json({ course, version, saved: chunks.length });
}

/** Removes the two things the database can't store: NUL characters and halves of broken emoji. */
function clean(text: unknown): string {
  return typeof text === "string" ? text.replace(/\0|\p{Surrogate}/gu, "") : "";
}

function isValid({ page, content }: { page?: number | null; content: string }) {
  return content.length <= MAX_CHARS && (page === null || (Number.isInteger(page) && page! > 0));
}
