import type { Activity } from "@/components/folder-activity";
import type { StepResult } from "@/lib/folder/run";
import { describeCall } from "@/lib/folder/tools";
import type { ToolCall } from "@/lib/providers/types";
import { actionDraft, isPluginAction, PLUGIN_BY_ID, pluginLinks, pluginOfTool } from "./catalog";
import type { PluginResult } from "./run";

// One plugin call, run in the student's browser with their own sign-in (lib/plugins/run.ts). Moved here unchanged
// from the four chats' loop (app/chat/chat-app.tsx) by #146 PR 8b, so the four chats and Orbit run plugin steps the
// same way, with one copy of the rules:
// - an action in an app (send an email, add an event, rename a file) always shows its editable card and waits for the
//   student's OK, whatever the folder approval setting; a declined action is told to the AI and nothing is done;
// - an app that isn't connected shows Connect and carries on once the student signs in (or tells the AI they didn't).

export const EMAIL_TOOLS = new Set(["gmail_send", "gmail_create_draft", "outlook_send", "outlook_create_draft"]);

export type PluginStepDeps = {
  /** Update the call's activity line. */
  set: (patch: Partial<Activity>) => void;
  /** Wait for the student's answer on the card shown (confirm, or Connect); false on decline or Stop. */
  wait: () => Promise<boolean>;
  /** The student's edits to the card, if any, read once after they confirmed. */
  edits: () => Record<string, string> | undefined;
  /** lib/plugins/run.ts runPluginTool (passed in, so tests need no browser). */
  run: (name: string, args: Record<string, unknown>) => Promise<PluginResult>;
};

export async function runPluginCall(c: ToolCall, deps: PluginStepDeps): Promise<StepResult> {
  const { set } = deps;
  let args = c.args;
  if (isPluginAction(c.name)) {
    if (EMAIL_TOOLS.has(c.name)) set({ status: "waiting", detail: c.args.reply_to ? "reply" : undefined, email: { to: String(c.args.to ?? ""), cc: String(c.args.cc ?? ""), subject: String(c.args.subject ?? ""), body: String(c.args.body ?? "") } });
    else set({ status: "waiting", action: actionDraft(c.name, c.args) ?? undefined });
    const ok = await deps.wait();
    const edited = deps.edits();
    if (!ok) {
      set({ status: "declined", email: undefined, action: undefined });
      return { id: c.id, name: c.name, output: `The student chose not to ${/_send$/.test(c.name) ? "send this email" : "do this"}. Don't try it again; ask what they'd like to change, or leave it.`, status: "declined" };
    }
    if (edited) args = { ...c.args, ...edited };
    set({ status: "running", email: undefined, action: undefined, label: describeCall(c.name, args) });
  } else set({ status: "running" });
  let r = await deps.run(c.name, args);
  if (!r.ok && r.connect) {
    set({ status: "connect", connect: r.connect });
    const connected = await deps.wait();
    if (!connected) {
      set({ status: "declined", connect: undefined });
      return { id: c.id, name: c.name, output: `The student chose not to connect ${PLUGIN_BY_ID.get(pluginOfTool(c.name)!)?.name ?? "the app"} now. Don't call its tools again in this reply; answer without it or say what you'd need.`, status: "declined" };
    }
    set({ status: "running", connect: undefined });
    r = await deps.run(c.name, args);
  }
  if (r.ok) {
    set({ status: "ok", links: pluginLinks(c.name, r.output) });
    const changed = args === c.args ? "" : EMAIL_TOOLS.has(c.name)
      ? `\nThe student edited the draft before confirming. Final version: to ${args.to}${args.cc ? `, cc ${args.cc}` : ""}; subject: ${args.subject}\n${args.body}`
      : "\nThe student edited it before confirming (the result above is the final version).";
    return { id: c.id, name: c.name, output: r.output + changed, status: "ok" };
  }
  set({ status: "error", detail: r.error, connect: undefined });
  return { id: c.id, name: c.name, output: `Error: ${r.error}`, status: "error" };
}
