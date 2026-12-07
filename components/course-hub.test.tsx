import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Course } from "@/lib/courses/types";
import { CourseHub, DeleteCourseDialog, courseNameMatches } from "./course-hub";

const noop = () => {};
const course = (id: string, name: string, withData = true): Course => ({
  id, name, instructions: "", syllabus_id: null, updated_at: "2026-09-01T00:00:00Z",
  course_data: withData ? { name, term: "Fall 2026", instructor: "", schedule: "", officeHours: "", items: [] } : null,
});

function render(courses: Course[], { loading = false, initialView, selected = null }: { loading?: boolean; initialView?: "home" | "week" | "library"; selected?: Course | null } = {}) {
  return renderToStaticMarkup(createElement(CourseHub, {
    courses, course: selected, files: [], chats: [], item: null, tab: "Dashboard", ai: "openai", loading,
    detailLoading: false, detailError: false, busy: false, active: true, userId: "synthetic-user", uploading: [],
    onPick: noop, onTab: noop, onItem: noop, onAi: noop, onChat: noop, onLaunch: noop, onCreate: noop, onImport: noop,
    onEdit: noop, onUpload: noop, onOpenFile: noop, onRemoveFile: noop, onSource: noop, onChatsChanged: noop,
    onStatus: noop, onCourse: noop, onRetryDetails: noop, onDeleteCourse: async () => {}, initialView,
  }));
}
const main = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));
const buttonLabels = (html: string) => [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map(m => m[1].replace(/<[^>]+>/g, "").trim());

describe("CourseHub course list empty state", () => {
  for (const view of ["home", "library"] as const) {
    it(`shows one 'Create your first course' action and no search, sort or layout controls with zero courses (${view})`, () => {
      // A course without course_data is not counted, so this is still the zero-course state.
      const html = main(render([course("c0", "Draft only", false)], { initialView: view }));
      expect(html).toContain("Your semester starts here");
      expect(html).toContain("Create your first course");
      expect(html).not.toContain("Upload a syllabus");
      expect(html).not.toContain("Search courses");
      expect(html).not.toContain("hub-sort-label");
      expect(html).not.toContain("hub-toolbar");
      expect(html).not.toContain("View layout");
      if (view === "library") expect(buttonLabels(html)).toEqual(["Create your first course"]);
    });
  }

  it("shows the loading status and no empty state while loading", () => {
    for (const view of ["home", "library"] as const) {
      const html = main(render([], { loading: true, initialView: view }));
      expect(html).toContain("Loading your workspace");
      expect(html).not.toContain("Your semester starts here");
      expect(html).not.toContain("Create your first course");
    }
  });

  for (const view of ["home", "library"] as const) {
    it(`keeps search, sort label and layout toggle alongside course cards (${view})`, () => {
      const html = main(render([course("c1", "Synthetic Biology 1001"), course("c2", "Synthetic Calculus 1000")], { initialView: view }));
      expect(html).toContain("Synthetic Biology 1001");
      expect(html).toContain("Synthetic Calculus 1000");
      expect(html).toContain('aria-label="Search courses"');
      expect(html).toContain("Name · A–Z");
      expect(html).toContain('aria-label="View layout"');
      expect(html).not.toContain("Your semester starts here");
      expect(html).not.toContain("Create your first course");
      if (view === "library") expect(buttonLabels(html)).toContain("Create course");
    });
  }
});

describe("Delete course", () => {
  it("shows a Course options menu button on the course page", () => {
    const c = course("c1", "Synthetic Biology 1001");
    const html = render([c], { selected: c });
    expect(html).toMatch(/<button[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"[^>]*aria-label="Course options"/);
    // The menu and dialog only open on request.
    expect(html).not.toContain('role="menu"');
    expect(html).not.toContain("<dialog");
  });

  it("does not show Course options on the course lists", () => {
    expect(render([course("c1", "Synthetic Biology 1001")], { initialView: "library" })).not.toContain("Course options");
  });

  it("names the course, says it can't be undone and lists what happens", () => {
    const html = renderToStaticMarkup(createElement(DeleteCourseDialog, { course: course("c1", "Synthetic Biology 1001"), onDelete: async () => {}, onClose: noop }));
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="delete-course-title"');
    expect(html).toContain("Delete Synthetic Biology 1001?");
    expect(html).toContain("It can’t be undone.");
    expect(html).toContain("The course, its graded sections and the files uploaded to them are removed.");
    expect(html).toContain("Its chats are kept and stay in your chat history.");
    expect(html).toContain("Folders you made yourself and linked to this course are kept, with their files.");
    // One inline element, so the flex-column label does not split the sentence.
    expect(html).toContain("<span>Type <strong>Synthetic Biology 1001</strong> to confirm</span>");
    // Nothing typed yet, so Delete is disabled; Cancel is not.
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""[^>]*>Delete course<\/button>/);
    expect(html).toMatch(/<button type="button" class="hub-button">Cancel<\/button>/);
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain('role="alert"');
  });

  it("only matches the exact course name, ignoring spaces at either end", () => {
    expect(courseNameMatches("Synthetic Biology 1001", "Synthetic Biology 1001")).toBe(true);
    expect(courseNameMatches("  Synthetic Biology 1001 ", "Synthetic Biology 1001")).toBe(true);
    expect(courseNameMatches("Synthetic Biology", "Synthetic Biology 1001")).toBe(false);
    expect(courseNameMatches("synthetic biology 1001", "Synthetic Biology 1001")).toBe(false);
    expect(courseNameMatches("Synthetic Chemistry 1001", "Synthetic Biology 1001")).toBe(false);
    expect(courseNameMatches("   ", "   ")).toBe(false);
  });
});

// Student-tester (#133 PR 1): extracted course names often contain typographic apostrophes, and phone keyboards
// (iOS smart punctuation) produce them while desktop keyboards produce a straight one. Either way the student is
// typing the name they see, so the confirmation should not depend on which apostrophe or Unicode form was used.
describe("Delete course name match with apostrophes and accents", () => {
  it("accepts a straight apostrophe for a curly one, and the reverse", () => {
    expect(courseNameMatches("Children's Literature 1020", "Children’s Literature 1020")).toBe(true);
    expect(courseNameMatches("Children’s Literature 1020", "Children's Literature 1020")).toBe(true);
  });
  it("accepts the same accented name in either Unicode form", () => {
    expect(courseNameMatches("Chimie Générale 1301".normalize("NFC"), "Chimie Générale 1301".normalize("NFD"))).toBe(true);
  });
});
