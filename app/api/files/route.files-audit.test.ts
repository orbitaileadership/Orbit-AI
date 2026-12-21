import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "@/test/fake-supabase";

// #145 student audit (files area). Synthetic data only.
// https://github.com/orbitaileadership/Orbit-AI/issues/145
const state = vi.hoisted(() => ({ fake: null as ReturnType<typeof fakeSupabase> | null }));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  requireAppUser: async () => ({ user: { id: "student-b" }, supabase: state.fake!.client }),
}));
vi.mock("@/lib/analytics/events", () => ({ trackEvent: async () => {} }));
import { POST } from "./route";
import { DELETE } from "./[id]/route";
import { GET as PREVIEW } from "./[id]/preview/route";

const id = "11111111-1111-4111-8111-111111111111";
const ctx = { params: Promise.resolve({ id }) };
const register = (path: string, name: string) =>
  POST(new Request("http://localhost/api/files", { method: "POST", body: JSON.stringify({ id, path, name }) }));
async function upload(name: string, bytes: Uint8Array, type: string) {
  const path = `student-b/${id}/${name}`;
  state.fake!.storage[path] = { bytes, type };
  const res = await register(path, name);
  return { res, body: await res.json() };
}

beforeEach(() => { state.fake = fakeSupabase(); });

describe("files audit: wrong input", () => {
  it("reads the shared PDF fixture (control for the broken-file cases)", async () => {
    const pdf = new Uint8Array(readFileSync(new URL("../../../test/fixtures/lecture.pdf", import.meta.url)));
    expect((await upload("lecture.pdf", pdf, "application/pdf")).body.file.status).toBe("ready");
  });

  // #145 FILES-6
  it("doesn't tell a student with a broken PDF to save it as PDF", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { body } = await upload("broken.pdf", Uint8Array.from({ length: 5000 }, (_, i) => (i * 37) % 256), "application/pdf");
    expect(body.file.status).toBe("failed");
    expect(body.file.error).not.toMatch(/saving it as PDF/i);
    expect(body.file.error).toMatch(/PDF/);
  });

  it("still suggests PDF for a broken Word file", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { body } = await upload("broken.docx", Uint8Array.from({ length: 5000 }, (_, i) => (i * 37) % 256), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    expect(body.file.status).toBe("failed");
    expect(body.file.error).toMatch(/saving it as PDF/i);
  });

  // #145 FILES-7
  it("says an empty file is empty and removes the stored object", async () => {
    const { res, body } = await upload("empty.txt", new Uint8Array(), "text/plain");
    expect(res.status).toBe(400);
    expect(body.message).toMatch(/empty/i);
    expect(state.fake!.storage[`student-b/${id}/empty.txt`]).toBeUndefined();
    expect(state.fake!.db.files ?? []).toHaveLength(0);
  });
});

describe("files audit: another student's file", () => {
  const path = `student-a/${id}/notes.pdf`;
  beforeEach(() => {
    state.fake = fakeSupabase({ files: [{ id, user_id: "student-a", name: "notes.pdf", mime: "application/pdf", kind: "document", status: "ready", storage_path: path }] });
    state.fake.storage[path] = { bytes: new Uint8Array([1]), type: "application/pdf" };
  });

  it("preview, delete and registering the path are all refused, and the file stays", async () => {
    expect((await PREVIEW(new Request("http://localhost"), ctx)).status).toBe(404);
    expect((await DELETE(new Request("http://localhost", { method: "DELETE" }), ctx)).status).toBe(404);
    expect((await register(path, "notes.pdf")).status).toBe(400);
    expect(state.fake!.db.files).toHaveLength(1);
    expect(state.fake!.storage[path]).toBeDefined();
  });
});
