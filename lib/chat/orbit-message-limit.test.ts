// #146 PR 7a, student tester round 2: a message the Orbit box accepts (maxLength ORBIT.messageChars) must pass the
// server's length check, so a student who fills the box isn't refused after pressing Send.
import { describe, expect, it } from "vitest";
import { ORBIT } from "@/config/orbit";
import { estimateTokens } from "./context";

describe("Orbit message box limit vs the server's 5,000-token check", () => {
  it("a message of exactly ORBIT.messageChars characters is not refused as too large", () => {
    // app/api/orbit/route.ts refuses when estimateTokens(content) > 5_000 (plain path and tool path).
    expect(estimateTokens("x".repeat(ORBIT.messageChars))).toBeLessThanOrEqual(5_000);
  });
});
