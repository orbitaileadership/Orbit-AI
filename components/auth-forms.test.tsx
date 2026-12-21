// Each step of the sign-in and sign-up forms must mount fresh inputs (#145 CHAT-7 round 1). The forms submit without
// React's reset, so an unkeyed form would reuse the password input as the code input and keep the typed password.
import { isValidElement, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ state: { step: "details", email: "" } as { step: string; email: string } }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useActionState: () => [hooks.state, () => {}, false],
    useState: (initial: unknown) => [initial, () => {}],
  };
});
vi.mock("@/app/login/actions", () => ({ signInAction: async () => hooks.state }));
vi.mock("@/app/signup/actions", () => ({ signUpAction: async () => hooks.state }));

const { LoginForm } = await import("@/app/login/login-form");
const { SignUpForm } = await import("@/app/signup/signup-form");

function rootKey(render: () => unknown, step: string) {
  hooks.state = { step, email: "student@example.com" };
  const root = render();
  expect(isValidElement(root)).toBe(true);
  expect((root as ReactElement).type).toBe("form");
  return (root as ReactElement).key;
}

describe("auth form steps mount fresh inputs", () => {
  it("keys the sign-in credentials and code forms differently", () => {
    const credentials = rootKey(() => LoginForm({}), "credentials");
    const verify = rootKey(() => LoginForm({}), "verify");
    expect(credentials).not.toBeNull();
    expect(verify).not.toBeNull();
    expect(credentials).not.toBe(verify);
  });

  it("keys the sign-up details and code forms differently", () => {
    const details = rootKey(() => SignUpForm({ school: "other" }), "details");
    const verify = rootKey(() => SignUpForm({ school: "other" }), "verify");
    expect(details).not.toBeNull();
    expect(verify).not.toBeNull();
    expect(details).not.toBe(verify);
  });
});
