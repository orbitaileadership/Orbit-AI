import { describe, expect, it } from "vitest";
import { startApp } from "./start-app";

describe("app chosen when /chat opens (#146 PR 3)", () => {
  it("opens Orbit with nothing saved", () => {
    expect(startApp(null)).toEqual({ orbit: true, provider: "openai" });
    expect(startApp(undefined)).toEqual({ orbit: true, provider: "openai" });
  });
  it("opens Orbit when Orbit, or something invalid, was saved", () => {
    expect(startApp("orbit")).toEqual({ orbit: true, provider: "openai" });
    expect(startApp("not-an-app")).toEqual({ orbit: true, provider: "openai" });
    expect(startApp("")).toEqual({ orbit: true, provider: "openai" });
  });
  it("opens Orbit when a separate AI was saved, keeping that AI one tap away", () => {
    for (const p of ["openai", "anthropic", "google", "xai"] as const) expect(startApp(p)).toEqual({ orbit: true, provider: p });
  });
});
