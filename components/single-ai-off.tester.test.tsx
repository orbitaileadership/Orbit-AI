// #146 PR 10, student-tester round 1: what a student can still reach in Orbit with the four separate chats switched off.
// Static renders only (the repository has no DOM test environment); every render passes singleAI explicitly.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/app/login/actions", () => ({ signOut: vi.fn() }));

import { OrbitChat } from "./orbit-chat";

// A stand-in for the app's AccountMenu (Settings, Sign out): compact in the desktop rail, full in the phone sidebar.
const account = (compact: boolean) => createElement("span", { "data-account": compact ? "compact" : "full" }, "student1@example.test");
const render = (singleAI: boolean) =>
  renderToStaticMarkup(createElement(OrbitChat, { userId: "u", onSelectProvider: vi.fn(), account, singleAI }));
/** The class of the element that directly wraps each account menu in the markup. */
const accountWrappers = (html: string) => [...html.matchAll(/<(\w+) class="([^"]*)"[^>]*><span data-account="(compact|full)"/g)].map(m => m[2]);

describe("account menu (Settings, Sign out) in Orbit", () => {
  it("is reachable on a computer with the switch on (the rail holds it)", () => {
    const html = render(true);
    expect(html).toContain('data-account="compact"');
  });

  it("is still reachable on a computer with the switch off, not only in the phone sidebar", () => {
    // With the rail gone, the only account menu left sits in a `md:hidden` wrapper, so at 768px and wider a student
    // has no visible Settings or Sign out (found in the browser at 1280×800 and 768×800).
    const html = render(false);
    expect(html).toContain("data-account");
    expect(accountWrappers(html).some(cls => !cls.split(/\s+/).includes("md:hidden"))).toBe(true);
  });
});
