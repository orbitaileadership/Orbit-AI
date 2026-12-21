// #146 PR 7b (tester round 2, bug 5): the follow-up file resolution gatherMaterial and Orbit's course-only route share.
import { describe, expect, it } from "vitest";
import { FOLLOW_UP_LOOKBACK, followUpReference, isFollowUp, referencedFiles } from "./material";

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

describe("followUpReference: a chain of follow-ups (tester round 3, bug 6)", () => {
  const named = "What does page 2 of synthetic-syllabus-scan.pdf say?";
  it("a second follow-up in a row reaches the question that named the file, through the first", () => {
    // earlier questions are newest first
    expect(followUpReference("and page 2 again?", ["and page 1?", named], files)).toEqual({ files: [files[0]], questions: ["and page 1?", named] });
    expect(referencedFiles("and why?", ["what about page 3?", "and page 1?", named], files)).toEqual([files[0]]);
  });
  it("walks back at most FOLLOW_UP_LOOKBACK questions", () => {
    const chain = Array.from({ length: FOLLOW_UP_LOOKBACK }, (_, i) => `and page ${i + 1}?`);
    expect(followUpReference("and page 9?", [...chain, named], files)).toEqual({ files: [], questions: chain });
    expect(referencedFiles("and page 9?", [...chain.slice(1), named], files)).toEqual([files[0]]);
  });
  it("a question that isn't a follow-up ends the chain", () => {
    expect(followUpReference("and page 2 again?", ["Explain osmosis", named], files)).toEqual({ files: [], questions: ["Explain osmosis"] });
    expect(referencedFiles("Explain page 2", ["and page 1?", named], files)).toEqual([]);
  });
});
