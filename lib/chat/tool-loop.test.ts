import { describe, expect, it } from "vitest";
import { readTurn, searchStepResult, SEARCH_STEP_DETAIL, type TurnEvent } from "./tool-loop";

// Browser side of a multi-request turn, with synthetic server responses only.
const stream = (...chunks: string[]) => new ReadableStream<Uint8Array>({
  start(c) { for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk)); c.close(); },
});
const ndjson = (...events: object[]) => events.map((e) => JSON.stringify(e) + "\n").join("");
const call = { id: "search-1", name: "web_search", args: { query: "synthetic library hours" } };

describe("readTurn", () => {
  it("passes every event on, even when a line is split across chunks", async () => {
    const seen: TurnEvent[] = [];
    const text = ndjson({ t: "meta", conversationId: "c" }, { t: "delta", v: "Hi" }, { t: "done", status: "complete" });
    const turn = await readTurn(stream(text.slice(0, 17), text.slice(17, 40), text.slice(40), "\n"), (ev) => seen.push(ev));
    expect(turn).toBeNull();
    expect(seen.map((e) => e.t)).toEqual(["meta", "delta", "done"]);
  });

  it("returns the tool round instead of passing it on", async () => {
    const seen: TurnEvent[] = [];
    const turn = await readTurn(stream(ndjson({ t: "delta", v: "Let me check." }, { t: "tool_calls", replyId: "r1", text: "Let me check.", calls: [call] })), (ev) => seen.push(ev));
    expect(turn).toEqual({ replyId: "r1", text: "Let me check.", calls: [call] });
    expect(seen.map((e) => e.t)).toEqual(["delta"]);
  });
});

describe("search step", () => {
  it("only passes the request on: the server supplies the results", () => {
    expect(searchStepResult(call)).toEqual({ id: "search-1", name: "web_search", output: "Search requested. Await server-provided results.", status: "ok" });
    expect(SEARCH_STEP_DETAIL).toBe("Request sent; the server will supply search results.");
  });
});
