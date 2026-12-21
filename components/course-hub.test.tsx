import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Course } from "@/lib/courses/types";
import { ArchiveCourseDialog, CourseHub, DeleteCourseDialog, TaskRow, courseNameMatches } from "./course-hub";
import { shownCourseEvents } from "./course-calendar";
import { standaloneFolders } from "./folder-browser";
import { ProjectDialog } from "./project-dialog";

const noop = () => {};
const course = (id: string, name: string, withData = true): Course => ({
  id, name, instructions: "", syllabus_id: null, updated_at: "2026-09-01T00:00:00Z",
  course_data: withData ? { name, term: "Fall 2026", instructor: "", schedule: "", officeHours: "", items: [] } : null,
});

function render(courses: Course[], { loading = false, initialView, selected = null, archived = [], listFailed = false }: { loading?: boolean; initialView?: "home" | "week" | "library"; selected?: Course | null; archived?: Course[]; listFailed?: boolean } = {}) {
  return renderToStaticMarkup(createElement(CourseHub, {
    courses, course: selected, files: [], chats: [], item: null, tab: "Overview", ai: "openai", loading,
    detailLoading: false, detailError: false, busy: false, active: true, userId: "synthetic-user", uploading: [],
    onPick: noop, onTab: noop, onItem: noop, onAi: noop, onChat: noop, onLaunch: noop, onImport: noop,
    onEdit: noop, onUpload: noop, onOpenFile: noop, onRemoveFile: noop, onSource: noop, onChatsChanged: noop,
    onStatus: noop, onCourse: noop, onRetryDetails: noop, onDeleteCourse: async () => {}, archived, onArchiveCourse: async () => {}, initialView, listFailed, onReloadList: noop,
  }));
}
const main = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));
const buttonLabels = (html: string) => [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map(m => m[1].replace(/<[^>]+>/g, "").trim());

// #145 COURSE-3: a course list that failed to load must not look like a new student's empty list.
describe("CourseHub course list that couldn't load", () => {
  for (const view of ["home", "week", "library"] as const) {
    it(`shows "Courses couldn’t load" with a Reload button, not an empty state (${view})`, () => {
      const html = render([], { listFailed: true, initialView: view });
      const body = main(html);
      expect(body).toContain("<h3>Courses couldn’t load</h3>");
      expect(body).toContain('<div role="alert"><div class="hub-empty">');
      expect(body).toContain("Your saved courses are still there.");
      expect(body).toMatch(/<button type="button" class="hub-button"[^>]*>Reload<\/button>/);
      for (const text of ["Your semester starts here", "No active courses", "Room to breathe"]) expect(body).not.toContain(text);
      expect(html).not.toContain("Your courses will appear here.");
    });
  }

  it("still shows the new-student empty state when the list loaded with no courses", () => {
    const body = main(render([], { initialView: "home" }));
    expect(body).toContain("Your semester starts here");
    expect(body).not.toContain("couldn’t load");
  });

  it("keeps showing loaded courses (a later save failure doesn't set the couldn't-load state)", () => {
    const body = main(render([course("c1", "Synthetic Biology 1001")], { initialView: "library" }));
    expect(body).toContain("Synthetic Biology 1001");
    expect(body).not.toContain("couldn’t load");
  });

  it("still shows No active courses when every course is archived", () => {
    const body = main(render([], { initialView: "home", archived: [{ ...course("a1", "Synthetic History 1001"), archived_at: "2026-11-01T00:00:00Z" }] }));
    expect(body).toContain("No active courses");
    expect(body).not.toContain("couldn’t load");
  });
});

describe("CourseHub course list empty state", () => {
  for (const view of ["home", "library"] as const) {
    it(`points to New course and shows no search, sort or layout controls with zero courses (${view})`, () => {
      // A course without course_data is not counted, so this is still the zero-course state.
      const html = main(render([course("c0", "Draft only", false)], { initialView: view }));
      expect(html).toContain("Your semester starts here");
      expect(html).toContain("Use New course to add your first one");
      expect(html).not.toContain("Create your first course");
      expect(html).not.toContain("Upload a syllabus");
      expect(html).not.toContain("Search courses");
      expect(html).not.toContain("hub-sort-label");
      expect(html).not.toContain("hub-toolbar");
      expect(html).not.toContain("View layout");
      // The only create control is New course, outside the page body (#146 PR 4a).
      if (view === "library") expect(buttonLabels(html)).toEqual([]);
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
      expect(buttonLabels(html)).not.toContain("Create course");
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

describe("Archive course", () => {
  const archivedCourse = (id: string, name: string, at = "2026-11-20T12:00:00Z"): Course => ({ ...course(id, name), archived_at: at });

  it("shows no Archived courses section when nothing is archived", () => {
    const html = main(render([course("c1", "Synthetic Biology 1001")], { initialView: "library" }));
    expect(html).not.toContain("Archived courses");
  });

  it("lists archived courses at the bottom of All courses with a named Restore button each", () => {
    const html = main(render([course("c1", "Synthetic Biology 1001")], { initialView: "library", archived: [archivedCourse("a1", "Synthetic Old Term 1000"), archivedCourse("a2", "Synthetic Duplicate")] }));
    expect(html).toContain('aria-labelledby="archived-courses-title"');
    expect(html.indexOf("Archived courses")).toBeGreaterThan(html.indexOf("Synthetic Biology 1001"));
    expect(html).toContain('aria-label="Restore Synthetic Old Term 1000"');
    expect(html).toContain('aria-label="Restore Synthetic Duplicate"');
    expect(html).toContain("Fall 2026 · Archived");
    // Archived courses are not active cards and do not count in the active total.
    expect(html.match(/class="hub-course-card"/g)).toHaveLength(1);
  });

  it("keeps archived courses out of the sidebar, Dashboard and active count", () => {
    const html = render([course("c1", "Synthetic Biology 1001")], { archived: [archivedCourse("a1", "Synthetic Old Term 1000")] });
    const sidebar = html.slice(html.indexOf("<aside"), html.indexOf("</aside>"));
    expect(sidebar).not.toContain("Synthetic Old Term 1000");
    expect(sidebar).toContain('<span class="hub-count">1</span>');
    expect(main(html)).not.toContain("Synthetic Old Term 1000");
  });

  it("shows the archived section and a way to create a course when the only course is archived", () => {
    const html = main(render([], { initialView: "library", archived: [archivedCourse("a1", "Synthetic Old Term 1000")] }));
    expect(html).toContain("No active courses");
    expect(html).not.toContain("Your semester starts here");
    expect(html).not.toContain("Create your first course");
    expect(buttonLabels(html)).not.toContain("Create a course");
    expect(html).toContain("use New course to start another");
    expect(html).toContain('aria-label="Restore Synthetic Old Term 1000"');
  });

  it("points the Dashboard to the archived courses when the only course is archived", () => {
    const html = main(render([], { archived: [archivedCourse("a1", "Synthetic Old Term 1000")] }));
    expect(html).toContain("No active courses");
    expect(buttonLabels(html)).toContain("View archived courses");
    expect(html).not.toContain("Create your first course");
  });

  it("shows an archived course page as archived with Restore", () => {
    const a = archivedCourse("a1", "Synthetic Old Term 1000");
    const html = main(render([], { selected: a, archived: [a] }));
    expect(html).toContain('class="hub-archived-banner"');
    expect(html).toContain("This course is archived");
    expect(html).toContain('aria-label="Restore course Synthetic Old Term 1000"');
    expect(html).toContain('aria-label="Course options"');
  });

  it("explains archive in a short confirmation without a typed name", () => {
    const html = renderToStaticMarkup(createElement(ArchiveCourseDialog, { course: course("c1", "Synthetic Biology 1001"), onArchive: async () => {}, onClose: noop }));
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="archive-course-title"');
    expect(html).toContain("Archive Synthetic Biology 1001?");
    expect(html).toContain("Nothing is deleted. Its sections, files and chats are kept.");
    expect(html).toContain("Its chats stay in your chat history.");
    expect(html).toContain("restore it any time from Archived courses");
    expect(html).not.toContain("<input");
    expect(buttonLabels(html)).toEqual(["Cancel", "Archive course"]);
  });
});

describe("Archived courses elsewhere", () => {
  const event = (id: string, course_id: string | null) => ({ id, course_id });
  it("hides custom calendar events of a course that is not shown, and keeps personal ones", () => {
    const events = [event("e1", "active"), event("e2", "archived"), event("e3", null)];
    expect(shownCourseEvents(events, [{ id: "active" }]).map(e => e.id)).toEqual(["e1", "e3"]);
    // On the archived course's own page the course is passed in, so its events show.
    expect(shownCourseEvents(events, [{ id: "active" }, { id: "archived" }], "archived").map(e => e.id)).toEqual(["e2"]);
  });

  it("shows folders of an archived course ungrouped in the sidebar", () => {
    const folders = [{ id: "plain", parent_course_id: null }, { id: "of-active", parent_course_id: "active" }, { id: "of-archived", parent_course_id: "archived" }];
    expect(standaloneFolders(folders, [{ id: "archived" }]).map(f => f.id)).toEqual(["plain", "of-archived"]);
  });

  it("does not offer an archived course for new folders but keeps an existing link", () => {
    const props = { open: false, onClose: noop, onSave: async () => {}, courses: [{ id: "active", name: "Synthetic Active" }], archivedCourses: [{ id: "archived", name: "Synthetic Old Term" }] };
    const fresh = renderToStaticMarkup(createElement(ProjectDialog, props));
    expect(fresh).not.toContain("Synthetic Old Term");
    const linked = renderToStaticMarkup(createElement(ProjectDialog, { ...props, initial: { name: "Notes", instructions: "", parent_course_id: "archived" } }));
    expect(linked).toContain('<option value="archived">Synthetic Old Term (archived)</option>');
  });
});

// Student-tester (#133 PR 2): the archived course page.
describe("Archived course page (student-tester)", () => {
  const archivedWithWork = (): Course => ({
    ...course("a9", "Synthetic Archived Biology 1001"), archived_at: "2026-12-07T12:00:00Z",
    course_data: { name: "Synthetic Archived Biology 1001", term: "Fall 2026", instructor: "", schedule: "", officeHours: "",
      items: [{ id: "i1", title: "Synthetic Lab Report 1", kind: "assignment", due: "2026-12-10", weight: "10%", details: "", sourceId: null, status: "todo" }] },
  });

  it("keeps the month name capitalised in the archived banner", () => {
    const a = archivedWithWork();
    const html = main(render([], { selected: a, archived: [a] }));
    expect(html).toContain("This course is archived");
    expect(html).not.toMatch(/archived (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec) \d/);
  });

  it("lists the archived course's own unfinished work in Key tasks instead of 'Nothing outstanding'", () => {
    const a = archivedWithWork();
    const html = main(render([], { selected: a, archived: [a] }));
    const keyTasks = html.slice(html.indexOf("Key tasks"), html.indexOf("Course at a glance"));
    expect(keyTasks).toContain("Synthetic Lab Report 1");
    expect(keyTasks).not.toContain("Nothing outstanding");
  });
});

// #145 FILES-12: folder errors render inside the dialog (above its backdrop), not as a page toast behind it.
it("ProjectDialog shows a folder file error inside the dialog", () => {
  const html = renderToStaticMarkup(createElement(ProjectDialog, {
    open: true, initial: { name: "Synthetic folder", instructions: "" }, files: [], onClose: noop, onSave: async () => {},
    onUpload: noop, error: "Synthetic_essay.doc: Old Word files (.doc) aren't supported. Save it as .docx or PDF.",
  })).replace(/&#x27;/g, "'");
  const dialog = html.slice(html.indexOf("<dialog"), html.indexOf("</dialog>"));
  expect(dialog).toContain('role="alert"');
  expect(dialog).toContain("Old Word files (.doc) aren't supported.");
});

// #146 PR 4a: one New course button, four course tabs, phone month view, course colour only on calendar events.
type Node = { type?: unknown; props?: Record<string, unknown> } | Node[] | string | number | null | undefined | boolean;
/** Calls CourseHub inside a probe component so its hooks run, then returns the element tree it rendered. */
function hubTree(props: Record<string, unknown>) {
  let tree: Node = null;
  function Probe() { tree = (CourseHub as unknown as (p: unknown) => Node)(props); return null; }
  renderToStaticMarkup(createElement(Probe));
  return tree;
}
function walk(node: Node, visit: (n: { type?: unknown; props?: Record<string, unknown> }) => void) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) { node.forEach(n => walk(n, visit)); return; }
  visit(node);
  walk(node.props?.children as Node, visit);
}
const withWork = (): Course => ({
  ...course("c5", "Synthetic Chemistry 1301"),
  course_data: { name: "Synthetic Chemistry 1301", term: "Fall 2026", instructor: "", schedule: "", officeHours: "",
    items: [{ id: "i5", title: "Synthetic Lab Report 2", kind: "assignment", due: "2099-01-10", weight: "10%", details: "", sourceId: null, status: "todo" }] },
});
const baseProps = (over: Record<string, unknown> = {}) => ({
  courses: [], course: null, files: [], chats: [], item: null, tab: "Overview", ai: "openai", loading: false,
  detailLoading: false, detailError: false, busy: false, active: true, userId: "synthetic-user", uploading: [],
  onPick: noop, onTab: noop, onItem: noop, onAi: noop, onChat: noop, onLaunch: noop, onImport: noop,
  onEdit: noop, onUpload: noop, onOpenFile: noop, onRemoveFile: noop, onSource: noop, onChatsChanged: noop,
  onStatus: noop, onCourse: noop, onRetryDetails: noop, onDeleteCourse: async () => {}, archived: [], onArchiveCourse: async () => {}, ...over,
});

describe("One way to create a course", () => {
  const createLabels = (html: string) => buttonLabels(html).filter(l => /create|new course|syllabus/i.test(l) && !/revis/i.test(l));
  const archivedOnly = { archived: [{ ...course("a1", "Synthetic Old Term 1000"), archived_at: "2026-11-20T12:00:00Z" }] };
  for (const view of ["home", "week", "library"] as const) {
    for (const [name, list, extra] of [["courses", [course("c1", "Synthetic Biology 1001")], {}], ["no courses", [], {}], ["archived only", [], archivedOnly]] as const) {
      it(`shows exactly one New course button (${view}, ${name})`, () => {
        expect(createLabels(render([...list], { initialView: view, ...extra }))).toEqual(["New course"]);
      });
    }
  }
  it("New course opens the dialog without a course, so it offers both syllabus upload and manual entry", () => {
    const calls: unknown[][] = [];
    walk(hubTree(baseProps({ onImport: (...a: unknown[]) => calls.push(a) })), n => { if (n.type === "button" && n.props?.className === "hub-new") (n.props.onClick as () => void)(); });
    expect(calls).toEqual([[]]);
  });
});

describe("Course tabs (#145 COURSE-4)", () => {
  it("shows Overview, Assignments, Quiz and Details in order and marks the current tab", () => {
    const c = course("c1", "Synthetic Biology 1001");
    const html = render([c], { selected: c });
    const nav = html.slice(html.indexOf('<nav class="hub-tabs"'), html.indexOf("</nav>", html.indexOf('<nav class="hub-tabs"')));
    expect(buttonLabels(nav)).toEqual(["Overview", "Assignments", "Quiz", "Details"]);
    expect(nav).toMatch(/aria-current="page"[^>]*>.*Overview/);
    expect(nav.match(/aria-current/g)).toHaveLength(1);
    expect(nav).not.toContain("hub-grow");
  });

  it("sends each tab press to the tab with the same name", () => {
    const c = course("c1", "Synthetic Biology 1001"), tabs: string[] = [];
    walk(hubTree(baseProps({ courses: [c], course: c, onTab: (t: string) => tabs.push(t) })), n => {
      if (n.type === "nav" && n.props?.className === "hub-tabs") walk(n.props.children as Node, b => { if (b.type === "button") (b.props?.onClick as () => void)(); });
    });
    expect(tabs).toEqual(["Overview", "Assignments", "Quiz", "Details"]);
  });

  it("opens Assignments from a task row and from View all", () => {
    const c = withWork(), tabs: string[] = [], items: unknown[] = [];
    walk(hubTree(baseProps({ courses: [c], course: c, onTab: (t: string) => tabs.push(t), onItem: (i: unknown) => items.push(i) })), n => {
      if (typeof n.type === "function" && n.type.name === "TaskRow") (n.props?.onOpen as () => void)();
      if (n.type === "button" && n.props?.children === "View all →") (n.props.onClick as () => void)();
    });
    expect(tabs.length).toBeGreaterThan(1);
    expect(new Set(tabs)).toEqual(new Set(["Assignments"]));
    expect(items).toContainEqual(expect.objectContaining({ id: "i5" }));
  });

  it("names the assignment back link and list Assignments", () => {
    const c = withWork();
    const list = main(renderToStaticMarkup(createElement(CourseHub, baseProps({ courses: [c], course: c, tab: "Assignments" }) as never)));
    expect(list).toContain("<h2>Assignments</h2>");
    expect(list).not.toContain("Graded Sections");
  });
});

describe("Course colour only on calendar events", () => {
  it("adds no course colour to the hub, cards, heading or badges", () => {
    const c = withWork();
    for (const html of [render([c], { initialView: "library" }), render([c], { selected: c })]) {
      const outsideCalendar = html.replace(/<section class="workspace-calendar[\s\S]*?<\/section>/, "");
      expect(outsideCalendar).not.toContain("--course-color");
      expect(outsideCalendar).not.toContain("--viz-");
    }
  });
});

// #146 PR 4a, tester bug 5: a task row read "Assignment Assignment" (badge, then the kind again).
describe("Task row", () => {
  const c = course("c1", "Synthetic Biology 1001");
  const row = (item: Partial<import("@/lib/courses/types").CourseItem>, showCourse = false) => renderToStaticMarkup(createElement(TaskRow, {
    course: c, showCourse, onOpen: noop,
    item: { title: "Synthetic Lab 1", kind: "assignment", due: null, weight: "", details: "", sourceId: null, status: "todo", ...item },
  })).replace(/<[^>]+>/g, " ");
  const count = (text: string, word: RegExp) => text.match(word)?.length ?? 0;

  it("names the type once", () => {
    expect(count(row({}), /assignment/gi)).toBe(1);
    expect(count(row({ kind: "exam" }), /exam/gi)).toBe(1);
    expect(count(row({ kind: "assignment", eventType: "assignment", weight: "10%" }), /assignment/gi)).toBe(1);
    expect(row({ weight: "10%" })).toContain("10%");
  });

  it("adds the kind when the badge is a more specific type", () => {
    const text = row({ kind: "exam", eventType: "midterm" });
    expect(text).toContain("midterm");
    expect(count(text, /exam/gi)).toBe(1);
  });

  it("shows the course name on the dashboard", () => {
    const text = row({ weight: "15%" }, true);
    expect(text).toContain("Synthetic Biology 1001 · 15%");
    expect(count(text, /assignment/gi)).toBe(1);
  });
});
