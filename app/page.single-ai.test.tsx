// #146 PR 10: the server decides whether the four separate chats exist and passes only the answer to the browser.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ access: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getUserAccess: mocks.access }));
vi.mock("@/components/student-app", () => ({ StudentApp: () => null }));
vi.mock("@/components/landing-page", () => ({ LandingPage: () => null }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`redirect:${path}`); } }));
import Home from "./page";
import { StudentApp } from "@/components/student-app";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://synthetic.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "synthetic");
  vi.stubEnv("ORBIT_MODE_ENABLED", "on");
  mocks.access.mockReset();
  mocks.access.mockResolvedValue({ access: "app", user: { id: "synthetic", email: "synthetic@example.test" } });
});
afterEach(() => vi.unstubAllEnvs());

it("passes singleAI false when SINGLE_AI_CHATS_ENABLED is unset", async () => {
  delete process.env.SINGLE_AI_CHATS_ENABLED;
  expect(await Home()).toMatchObject({ type: StudentApp, props: { singleAI: false } });
});
it("passes singleAI true when it is \"on\"", async () => {
  vi.stubEnv("SINGLE_AI_CHATS_ENABLED", "on");
  expect(await Home()).toMatchObject({ type: StudentApp, props: { singleAI: true } });
});
it("passes singleAI true when Orbit itself is off, so students always have an AI", async () => {
  vi.stubEnv("SINGLE_AI_CHATS_ENABLED", "off");
  vi.stubEnv("ORBIT_MODE_ENABLED", "off");
  expect(await Home()).toMatchObject({ type: StudentApp, props: { singleAI: true } });
});
it("reads no NEXT_PUBLIC_ variable for the switch, and the browser code never reads it", async () => {
  const { readFileSync } = await import("node:fs");
  for (const file of ["config/orbit.ts", "app/page.tsx", "components/student-app.tsx", "app/chat/chat-app.tsx", "components/orbit-chat.tsx", "lib/chat/single-ai-text.ts"]) {
    expect(readFileSync(file, "utf8")).not.toContain("NEXT_PUBLIC_SINGLE_AI");
  }
  for (const file of ["components/student-app.tsx", "app/chat/chat-app.tsx", "components/orbit-chat.tsx", "lib/chat/single-ai-text.ts", "app/chat/single-ai.ts"]) {
    expect(readFileSync(file, "utf8")).not.toMatch(/SINGLE_AI_CHATS_ENABLED|singleAIChatsAvailable/);
  }
});
