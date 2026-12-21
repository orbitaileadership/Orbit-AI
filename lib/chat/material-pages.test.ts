// #146 PR 7a: Orbit can ask for fewer scanned or picture pages, and the material says which were sent. Default unchanged.
import { describe, expect, it } from "vitest";
import { MAX_VISUAL_PAGES, pickVisualPages } from "./material";

const CHAT = "chat-1";
const scan = (id: string, pages: number) => ({ id, name: `${id}.pdf`, kind: "document", status: "needs_ocr", char_count: 0, page_count: pages, project_id: null,
  conversation_id: CHAT, storage_path: `u/${id}.pdf`, mime: "application/pdf", visual_pages: Array.from({ length: pages }, (_, i) => i + 1) });

describe("pickVisualPages page cap", () => {
  const a = scan("a", 6), b = scan("b", 4);
  const opts = { conversationId: CHAT, newAttachmentIds: ["a", "b"] };
  it("defaults to MAX_VISUAL_PAGES across files, as before", () => {
    const out = pickVisualPages([a, b], [], [], opts);
    expect(out.flatMap(o => o.pages)).toHaveLength(MAX_VISUAL_PAGES);
    expect(out[1].skipped).toEqual([3, 4]);
  });
  it("a smaller cap keeps the first pages and names the rest", () => {
    const out = pickVisualPages([a, b], [], [], { ...opts, maxPages: 3 });
    expect(out).toEqual([expect.objectContaining({ pages: [1, 2, 3], skipped: [4, 5, 6] }), expect.objectContaining({ pages: [], skipped: [1, 2, 3, 4] })]);
  });
  it("a cap above the maximum is still the maximum; zero sends none", () => {
    expect(pickVisualPages([a, b], [], [], { ...opts, maxPages: 99 }).flatMap(o => o.pages)).toHaveLength(MAX_VISUAL_PAGES);
    expect(pickVisualPages([a, b], [], [], { ...opts, maxPages: 0 }).flatMap(o => o.pages)).toHaveLength(0);
  });
});
