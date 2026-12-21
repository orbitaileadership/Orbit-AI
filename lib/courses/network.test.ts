import { afterEach, describe, expect, it, vi } from "vitest";
import { courseFetch, isSignedOut, reloadError, SignedOutError, SIGNED_OUT_EVENT, unreachableMessage, unsavedResult } from "./network";

afterEach(() => { vi.unstubAllGlobals(); });

// #145 COURSE-3, fixed for course and calendar saves in #146 PR 4a: never show the browser's "Failed to fetch".
describe("Course requests that never reach Orbit", () => {
  it("says nothing was saved when offline, instead of the browser's error", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(courseFetch("/api/courses", { method: "POST" }, unsavedResult("POST"))).rejects.toThrow("You’re offline, so nothing was saved. Reconnect, then try again.");
  });

  it("says Orbit couldn't be reached when the browser thinks it is online", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const error = await courseFetch("/api/course-calendar", { method: "PATCH" }, unsavedResult("PATCH")).then(() => new Error("resolved"), (e: Error) => e);
    expect(error.message).toBe("Orbit couldn’t be reached, so nothing was saved. Check your connection, then try again.");
    expect(error.message).not.toMatch(/fetch/i);
  });

  it("names deletes and leaves loads without a result", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(unreachableMessage(unsavedResult("DELETE"))).toBe("You’re offline, so nothing was deleted. Reconnect, then try again.");
    expect(unreachableMessage(unsavedResult("GET"))).toBe("You’re offline. Reconnect, then try again.");
    expect(unreachableMessage("the course was not deleted")).toBe("You’re offline, so the course was not deleted. Reconnect, then try again.");
  });

  it("passes a response through untouched, including server errors", async () => {
    const response = new Response("{}", { status: 409 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    await expect(courseFetch("/api/courses/c1", { method: "PATCH" }, "nothing was saved")).resolves.toBe(response);
  });
});

// #146 PR 4a tester bug R2-1: the reload after a failed save must not replace "…so nothing was saved…".
describe("Course list reload errors", () => {
  it("keeps a save error that is already showing", () => {
    expect(reloadError("You’re offline, so nothing was saved. Reconnect, then try again.", "You’re offline. Reconnect, then try again.")).toBe("You’re offline, so nothing was saved. Reconnect, then try again.");
  });

  it("shows the load message when no error is showing, as on a first load", () => {
    expect(reloadError("", "You’re offline. Reconnect, then try again.")).toBe("You’re offline. Reconnect, then try again.");
  });
});

// #145 COURSE-10: a signed-out course request goes to `/`, the same rule as chat's handleAuth.
describe("Signed-out course requests", () => {
  const response = (status: number, redirected = false) => ({ status, redirected });

  it("counts 401, 403 and a redirected response as signed out, and nothing else", () => {
    expect(isSignedOut(response(401))).toBe(true);
    expect(isSignedOut(response(403))).toBe(true);
    expect(isSignedOut(response(200, true))).toBe(true);
    for (const status of [200, 400, 404, 409, 429, 500, 503]) expect(isSignedOut(response(status)), String(status)).toBe(false);
  });

  it("asks the app to leave once and rejects without a message to show", async () => {
    const leave = vi.fn();
    vi.stubGlobal("window", new EventTarget());
    window.addEventListener(SIGNED_OUT_EVENT, leave);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "not_signed_in" }, { status: 401 })));
    const error = await courseFetch("/api/courses", undefined).then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(SignedOutError);
    expect((error as Error).message).toBe("");
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it("passes a 409 version conflict or a 500 back to the caller, and stays offline wording when offline", async () => {
    const leave = vi.fn();
    vi.stubGlobal("window", new EventTarget());
    window.addEventListener(SIGNED_OUT_EVENT, leave);
    for (const status of [400, 409, 500]) {
      const r = new Response("{}", { status });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(r));
      await expect(courseFetch("/api/courses/c1", { method: "PATCH" }, "nothing was saved")).resolves.toBe(r);
    }
    vi.stubGlobal("navigator", { onLine: false });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(courseFetch("/api/courses", undefined)).rejects.toThrow("You’re offline. Reconnect, then try again.");
    expect(leave).not.toHaveBeenCalled();
  });
});
