import type { StepResult } from "@/lib/folder/run";
import type { ToolCall } from "@/lib/providers/types";

// Reading one turn's response in the browser (#146 PR 6, moved from app/chat/chat-app.tsx).
// The four chats keep their own outer loop (app/chat/chat-app.tsx): when the model asks for tools, the screen runs
// them and sends the results back to continue the same reply. Orbit reads one response per question; its AI is
// offered no tools. Search is only passed on: the server runs it and never accepts results from the browser.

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
