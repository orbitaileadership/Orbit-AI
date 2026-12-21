import { describe, expect, it, vi } from "vitest";

// #145 student audit (plugins area): /api/plugins/read edge cases. Synthetic data only.
// https://github.com/orbitaileadership/Orbit-AI/issues/145
let signedIn = true;
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  requireAppUser: async () => (signedIn ? { user: { id: "u1" }, supabase: {} } : { error: Response.json({ error: "not_signed_in" }, { status: 401 }) }),
}));
import { POST } from "./route";

const req = (body: BodyInit, name: string, headers: Record<string, string> = {}) =>
  new Request("http://x/api/plugins/read", { method: "POST", headers: { "x-file-name": name, ...headers }, body });

describe("/api/plugins/read (plugins audit)", () => {
  it("refuses a signed-out request", async () => {
    signedIn = false;
    try {
      expect((await POST(req("hello", "notes.txt"))).status).toBe(401);
    } finally {
      signedIn = true;
    }
  });

  it("refuses a file over 15 MB with 413", async () => {
    const big = new Uint8Array(15 * 1024 * 1024 + 1);
    expect((await POST(req(big, "big.txt"))).status).toBe(413);
  });

  it("keeps accents and emoji in a text file", async () => {
    const j = await (await POST(req(new TextEncoder().encode("Notes café 😀"), encodeURIComponent("été notes.txt")))).json();
    expect(j.text).toContain("café 😀");
  });

  // #145 PLUGINS-6 (fixed in PR 3): a malformed (not percent-encoded) x-file-name used to make decodeURIComponent
  // throw, so the route crashed with an empty 500.
  it("answers a malformed file-name header with a JSON 4xx, not a crash", async () => {
    const res = await POST(req("hello", "%E0%A4%A"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "bad_name" });
  });

  it("refuses a signed-out request before reading a malformed name", async () => {
    signedIn = false;
    try {
      expect((await POST(req("hello", "%E0%A4%A"))).status).toBe(401);
    } finally {
      signedIn = true;
    }
  });
});
