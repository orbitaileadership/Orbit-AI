import { describe, expect, it } from "vitest";
import { ORBIT_TOOLS } from "@/config/orbit";
import { isToolDetails, parseToolDetails, readOrbitDetails } from "./details";

const good = { version: ORBIT_TOOLS.version, modelId: "xai-default", provider: "xai", demo: true, tools: ["web_search"], status: "waiting", rounds: 1,
  waiting: [{ id: "call_1", name: "web_search", argsHash: "a".repeat(64) }], notices: ["history_trimmed"], search: "ok" };

describe("tool turn details (#146 PR 6)", () => {
  it("parses a well-formed record and recognises it", () => {
    const parsed = readOrbitDetails(good);
    expect(parsed && isToolDetails(parsed)).toBe(true);
    expect(parseToolDetails(good)).toEqual(good);
  });
  it("refuses not_used: Orbit no longer offers the AI a search tool, so it can't skip one (fix round 6)", () => {
    expect(parseToolDetails({ ...good, status: "complete", waiting: [], search: "not_used" })).toBeNull();
  });
  it("keeps why a partial reply stopped, from a fixed list; older records without it still parse (review round 2)", () => {
    const cut = { ...good, status: "partial", waiting: [], finishReason: "length" };
    expect(parseToolDetails(cut)).toMatchObject({ status: "partial", finishReason: "length" });
    expect(parseToolDetails({ ...cut, finishReason: "unknown" })).toMatchObject({ finishReason: "unknown" });
    const old = parseToolDetails({ ...good, status: "partial", waiting: [] });
    expect(old).not.toBeNull();
    expect(old).not.toHaveProperty("finishReason");
  });
  it.each([
    ["unknown finish reason", { ...good, finishReason: "stop" }],
    ["finish reason that isn't text", { ...good, finishReason: 1 }],
    ["unknown status", { ...good, status: "done" }],
    ["unknown tool", { ...good, tools: ["fetch_page"] }],
    ["bad hash", { ...good, waiting: [{ id: "c", name: "web_search", argsHash: "xyz" }] }],
    ["unknown notice", { ...good, notices: ["secret"] }],
    ["unknown search state", { ...good, search: "maybe" }],
    ["too many rounds", { ...good, rounds: 99 }],
    ["bad provider", { ...good, provider: "mistral" }],
  ])("refuses a record with %s", (_, value) => expect(parseToolDetails(value)).toBeNull());
});

describe("tool turn details with Python and the folder (#146 PR 8a)", () => {
  const python = { ...good, tools: ["run_python"], waiting: [{ id: "call_py_1", name: "run_python", argsHash: "b".repeat(64) }], steps: "c".repeat(64), notices: [] };
  it("reads a waiting Python or folder record, with the earlier rounds' hash", () => {
    expect(parseToolDetails(python)).toEqual(python);
    const folder = { ...python, tools: ["web_search", "run_python", "folder"], waiting: [{ id: "c1", name: "write_file", argsHash: "d".repeat(64) }, { id: "c2", name: "delete_path", argsHash: "e".repeat(64) }] };
    expect(parseToolDetails(folder)).toEqual(folder);
  });
  it("still reads every older record: search, files, no tools, no steps hash", () => {
    expect(parseToolDetails(good)).toEqual(good);
    expect(parseToolDetails({ ...good, tools: [], waiting: [], status: "complete" })).not.toBeNull();
    expect(parseToolDetails({ ...good, status: "complete", waiting: [], pagesRead: [{ file: "Synthetic.pdf", read: [1], skipped: [] }], notices: ["files_partial"] })).not.toBeNull();
    expect(parseToolDetails(good)).not.toHaveProperty("steps");
  });
  it("keeps the folder tool names in step with lib/folder/tools.ts", async () => {
    const { FOLDER_TOOLS } = await import("@/lib/folder/tools");
    const { WAITING_NAMES } = await import("./details");
    expect([...WAITING_NAMES].sort()).toEqual(["web_search", "run_python", ...FOLDER_TOOLS.map(t => t.name)].sort());
  });
  it.each([
    ["a plugin call", { ...python, waiting: [{ id: "c", name: "wolfram_query", argsHash: "a".repeat(64) }] }],
    ["a repeated tool kind", { ...python, tools: ["run_python", "run_python"] }],
    ["an unknown tool kind", { ...python, tools: ["youtube"] }],
    ["a bad steps hash", { ...python, steps: "nope" }],
    ["a steps hash that isn't text", { ...python, steps: 7 }],
  ])("refuses %s", (_, value) => expect(parseToolDetails(value)).toBeNull());
});

describe("the round text seal and thinking level (#146 PR 8a, review round 1)", () => {
  const python = { ...good, tools: ["run_python"], waiting: [{ id: "call_py_1", name: "run_python", argsHash: "b".repeat(64) }], steps: "c".repeat(64), notices: [] };
  it("reads a waiting record with the text hash and thinking level, and one without them", () => {
    const sealed = { ...python, textHash: "f".repeat(64), thinkingLevel: "high" };
    expect(parseToolDetails(sealed)).toEqual(sealed);
    expect(parseToolDetails(python)).not.toHaveProperty("textHash");
  });
  it.each([
    ["a bad text hash", { ...python, textHash: "short" }],
    ["an unknown thinking level", { ...python, thinkingLevel: "max" }],
  ])("refuses %s", (_, value) => expect(parseToolDetails(value)).toBeNull());
});

describe("tool turn details with plugins and app files (#146 PR 8b)", () => {
  const python = { ...good, tools: ["run_python"], waiting: [{ id: "call_py_1", name: "run_python", argsHash: "b".repeat(64) }], steps: "c".repeat(64), notices: [] };
  const plugin = { ...python, tools: ["plugin"], plugins: ["github"], waiting: [{ id: "call_gh_1", name: "github_my_repos", argsHash: "d".repeat(64) }] };
  it("reads a waiting call to a tool of a plugin the turn chose, and an app-file record", () => {
    expect(parseToolDetails(plugin)).toEqual(plugin);
    const both = { ...plugin, tools: ["run_python", "folder", "plugin"], plugins: ["github", "wikipedia"], waiting: [{ id: "c1", name: "wikipedia_search", argsHash: "e".repeat(64) }, { id: "c2", name: "write_file", argsHash: "f".repeat(64) }] };
    expect(parseToolDetails(both)).toEqual(both);
    expect(parseToolDetails({ ...good, tools: ["app"], status: "complete", waiting: [] })).not.toBeNull();
  });
  it.each([
    ["a call to a plugin the turn didn't choose", { ...plugin, waiting: [{ id: "c", name: "notion_search", argsHash: "a".repeat(64) }] }],
    ["the removed Wolfram plugin", { ...plugin, plugins: ["wolfram"], waiting: [{ id: "c", name: "wolfram_query", argsHash: "a".repeat(64) }] }],
    ["YouTube (no tools)", { ...plugin, plugins: ["youtube"] }],
    ["a repeated plugin", { ...plugin, plugins: ["github", "github"] }],
    ["plugins without the plugin kind", { ...plugin, tools: ["run_python"] }],
    ["the plugin kind without plugins", { ...plugin, plugins: undefined }],
    ["plugins that aren't a list", { ...plugin, plugins: "github" }],
  ])("refuses %s", (_, value) => expect(parseToolDetails(value)).toBeNull());
});
