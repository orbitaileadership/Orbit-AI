import { describe, expect, it } from "vitest";
import { attachLimitMessage, fileSignature, planAttachments } from "./attachments";

// #145 FILES-3 and FILES-8. Synthetic files only.
const file = (name: string, size = 100, lastModified = 1) => ({ name, size, lastModified });
const picked = (n: number, prefix = "notes") => Array.from({ length: n }, (_, i) => file(`${prefix}-${i}.pdf`));
const chips = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `k${i}` }));

describe("attachment limit (FILES-3)", () => {
  it("adds 10 of 12 picked files and reports the other 2", () => {
    const plan = planAttachments([], picked(12));
    expect(plan.accepted).toHaveLength(10);
    expect(plan.refused).toBe(2);
    expect(attachLimitMessage(plan.refused)).toBe("You can attach up to 10 files to a message. 2 weren't added.");
  });
  it("counts files already pending", () => {
    const plan = planAttachments(chips(8), picked(4));
    expect(plan.accepted.map((f) => f.name)).toEqual(["notes-0.pdf", "notes-1.pdf"]);
    expect(plan.refused).toBe(2);
  });
  it("counts failed chips until they are removed", () => {
    const failed = [...chips(9), { key: "bad", error: "Old Word files (.doc) aren't supported.", sig: fileSignature(file("essay.doc")) }];
    expect(planAttachments(failed, picked(1)).refused).toBe(1);
    expect(planAttachments(failed.filter((c) => c.key !== "bad"), picked(1)).refused).toBe(0);
  });
  it("says nothing is refused when everything fits, and uses the singular for one", () => {
    expect(planAttachments([], picked(10)).refused).toBe(0);
    expect(attachLimitMessage(1)).toBe("You can attach up to 10 files to a message. 1 wasn't added.");
  });
});

describe("retrying a failed upload (FILES-8)", () => {
  const sig = fileSignature(file("lab.pdf", 2048, 7));
  const failed = { key: "old", sig, error: "Your file uploaded, but Orbit couldn't save it." };
  it("replaces the red chip when the same file is picked again", () => {
    const plan = planAttachments([failed], [file("lab.pdf", 2048, 7)]);
    expect(plan.replaced).toEqual(["old"]);
    expect(plan.accepted).toHaveLength(1);
  });
  it("keeps the red chip of a different file with the same name", () => {
    const plan = planAttachments([failed], [file("lab.pdf", 4096, 9)]);
    expect(plan.replaced).toEqual([]);
    expect(plan.accepted).toHaveLength(1);
  });
  it("doesn't replace a chip that didn't fail", () => {
    expect(planAttachments([{ key: "ok", sig }], [file("lab.pdf", 2048, 7)]).replaced).toEqual([]);
  });
  it("lets a retried file in even when the message is full", () => {
    const plan = planAttachments([...chips(9), failed], [file("lab.pdf", 2048, 7)]);
    expect(plan).toMatchObject({ replaced: ["old"], refused: 0 });
  });
});
