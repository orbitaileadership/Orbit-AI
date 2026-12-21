import { describe, expect, it } from "vitest";
import { menuPlacement } from "./model-menu";

// #145 PR 5b (tester bug 1): "More models" opened off the top of the screen when the composer sat mid-screen.
describe("menuPlacement", () => {
  it("opens upward from a composer at the bottom, as tall as the room above", () => {
    expect(menuPlacement({ top: 600, bottom: 700 }, 812)).toEqual({ up: true, maxHeight: 584 });
  });
  it("opens downward when there is more room below (a new chat's greeting near the top)", () => {
    expect(menuPlacement({ top: 150, bottom: 260 }, 812)).toEqual({ up: false, maxHeight: 536 });
  });
  it("caps the height so the menu stays on screen in a mid-screen composer", () => {
    const { up, maxHeight } = menuPlacement({ top: 330, bottom: 450 }, 800);
    expect(up).toBe(false);
    expect(450 + 8 + maxHeight).toBeLessThanOrEqual(800 - 8);
  });
  it("never gives a negative height", () => {
    expect(menuPlacement({ top: 0, bottom: 800 }, 800).maxHeight).toBe(0);
  });
});
