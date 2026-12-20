import { afterEach, expect, it, vi } from "vitest";

// #145 student audit (files area). Synthetic data only.
// https://github.com/orbitaileadership/Orbit-AI/issues/145
const seen = vi.hoisted(() => ({ endpoint: "" }));
vi.mock("@/lib/supabase/browser", () => ({
  createBrowserSupabase: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: "test" } } }) } }),
}));
vi.mock("tus-js-client", () => ({
  Upload: class {
    constructor(_file: File, private options: { endpoint: string; onSuccess: () => void }) { seen.endpoint = options.endpoint; }
    async findPreviousUploads() { return []; }
    start() { this.options.onSuccess(); }
  },
}));
import { RESUMABLE_UPLOAD_BYTES } from "@/config/files";
import { uploadFile } from "./upload-client";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function endpointFor(url: string) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubGlobal("window", { localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } });
  vi.stubGlobal("fetch", async () => Response.json({ file: { id: "x" } }));
  await uploadFile(new File([new Uint8Array(RESUMABLE_UPLOAD_BYTES + 1)], "big.pdf", { type: "application/pdf" }), "student");
  return seen.endpoint;
}

it("sends large files to the hosted storage host", async () => {
  expect(await endpointFor("https://demo.supabase.co")).toBe("https://demo.storage.supabase.co/storage/v1/upload/resumable");
});

// #145 FILES-11
it.fails("keeps the port of a local Supabase URL for large files", async () => {
  expect(await endpointFor("http://127.0.0.1:54321")).toBe("http://127.0.0.1:54321/storage/v1/upload/resumable");
});
