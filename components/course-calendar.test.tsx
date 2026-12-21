import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Course } from "@/lib/courses/types";
import { DayEvents, EventChip, MONTH_DOTS, PhoneMonthDay, monthDayLabel, type Entry } from "./course-calendar";

const noop = () => {};
const course: Course = { id: "c1", name: "Synthetic Biology 1001", instructions: "", syllabus_id: null, updated_at: "2026-09-01T00:00:00Z", course_data: null };
const entry = (n: number, patch: Partial<Entry["event"]> = {}): Entry => ({ course, event: { id: `e${n}`, course_id: "c1", title: `Synthetic lab meeting number ${n} with a long title`, start_value: "2026-03-03", end_value: "2026-03-04", all_day: true, time_zone: "UTC", location: "", meeting_url: "", notes: "", version: 1, ...patch } });
const day = (count: number) => renderToStaticMarkup(createElement(PhoneMonthDay, { day: "2026-03-03", entries: Array.from({ length: count }, (_, n) => entry(n)), today: false, otherMonth: false, picked: false, onPick: noop }));

// #146 PR 4a: phone month view shows dots and a count; pressing a day lists its full titles.
describe("Phone month day", () => {
  it("shows no dots or count on a day without events, and says so in its name", () => {
    const html = day(0);
    expect(html).not.toContain("calendar-dots");
    expect(html).not.toContain("calendar-day-count");
    expect(html).toContain(`aria-label="${monthDayLabel("2026-03-03", 0)}"`);
    expect(monthDayLabel("2026-03-03", 0)).toMatch(/Tuesday.*March 3.*, no events$/);
  });

  it("shows one dot and 1 for one event, never a title", () => {
    const html = day(1);
    expect(html.match(/<span style=/g)).toHaveLength(1);
    expect(html).toContain('<span class="calendar-day-count" aria-hidden="true">1</span>');
    expect(html).not.toContain("Synthetic lab meeting");
    expect(monthDayLabel("2026-03-03", 1)).toMatch(/, 1 event$/);
  });

  it("caps the dots but keeps the exact count", () => {
    const html = day(6);
    expect(html.match(/<span style=/g)).toHaveLength(MONTH_DOTS);
    expect(html).toContain('<span class="calendar-day-count" aria-hidden="true">6</span>');
    expect(html).toContain(`aria-label="${monthDayLabel("2026-03-03", 6)}"`);
    expect(monthDayLabel("2026-03-03", 6)).toMatch(/Tuesday.*March 3.*, 6 events$/);
    expect(html).toMatch(/<span class="calendar-dots" aria-hidden="true">/);
  });
});

describe("Day list", () => {
  it("lists full titles with the course and time, each opening its event", () => {
    const opened: string[] = [];
    const list = [entry(1), entry(2, { all_day: false, start_value: "2026-03-03T14:00:00.000Z", end_value: "2026-03-03T15:00:00.000Z" })];
    const html = renderToStaticMarkup(createElement(DayEvents, { day: "2026-03-03", entries: list, onOpen: e => opened.push(e.event.id), onAdd: noop, onDayView: noop }));
    expect(html).toContain("Synthetic lab meeting number 1 with a long title");
    expect(html).toContain("Synthetic Biology 1001 · All day");
    expect(html).toMatch(/Synthetic Biology 1001 · \d{1,2}:00\s?[AP]M – \d{1,2}:00\s?[AP]M/);
    expect(html.match(/workspace-event is-full/g)).toHaveLength(2);
    expect(html).toContain("Add event on this day");
    const chip = EventChip({ entry: list[1], full: true, onOpen: () => opened.push("e2") }) as unknown as { props: { onClick: () => void } };
    chip.props.onClick();
    expect(opened).toEqual(["e2"]);
  });

  it("still offers adding an event and the day view on an empty day", () => {
    const html = renderToStaticMarkup(createElement(DayEvents, { day: "2026-03-05", entries: [], onOpen: noop, onAdd: noop, onDayView: noop }));
    expect(html).toContain("No events on this day.");
    expect(html).toContain("Add event on this day");
    expect(html).toContain("Open day view");
  });

  it("names the course in text on every event chip", () => {
    const html = renderToStaticMarkup(createElement(EventChip, { entry: entry(3), onOpen: noop }));
    expect(html).toContain("<small>Synthetic Biology 1001</small>");
    expect(html).toContain("--course-color");
  });
});
