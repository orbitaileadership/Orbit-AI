import type { Step, StepResult } from "@/lib/folder/run";
import type { ToolCall } from "@/lib/providers/types";

// The browser side of a turn that takes several requests (#146 PR 6, moved from app/chat/chat-app.tsx).
// One request per model round. When the model asks for tools, the screen runs them, then sends the results back
// to continue the same reply. Both the four chats and Orbit use this loop. Search is only passed on: the server
// runs it and never accepts results from the browser.

/** One line of a turn's newline-delimited JSON response. */
export type TurnEvent = { t?: string; [key: string]: unknown };
/** The model asked for tools and is waiting for their results. */
export type ToolTurn = { replyId: string; text: string; calls: ToolCall[] };

/** Read one response to the end, passing every event on. Returns the tool round the model asked for, if any. */
export async function readTurn(body: ReadableStream<Uint8Array>, onEvent: (ev: TurnEvent) => void): Promise<ToolTurn | null> {
  let toolTurn: ToolTurn | null = null;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      if (!line.trim()) continue;
      const ev = JSON.parse(line) as TurnEvent;
      if (ev.t === "tool_calls") toolTurn = { replyId: ev.replyId as string, text: (ev.text as string | undefined) ?? "", calls: (ev.calls as ToolCall[] | undefined) ?? [] };
      else onEvent(ev);
    }
  }
  return toolTurn;
}

/** What the activity line says while the server runs a search the model asked for. */
export const SEARCH_STEP_DETAIL = "Request sent; the server will supply search results.";

/** The search step: a placeholder only. The next authenticated round performs the search and replaces it. */
export function searchStepResult(call: ToolCall): StepResult {
  return { id: call.id, name: call.name, output: "Search requested. Await server-provided results.", status: "ok" };
}

/**
 * Send the first request, then keep sending continuations while the model asks for tools.
 * `post` returns null to stop (an error it has already shown). `runCalls` returns null to stop with the reply left
 * partial (it marks it). `continuation` builds the next request from every step so far.
 */
export async function runToolLoop(o: {
  first: object;
  post: (body: object) => Promise<Response | null>;
  onEvent: (ev: TurnEvent) => void;
  runCalls: (turn: ToolTurn) => Promise<StepResult[] | null>;
  continuation: (turn: ToolTurn, steps: Step[]) => object;
}): Promise<void> {
  const steps: Step[] = [];
  let body = o.first;
  for (;;) {
    const res = await o.post(body);
    if (!res?.body) return;
    const toolTurn = await readTurn(res.body, o.onEvent);
    if (!toolTurn) return;
    const results = await o.runCalls(toolTurn);
    if (!results) return;
    steps.push({ text: toolTurn.text, calls: toolTurn.calls, results });
    body = o.continuation(toolTurn, steps);
  }
}
