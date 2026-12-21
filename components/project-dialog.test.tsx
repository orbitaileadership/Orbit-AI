import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProjectDialog } from "./project-dialog";

// #145 TOOLS-13: the sidebar folder browser and the chat can each have a folder dialog mounted at once.
const noop = () => {};
const dialog = () => <ProjectDialog open={false} onClose={noop} onSave={async () => {}} />;

describe("ProjectDialog field ids", () => {
  it("gives two dialogs in one tree distinct ids, and every label points at its own field", () => {
    const html = renderToStaticMarkup(<div>{dialog()}{dialog()}</div>);
    const ids = [...html.matchAll(/<(?:input|textarea)[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
    const labels = [...html.matchAll(/<label[^>]*\sfor="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    expect(ids).not.toContain("project-name");
    expect(labels.sort()).toEqual([...ids].sort());
  });
});
