import { describe, expect, it } from "vitest";
import { courseNameMatches } from "./course-hub";

// Feature #145 student audit, course area: typing the course name to confirm a delete.
// https://github.com/orbitaileadership/Orbit-AI/issues/145
describe("course delete confirmation text", () => {
  it("accepts an accented name typed in decomposed form (phone keyboards)", () => {
    const name = "Biologie 1001 – Évolution";
    expect(courseNameMatches("Biologie 1001 – Évolution", name)).toBe(true);
  });

  // #145 COURSE-5, fixed in #145 PR 4: course names often contain an en or em dash (syllabus titles, autocorrect), but a
  // student types a plain hyphen. Each dash now counts as one hyphen, like curly quotes count as straight ones.
  it("accepts a plain hyphen for an en dash in the course name", () => {
    expect(courseNameMatches("Biologie 1001 - Evolution", "Biologie 1001 – Evolution")).toBe(true);
    expect(courseNameMatches("Biologie 1001 - Évolution", "Biologie 1001 – Évolution")).toBe(true);
  });

  it("accepts a plain hyphen for an em dash, and the real dashes still work", () => {
    expect(courseNameMatches("Chem - Midterm prep", "Chem — Midterm prep")).toBe(true);
    expect(courseNameMatches("Chem — Midterm prep", "Chem — Midterm prep")).toBe(true);
    expect(courseNameMatches("Biologie 1001 – Évolution", "Biologie 1001 – Évolution")).toBe(true);
    expect(courseNameMatches("Chem – Midterm prep", "Chem — Midterm prep")).toBe(true);
  });

  it("still keeps Delete disabled for a different name", () => {
    const name = "Chem – Midterm";
    for (const typed of ["", "   ", "Chem", "Chem - ", "Chem -- Midterm", "Chem - Midterm 2", "chem - midterm"]) {
      expect(courseNameMatches(typed, name), typed).toBe(false);
    }
    expect(courseNameMatches("Synthetic Biology 1002", "Synthetic Biology 1001")).toBe(false);
  });

  it("still reads curly quotes as straight ones and ignores spaces at either end", () => {
    expect(courseNameMatches("  Bio’s “Lab” - 1  ", "Bio's \"Lab\" – 1")).toBe(true);
  });
});
