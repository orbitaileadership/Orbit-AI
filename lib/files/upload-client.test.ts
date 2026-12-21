import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/supabase/browser", () => ({ createBrowserSupabase: vi.fn() }));
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { EMPTY_FILE, SAVE_STEP_FAILED, checkFile, fileNote, uploadFile } from "./upload-client";

describe("safe release upload boundaries", () => {
  it("accepts 20 MiB and rejects one byte more before transfer", () => {
    const file = (size: number) => ({ name: "lecture.pdf", type: "application/pdf", size } as File);
    expect(checkFile(file(20 * 1024 * 1024))).toBeNull();
    expect(checkFile(file(20 * 1024 * 1024 + 1))).toContain("20 MB");
    expect(checkFile(file(512 * 1024 * 1024))).toContain("20 MB");
  });
  it("does not claim an existing queued file is actively being read", () => {
    expect(fileNote({ id: "old", name: "lecture.pdf", kind: "document", mime: "application/pdf", status: "queued", pageCount: null, error: null })).toBe("This file is not ready - AI cannot use it yet");
  });
});

// #145 FILES-7 (browser side) and FILES-8. Synthetic files only.
describe("upload messages", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("refuses an empty file before uploading it", () => {
    expect(checkFile({ name: "notes.txt", type: "text/plain", size: 0 } as File)).toBe(EMPTY_FILE);
    expect(EMPTY_FILE).toMatch(/^This file is empty\./);
  });
  it("explains a failed save step in plain words", async () => {
    vi.mocked(createBrowserSupabase).mockReturnValue({
      storage: { from: () => ({ upload: async () => ({ error: null }) }) },
    } as unknown as ReturnType<typeof createBrowserSupabase>);
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
    const out = await uploadFile(new File(["synthetic notes"], "notes.txt", { type: "text/plain" }), "student");
    expect(out).toEqual({ error: SAVE_STEP_FAILED });
    expect(SAVE_STEP_FAILED).not.toMatch(/registration/i);
  });
  it("doesn't show raw error codes when the server gives no message", async () => {
    vi.mocked(createBrowserSupabase).mockReturnValue({
      storage: { from: () => ({ upload: async () => ({ error: null }) }) },
    } as unknown as ReturnType<typeof createBrowserSupabase>);
    vi.stubGlobal("fetch", async () => Response.json({ error: "save_failed" }, { status: 500 }));
    const out = await uploadFile(new File(["synthetic notes"], "notes.txt", { type: "text/plain" }), "student");
    expect("error" in out && out.error).not.toMatch(/save_failed|500/);
  });
  it("doesn't tell a PDF to become a PDF when the server gives no message", async () => {
    vi.mocked(createBrowserSupabase).mockReturnValue({
      storage: { from: () => ({ upload: async () => ({ error: null }) }) },
    } as unknown as ReturnType<typeof createBrowserSupabase>);
    vi.stubGlobal("fetch", async () => Response.json({ error: "server_error" }, { status: 500 }));
    const out = await uploadFile(new File(["%PDF-synthetic"], "notes.pdf", { type: "application/pdf" }), "student");
    expect("error" in out && out.error).toBe("We couldn't process that PDF. Try again.");
  });
});
