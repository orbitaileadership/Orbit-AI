// #146 PR 10: where a course launch goes with the four separate chats switched off. start-app.ts stays as on main.
import { expect, it } from "vitest";
import { launchFor } from "./single-ai";
import { startApp } from "./start-app";

const base = { course: { id: "c" }, prompt: "Help me get started on Synthetic Lab 1." };

it("starts a new chat for a separate AI in Orbit instead", () => {
  for (const provider of ["openai", "anthropic", "google", "xai"]) expect(launchFor({ ...base, provider }, false)).toEqual({ ...base, provider: "orbit" });
});
it("opens an old chat (with its conversationId) in its own app, read-only, never auto-sending a quiz", () => {
  const open = { ...base, provider: "anthropic", conversationId: "old-chat" };
  expect(launchFor(open, false)).toBe(open);
  expect(launchFor({ ...open, startQuiz: true, submitQuiz: {} }, false)).toEqual({ ...open, startQuiz: true });
});
it("changes nothing for Orbit, or with the switch on", () => {
  const orbit = { ...base, provider: "orbit", submitQuiz: {} };
  expect(launchFor(orbit, false)).toBe(orbit);
  const four = { ...base, provider: "google", submitQuiz: {} };
  expect(launchFor(four, true)).toBe(four);
});
it("leaves main's start rule alone: Orbit always opens first", () => {
  expect(startApp("anthropic")).toEqual({ orbit: true, provider: "anthropic" });
});
