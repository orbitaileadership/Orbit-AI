import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// #146 PR 11 changed only how sign-in looks. These pin the form contract the server action reads (app/login/actions.ts).
const h = vi.hoisted(() => ({ state: null as unknown, initial: null as unknown, action: null as unknown }));
vi.mock("./actions", () => ({ signInAction: vi.fn() }));
vi.mock("react", async (original) => {
  const actual = await original<typeof import("react")>();
  return { ...actual, useActionState: (action: unknown, initial: unknown) => { h.action = action; h.initial = initial; return [h.state ?? initial, vi.fn(), false]; } };
});
import { LoginForm } from "./login-form";
import { signInAction } from "./actions";

const attrs = (tag: string) => Object.fromEntries([...tag.matchAll(/([a-zA-Z-]+)(?:="([^"]*)")?/g)].slice(1).map((m) => [m[1], m[2] ?? ""]));
const inputs = (html: string) => [...html.matchAll(/<input[^>]*>/g)].map((m) => attrs(m[0]));
const intents = (html: string) => [...html.matchAll(/<button[^>]*>/g)].map((m) => attrs(m[0])).map((b) => [b.name, b.value, "formNoValidate" in b]);
const render = (props: Parameters<typeof LoginForm>[0] = {}) => renderToStaticMarkup(createElement(LoginForm, props));

beforeEach(() => { h.state = null; });
afterEach(() => { vi.unstubAllGlobals(); });

describe("login form", () => {
  it("posts email, password and intent=signin to signInAction", async () => {
    const html = render();
    // #145 PR 5d wraps the action (keepFormOnFailure); it must still hand the form data to signInAction.
    const data = new FormData();
    const answer = { step: "verify" as const, email: "student@example.com" };
    vi.mocked(signInAction).mockResolvedValueOnce(answer);
    vi.stubGlobal("HTMLInputElement", class {}); // the wrapper's password check runs in the browser only
    await expect((h.action as (prev: unknown, data: FormData) => Promise<unknown>)(h.initial, data)).resolves.toBe(answer);
    expect(signInAction).toHaveBeenCalledWith(h.initial, data);
    expect(h.initial).toEqual({ step: "credentials", email: "", message: undefined });
    expect(inputs(html)).toEqual([
      { id: "email", name: "email", class: expect.any(String), type: "email", required: "", autoComplete: "email", inputMode: "email", placeholder: "you@example.com", value: "" },
      { id: "password", name: "password", class: expect.any(String), type: "password", required: "", autoComplete: "current-password" },
    ]);
    expect(intents(html)).toEqual([["intent", "signin", false]]);
    expect(html).toContain('<label for="email"');
    expect(html).toContain('<label for="password"');
    expect(html).toContain('href="/reset"');
  });

  it("shows a callback notice as a status message", () => {
    const html = render({ initialMessage: "That link expired or was already used. Sign in with your password instead." });
    expect(html).toMatch(/role="status"[^>]*>That link expired/);
  });

  it("verify step keeps the hidden email, the code field and the verify/resend/back intents", () => {
    h.state = { step: "verify", email: "student@example.com", error: "That code didn't work." };
    const html = render();
    expect(inputs(html)).toEqual([
      { type: "hidden", name: "email", value: "student@example.com" },
      { id: "code", name: "code", class: expect.any(String), required: "", autoComplete: "one-time-code", inputMode: "numeric", maxLength: "10", placeholder: "123456", autofocus: "" },
    ]);
    expect(intents(html)).toEqual([["intent", "verify", false], ["intent", "resend", true], ["intent", "back", true]]);
    expect(html).toMatch(/role="alert"[^>]*>That code didn&#x27;t work\./);
  });
});
