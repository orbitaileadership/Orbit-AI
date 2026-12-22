// Student-tester round 1 for #146 PR 8a: an Orbit tool reply that stopped (a round left waiting, Stop, a network
// failure mid-round) must not still say "Answering:" once it is no longer being written. Synthetic data, no network.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ToolChip } from "./orbit-chat";
import { ORBIT_TOOLS } from "@/config/orbit";

const details = (status: "waiting" | "partial" | "failed", tools: ("run_python" | "folder")[]) => ({
  version: ORBIT_TOOLS.version, modelId: "xai-default", provider: "xai" as const, demo: false, tools, status, rounds: 1,
  waiting: [], notices: [],
});

describe("ToolChip on a reply that didn't finish (tester R1)", () => {
  it("a reloaded waiting Python reply doesn't say it is still answering", () => {
    const html = renderToStaticMarkup(createElement(ToolChip, { details: details("waiting", ["run_python"]), status: "partial" }));
    expect(html).not.toContain("Answering:");
  });
  it("a folder reply stopped mid-round doesn't say it is still answering", () => {
    const html = renderToStaticMarkup(createElement(ToolChip, { details: details("partial", ["folder"]), status: "partial" }));
    expect(html).not.toContain("Answering:");
  });
});
