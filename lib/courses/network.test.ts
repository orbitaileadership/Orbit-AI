import { afterEach, describe, expect, it, vi } from "vitest";
import { courseFetch, reloadError, unreachableMessage, unsavedResult } from "./network";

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
