import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PASSWORD_MIN } from "@/lib/auth/password";

// #146 PR 11 changed only how password reset looks. These pin the form contract app/reset/actions.ts reads.
const h = vi.hoisted(() => ({ state: null as unknown, initial: null as unknown, action: null as unknown }));
vi.mock("./actions", () => ({ resetAction: vi.fn() }));
vi.mock("react", async (original) => {
  const actual = await original<typeof import("react")>();
  return { ...actual, useActionState: (action: unknown, initial: unknown) => { h.action = action; h.initial = initial; return [h.state ?? initial, vi.fn(), false]; } };
});
import { ResetForm } from "./reset-form";
import { resetAction } from "./actions";

const attrs = (tag: string) => Object.fromEntries([...tag.matchAll(/([a-zA-Z-]+)(?:="([^"]*)")?/g)].slice(1).map((m) => [m[1], m[2] ?? ""]));
const inputs = (html: string) => [...html.matchAll(/<input[^>]*>/g)].map((m) => attrs(m[0]));
const submits = (html: string) => [...html.matchAll(/<button[^>]*>/g)].map((m) => attrs(m[0])).map((b) => [b.name, b.value, "formNoValidate" in b]);
const render = () => renderToStaticMarkup(createElement(ResetForm));

beforeEach(() => { h.state = null; });

describe("reset form", () => {
  it("email step posts email and intent=send to resetAction", () => {
    const html = render();
    expect(h.action).toBe(resetAction);
    expect(h.initial).toEqual({ step: "email", email: "" });
    expect(inputs(html)).toEqual([
      { id: "email", name: "email", class: expect.any(String), type: "email", required: "", autoComplete: "email", inputMode: "email", placeholder: "you@example.com", value: "" },
    ]);
    expect(submits(html)).toEqual([["intent", "send", false]]);
    expect(html).toContain('<label for="email"');
  });

  it("code step keeps the hidden email, code, new password fields and reset/send/back", () => {
    h.state = { step: "code", email: "student@example.com", message: "Check your email." };
    const html = render();
    const min = String(PASSWORD_MIN);
    expect(inputs(html)).toEqual([
      { type: "hidden", name: "email", value: "student@example.com" },
      // No `required` on the code field: unchanged from main (the action checks it).
      { id: "code", name: "code", class: expect.any(String), autoComplete: "one-time-code", inputMode: "numeric", maxLength: "10", placeholder: "123456", autofocus: "" },
      { id: "password", name: "password", class: expect.any(String), "aria-describedby": "password-hint", type: "password", required: "", autoComplete: "new-password", minLength: min },
      { id: "confirm", name: "confirm", class: expect.any(String), type: "password", required: "", autoComplete: "new-password", minLength: min },
    ]);
    expect(submits(html)).toEqual([["intent", "reset", false], ["intent", "send", true], ["intent", "back", true]]);
    for (const id of ["code", "password", "confirm"]) expect(html).toContain(`<label for="${id}"`);
    expect(html).toMatch(/role="status"[^>]*>Check your email\./);
  });
});
