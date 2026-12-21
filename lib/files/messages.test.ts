import { afterEach, describe, expect, it, vi } from "vitest";
import { PREVIEW_GONE, REMOVE_FAILED, REMOVE_OFFLINE, downloadProblem, previewProblem, removeFile } from "./messages";

// #145 FILES-4 and FILES-10. Synthetic ids only.
const id = "11111111-1111-4111-8111-111111111111";
afterEach(() => vi.unstubAllGlobals());

describe("removing a file (FILES-4)", () => {
  it("returns null when the file is removed", async () => {
    const fetch = vi.fn(async () => Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    expect(await removeFile(id)).toBeNull();
    expect(fetch).toHaveBeenCalledWith(`/api/files/${id}`, { method: "DELETE" });
  });
  it("says to check the connection when offline, never 'Failed to fetch'", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
    expect(await removeFile(id)).toBe(REMOVE_OFFLINE);
  });
  it("shows the server's course-source message", async () => {
    const message = "This file supports reviewed course details. Keep it so syllabus evidence remains available.";
    vi.stubGlobal("fetch", async () => Response.json({ error: "course_source", message }, { status: 409 }));
    expect(await removeFile(id)).toBe(message);
  });
  it("uses plain words when the server gives no message", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ error: "delete_failed" }, { status: 500 }));
    expect(await removeFile(id)).toBe(REMOVE_FAILED);
  });
});

describe("preview and download problems (FILES-10)", () => {
  it("offers Try again when offline or on a server error, but not when the file is gone", () => {
    expect(previewProblem(null)).toEqual({ message: "Couldn't open this file. Check your connection.", retry: true });
    expect(previewProblem(500).retry).toBe(true);
    expect(previewProblem(404)).toEqual({ message: PREVIEW_GONE, retry: false });
    expect(PREVIEW_GONE).toBe("This file is no longer available.");
  });
  it("never shows a raw error", () => {
    for (const status of [null, 401, 404, 500]) {
      expect(previewProblem(status).message).not.toMatch(/fetch|error|\d{3}/i);
      expect(downloadProblem(status)).not.toMatch(/fetch|error|\d{3}/i);
    }
    expect(downloadProblem(null)).toMatch(/connection/);
  });
});
