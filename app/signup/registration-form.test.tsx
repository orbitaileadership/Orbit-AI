import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INSTITUTIONS } from "@/config/institutions";
import { PASSWORD_MIN } from "@/lib/auth/password";

// #146 PR 11 changed only how sign-up looks, plus the Other school hint. These pin the form contract the server action
// reads (app/signup/actions.ts) and check the hint matches the email mode the server page passes in.
const h = vi.hoisted(() => ({ school: "", state: null as unknown, initial: null as unknown, action: null as unknown, eligible: vi.fn() }));
vi.mock("./actions", () => ({ signUpAction: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getEligibleUser: h.eligible }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`redirect:${path}`); } }));
vi.mock("react", async (original) => {
  const actual = await original<typeof import("react")>();
  return {
    ...actual,
    useState: (init: unknown) => (init === "" ? [h.school, vi.fn()] : actual.useState(init)),
    useActionState: (action: unknown, initial: unknown) => { h.action = action; h.initial = initial; return [h.state ?? initial, vi.fn(), false]; },
  };
});
import { RegistrationForm } from "./registration-form";
import { SignUpForm } from "./signup-form";
import { signUpAction } from "./actions";
import SignUpPage from "./page";

const attrs = (tag: string) => Object.fromEntries([...tag.matchAll(/([a-zA-Z-]+)(?:="([^"]*)")?/g)].slice(1).map((m) => [m[1], m[2] ?? ""]));
const inputs = (html: string) => [...html.matchAll(/<input[^>]*>/g)].map((m) => attrs(m[0]));
const submits = (html: string) => [...html.matchAll(/<button[^>]*>/g)].map((m) => attrs(m[0])).filter((b) => b.type === "submit").map((b) => [b.name, b.value, "formNoValidate" in b]);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ");
const render = (props: Parameters<typeof RegistrationForm>[0] = {}) => renderToStaticMarkup(createElement(RegistrationForm, props));
const western = INSTITUTIONS.find((s) => s.id === "western")!;

beforeEach(() => { h.school = ""; h.state = null; });
afterEach(() => vi.unstubAllEnvs());

describe("school picker", () => {
  it("is a named radio group with every school and Other school, names at full size", () => {
    const html = render();
    expect(html).toContain('role="radiogroup" aria-label="School"');
    const radios = [...html.matchAll(/<button[^>]*role="radio"[^>]*>([\s\S]*?)<\/button>/g)];
    expect(radios.map((r) => text(r[1]).trim())).toEqual([...INSTITUTIONS.map((s) => s.name), "Other school"]);
    expect(radios.every((r) => /aria-checked="false"/.test(r[0]))).toBe(true);
    expect(html).not.toMatch(/text-\[1[01]px\]|line-clamp/);
    expect(text(html)).toContain("Orbit AI isn’t affiliated with or endorsed by these schools.");
  });

  it("marks the picked school as checked", () => {
    h.school = "other";
    expect(render()).toMatch(/aria-checked="true"[^>]*>[\s\S]*?Other school/);
  });
});

describe("email hint", () => {
  it("Other school: any email by default", () => {
    h.school = "other";
    const t = text(render({ schoolEmailsOnly: false }));
    expect(t).toContain("Sign up with any email address and we’ll email you a code to confirm it.");
    expect(t).not.toContain("school email from any university or college");
  });

  it("Other school: a school email from any university or college when school emails only is on", () => {
    h.school = "other";
    const t = text(render({ schoolEmailsOnly: true }));
    expect(t).toContain("Use a school email from any university or college.");
    expect(t).not.toContain("any email address");
  });

  it("a listed school always asks for that school's email, in both modes", () => {
    h.school = "western";
    for (const mode of [false, true]) {
      const t = text(render({ schoolEmailsOnly: mode }));
      expect(t).toContain(`Create your account with your ${western.name} email (@${western.domains.join(" or @")}).`);
    }
  });

  it("the server page reads SCHOOL_EMAILS_ONLY and passes it down", async () => {
    h.eligible.mockResolvedValue(null);
    const formProps = async () => {
      const page = await SignUpPage();
      const children = [page.props.children].flat() as { type: unknown; props: { schoolEmailsOnly?: boolean } }[];
      return children.find((c) => c?.type === RegistrationForm)!.props;
    };
    vi.stubEnv("SCHOOL_EMAILS_ONLY", "on");
    expect(await formProps()).toEqual({ schoolEmailsOnly: true });
    vi.stubEnv("SCHOOL_EMAILS_ONLY", "");
    expect(await formProps()).toEqual({ schoolEmailsOnly: false });
  });

  it("still sends a signed-in eligible student home", async () => {
    h.eligible.mockResolvedValue({ id: "synthetic" });
    await expect(SignUpPage()).rejects.toThrow("redirect:/");
  });
});

describe("sign-up form contract", () => {
  const form = (school = "western") => renderToStaticMarkup(createElement(SignUpForm, { school, name: western.name, domain: western.domains[0] }));

  it("details step posts institution, email, password, confirm and intent=signup to signUpAction", async () => {
    const html = form();
    // #145 PR 5d wraps the action (keepFormOnFailure); it must still hand the form data to signUpAction.
    const data = new FormData();
    const answer = { step: "verify" as const, email: "student@uwo.ca" };
    vi.mocked(signUpAction).mockResolvedValueOnce(answer);
    await expect((h.action as (prev: unknown, data: FormData) => Promise<unknown>)(h.initial, data)).resolves.toBe(answer);
    expect(signUpAction).toHaveBeenCalledWith(h.initial, data);
    expect(h.initial).toEqual({ step: "details", email: "" });
    const min = String(PASSWORD_MIN);
    expect(inputs(html)).toEqual([
      { type: "hidden", name: "institution", value: "western" },
      { id: "email", name: "email", class: expect.any(String), type: "email", required: "", autoComplete: "email", inputMode: "email", placeholder: "you@uwo.ca", value: "" },
      { id: "password", name: "password", class: expect.any(String), "aria-describedby": "password-hint", type: "password", required: "", autoComplete: "new-password", minLength: min },
      { id: "confirm", name: "confirm", class: expect.any(String), type: "password", required: "", autoComplete: "new-password", minLength: min },
    ]);
    expect(submits(html)).toEqual([["intent", "signup", false]]);
    expect(html).toContain('id="password-hint"');
    for (const id of ["email", "password", "confirm"]) expect(html).toContain(`<label for="${id}"`);
  });

  it("verify step keeps institution and email hidden, the code field and verify/resend/back", () => {
    h.state = { step: "verify", email: "student@uwo.ca", message: "We sent a code." };
    const html = form();
    expect(inputs(html)).toEqual([
      { type: "hidden", name: "institution", value: "western" },
      { type: "hidden", name: "email", value: "student@uwo.ca" },
      { id: "code", name: "code", class: expect.any(String), required: "", autoComplete: "one-time-code", inputMode: "numeric", maxLength: "10", placeholder: "123456", autofocus: "" },
    ]);
    expect(submits(html)).toEqual([["intent", "verify", false], ["intent", "resend", true], ["intent", "back", true]]);
    expect(html).toMatch(/role="status"[^>]*>We sent a code\./);
  });
});
