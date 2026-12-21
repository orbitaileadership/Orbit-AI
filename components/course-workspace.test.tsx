import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CourseDraft } from "@/lib/courses/types";
import { draftProblems } from "@/lib/courses/draft-check";
import { CourseDraftForm, draftHeading, manualEntry } from "./course-workspace";

const noop = () => {};
const draft: CourseDraft = { name: "Synthetic Biology 1001", term: "", instructor: "", schedule: "", officeHours: "", items: [
  { title: "Synthetic Lab 1", kind: "assignment", due: null, weight: "", details: "", sourceId: null, status: "todo" },
  { title: "", kind: "assignment", due: null, weight: "", details: "", sourceId: null, status: "todo" },
] };
const form = (extracted: boolean, editing = false, problems = draftProblems(draft).slice(0, 0)) => renderToStaticMarkup(createElement(CourseDraftForm, {
  draft, onChange: noop, busy: false, extracted, editing, revision: null, source: null, problems, onSource: noop, onOpenFile: noop, onConfirm: noop,
}));

describe("Course form wording (#145 COURSE-8)", () => {
  it("talks about manual entry when creating or editing by hand", () => {
    for (const html of [form(false), form(false, true)]) {
      expect(html).not.toMatch(/extract/i);
      expect(html).toContain("Leave a date blank if it isn’t confirmed yet.");
    }
    expect(draftHeading(false, false)).toBe("New course");
    expect(draftHeading(false, true)).toBe("Edit course");
  });

  it("still asks to check extracted fields for a syllabus draft", () => {
    expect(form(true)).toContain("Check every extracted field against your syllabus.");
    expect(draftHeading(true, false)).toBe("Review your course");
  });
});

describe("Blank item title on Confirm (#145 COURSE-2)", () => {
  it("marks no field before Confirm is pressed", () => {
    expect(form(false)).not.toContain("aria-invalid");
  });

  it("marks the blank title, with a message next to it naming the item", () => {
    const html = form(false, false, draftProblems(draft));
    expect(html).toMatch(/<input id="course-draft-item-1-title" aria-invalid="true" aria-describedby="course-draft-item-1-title-error"/);
    expect(html).toContain('<span id="course-draft-item-1-title-error" class="mt-1 block font-medium text-danger">Item 2 needs a title</span>');
    expect(html.match(/aria-invalid/g)).toHaveLength(1);
    expect(html).toContain('role="alert"');
  });
});

// #146 PR 4a, tester bug 3: the revised-syllabus dialog must not turn an update into a second, blank course.
describe("Typed entry from the import dialog", () => {
  const existing = { id: "c1", name: "Synthetic Biology 1001", instructions: "", syllabus_id: "f1", updated_at: "2026-09-01T00:00:00Z", course_data: draft };

  it("starts a blank New course when creating", () => {
    const next = manualEntry(null);
    expect(next.label).toBe("Enter course manually instead");
    expect(next.editing).toBeNull();
    expect(next.draft.name).toBe("");
    expect(draftHeading(false, Boolean(next.editing))).toBe("New course");
  });

  it("opens Edit course for the course being revised, with its saved details", () => {
    const next = manualEntry(existing);
    expect(next.label).toBe("Edit course details instead");
    expect(next.editing).toBe(existing);
    expect(next.draft).toBe(draft);
    expect(draftHeading(false, Boolean(next.editing))).toBe("Edit course");
  });

  it("keeps the course name when the course has no saved details yet", () => {
    const next = manualEntry({ ...existing, course_data: null });
    expect(next.editing?.id).toBe("c1");
    expect(next.draft.name).toBe("Synthetic Biology 1001");
  });
});
