import { describe, expect, it } from "vitest";
import { opensUp } from "./chat-row-menu";

// #145 CHAT-3: the last chats' "..." menu must stay inside the sidebar list, on phone and desktop.
describe("opensUp", () => {
  const list = { top: 100, bottom: 800 };
  it("opens below when the menu fits under its button", () => {
    expect(opensUp({ top: 200, bottom: 228 }, 180, list)).toBe(false);
  });
  it("opens above for the last chat in a full list", () => {
    expect(opensUp({ top: 760, bottom: 788 }, 180, list)).toBe(true);
  });
  it("stays below when there is even less room above", () => {
    expect(opensUp({ top: 120, bottom: 148 }, 900, list)).toBe(false);
  });
});
