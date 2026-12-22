// #146 PR 10: the removal switch. vitest.config.mts sets it on for main's tests, so each case here sets it explicitly.
import { afterEach, expect, it, vi } from "vitest";
import { SINGLE_AI_CHATS, singleAIChatsAvailable } from "./orbit";

afterEach(() => vi.unstubAllEnvs());

it("reads SINGLE_AI_CHATS_ENABLED as on only for exactly \"on\"; unset means off", () => {
  vi.stubEnv("SINGLE_AI_CHATS_ENABLED", undefined as unknown as string);
  delete process.env.SINGLE_AI_CHATS_ENABLED;
  expect(SINGLE_AI_CHATS.enabled()).toBe(false);
  for (const value of ["", "off", "true", "ON", "1", " on"]) { vi.stubEnv("SINGLE_AI_CHATS_ENABLED", value); expect(SINGLE_AI_CHATS.enabled()).toBe(false); }
  vi.stubEnv("SINGLE_AI_CHATS_ENABLED", "on");
  expect(SINGLE_AI_CHATS.enabled()).toBe(true);
});

it("keeps the four chats available when the switch is on, or when Orbit itself is off", () => {
  vi.stubEnv("ORBIT_MODE_ENABLED", "on");
  vi.stubEnv("SINGLE_AI_CHATS_ENABLED", "off");
  expect(singleAIChatsAvailable()).toBe(false);
  vi.stubEnv("SINGLE_AI_CHATS_ENABLED", "on");
  expect(singleAIChatsAvailable()).toBe(true);
  vi.stubEnv("ORBIT_MODE_ENABLED", "off");
  vi.stubEnv("SINGLE_AI_CHATS_ENABLED", "off");
  expect(singleAIChatsAvailable()).toBe(true);
});
