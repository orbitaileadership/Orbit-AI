import { extractText, getDocumentProxy } from "unpdf";

export type Page = { page: number | null; text: string };

/** Pulls the text out of a PDF (one entry per page) or a text file (one entry, no page number). */
export async function readFile(file: File): Promise<Page[]> {
  const name = file.name.toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (name.endsWith(".txt")) {
    // "fatal" throws on text it can't decode, instead of showing "�" characters.
    return [{ page: null, text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) }];
  }

  if (name.endsWith(".pdf")) {
    // The PDF library's warnings can quote the file. verbosity 0 keeps them out of our logs.
    const pdf = await getDocumentProxy(bytes, { verbosity: 0 });
    const { text } = await extractText(pdf, { mergePages: false });
    return text.map((pageText, index) => ({ page: index + 1, text: pageText }));
  }

  throw new Error("Unsupported file type");
}
