import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../globals.css", import.meta.url), "utf8");
const chat = readFileSync(new URL("./chat-app.tsx", import.meta.url), "utf8");

// Static token regression coverage; the student tester separately verifies the
// compiled cascade, OS preferences and real interaction states in a browser.
function blocks(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...css.matchAll(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`, "g"))]
    .slice(0, 3)
    .map((match) => Object.fromEntries(
      [...match[1].matchAll(/(--[\w-]+):\s*(#[\da-f]{6})\s*;/gi)]
        .map((declaration) => [declaration[1], declaration[2]]),
    ));
}

function luminance(hex: string) {
  const channels = hex.slice(1).match(/../g)!.map((channel) => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(foreground: string, background: string) {
  const pair = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (pair[0] + 0.05) / (pair[1] + 0.05);
}

describe("sidebar New chat label contrast", () => {
  for (const theme of ["openai", "anthropic", "google", "xai", "orbit"]) {
    const variants = theme === "orbit"
      ? [blocks(":root")[0], blocks(':root:not([data-color="dark"])')[0], blocks(':root[data-color="light"]')[0]]
      : blocks(`[data-theme="${theme}"]`);

    for (const [index, mode] of ["dark", "system light", "explicit light"].entries()) {
      it(`${theme} ${mode} clears 4.5:1 for default, focus, hover and pressed`, () => {
        const tokens = { ...variants[0], ...variants[index] };
        expect(variants).toHaveLength(3);
        const normal = theme === "orbit" ? tokens["--ink"] : tokens["--sidebar-new-chat"] ?? tokens["--brand"];
        const hover = theme === "orbit" ? tokens["--ink"] : tokens["--sidebar-new-chat-hover"] ?? tokens["--brand-strong"];
        // Focus/pressed add no text/background override; pointer hover may coexist.
        for (const [foreground, background] of [[normal, tokens["--surface-100"]], [hover, tokens["--surface-200"]]]) {
          expect(contrast(foreground, background), `${foreground} on ${background}`).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }

  it("rejects each formerly failing Claude pair without rounding", () => {
    for (const [foreground, background] of [["#c96442", "#f5f4ed"], ["#b05730", "#f0eee6"], ["#c6613f", "#30302e"]]) {
      expect(contrast(foreground, background)).toBeLessThan(4.5);
    }
  });

  it("scopes token overrides to the label and leaves the button/icon brand colors", () => {
    expect(chat).toContain('<span className="text-sidebar-new-chat group-hover/new:text-sidebar-new-chat-hover">New chat</span>');
    expect(chat).toContain("text-brand transition hover:bg-surface-200 hover:text-brand-strong");
    expect(css).toContain("--color-sidebar-new-chat: var(--sidebar-new-chat, var(--brand));");
    expect(css).toContain("--color-sidebar-new-chat-hover: var(--sidebar-new-chat-hover, var(--brand-strong));");
  });
});
