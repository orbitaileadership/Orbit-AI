// #146 PR 7a: which one AI reads a file question (plan section 4, rows 3 and 4). Pure: no AI call.
import { describe, expect, it } from "vitest";
import { getModel, PDF_INPUT, type ModelOption } from "@/config/models";
import { ORBIT_TOOLS } from "@/config/orbit";
import { chooseToolModel, needsPageReader, toolOrder, type FileFacts } from "./tool-route";
import { parseToolDetails } from "./details";

const textDoc: FileFacts = { kind: "document", status: "ready", mime: "text/plain", visual_pages: null };
const plainPdf: FileFacts = { kind: "document", status: "ready", mime: "application/pdf", visual_pages: [] };
const diagramPdf: FileFacts = { kind: "document", status: "ready", mime: "application/pdf", visual_pages: [3] };
const scanned: FileFacts = { kind: "document", status: "needs_ocr", mime: "application/pdf", visual_pages: [1, 2] };
const image: FileFacts = { kind: "image", status: "ready", mime: "image/png" };
const slidesWithCharts: FileFacts = { kind: "document", status: "ready", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", visual_pages: [2] };
const all = () => true;
const without = (...ids: string[]) => (m: ModelOption) => !ids.includes(m.id);

describe("file question AI choice", () => {
  it.each([
    ["an image", [image], "xai-default"],
    ["a text document", [textDoc], "xai-default"],
    ["a PDF with no picture pages", [plainPdf], "xai-default"],
    ["slides with charts (only slide text is read)", [slidesWithCharts], "xai-default"],
    ["a scanned PDF", [scanned], "anthropic-default"],
    ["a PDF with diagram pages", [diagramPdf], "anthropic-default"],
    ["a scan plus an image", [scanned, image], "anthropic-default"],
    ["a text document plus a diagram PDF", [textDoc, diagramPdf], "anthropic-default"],
    ["no files (search)", [], "xai-default"],
  ] as const)("%s → %s first", async (_, files, first) => {
    expect((await chooseToolModel(all, undefined, files))?.id).toBe(first);
  });

  it("falls back in order when the first choice is unavailable", async () => {
    expect((await chooseToolModel(without("xai-default"), undefined, [image]))?.id).toBe("anthropic-default");
    expect((await chooseToolModel(without("xai-default", "anthropic-default"), undefined, [image]))?.id).toBe("openai-default");
    expect((await chooseToolModel(without("anthropic-default"), undefined, [scanned]))?.id).toBe("openai-default");
  });

  it("never gives scanned pages to Grok: none left → null (nothing sent or charged)", async () => {
    expect(await chooseToolModel(without("anthropic-default", "openai-default"), undefined, [scanned])).toBeNull();
    expect(await chooseToolModel(without("anthropic-default", "openai-default"), undefined, [diagramPdf, image])).toBeNull();
  });

  it("skips an AI that can't do the student's thinking level, never ignores it", async () => {
    const chosen = await chooseToolModel(all, "high", [scanned]);
    expect(chosen === null || ORBIT_TOOLS.pageModels.includes(chosen.id as never)).toBe(true);
  });

  it("every page reader can read PDF pages; the orders use existing, enabled IDs", () => {
    for (const id of ORBIT_TOOLS.pageModels) {
      const m = getModel(id)!;
      expect(m.enabled).toBe(true);
      expect(PDF_INPUT[m.provider]).toBe(true);
    }
    expect(toolOrder([scanned])).toEqual(ORBIT_TOOLS.pageModels);
    expect(toolOrder([image])).toEqual(ORBIT_TOOLS.searchModels);
    expect(needsPageReader([textDoc, image])).toBe(false);
  });
});

describe("pages read in saved tool details", () => {
  const base = { version: ORBIT_TOOLS.version, modelId: "anthropic-default", provider: "anthropic", demo: false, tools: [], status: "complete", rounds: 0, waiting: [], notices: ["files_partial"] };
  it("parses the optional record; older records without it still parse", () => {
    expect(parseToolDetails({ ...base, pagesRead: [{ file: "scan.pdf", read: [1, 2], skipped: [3] }] })?.pagesRead).toEqual([{ file: "scan.pdf", read: [1, 2], skipped: [3] }]);
    expect(parseToolDetails({ ...base, notices: [] })).not.toBeNull();
  });
  it("rejects a malformed record whole", () => {
    expect(parseToolDetails({ ...base, pagesRead: [{ file: "", read: [1], skipped: [] }] })).toBeNull();
    expect(parseToolDetails({ ...base, pagesRead: [{ file: "a.pdf", read: [0], skipped: [] }] })).toBeNull();
    expect(parseToolDetails({ ...base, pagesRead: "a.pdf" })).toBeNull();
  });
});
