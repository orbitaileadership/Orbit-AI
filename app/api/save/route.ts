import { MAX_PIECES } from "@/config/ai";
import { MAX_CHARS, type Chunk } from "@/lib/chunk";
import { embed, RefusedTextError } from "@/lib/embed";
import { whyRefused } from "@/lib/password";
import { supabase } from "@/lib/supabase";

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Saves a file's pieces to Course Memory (RAG). */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const refused = whyRefused(request, body?.password);
  if (refused) return refused;

  const course = clean(body?.course).trim();
  const fileName = clean(body?.fileName).trim();
  const sent: Partial<Chunk>[] = Array.isArray(body?.chunks) ? body.chunks : [];
  const chunks = sent.map((chunk) => ({ page: chunk?.page, content: clean(chunk?.content) }));

  // Blank includes invisible characters.
  if (/^[\s\p{Cc}\p{DI}\u2800]*$/u.test(course) || course.length > 50) return fail("Type a course like COMPSCI 1020.", 400);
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
