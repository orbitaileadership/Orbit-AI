// #146 PR 7a student-tester round 1: a just-attached two-page scan (no text layer) is sent whole as page images, so the
// material must not say it was only partly read. Today step 4 ("opening passages") marks it partial and tells the AI
// "only the opening passages were included", and Orbit shows "Orbit read part of your files, not all of it."
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";
import { gatherMaterial } from "./material";

const CHAT = "chat-1";

async function makePdf(pages: number) {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([200, 200]);
  return new Uint8Array(await doc.save());
}

describe("a small scanned PDF read in full", () => {
  it("is not marked partial and the AI is not told only opening passages were included", async () => {
    const id = crypto.randomUUID();
    const scan = { id, user_id: "u", name: "scan-notes.pdf", kind: "document", status: "needs_ocr", char_count: 0, page_count: 2, size_bytes: 200_000,
      project_id: null, conversation_id: CHAT, storage_path: "u/scan-notes.pdf", mime: "application/pdf", visual_pages: [1, 2], image_count: 0 };
    const fake = fakeSupabase({ files: [scan] });
    fake.storage["u/scan-notes.pdf"] = { bytes: await makePdf(2), type: "application/pdf" };
    const m = await gatherMaterial(fake.client as unknown as SupabaseClient, {
      conversationId: CHAT, projectId: null, question: "Explain my scanned notes", newAttachmentIds: [id], pdfInput: true,
    });
    // Both pages went to the AI as page images.
    expect(m.visualPages).toEqual([expect.objectContaining({ pages: [1, 2], skipped: [] })]);
    expect(m.sources.map(s => s.label)).toEqual(["scan-notes.pdf, p. 1", "scan-notes.pdf, p. 2"]);
    // So nothing was left out.
    expect(m.notes.some(n => n.includes("only the opening passages"))).toBe(false);
    expect(m.partial).toBe(false);
  });
});
