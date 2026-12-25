/** Reads a reply one line at a time, as it arrives. A line can come in two halves, so it waits for the whole line. */
export async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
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
