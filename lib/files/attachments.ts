import { MAX_MESSAGE_ATTACHMENTS } from "@/config/files";

// Which newly picked files fit in the next chat message (FILES-3), and which red chips they replace (FILES-8).

type FileLike = { name: string; size: number; lastModified: number };
type ChipLike = { key: string; sig?: string; error?: string };

/** The same file picked again: name, size and last-modified time all match. */
export const fileSignature = (f: FileLike) => `${f.name}\u0000${f.size}\u0000${f.lastModified}`;

/**
 * Every chip already pending (uploading, ready or failed) counts toward the limit. A failed chip for a file that is
 * picked again is replaced by the new upload, so it frees its slot and the old error doesn't stay on screen.
 */
export function planAttachments<F extends FileLike>(pending: ChipLike[], incoming: F[], max = MAX_MESSAGE_ATTACHMENTS) {
  const replaced: string[] = [];
  const accepted: F[] = [];
  let used = pending.length;
  for (const file of incoming) {
    const sig = fileSignature(file);
    const failed = pending.find((p) => p.error && p.sig === sig && !replaced.includes(p.key));
    if (failed) { replaced.push(failed.key); used--; }
    if (used < max) { accepted.push(file); used++; }
  }
  return { accepted, replaced, refused: incoming.length - accepted.length };
}

export function attachLimitMessage(refused: number, max = MAX_MESSAGE_ATTACHMENTS) {
  return `You can attach up to ${max} files to a message. ${refused} ${refused === 1 ? "wasn't" : "weren't"} added.`;
}
