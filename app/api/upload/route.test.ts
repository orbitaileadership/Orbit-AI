import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MAX_FILE_BYTES } from "@/config/files";
import { line, makePdf } from "@/lib/make-test-pdf";
import { POST } from "./route";

beforeEach(() => vi.stubEnv("NODE_ENV", "development"));
afterEach(() => vi.unstubAllEnvs());

/** Sends one form field to the route, like the page does. */
async function send(value?: File | string) {
  const form = new FormData();
  if (value !== undefined) form.append("file", value);
  const response = await POST(new Request("http://localhost/api/upload", { method: "POST", body: form }));
  return { status: response.status, body: await response.json() };
}

test.each(["production", "test"])("refuses a valid file when NODE_ENV is %s", async (env) => {
  vi.stubEnv("NODE_ENV", env);
  expect(await send(new File(["Hello"], "notes.txt"))).toEqual({
    status: 404,
    body: { error: "Not available yet." },
  });
});

test("returns the text of a text file and of each PDF page", async () => {
  expect(await send(new File(["Hello"], "notes.txt"))).toEqual({
    status: 200,
    body: { pages: [{ page: null, text: "Hello" }] },
  });
  expect(await send(new File([makePdf([line("One"), line("Two")])], "two.pdf"))).toEqual({
    status: 200,
    body: { pages: [{ page: 1, text: "One" }, { page: 2, text: "Two" }] },
  });
});

test.each([
  ["no file", undefined, 400, "Choose a file first."],
  ["plain text instead of a file", "hello", 400, "Choose a file first."],
  ["a Word file", new File(["hi"], "essay.docx"), 415, "PDF and text files"],
  ["an empty file", new File([], "empty.txt"), 422, "no text"],
  ["a scan (a page with no text)", new File([makePdf([""])], "scan.pdf"), 422, "no text"],
  ["a damaged PDF", new File(["%PDF-1.4 cut off"], "damaged.pdf"), 422, "couldn't read"],
  ["text in the wrong encoding", new File([new Uint8Array([0xe9])], "old.txt"), 422, "couldn't read"],
])("explains the problem for %s", async (_name, value, status, message) => {
  const result = await send(value);
  expect(result.status).toBe(status);
  expect(result.body.error).toContain(message);
});

test("a request with no form at all is refused, not a crash", async () => {
  const response = await POST(new Request("http://localhost/api/upload", { method: "POST" }));
  expect(response.status).toBe(400);
});

test("accepts exactly 20 MB and refuses one byte more", async () => {
  expect((await send(new File(["a".repeat(MAX_FILE_BYTES)], "limit.txt"))).status).toBe(200);
  const over = await send(new File(["a".repeat(MAX_FILE_BYTES + 1)], "over.txt"));
  expect(over).toEqual({ status: 413, body: { error: "That file is too big. The limit is 20 MB." } });
});
