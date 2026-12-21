import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// #146 PR 4b: the Plugins page fixes for #145 PLUGINS-5, 9, 10 and 11. Synthetic data only; vitest has no DOM, so
// the Add menu's document listeners are tested as plain handlers and the rest as rendered markup.

const UNSET = ["NEXT_PUBLIC_GOOGLE_CLIENT_ID", "NEXT_PUBLIC_MICROSOFT_CLIENT_ID", "NEXT_PUBLIC_NOTION_CLIENT_ID", "NEXT_PUBLIC_GITHUB_CLIENT_ID"];
const ext = {
  ext: { plugins: [], skills: [], personal: [] }, synced: true,
  installPlugin: () => {}, enablePlugin: () => {}, installSkill: () => {}, saveSkill: () => {}, deleteSkill: () => {},
};

async function load(githubReady = false) {
  vi.resetModules();
  for (const k of UNSET) vi.stubEnv(k, "");
  vi.doMock("@/lib/connectors/github-connect", async (orig) => ({ ...(await orig<object>()), githubConnectReadyNow: () => githubReady }));
  return import("./plugins-page");
}

afterEach(() => {
  vi.doUnmock("@/lib/connectors/github-connect");
  vi.unstubAllEnvs();
});

describe("Add menu dismissal (PLUGINS-5)", () => {
  const setup = async () => {
    const { menuDismissHandlers } = await load();
    const inside = { id: "inside" }, outside = { id: "outside" };
    const root = { contains: (n: unknown) => n === inside };
    const button = { focus: vi.fn() };
    const close = vi.fn();
    return { h: menuDismissHandlers(root as never, button, close), inside, outside, button, close };
  };

  it("closes on Escape and puts focus back on Add", async () => {
    const { h, button, close } = await setup();
    const preventDefault = vi.fn();
    h.keydown({ key: "Escape", preventDefault });
    expect(close).toHaveBeenCalledTimes(1);
    expect(button.focus).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalled();
  });

  it("ignores other keys", async () => {
    const { h, close } = await setup();
    h.keydown({ key: "ArrowDown", preventDefault: () => {} });
    expect(close).not.toHaveBeenCalled();
  });

  it("closes on a tap or click outside, without moving focus", async () => {
    const { h, inside, outside, button, close } = await setup();
    h.pointerdown({ target: inside as never });
    expect(close).not.toHaveBeenCalled();
    h.pointerdown({ target: outside as never });
    expect(close).toHaveBeenCalledTimes(1);
    expect(button.focus).not.toHaveBeenCalled();
  });

  it("closes when focus leaves the menu (Tab out)", async () => {
    const { h, inside, outside, close } = await setup();
    h.focusin({ target: inside as never });
    expect(close).not.toHaveBeenCalled();
    h.focusin({ target: outside as never });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("no longer closes only on mouse leave", async () => {
    const { PluginsPage } = await load();
    const html = renderToStaticMarkup(<PluginsPage ext={ext as never} appName="Orbit" onTry={() => {}} />);
    expect(html).toMatch(/aria-haspopup="menu" aria-expanded="false"[^>]*>Add/);
    expect(html).not.toContain("onmouseleave");
  });
});

describe("GitHub sheet (PLUGINS-9)", () => {
  const sheet = async (ready: boolean) => {
    const { PluginSheet } = await load(ready);
    const { PLUGINS } = await import("@/lib/plugins/catalog");
    const github = PLUGINS.find((p) => p.id === "github")!;
    return renderToStaticMarkup(<PluginSheet plugin={github} ext={ext as never} status="limited" onClose={() => {}} onChanged={() => {}} onTry={() => {}} onToast={() => {}} />);
  };
  const count = (html: string) => html.match(/public repositories/gi)?.length ?? 0;

  it("says public repositories work exactly once when sign-in isn't set up", async () => {
    const html = await sheet(false);
    expect(count(html)).toBe(1);
    expect(html).toContain("Signing in to GitHub isn&#x27;t set up on this server yet.");
  });

  it("keeps the connect button and its note when sign-in is set up", async () => {
    const html = await sheet(true);
    expect(count(html)).toBe(1);
    expect(html).toContain(">Connect GitHub</button>");
    expect(html).toContain("Public repositories already work without connecting.");
  });
});

describe("Soon control (PLUGINS-10)", () => {
  it("is a 44px target with a name that says the plugin isn't available yet", async () => {
    const { PluginsPage } = await load();
    const html = renderToStaticMarkup(<PluginsPage ext={ext as never} appName="Orbit" onTry={() => {}} />);
    const soon = /<button[^>]*aria-label="Gmail isn&#x27;t available yet — see details"[^>]*>Soon<\/button>/.exec(html)?.[0] ?? "";
    expect(soon).not.toBe("");
    expect(soon).toContain("min-h-11");
    expect(soon).toContain("min-w-11");
    expect(soon).toContain("text-sm"); // 16px through the design tokens
    expect(soon).not.toContain("text-xs");
  });
});

describe("catalog copy (PLUGINS-11)", () => {
  it("names no school in any plugin's tagline, description or examples", async () => {
    const { PLUGINS } = await import("@/lib/plugins/catalog");
    for (const p of PLUGINS) {
      for (const text of [p.tagline, p.description, ...p.examples]) expect(text, p.id).not.toMatch(/western|uwo/i);
    }
  });

  it("tells Outlook and OneDrive students any school or work account works", async () => {
    const { PLUGINS } = await import("@/lib/plugins/catalog");
    const by = (id: string) => PLUGINS.find((p) => p.id === id)!;
    expect(`${by("outlook").tagline} ${by("outlook").description}`).toMatch(/school or work/);
    expect(by("onedrive").description).toMatch(/school, work or personal/);
  });
});

describe("sheet focus return (round 1, problem 3)", () => {
  const el = (connected = true) => ({ isConnected: connected, focus: vi.fn() });

  it("puts focus back on the control that opened the sheet", async () => {
    const { rememberFocus } = await load();
    const opener = el();
    const restore = rememberFocus({ activeElement: opener as never, body: {} as never });
    restore();
    expect(opener.focus).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the opener is gone or focus was on the page body", async () => {
    const { rememberFocus } = await load();
    const gone = el(false);
    rememberFocus({ activeElement: gone as never, body: {} as never })();
    expect(gone.focus).not.toHaveBeenCalled();
    const body = el();
    rememberFocus({ activeElement: body as never, body: body as never })();
    expect(body.focus).not.toHaveBeenCalled();
  });
});

describe("Add > Create skill focus return (round 2, problem 2)", () => {
  it("moves focus to the Add button before the menu item unmounts, so the sheet returns there", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("./plugins-page.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/setAddOpen\(false\); addButton\.current\?\.focus\(\); setTab\("skills"\); setSkillOpen\("new"\);/);
    // The sheet records whatever has focus when it opens: the Add button, not the gone menu item.
    const { rememberFocus } = await load();
    const add = { isConnected: true, focus: vi.fn() };
    rememberFocus({ activeElement: add as never, body: {} as never })();
    expect(add.focus).toHaveBeenCalledTimes(1);
  });
});

describe("Add menu hint contrast (round 1, problem 4)", () => {
  it("uses ink-muted, not ink-subtle, so it reads on the focused surface-300 background", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("./plugins-page.tsx", import.meta.url), "utf8");
    const item = src.slice(src.indexOf("function MenuItem("), src.indexOf("function Sheet("));
    expect(item).toContain("text-ink-muted\">{hint}");
    expect(item).not.toContain("text-ink-subtle");
  });
});
