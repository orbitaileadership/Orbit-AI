import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// #145 student audit (plugins area): what a student sees on the Plugins page when connectors aren't set up
// (OAuth client ids unset). Each unconfigured plugin must say "Coming soon" with a labelled
// "Soon" control, not a bare + that does nothing. Synthetic data only.
// https://github.com/orbitaileadership/Orbit-AI/issues/145

const UNSET = ["NEXT_PUBLIC_GOOGLE_CLIENT_ID", "NEXT_PUBLIC_MICROSOFT_CLIENT_ID", "NEXT_PUBLIC_NOTION_CLIENT_ID", "NEXT_PUBLIC_GITHUB_CLIENT_ID"];

async function render() {
  vi.resetModules();
  for (const k of UNSET) vi.stubEnv(k, "");
  const { PluginsPage } = await import("./plugins-page");
  const ext = {
    ext: { plugins: [], skills: [], personal: [] }, synced: true,
    installPlugin: () => {}, enablePlugin: () => {}, installSkill: () => {}, saveSkill: () => {}, deleteSkill: () => {},
  } as unknown as Parameters<typeof PluginsPage>[0]["ext"];
  return renderToStaticMarkup(<PluginsPage ext={ext} appName="Orbit" onTry={() => {}} />);
}

afterEach(() => vi.unstubAllEnvs());

describe("PluginsPage with no connectors configured", () => {
  it("marks Google, Microsoft and Notion plugins as Coming soon with a Soon control", async () => {
    const html = await render();
    for (const name of ["Gmail", "Google Drive", "Outlook Email", "OneDrive", "Notion"]) {
      expect(html).toMatch(new RegExp(`${name.replace("|", "\\|")}</span><span[^>]*>Coming soon · `));
    }
    expect(html).toContain('title="Not available yet"');
    expect(html).not.toContain('aria-label="Install Gmail"');
    expect(html).not.toContain('aria-label="Install Notion"');
  });

  it("keeps no-sign-in plugins and GitHub (public repos) installable", async () => {
    const html = await render();
    for (const name of ["GitHub", "Wikipedia", "arXiv", "Zotero"]) expect(html).toContain(`aria-label="Install ${name}"`);
  });

  it("labels the page controls for screen readers", async () => {
    const html = await render();
    expect(html).toContain('aria-label="Search plugins"');
    expect(html).toContain('aria-label="Connections"');
    expect(html).toContain('role="tablist" aria-label="Plugins and skills"');
  });
});

// #146 PR 8b (item 20d): Wolfram|Alpha is removed from the app, so the page doesn't list it or its admin setup.
describe("PluginsPage after Wolfram's removal", () => {
  it("doesn't list Wolfram|Alpha or tell an admin to set WOLFRAM_APP_ID", async () => {
    const html = await render();
    expect(html).not.toContain("Wolfram");
    expect(html).not.toContain("WOLFRAM_APP_ID");
  });
});
