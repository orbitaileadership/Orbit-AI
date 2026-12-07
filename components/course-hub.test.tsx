import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Course } from "@/lib/courses/types";
import { CourseHub } from "./course-hub";

const noop = () => {};
const course = (id: string, name: string, withData = true): Course => ({
  id, name, instructions: "", syllabus_id: null, updated_at: "2026-09-01T00:00:00Z",
  course_data: withData ? { name, term: "Fall 2026", instructor: "", schedule: "", officeHours: "", items: [] } : null,
});

function render(courses: Course[], { loading = false, initialView }: { loading?: boolean; initialView?: "home" | "week" | "library" } = {}) {
  return renderToStaticMarkup(createElement(CourseHub, {
    courses, course: null, files: [], chats: [], item: null, tab: "Dashboard", ai: "openai", loading,
    detailLoading: false, detailError: false, busy: false, active: true, userId: "synthetic-user", uploading: [],
    onPick: noop, onTab: noop, onItem: noop, onAi: noop, onChat: noop, onLaunch: noop, onCreate: noop, onImport: noop,
    onEdit: noop, onUpload: noop, onOpenFile: noop, onRemoveFile: noop, onSource: noop, onChatsChanged: noop,
    onStatus: noop, onCourse: noop, onRetryDetails: noop, initialView,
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
