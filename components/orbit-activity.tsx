import { getModel } from "@/config/models";
import type { AdaptiveActivity, AdaptiveRun } from "@/lib/orbit/adaptive-contracts";

const PURPOSE: Record<AdaptiveActivity["stage"], string> = {
  planner: "Plan the response", summary: "Prepare bounded conversation context", task: "Produce bounded analysis",
  verification: "Check one selected task", escalation: "Rework one deficient task", synthesis: "Integrate accepted analyses", answer: "Answer directly",
};
const REASONS: Record<AdaptiveActivity["reason"], string> = {
  configured_policy: "Selected by configured policy; not a measured model ranking.", direct_request: "The request followed the direct-answer path.",
  dependency_ready: "Required dependencies were ready.", deterministic_check_passed: "Output structure and supplied source IDs passed deterministic checks; this does not prove correctness.",
  deterministic_check_failed: "Output failed structure or supplied-source-ID checks.", targeted_check: "Targeted model feedback applies only to this task; a failed status records a deficiency.",
  deficient_task: "A deficient task received a bounded recovery attempt.", integration_needed: "Accepted task analyses need one integrated answer.",
  context_limit: "The bounded context limit stopped this step.", insufficient_information: "Required information was insufficient.",
  unavailable: "A required model or capability was unavailable.", budget_limit: "Available allowance or the turn estimate limit stopped this step.",
  call_limit: "The turn's call limit stopped this step.", timeout: "The time limit stopped this step.", cancelled: "Work was cancelled.",
  invalid_output: "The output was invalid or incomplete.", dependency_failed: "A required dependency did not succeed.", provider_failed: "The provider attempt failed.",
};
const effortText = (effort: AdaptiveActivity["effort"]) => effort === "provider_default" ? "provider default" : effort === "disabled" ? "disabled (bounded helper policy)" : effort ?? "not recorded";
const durationText = (activity: AdaptiveActivity) => ["pending", "running"].includes(activity.status) ? "Duration recorded when this step ends" :
  `Reported duration: ${activity.durationMs < 1000 ? `${activity.durationMs} ms` : `${(activity.durationMs / 1000).toFixed(1)} s`}`;

/** Fixed role labels only: public activity contains no private planner/task prose. No requests or timers. */
export function AdaptiveActivityPanel({ run, answered, messageStatus }: { run: AdaptiveRun; answered: boolean; messageStatus?: string }) {
  const final = run.activities.findLast(activity => activity.stage === "answer" || activity.stage === "synthesis");
  const model = final?.modelId ? getModel(final.modelId)?.label : null;
  const hasWork = run.activities.some(activity => ["task", "verification", "escalation", "answer", "synthesis"].includes(activity.stage));
  const taskIds = [...new Set(run.activities.filter(activity => activity.stage === "task").map(activity => activity.taskId))];
  const taskName = (id: string | null) => id === null ? "" : `Task ${/^task-([1-9]\d*)$/.exec(id)?.[1] ?? taskIds.indexOf(id) + 1}`;
  return <details data-orbit-activity className="mb-3 min-w-0 max-w-full rounded-2xl border border-line bg-surface-100 text-xs text-ink-muted">
    <summary className="cursor-pointer rounded-2xl px-3 py-2.5 leading-5 hover:bg-surface-200">
      <span className="break-words">{run.demo ? "Adaptive Orbit demo · no provider calls" : `Adaptive Orbit · ${!hasWork && run.status !== "complete" ? "planning" : run.path === "direct" ? "direct path" : "coordinated tasks"}`}
        {model ? ` · ${answered ? "Answered by" : "Answer attempt:"} ${model} · effort ${effortText(final?.effort ?? null)}` : ""}
        {!run.demo && !answered ? ` · ${run.status === "running" ? "in progress" : "incomplete"}` : ""}
      </span>
      <span className="ml-2 whitespace-nowrap font-medium text-ink">Activity · {run.activities.length} recorded {run.activities.length === 1 ? "step" : "steps"}</span>
    </summary>
    <div className="space-y-3 border-t border-line px-3 py-3 leading-5">
      <p>{run.demo ? "This answer and path are simulated. No model answered and no provider calls were made." : run.path === "tasks" && hasWork ? "Coordinated task analyses feed one synthesis. Analyses are not source evidence. Checks target only a named task, not the whole answer." : hasWork ? "One planner selected a direct answer. No work tasks or synthesis were needed." : "Preparing or planning the request. A final answer path is not yet confirmed."}</p>
      <p>Requested thinking: <span className="font-medium text-ink">{run.requestedReasoning}</span>. {run.requestedReasoning === "auto" ? "Adaptive Auto uses supported proportional effort or native provider defaults." : "Supported explicit effort applies to adaptive tasks, checks, recovery and the final answer."} Planner and summary helpers retain their bounded configured policy. Actual effort is recorded per step.</p>
      <p>Generation status: {run.status}. {!run.demo && (answered ? "The answer is complete." : "A completed step does not confirm a complete saved answer.")} Recorded models identify selections or attempts, not proof that every row was billed. Completed calls may use allowance even if a later step fails.</p>
      <p>Message state: {messageStatus === "streaming" ? "still being received" : messageStatus === "complete" && (answered || run.demo) ? "complete" : "incomplete or unconfirmed"}. Generation and message-save states are separate; reopen the chat after a disconnected stream to check the saved result.</p>
      {run.activities.length ? <ol aria-label="Recorded Orbit activity" className="space-y-2">
        {run.activities.map((activity, index) => <li key={activity.id} className="min-w-0 rounded-xl bg-surface-200 p-3">
          <p className="break-words font-medium text-ink">{activity.taskId ? `${taskName(activity.taskId)} · ` : ""}{PURPOSE[activity.stage]} <span className="font-normal text-ink-muted">· {activity.status}</span></p>
          <p className="break-words">{activity.modelId && activity.provider ? `Model: ${getModel(activity.modelId)?.label ?? "not recorded"} · Provider: ${getModel(activity.modelId)?.providerLabel ?? "not recorded"}` : "No model recorded"} · effort {effortText(activity.effort)}</p>
          <p>{durationText(activity)}</p>
          <p>{REASONS[activity.reason]}</p>
          {activity.stage === "escalation" && activity.status === "complete" ? <p>Recovery accepted for {taskName(activity.taskId)}. Its earlier failed attempt remains in this history. {run.activities.slice(index + 1).some(check => check.taskId === activity.taskId && check.stage === "verification" && check.status === "complete") ? "A later targeted check completed for this task only." : "No later completed model check is recorded for this replacement."}</p> : null}
        </li>)}
      </ol> : <p>{run.demo ? "No call activity exists for this demo." : "No activity has been recorded yet."}</p>}
      <p>Context policy: bounded recent history and any available summary are used; older history may be omitted or partly summarized. Tasks retain original user requirements and corrections from that bounded context, with selected additional history and source excerpts. Excerpts do not imply access to an entire file. Private reasoning and worker analyses are not shown here.</p>
      <p>Durations belong to individual steps and may overlap; they are not total turn time. Opening this activity or reopening a saved chat starts no model call. There is no automatic replay; check the saved result before retrying manually.</p>
    </div>
  </details>;
}
