// #146 PR 9b: the voice order (ORBIT_TOOLS.voiceModels) through the existing toolOrder / chooseToolModel. Pure.
import { describe, expect, it } from "vitest";
import { getModel, PDF_INPUT } from "@/config/models";
import { ORBIT_TOOLS } from "@/config/orbit";
import { supportsThinkingLevel } from "@/config/thinking";
import { chooseToolModel, toolOrder, type FileFacts } from "./tool-route";

const scan: FileFacts = { kind: "document", status: "needs_ocr", mime: "application/pdf", visual_pages: [1] };

describe("voice order", () => {
  it("is Claude Haiku 5.5, then GPT-6 Luna: existing, enabled models that read PDF pages", () => {
    expect(ORBIT_TOOLS.voiceModels).toEqual(["anthropic-haiku-5-5", "openai-luna"]);
    for (const id of ORBIT_TOOLS.voiceModels) {
      const model = getModel(id);
      expect(model?.enabled).toBe(true);
      expect(PDF_INPUT[model!.provider]).toBe(true);
    }
  });

  it("comes before the page readers and the search order; without voice nothing changes", () => {
    expect(toolOrder([scan], true)).toBe(ORBIT_TOOLS.voiceModels);
    expect(toolOrder([], true)).toBe(ORBIT_TOOLS.voiceModels);
    expect(toolOrder([scan])).toBe(ORBIT_TOOLS.pageModels);
    expect(toolOrder([])).toBe(ORBIT_TOOLS.searchModels);
  });

  it("chooses Haiku, then Luna when Haiku isn't available, then none", async () => {
    expect((await chooseToolModel(() => true, undefined, [], true))?.id).toBe("anthropic-haiku-5-5");
    expect((await chooseToolModel(m => m.provider !== "anthropic", undefined, [scan], true))?.id).toBe("openai-luna");
    expect(await chooseToolModel(m => m.provider === "xai", undefined, [], true)).toBeNull();
  });

  it("ignores the thinking level for voice (Haiku and Luna don't take one) but still honours it otherwise", async () => {
    expect(supportsThinkingLevel(getModel("anthropic-haiku-5-5")!.apiModel)).toBe(false);
    expect((await chooseToolModel(() => true, "high", [], true))?.id).toBe("anthropic-haiku-5-5");
    const text = await chooseToolModel(() => true, "high");
    expect(text && supportsThinkingLevel(text.apiModel)).toBe(true);
  });
});
