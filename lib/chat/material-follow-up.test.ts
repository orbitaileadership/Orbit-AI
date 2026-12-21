// #146 PR 7b (tester round 2, bug 5): the follow-up file resolution gatherMaterial and Orbit's course-only route share.
import { describe, expect, it } from "vitest";
import { isFollowUp, referencedFiles } from "./material";

const files = [{ name: "synthetic-syllabus-scan.pdf" }, { name: "Lecture3_Sampling.pdf" }];

describe("referencedFiles", () => {
  it("a question that names a file refers to it, whatever came before", () => {
    expect(referencedFiles("and lecture 3?", "page 1 of the syllabus scan", files)).toEqual([files[1]]);
  });
  it("a follow-up that names no file refers to the previous question's file", () => {
    expect(isFollowUp("  and page 1?")).toBe(true);
    expect(referencedFiles("and page 1?", "What does page 2 of synthetic-syllabus-scan.pdf say?", files)).toEqual([files[0]]);
  });
  it("a new question, or a follow-up with no previous question, refers to nothing", () => {
    expect(isFollowUp("Explain page 1")).toBe(false);
    expect(referencedFiles("Explain page 1", "What does synthetic-syllabus-scan.pdf say?", files)).toEqual([]);
    expect(referencedFiles("and page 1?", undefined, files)).toEqual([]);
  });
});
