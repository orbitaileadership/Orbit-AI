// Student-tester round 2 for #146 PR 8a: when the server refuses a Python or folder round (400 bad_request, tool:true;
// for example a stale round after another tab changed the chat), the student is told to check attached files they
// never attached. Synthetic data, no network.
import { describe, expect, it } from "vitest";
import { toolErrorText } from "./orbit-chat";

describe("a refused tool round with no files attached (tester R2)", () => {
  it("doesn't tell the student to check attached files (Run Python)", () => {
    expect(toolErrorText("bad_request", false, { search: false, python: true, folder: false })).not.toMatch(/attached files/i);
  });
  it("doesn't tell the student to check attached files (Folder)", () => {
    expect(toolErrorText("bad_request", false, { search: false, python: false, folder: true })).not.toMatch(/attached files/i);
  });
});
