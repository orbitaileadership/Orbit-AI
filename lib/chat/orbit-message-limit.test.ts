// #146 PR 7a, student tester round 2: a message the Orbit box accepts (maxLength ORBIT.messageChars) must pass the
// server's length check, so a student who fills the box isn't refused after pressing Send.
// Updater round 2: the server now checks length against ORBIT.messageChars itself (orbitMessageTooLong, both Orbit
// paths) instead of estimateTokens(content) > 5_000, so this asserts that check. Route tests cover the endpoints.
import { describe, expect, it } from "vitest";
import { ORBIT, orbitMessageTooLong } from "@/config/orbit";
import { estimateTokens } from "./context";

describe("Orbit message box limit vs the server's length check", () => {
  it("a message of exactly ORBIT.messageChars characters is not refused as too large", () => {
    expect(orbitMessageTooLong("x".repeat(ORBIT.messageChars))).toBe(false);
    expect(orbitMessageTooLong("x".repeat(ORBIT.messageChars + 1))).toBe(true);
  });
  it("the limit stays about 5,000 tokens", () => {
    expect(estimateTokens("x".repeat(ORBIT.messageChars))).toBeLessThanOrEqual(5_004);
  });
});
