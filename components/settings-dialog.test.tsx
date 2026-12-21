import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { revealFocused, SettingsDialog, settingsFocusTarget, type SettingsTab } from "./settings-dialog";

// #146 PR 4b round 1: Settings wording, closed sections, focus return and the phone strip. Synthetic data only;
// vitest has no DOM, so the focus helpers are tested with plain objects and the tabs as rendered markup.

const render = (tab: SettingsTab, courses: { id: string; name: string; instructions: string }[] = []) =>
  renderToStaticMarkup(<SettingsDialog open={false} tab={tab} onClose={() => {}} email="student@example.test" appName="Orbit"
    courses={courses} onOpenCourse={() => {}} onPlugins={() => {}} />);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("Folders tab (problem 1)", () => {
  it("says it lists folders and points to New folder under Folders in the sidebar", () => {
    const t = text(render("courses"));
    expect(t).toContain("Folder instructions");
    expect(t).toContain("Each folder has its own instructions");
    expect(t).toContain("No folders in Orbit yet. To add one, open Folders in the sidebar and choose New folder.");
    expect(t).not.toContain("New course");
    expect(t).not.toContain("Course instructions");
  });

  it("names the strip entry Folders and still finds it when searching for course", () => {
    const html = render("courses");
    expect(html).toMatch(/aria-current="page"[^>]*>.*?Folders<\/button>/);
    const src = readFileSync(new URL("./settings-dialog.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/key: "courses", label: "Folders", keywords: "[^"]*\bcourse\b/);
  });

  it("lists each folder with its Edit button", () => {
    const t = text(render("courses", [{ id: "f1", name: "Synthetic folder", instructions: "" }]));
    expect(t).toContain("Synthetic folder");
    expect(t).toContain("No instructions");
    expect(render("courses", [{ id: "f1", name: "Synthetic folder", instructions: "" }])).toContain('aria-label="Edit Synthetic folder"');
  });
});

describe("Billing with the prices section closed (problems 2 and 5)", () => {
  const billing = () => {
    const html = render("billing");
    const closed = html.replace(/<details[\s\S]*?<\/details>/g, (d) => d.match(/<summary[\s\S]*?<\/summary>/)?.[0] ?? "");
    return { html, visible: text(closed) };
  };

  it("doesn't refer to a second plan that is hidden", () => {
    const { visible } = billing();
    expect(visible).not.toMatch(/\bBoth plans\b/);
    expect(visible).toContain("Every paid plan includes");
    expect(visible).toContain("Free trial:");
    expect(visible).toContain("Paid plans aren't available yet, so you won't be charged.");
  });

  it("keeps the yearly and Regular prices inside the section, and Coming soon disabled", () => {
    const { html } = billing();
    const details = html.match(/<details[\s\S]*?<\/details>/)?.[0] ?? "";
    expect(text(details)).toContain("Student yearly:");
    expect(text(details)).toContain("Regular:");
    expect(html).toMatch(/<button type="button" disabled=""[^>]*title="Payments aren&#x27;t turned on yet"[^>]*>Coming soon<\/button>/);
  });

  it("shows a disclosure marker on both closed sections, keeping the 44px summary", () => {
    const summary = billing().html.match(/<summary[\s\S]*?<\/summary>/)?.[0] ?? "";
    expect(summary).toContain("min-h-11");
    expect(summary).toMatch(/<svg[^>]*aria-hidden="true"[^>]*group-open\/prices:rotate-90/);
    // The Usage section only renders with live usage data, so check its markup in the source.
    const src = readFileSync(new URL("./settings-dialog.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/<details className="group\/budget[^>]*>\s*<summary[^>]*min-h-11[^>]*>\{chevron\("group-open\/budget:rotate-90"\)\}How your budget works/);
  });
});

describe("focus after Settings closes (problem 3)", () => {
  const view = { innerWidth: 375, innerHeight: 812 };
  const box = (left: number, top = 10, width = 40, height = 40) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const el = (connected = true, rect: ReturnType<typeof box> | null = box(10)) =>
    ({ isConnected: connected, getBoundingClientRect: () => rect ?? box(0, 0, 0, 0), focus: vi.fn() });
  // querySelectorAll by selector: the "Open menu" button(s) and the account menu button(s).
  const doc = (body: object, menus: object[], openMenu: object[] = []) =>
    ({ body, querySelectorAll: (sel: string) => (sel.includes("Open menu") ? openMenu : menus) }) as never;

  it("returns to the opener when it is still on the page and on screen", () => {
    const opener = el();
    expect(settingsFocusTarget(opener as never, doc({}, [el()]), view)).toBe(opener);
  });

  it("falls back to the visible account menu button when the opener (a menu item) is gone", () => {
    const hidden = el(true, null), shown = el();
    expect(settingsFocusTarget(el(false) as never, doc({}, [hidden, shown]), view)).toBe(shown);
    const body = el();
    expect(settingsFocusTarget(body as never, doc(body, [shown]), view)).toBe(shown);
    expect(settingsFocusTarget(null, doc({}, []), view)).toBeNull();
  });

  it("skips an off-screen opener and off-screen account button (phone sidebar slid away) for the visible Open menu button", () => {
    const opener = el(true, box(-276)), account = el(true, box(-276, 760)), openMenu = el(true, box(16, 12));
    const hiddenOpenMenu = el(true, null); // the md:hidden copy on desktop
    expect(settingsFocusTarget(opener as never, doc({}, [account], [hiddenOpenMenu, openMenu]), view)).toBe(openMenu);
    // No visible Open menu button and the account button off screen too: nothing on screen to focus.
    expect(settingsFocusTarget(opener as never, doc({}, [account], [hiddenOpenMenu]), view)).toBeNull();
    // Below or right of the viewport counts as off screen as well.
    expect(settingsFocusTarget(el(true, box(10, 900)) as never, doc({}, [el(true, box(400))]), view)).toBeNull();
  });

  it("prefers the Open menu button over the account button when the opener is off screen", () => {
    const account = el(), openMenu = el(true, box(16, 12));
    expect(settingsFocusTarget(el(true, box(-276)) as never, doc({}, [account], [openMenu]), view)).toBe(openMenu);
  });

  it("marks the account menu button so Settings can find it", () => {
    const src = readFileSync(new URL("./account-menu.tsx", import.meta.url), "utf8");
    expect(src).toContain("data-account-menu");
    expect(src).toMatch(/setOpen\(false\); button\.current\?\.focus\(\); onSettings\(\);/);
  });
});

describe("phone strip (problem 6)", () => {
  it("scrolls a focused item fully into view with nearest/nearest", () => {
    const item = { scrollIntoView: vi.fn() };
    revealFocused(item as never, {} as never);
    expect(item.scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
  });

  it("ignores focus on the strip itself", () => {
    const strip = { scrollIntoView: vi.fn() };
    revealFocused(strip as never, strip as never);
    expect(strip.scrollIntoView).not.toHaveBeenCalled();
  });
});
