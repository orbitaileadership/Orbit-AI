import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SidebarSection } from "./sidebar-section";

// Feature #145 student audit, chat area: the sidebar "Chats" section and its row menus.
// https://github.com/orbitaileadership/Orbit-AI/issues/145
const render = () =>
  renderToStaticMarkup(
    <SidebarSection title="Chats" storageKey="chats-audit">
      <nav aria-label="Synthetic chats">Synthetic chat row</nav>
    </SidebarSection>,
  );

describe("SidebarSection (chat list)", () => {
  it("starts open and shows its rows", () => {
    const html = render();
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("Synthetic chat row");
  });

  // #145 CHAT-3: the open section's content wrapper is `overflow-hidden`, so a chat row's "..." menu (Rename / Archive /
  // Delete, positioned below the row) is cut off at the bottom of the section. For the last one or two chats in the
  // list, Archive and Delete (or the whole menu) cannot be reached, on phone and desktop.
  it.fails("does not clip row menus while the section is open", () => {
    const html = render();
    const content = /<div class="([^"]*)"><nav aria-label="Synthetic chats">/.exec(html)?.[1] ?? "";
    expect(content.split(/\s+/)).not.toContain("overflow-hidden");
  });
});
