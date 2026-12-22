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

import { vi } from "vitest";
describe("runToolStep (#146 PR 8a): the browser side of an Orbit Python or folder round", async () => {
  const { runToolStep, loadDataFiles, DECLINED_OUTPUT, STOPPED_OUTPUT } = await import("./tool-loop");
  type Deps = Parameters<typeof runToolStep>[1];
  const ok = { ok: true, stdout: "4.0\n", stderr: "", error: null, files: [] } as unknown as Awaited<ReturnType<NonNullable<Deps["python"]>>>["result"];
  const py = { id: "p1", name: "run_python", args: { code: "print(4.0)" } };
  const read = { id: "r1", name: "read_file", args: { path: "notes.md" } };
  const edit = { id: "w1", name: "write_file", args: { path: "notes.md", content: "Synthetic" } };
  const del = { id: "d1", name: "delete_path", args: { path: "old.md" } };
  function deps(extra: Partial<Deps> = {}, decide: boolean | "never" = true) {
    const seen: Record<string, string[]> = {}, folderCalls: [string, boolean][] = [];
    const d: Deps = {
      signal: new AbortController().signal, newId: c => `a-${c.id}`,
      activity: (id, _base, patch) => { if (patch.status) (seen[id] ??= []).push(patch.status); },
      python: async () => ({ result: ok, missing: [] }),
      folder: { run: async (name, _args, dry) => { folderCalls.push([name, dry]); return { ok: true, output: dry ? "Will write notes.md" : `${name} done` }; }, approvalMode: "ask" },
      approve: async () => decide === "never" ? new Promise<boolean>(() => {}) : decide,
      resultForModel: r => `stdout: ${r.stdout}`,
      ...extra,
    };
    return { d, seen, folderCalls };
  }
  it("runs Python with nothing to approve and tells the AI the result", async () => {
    const { d, seen } = deps();
    expect(await runToolStep([py], d)).toEqual([{ id: "p1", name: "run_python", output: "stdout: 4.0\n", status: "ok" }]);
    expect(seen["a-p1"]).toEqual(["running", "ok"]);
  });
  it("tells the AI a failed run failed, and which data files couldn't load", async () => {
    const { d } = deps({ python: async () => ({ result: { ...ok, ok: false, error: "Timed out" }, missing: ["marks.csv"] }) });
    const [r] = await runToolStep([py], d);
    expect(r.status).toBe("error");
    expect(r.output).toContain("marks.csv");
  });
  it("reads straight away, but a change waits for the student's yes (checked first)", async () => {
    const { d, seen, folderCalls } = deps();
    const out = await runToolStep([read, edit], d);
    expect(out.map(r => r.status)).toEqual(["ok", "ok"]);
    expect(folderCalls).toEqual([["read_file", false], ["write_file", true], ["write_file", false]]);
    expect(seen["a-w1"]).toEqual(["running", "waiting", "running", "ok"]);
  });
  it("a declined change is told to the AI as declined, and nothing is written", async () => {
    const { d, folderCalls } = deps({}, false);
    expect(await runToolStep([edit], d)).toEqual([{ id: "w1", name: "write_file", output: DECLINED_OUTPUT, status: "declined" }]);
    expect(folderCalls).toEqual([["write_file", true]]);
  });
  it("Don't ask for edits applies changes, but a delete always asks", async () => {
    const asked: string[] = [];
    const { d, folderCalls } = deps({ approve: async id => { asked.push(id); return true; } });
    d.folder = { ...d.folder!, approvalMode: "edits" };
    await runToolStep([edit, del], d);
    expect(asked).toEqual(["a-d1"]);
    expect(folderCalls.filter(([, dry]) => !dry).map(([n]) => n)).toEqual(["write_file", "delete_path"]);
  });
  it("Stop while a change waits declines it and the rest, and nothing more runs", async () => {
    const stop = new AbortController();
    const { d, folderCalls } = deps({ signal: stop.signal, approve: (_id, signal) => new Promise(resolve => signal.addEventListener("abort", () => resolve(false))) });
    const pending = runToolStep([edit, read], d);
    await new Promise(r => setTimeout(r, 0));
    stop.abort();
    const out = await pending;
    expect(out).toEqual([{ id: "w1", name: "write_file", output: STOPPED_OUTPUT, status: "declined" }, { id: "r1", name: "read_file", output: STOPPED_OUTPUT, status: "declined" }]);
    expect(folderCalls).toEqual([["write_file", true]]);
  });
  it("a folder call without a folder, or an unknown tool, is an error result and never runs", async () => {
    const { d } = deps({ folder: undefined });
    const out = await runToolStep([read, { id: "x", name: "wolfram_query", args: {} }], d);
    expect(out.map(r => r.output)).toEqual(["Error: No folder is connected.", "Error: Unknown tool wolfram_query."]);
  });
  it("lost folder permission marks the folder offline", async () => {
    let offline = false;
    const { d } = deps();
    d.folder = { run: async () => ({ ok: false, error: "The browser didn't allow access to the folder." }), approvalMode: "ask", onDenied: () => { offline = true; } };
    const [r] = await runToolStep([read], d);
    expect(r.status).toBe("error");
    expect(offline).toBe(true);
  });
  it("downloads each data file once per reply and gives the sandbox its own copy", async () => {
    const download = vi.fn(async (id: string) => id === "missing" ? null : new TextEncoder().encode("a,b\n1,2").buffer as ArrayBuffer);
    const cache = new Map();
    const files = [{ id: "f1", name: "marks.csv" }, { id: "missing", name: "gone.csv" }];
    const first = await loadDataFiles(files, cache, new AbortController().signal, download);
    await loadDataFiles(files, cache, new AbortController().signal, download);
    expect(first.files.map(f => f.name)).toEqual(["marks.csv"]);
    expect(first.missing).toEqual(["gone.csv"]);
    expect(download.mock.calls.filter(c => c[0] === "f1")).toHaveLength(1);
    expect(first.files[0].bytes).not.toBe(cache.get("f1").bytes);
  });
});

describe("runToolStep plugin steps (#146 PR 8b): the same rules as the four chats", async () => {
  const { runToolStep } = await import("./tool-loop");
  type Deps = Parameters<typeof runToolStep>[1];
  const repos = { id: "g1", name: "github_my_repos", args: {} };
  const send = { id: "m1", name: "gmail_send", args: { to: "student@example.test", subject: "Synthetic", body: "Hello" } };
  const notion = { id: "n1", name: "notion_search", args: { query: "notes" } };
  function deps(run: NonNullable<Deps["plugin"]>["run"], decide: boolean[] = [true], edits?: Record<string, string>) {
    const seen: string[] = [], ran: [string, Record<string, unknown>][] = [];
    const d: Deps = {
      signal: new AbortController().signal, newId: c => `a-${c.id}`, resultForModel: () => "",
      activity: (_id, _base, patch) => { if (patch.status) seen.push(patch.status); },
      approve: async () => decide.shift() ?? false,
      plugin: { ids: ["github", "gmail"], run: async (name, args) => { ran.push([name, args]); return run(name, args); }, edits: () => edits },
    };
    return { d, seen, ran };
  }
  it("runs a chosen plugin's read with the student's sign-in, straight away", async () => {
    const { d, seen, ran } = deps(async () => ({ ok: true, output: "synthetic-repo" }));
    expect(await runToolStep([repos], d)).toEqual([{ id: "g1", name: "github_my_repos", output: "synthetic-repo", status: "ok" }]);
    expect(seen).toEqual(["running", "ok"]); expect(ran).toHaveLength(1);
  });
  it("an action waits for the student's OK; declined, nothing is sent and the AI is told", async () => {
    const { d, seen, ran } = deps(async () => ({ ok: true, output: "Sent." }), [false]);
    const out = await runToolStep([send], d);
    expect(out[0]).toMatchObject({ status: "declined", output: expect.stringContaining("chose not to send this email") });
    expect(seen).toEqual(["waiting", "declined"]); expect(ran).toHaveLength(0);
  });
  it("an action confirmed with edits runs with the edited fields, and the AI hears the final version", async () => {
    const { d, ran } = deps(async () => ({ ok: true, output: "Sent." }), [true], { subject: "Edited" });
    const out = await runToolStep([send], d);
    expect(ran[0][1]).toMatchObject({ subject: "Edited" });
    expect(out[0].output).toContain("The student edited the draft before confirming");
  });
  it("a signed-out app shows Connect; not connecting tells the AI and stops there", async () => {
    const { d, seen } = deps(async () => ({ ok: false, error: "Sign in to GitHub again to use it.", connect: "github" }), [false]);
    const out = await runToolStep([repos], d);
    expect(seen).toEqual(["running", "connect", "declined"]);
    expect(out[0]).toMatchObject({ status: "declined", output: expect.stringContaining("chose not to connect GitHub") });
  });
  it("a call to a plugin that wasn't chosen is an error result and never runs", async () => {
    const { d, ran } = deps(async () => ({ ok: true, output: "x" }));
    expect((await runToolStep([notion], d))[0]).toMatchObject({ status: "error", output: "Error: Unknown tool notion_search." });
    expect(ran).toHaveLength(0);
  });
});
