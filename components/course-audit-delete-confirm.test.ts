import { describe, expect, it } from "vitest";
import { courseNameMatches } from "./course-hub";

// Feature #145 student audit, course area: typing the course name to confirm a delete.
// https://github.com/orbitaileadership/Orbit-AI/issues/145
describe("course delete confirmation text", () => {
  it("accepts an accented name typed in decomposed form (phone keyboards)", () => {
    const name = "Biologie 1001 – Évolution";
    expect(courseNameMatches("Biologie 1001 – Évolution", name)).toBe(true);
  });

  // #145 COURSE-5: course names often contain an en dash (syllabus titles, autocorrect), but a student types a
  // plain hyphen. Quotes are normalised for keyboards; dashes are not, so Delete course stays disabled.
  it.fails("accepts a plain hyphen for an en dash in the course name", () => {
    expect(courseNameMatches("Biologie 1001 - Evolution", "Biologie 1001 – Evolution")).toBe(true);
  });
});
