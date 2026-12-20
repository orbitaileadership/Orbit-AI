import { afterEach, describe, expect, it, vi } from "vitest";
import { APPEARANCE_BOOT_SCRIPT, applyAppearance, loadAppearance } from "./appearance";

const saved = (value: object) => vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(value), setItem: () => {} });
const fakeRoot = () => {
  const attrs = new Map<string, string>();
  return { attrs, setAttribute: (k: string, v: string) => attrs.set(k, v), removeAttribute: (k: string) => attrs.delete(k) };
};
afterEach(() => vi.unstubAllGlobals());

describe("saved text size", () => {
  it("loads the removed Small choice as Medium and keeps the other settings", () => {
    saved({ theme: "dark", text: "small", width: "wide", motion: "reduced" });
    expect(loadAppearance()).toEqual({ theme: "dark", text: "medium", width: "wide", motion: "reduced" });
    const root = fakeRoot();
    applyAppearance(loadAppearance(), root as unknown as HTMLElement);
    expect(root.attrs.has("data-text")).toBe(false);
  });

  it.each([["small", undefined], ["medium", undefined], ["large", "large"]])("the pre-paint script turns %s into data-text %s", (text, expected) => {
    saved({ text });
    const root = fakeRoot();
    vi.stubGlobal("document", { documentElement: root });
    new Function(APPEARANCE_BOOT_SCRIPT)();
    expect(root.attrs.get("data-text")).toBe(expected);
  });
});
