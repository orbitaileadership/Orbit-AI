import type { Page } from "@/lib/read-file";

export type Chunk = { chunkIndex: number; page: number | null; content: string };

export const MAX_CHARS = 1400; // biggest piece, about 350 tokens
const OVERLAP_CHARS = 200; // how much of the last piece the next one can repeat

/** Cuts each page into small pieces that overlap a little. A piece never mixes two pages. */
export function chunkPages(pages: Page[]): Chunk[] {
  const chunks: Chunk[] = [];
  for (const { page, text } of pages) {
    const clean = text.trim();
    let start = 0;
    while (start < clean.length) {
      const end = findCut(clean, start);
      const content = clean.slice(start, end).trim();
      if (content) chunks.push({ chunkIndex: chunks.length, page, content });
      if (end >= clean.length) break;
      start = stepBack(clean, start, end);
    }
  }
  return chunks;
}

/** The best place to end a piece: after a paragraph, then a line, a sentence, a word. */
function findCut(text: string, start: number): number {
  const limit = start + MAX_CHARS;
  if (limit >= text.length) return text.length;
  const window = text.slice(start, limit);
  for (const mark of [/\n\s*\n/g, /\n/g, /[.!?]\s/g, /\s/g]) {
    const last = [...window.matchAll(mark)].at(-1);
    if (last && last.index > MAX_CHARS / 2) return start + last.index + last[0].length;
  }
  return characterEdges(text, start, limit).before;
}

/** Starts the next piece up to 200 characters earlier, at the beginning of a word. */
function stepBack(text: string, start: number, end: number): number {
  const from = end - OVERLAP_CHARS;
  const space = text.slice(from, end - 1).search(/\s/);
  return space >= 0 ? from + space + 1 : characterEdges(text, start, from).after;
}

/** One emoji can be stored as several parts. If a cut lands between them, this finds the emoji's two ends. */
function characterEdges(text: string, start: number, at: number) {
  const found = new Intl.Segmenter().segment(text.slice(start, at + 100)).containing(at - start);
  // Odd text can have endless "characters", so a very long one is cut anyway.
  if (!found || found.index === at - start || found.segment.length > 100) return { before: at, after: at };
  return { before: start + found.index, after: start + found.index + found.segment.length };
}
