// #146 PR 9a: how a created image reaches later Orbit answers. Synthetic rows only.
import { describe, expect, it } from "vitest";
import { IMAGE_MARKER, isImageReply, withImageMarker } from "./image-marker";

describe("the neutral image marker", () => {
  it("replaces an image reply's prompt; every other row is unchanged", () => {
    const image = { role: "assistant", kind: "image", model_id: "openai-image", content: "A synthetic owl" };
    expect(withImageMarker(image)).toEqual({ ...image, content: IMAGE_MARKER });
    const demo = { role: "assistant", kind: "text", model_id: "openai-image", content: "(GPT Image 2.5 demo) …" };
    expect(withImageMarker(demo).content).toBe(IMAGE_MARKER);
    const answer = { role: "assistant", kind: "text", model_id: "xai-default", content: "A synthetic answer" };
    expect(withImageMarker(answer)).toBe(answer);
    const question = { role: "user", kind: "text", model_id: null, content: "A synthetic owl" };
    expect(withImageMarker(question)).toBe(question);
  });
  it("says it isn't an answer the AI wrote and holds no prompt text", () => {
    expect(IMAGE_MARKER).toContain("not an answer you wrote");
    expect(isImageReply({ role: "assistant", kind: "image" })).toBe(true);
    expect(isImageReply({ role: "user", kind: "image" })).toBe(false);
  });
});
