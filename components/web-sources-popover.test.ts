import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Student-tester regression (#138 PR 1). The [W#] popover is `position: fixed` and placed with viewport
// coordinates (popoverPosition). Every chat reply sits in `<li class="msg-in">`, whose entry animation uses
// fill-mode `both` and ends on `transform: none`. Chrome keeps an identity transform on the <li> after the
// animation, which makes the <li> the containing block (and stacking context) for the fixed popover: the popover
// is offset by the reply's position (off-screen on phone for long replies, ~256 px to the right on desktop) and is
// painted under the next reply. Either the popover must leave the reply (portal to <body>) or the reply wrapper must
// not keep a transform after its entry animation.
const root = join(__dirname, "..");
const css = readFileSync(join(root, "app/globals.css"), "utf8");
const chip = readFileSync(join(root, "components/web-sources.tsx"), "utf8");

function keepsTransform(selector: string): boolean {
  const rule = new RegExp(`(^|\\n)\\s*\\${selector}\\s*\\{([^}]*)\\}`).exec(css)?.[2] ?? "";
  const anim = /animation\s*:\s*([^;]+)/.exec(rule)?.[1] ?? "";
  const name = anim.trim().split(/\s+/)[0];
  if (!name || name === "none") return false;
  const fillsAfter = /\b(both|forwards)\b/.test(anim);
  const frames = new RegExp(`@keyframes\\s+${name}\\s*\\{([\\s\\S]*?)\\}\\s*\\}`).exec(css)?.[1] ?? "";
  return fillsAfter && /transform\s*:/.test(frames);
}

describe("web citation popover positioning", () => {
  it("is not trapped inside a reply that keeps a transform after its entry animation", () => {
    const portaled = /createPortal\s*\(/.test(chip);
    expect(portaled || !keepsTransform(".msg-in")).toBe(true);
  });
});
