import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Waitlist page (#146 PR 11): new pitch, same redirects, only the signed-in student's own email.
const h = vi.hoisted(() => ({ access: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getUserAccess: h.access }));
vi.mock("../login/actions", () => ({ signOut: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`redirect:${path}`); } }));
import WaitlistPage from "./page";

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ");
beforeEach(() => h.access.mockReset());

describe("waitlist page", () => {
  it("sends signed-out visitors to /login and students with access home", async () => {
    h.access.mockResolvedValue(null);
    await expect(WaitlistPage()).rejects.toThrow("redirect:/login");
    h.access.mockResolvedValue({ access: "app", user: { id: "synthetic", email: "synthetic@example.com", created_at: "2026-12-01T12:00:00Z" } });
    await expect(WaitlistPage()).rejects.toThrow("redirect:/");
  });

  it("uses the Orbit pitch and shows the student's email and joined date", async () => {
    h.access.mockResolvedValue({ access: "waitlist", user: { id: "synthetic", email: "synthetic.student@example.com", created_at: "2026-12-01T12:00:00Z" } });
    const t = text(renderToStaticMarkup(await WaitlistPage()));
    expect(t).toContain("Orbit is one AI for school that works with AIs from OpenAI, Anthropic, Google and xAI");
    expect(t).toContain("opening access school by school");
    for (const old of ["GPT", "Claude", "Gemini", "Grok"]) expect(t, old).not.toContain(old);
    expect(t).toContain("We'll email synthetic.student@example.com as soon as your spot opens.");
    expect(t).toContain("Joined December 1, 2026");
    expect(t).toContain("isn't affiliated with or endorsed by OpenAI, Anthropic, Google or xAI");
    expect(t).toContain("Sign out");
  });
});
