import { afterEach, describe, expect, it, vi } from "vitest";
import { notFound, redirect } from "next/navigation";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { keepFormOnFailure, unreachableState, type AuthFormState } from "./auth-action";

const ONLINE = "Orbit couldn’t be reached. Check your connection, then try again.";
const OFFLINE = "You’re offline. Reconnect, then try again.";
const SYNTHETIC_PASSWORD = "synthetic-Passw0rd";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

const failedFetch = async (): Promise<AuthFormState> => { throw new TypeError("Failed to fetch"); };

afterEach(() => vi.unstubAllGlobals());

describe("keepFormOnFailure", () => {
  it("turns a failed sign-in request into the connection message, keeping the step and the typed email", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    const answered = vi.fn();
    const run = keepFormOnFailure(failedFetch, answered);
    const next = await run(
      { step: "credentials", email: "" },
      form({ intent: "signin", email: "student@example.com", password: SYNTHETIC_PASSWORD }),
    );
    expect(next).toEqual({ step: "credentials", email: "student@example.com", error: ONLINE });
    expect(answered).not.toHaveBeenCalled();
  });

  it("says the student is offline when the browser knows it", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const next = await keepFormOnFailure(failedFetch)({ step: "details", email: "" }, form({ intent: "signup", email: "a@example.com" }));
    expect(next.error).toBe(OFFLINE);
  });

  it("keeps the same step and email on every code-step intent", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    for (const intent of ["verify", "resend", "back"]) {
      const next = await keepFormOnFailure(failedFetch)(
        { step: "verify", email: "a@example.com", message: "We sent a code to a@example.com." },
        form({ intent, email: "a@example.com", code: "123456" }),
      );
      expect(next).toEqual({ step: "verify", email: "a@example.com", error: ONLINE });
    }
  });

  it("puts only step, email and error in the failure state: no password, code or browser text", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    const next = await keepFormOnFailure(failedFetch)(
      { step: "details", email: "" },
      form({ intent: "signup", email: "a@example.com", password: SYNTHETIC_PASSWORD, confirm: SYNTHETIC_PASSWORD }),
    );
    expect(Object.keys(next).sort()).toEqual(["email", "error", "step"]);
    expect(JSON.stringify(next)).not.toContain(SYNTHETIC_PASSWORD);
    expect(JSON.stringify(next)).not.toContain("Failed to fetch");
  });

  it("rethrows a real redirect from a successful sign-in, so navigation still happens", async () => {
    const answered = vi.fn();
    const run = keepFormOnFailure(async (): Promise<AuthFormState> => redirect("/"), answered);
    const error = await run({ step: "credentials", email: "" }, form({ email: "a@example.com" })).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(isRedirectError(error)).toBe(true);
    expect((error as { digest: string }).digest).toContain(";/;");
    expect(answered).not.toHaveBeenCalled();
  });

  it("rethrows notFound()", async () => {
    const run = keepFormOnFailure(async (): Promise<AuthFormState> => notFound());
    await expect(run({ step: "credentials", email: "" }, form({}))).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_HTTP_ERROR_FALLBACK;404") });
  });

  it("passes a server-returned state through unchanged and reports it", async () => {
    const server: AuthFormState = { step: "credentials", email: "a@example.com", error: "Email or password is incorrect." };
    const action = vi.fn(async () => server);
    const answered = vi.fn();
    const data = form({ intent: "signin", email: "a@example.com", password: SYNTHETIC_PASSWORD });
    const next = await keepFormOnFailure(action, answered)({ step: "credentials", email: "" }, data);
    expect(next).toBe(server);
    expect(answered).toHaveBeenCalledWith(server);
    expect(action).toHaveBeenCalledTimes(1);
    expect(action).toHaveBeenCalledWith({ step: "credentials", email: "" }, data);
  });

  it("calls the action once per submit, including a retry after a failure", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    let fail = true;
    const action = vi.fn(async (): Promise<AuthFormState> => {
      if (fail) throw new TypeError("Failed to fetch");
      return { step: "verify", email: "a@example.com", message: "We sent a code to a@example.com." };
    });
    const run = keepFormOnFailure(action);
    const data = form({ intent: "signup", email: "a@example.com" });
    const first = await run({ step: "details", email: "" }, data);
    expect(first.error).toBe(ONLINE);
    fail = false;
    const second = await run(first, data);
    expect(second.step).toBe("verify");
    expect(action).toHaveBeenCalledTimes(2);
  });
});

describe("unreachableState", () => {
  it("falls back to the state's email when the form has none", () => {
    vi.stubGlobal("navigator", { onLine: true });
    expect(unreachableState({ step: "verify", email: "a@example.com" }, form({ intent: "back" }))).toEqual({
      step: "verify",
      email: "a@example.com",
      error: ONLINE,
    });
  });
});
