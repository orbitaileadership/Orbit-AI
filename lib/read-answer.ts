/**
 * Reads the AI's answer as it arrives, and joins any line that came in two halves.
 * "yield" sends each whole line to the "for await" loop that called this, then it carries on reading:
 * - lib/answer.ts (server) gets OpenAI's lines, takes out the words and passes them to app/api/search/route.ts,
 *   which sends them to the browser.
 * - app/search/page.tsx (browser) gets the server's lines and adds the words to the answer on the screen.
 */
export async function* readAnswer(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let unfinished = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) return;
    const lines = (unfinished + decoder.decode(value, { stream: true })).split("\n");
    unfinished = lines.pop() ?? "";
    yield* lines;
  }
}
