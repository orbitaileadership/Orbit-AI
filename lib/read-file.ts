export type Page = { page: number | null; text: string };

/** The PDF reader didn't load (offline, or the browser is too old), so the file isn't to blame. */
export class PdfReaderError extends Error {}

/** Pulls the text out of a PDF (one entry per page) or a text file (one entry, no page number). */
export async function readFile(file: File): Promise<Page[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (file.name.toLowerCase().endsWith(".txt")) {
    // "fatal" throws on text it can't decode, instead of showing "�" characters.
    return [{ page: null, text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) }];
  }

  const { extractText, getDocumentProxy } = await loadPdfReader();
  // The PDF reader's warnings can quote the file. verbosity 0 keeps them out of the console.
  const pdf = await getDocumentProxy(bytes, { verbosity: 0 });
  const { text } = await extractText(pdf, { mergePages: false });
  return text.map((pageText, index) => ({ page: index + 1, text: pageText }));
}

/** The PDF reader is big, so the browser only downloads it when someone picks a PDF. */
async function loadPdfReader() {
  try {
    const unpdf = await import("unpdf");
    await unpdf.getResolvedPDFJS(); // loads the rest of it now, so a failure here isn't mistaken for a bad file
    return unpdf;
  } catch {
    throw new PdfReaderError();
  }
}
