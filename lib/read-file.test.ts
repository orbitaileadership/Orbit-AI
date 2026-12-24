import { afterEach, expect, test, vi } from "vitest";
import { line, makePdf } from "./make-test-pdf";
import { readFile } from "./read-file";

afterEach(() => vi.restoreAllMocks());

test("a text file gives one entry with no page number", async () => {
  const file = new File(["Café, naïve, 東京 ✓"], "NOTES.TXT");
  expect(await readFile(file)).toEqual([{ page: null, text: "Café, naïve, 東京 ✓" }]);
});

test("a PDF gives one numbered entry per page, in order", async () => {
  const file = new File([makePdf([line("Week one"), line("Week two"), line("Week three")])], "syllabus.pdf");
  expect(await readFile(file)).toEqual([
    { page: 1, text: "Week one" },
    { page: 2, text: "Week two" },
    { page: 3, text: "Week three" },
  ]);
});

test("a text file that isn't UTF-8 is refused, not shown garbled", async () => {
  const latin1 = new Uint8Array([0x43, 0x61, 0x66, 0xe9]); // "Café" in an older encoding
  await expect(readFile(new File([latin1], "old.txt"))).rejects.toThrow();
});

test("a damaged PDF and another file type are refused", async () => {
  await expect(readFile(new File(["%PDF-1.4 cut off"], "damaged.pdf"))).rejects.toThrow();
  await expect(readFile(new File(["hi"], "essay.docx"))).rejects.toThrow("Unsupported file type");
});

test("nothing from a PDF with a broken page is printed", async () => {
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation(() => {}),
  );
  const file = new File([makePdf([`${line("Hello")} SECRETWORD`])], "broken.pdf");

  expect(await readFile(file)).toEqual([{ page: 1, text: "Hello" }]);
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
});
