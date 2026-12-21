import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { INSTITUTIONS } from "@/config/institutions";
import { OrbitBackdrop } from "./brand";
import { AuthCard, Field, FormAlert, linkButtonClass, primaryButtonClass } from "./auth-ui";

// Shared look of login, sign-up, reset and waitlist (#146 PR 11): the home page pitch, labels, alerts and tap targets.
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const html = renderToStaticMarkup(<AuthCard title="Sign in" subtitle="Welcome back." footer="Footer">Form</AuthCard>);
const t = text(html);

describe("auth side panel", () => {
  it("uses the home page pitch, not the old one", () => {
    expect(t).toContain("Orbit is one AI for school that works with AIs from OpenAI, Anthropic, Google and xAI.");
    for (const old of ["Your AIs", "One place to learn", "ChatGPT", "Claude", "Gemini", "Grok"]) expect(t, old).not.toContain(old);
    expect(t).not.toMatch(/unlimited/i);
  });

  it("says Orbit isn't affiliated with the AI companies", () => {
    expect(t).toContain("Orbit AI isn't affiliated with or endorsed by OpenAI, Anthropic, Google or xAI.");
  });

  it("lists every school at full text size", () => {
    for (const s of INSTITUTIONS) expect(t).toContain(s.name);
    expect(html).not.toMatch(/text-\[1[0-5]px\]/);
  });

  it("keeps one h1 for the page title", () => {
    expect([...html.matchAll(/<h1/g)]).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Sign in<\/h1>/);
  });
});

describe("auth backdrop", () => {
  it("keeps the orbit rings but leaves the logo badges out, so none sit under text", () => {
    expect(html).toContain("orbit-glow");
    expect(html).toMatch(/<circle[^>]*r="44"/);
    expect(html).not.toContain("<image");
    expect(html).not.toMatch(/<circle[^>]*r="3\.8"/);
  });

  it("leaves the home page backdrop as it was (badges on by default)", () => {
    const home = renderToStaticMarkup(<OrbitBackdrop />);
    expect([...home.matchAll(/<circle[^>]*r="3\.8"/g)]).toHaveLength(4);
  });
});

describe("auth form parts", () => {
  it("labels each field and ties its hint", () => {
    const f = renderToStaticMarkup(createElement(Field, { label: "Password", id: "password", hint: "At least 8 characters." }));
    expect(f).toContain('<label for="password"');
    expect(f).toContain('aria-describedby="password-hint"');
    expect(f).toContain('id="password-hint"');
  });

  it("shows errors as alerts and messages as status", () => {
    expect(renderToStaticMarkup(createElement(FormAlert, { error: "Wrong password." }))).toMatch(/role="alert"[^>]*>Wrong password\./);
    expect(renderToStaticMarkup(createElement(FormAlert, { message: "Code sent." }))).toMatch(/role="status"[^>]*>Code sent\./);
    expect(renderToStaticMarkup(createElement(FormAlert, {}))).toBe("");
  });

  it("gives link buttons and buttons a 44px tap target", () => {
    expect(linkButtonClass).toContain("min-h-11");
    expect(primaryButtonClass).toContain("py-3");
  });
});
