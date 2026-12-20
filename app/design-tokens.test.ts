import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CourseBadge } from "../components/course-ui";
import { OrbitHero } from "../components/orbit-hero";

// Guards the shared look (#146): readable colours and no text under 16px. Nested em sizes still need a browser check.
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");
const css = read("app/globals.css");

const block = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThan(-1);
  return Object.fromEntries([...css.slice(start, css.indexOf("}", start)).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
};
const dark = block(":root");
const systemLight = block(':root:not([data-color="dark"])');
const chosenLight = block(':root[data-color="light"]');

const luminance = (hex: string) => {
  const [r, g, b] = hex.slice(1).match(/../g)!.map((c) => {
    const v = parseInt(c, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("default colours", () => {
  it("keeps the system-light and chosen-light values identical", () => expect(chosenLight).toEqual(systemLight));

  for (const [mode, tokens] of [["dark", dark], ["light", { ...dark, ...systemLight }]] as const) {
    it(`${mode}: surfaces, lines and ink are neutral`, () => {
      for (const name of ["surface-000", "surface-100", "surface-200", "surface-300", "line", "line-strong", "ink", "ink-muted", "ink-subtle"]) {
        const [r, g, b] = tokens[`--${name}`].slice(1).match(/../g)!;
        expect([g, b], name).toEqual([r, r]);
      }
    });
    it(`${mode}: text clears 4.5:1 on every surface`, () => {
      const surfaces = ["surface-000", "surface-100", "surface-200", "surface-300"];
      const pairs = [
        ...["ink", "ink-muted", "ink-subtle", "brand", "brand-strong", "success", "warning", "danger"].flatMap((text) => surfaces.map((s) => [text, s])),
        ["on-brand", "brand"], ["on-brand", "brand-strong"], ["danger", "danger-surface"], ["ink", "danger-surface"], ["surface-000", "danger"],
        ["ink", "info-surface"], ["ink-muted", "info-surface"], ["brand", "info-surface"],
      ];
      for (const [text, surface] of pairs) expect(contrast(tokens[`--${text}`], tokens[`--${surface}`]), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    });
  }
});

// Sign-up and sign-in text waits for #146 PR 11, which needs human review. Allowed count per file.
const LATER: Record<string, number> = { "app/signup/registration-form.tsx": 2, "components/auth-ui.tsx": 1 };
const ADMIN = /^(app\/admin\/|components\/(analytics-token-usage|feedback-admin-queue)\.tsx)/;

const files = (dir: string, ext: string): string[] => readdirSync(root + dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`, ext) : e.name.endsWith(ext) ? [`${dir}/${e.name}`] : []));

/** Sizes under 16px in source text: Tailwind arbitrary sizes, font-size, the font shorthand and inline fontSize. */
function smallText(source: string): string[] {
  const size = String.raw`(\d*\.?\d+)(px|rem|em|pt|%)`;
  const px = (n: string, unit: string) => Number(n) * ({ px: 1, pt: 4 / 3, rem: 16, em: 16, "%": 0.16 }[unit] ?? 1);
  const found: string[] = [];
  for (const pattern of [String.raw`text-\[(?:length:)?(?:clamp\()?${size}`, String.raw`font-size:\s*(?:clamp\(|min\(|max\()?${size}`, String.raw`font:(?:[^;}]*?\s)?${size}`]) {
    for (const m of source.matchAll(new RegExp(pattern, "g"))) if (px(m[1], m[2]) < 16) found.push(m[0]);
  }
  for (const m of source.matchAll(/fontSize(?:=|:\s*)["'{]*(\d*\.?\d+)(px|rem|em)?/g)) if (px(m[1], m[2] ?? "px") < 16) found.push(m[0]);
  for (const m of source.matchAll(/(?:font-size|font):[^;}]*?\b(?:xx-small|x-small|small|smaller)\b|fontSize(?:=|:\s*)["'{]*(?:xx-small|x-small|small|smaller)\b|zoom:\s*["']?(?:0?\.\d+|[1-9]?\d(?:\.\d+)?%)/g)) found.push(m[0]);
  // A size computed from a prop must prove its floor with Math.max(16, ...).
  for (const m of source.matchAll(/fontSize(?:=\{|:\s*)(?=[A-Za-z(])(?!Math\.max\((?:1[6-9]|[2-9]\d),)[^,}]*/g)) found.push(m[0]);
  return found;
}

describe("focus, placeholders and code", () => {
  it("keeps the message box focus ring valid and readable", () => {
    expect(css).not.toMatch(/--elev-composer:\s*none/); // "none, 0 0 0 2px ..." is dropped by the browser
    expect(css).toContain("box-shadow: var(--elev-composer), 0 0 0 2px var(--brand);");
  });
  it("draws default placeholders at 4.5:1 or more", () => {
    const share = Number(css.match(/::placeholder \{ color: color-mix\(in srgb, currentColor (\d+)%, transparent\)/)?.[1]) / 100;
    for (const tokens of [dark, { ...dark, ...systemLight }]) for (const surface of ["surface-000", "surface-100", "surface-200", "surface-300"]) {
      const at = (hex: string) => hex.slice(1).match(/../g)!.map((c) => parseInt(c, 16));
      const [ink, under] = [at(tokens["--ink"]), at(tokens[`--${surface}`])];
      const mixed = "#" + ink.map((c, i) => Math.round(c * share + under[i] * (1 - share)).toString(16).padStart(2, "0")).join("");
      expect(contrast(mixed, tokens[`--${surface}`]), surface).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("16px minimum text", () => {
  it("makes text-xs and text-sm 16px with a comfortable line height", () => {
    for (const name of ["xs", "sm"]) {
      expect(css).toContain(`--text-${name}: 1rem;`);
      expect(Number(css.match(new RegExp(`--text-${name}--line-height: ([\\d.]+);`))?.[1])).toBeGreaterThanOrEqual(1.25);
    }
    expect(css).toContain("small, sub, sup { font-size: 1em; }");
    expect(css).not.toMatch(/zoom:\s*0/);
  });

  it("has no smaller size in student pages, components, themes or styles", () => {
    const sources = [...files("app", ".tsx"), ...files("components", ".tsx"), ...files("app", ".css"), ...files("components", ".css"), "config/themes.ts"]
      .filter((f) => !f.includes(".test.") && !ADMIN.test(f));
    expect(sources.length).toBeGreaterThan(60);
    const problems = sources.flatMap((f) => { const hits = smallText(read(f)); return hits.length > (LATER[f] ?? 0) ? [`${f}: ${hits.join(", ")}`] : []; });
    expect(problems).toEqual([]);
  });

  it("keeps course badge letters at 16px or more at every size", () => {
    for (const size of [24, 32, 44, 56]) {
      const html = renderToStaticMarkup(createElement(CourseBadge, { course: { id: "c1", name: "Data Structures" } as never, size }));
      expect(Number(html.match(/font-size:([\d.]+)px/)?.[1]), String(size)).toBeGreaterThanOrEqual(16);
    }
  });

  it("catches the usual ways small text comes back", () => {
    for (const bad of ['className="text-[11px]"', "text-[0.8rem]", ".a { font: 600 10px/1 sans-serif; }", ".a{font-size:0.8rem}", ".a{font:10px/1 x}", ".a{font-size:small}", ".a { font: smaller x; }", ".a{zoom:.9}", "style={{ zoom: 0.92 }}", ".a{zoom:90%}", ".a { font-size: 0.87em }", "style={{ fontSize: 12 }}", "style={{ fontSize: size * 0.38 }}", "style={{ fontSize: Math.max(9, size * 0.24) }}", '<text fontSize="13">']) {
      expect(smallText(bad), bad).toHaveLength(1);
    }
    for (const fine of ["text-[16px]", "font-size: 1rem", "text-[clamp(2.5rem,6vw,4.5rem)]", "font: 600 1rem/1 x", ".a{font:1rem/1 x}", "zoom: 1.1", "zoom: 110%", "style={{ fontSize: Math.max(16, size * 0.38) }}"]) expect(smallText(fine), fine).toEqual([]);
  });
});

describe("Orbit graphic", () => {
  const render = (props: Parameters<typeof OrbitHero>[0]) => renderToStaticMarkup(createElement(OrbitHero, props));

  it("never shrinks in a flex layout and keeps the four logos on one ring", () => {
    const html = render({ size: 200 });
    expect(html).toMatch(/^<div aria-hidden="true" class="orbit-hero relative shrink-0/);
    expect(html.match(/<img /g)).toHaveLength(4);
    expect(html.match(/<circle /g)).toHaveLength(1);
  });

  it("spaces three logos evenly and marks only the lead, all inside the box", () => {
    const html = render({ size: 100, lead: "xai", unavailableProviders: ["google"] });
    const at = [...html.matchAll(/left:([\d.]+)%;top:([\d.]+)%/g)].map((m) => [Number(m[1]) - 50, Number(m[2]) - 50]);
    expect(at).toHaveLength(3);
    const gaps = at.map(([x, y], i) => Math.hypot(x - at[(i + 1) % 3][0], y - at[(i + 1) % 3][1]));
    for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0], 3);
    expect(html.match(/border-brand/g)).toHaveLength(1);
    const badge = Number(html.match(/width:(\d+)px;height:\1px"><img/)?.[1]);
    expect(Math.hypot(...(at[0] as [number, number])) + (badge / 2) * 1.1).toBeLessThanOrEqual(50);
  });
});
