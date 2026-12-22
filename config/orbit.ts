import type { ProviderId } from "./models";

/** Configured candidates, not claims of comparative model quality. */
export const ORBIT = {
  version: "orbit-v2",
  // Cost-selected voting models, not a claim of benchmarked quality parity.
  voters: { openai: "openai-luna", anthropic: "anthropic-haiku-5-5", google: "google-3-1-flash-lite", xai: "xai-grok-4-3" } satisfies Record<ProviderId, string>,
  // Select an available model before voting; never substitute a failed lead at runtime.
  candidates: { openai: "openai-default", anthropic: "anthropic-default", google: "google-3-6-flash", xai: "xai-default" } satisfies Record<ProviderId, string>,
  ballotOutput: 256,
  specialistOutput: 900,
  answerOutput: 4_000,
  inputTokens: 8_000,
  contextRows: 100,
  maxAttachments: 3,
  // #146 PR 7a: the message box's limit, and the server's (orbitMessageTooLong below, both Orbit paths), so a message
  // the box accepts is never refused as too large after sending. About 5,000 tokens (lib/chat/context.ts).
  messageChars: 15_000,
  attachmentTokens: 2_000, // total file excerpts per turn; shared by all four voters, specialist and lead
  collaborationVotes: 3,
  helperBudgetMicros: 150_000,
  helperTimeoutMs: 30_000,
  voteRetryDelayMs: 1_000, // one Google HTTP 503 retry, within the original voter timeout and helper cap
  answerTimeoutMs: 150_000,
  enabled: () => process.env.ORBIT_MODE_ENABLED === "on",
};

/**
 * #146 PR 10: the removal switch for the four separate AI chats (ChatGPT, Claude, Gemini and Grok). Server only: never
 * a NEXT_PUBLIC_ variable; app/page.tsx passes the result to the browser as a prop. Unset (or anything but "on") means
 * off: Orbit is the only chat, old chats are read-only history and the server refuses new separate-AI requests.
 * Roll back by setting SINGLE_AI_CHATS_ENABLED=on in Vercel and redeploying, or by reverting the PR.
 */
export const SINGLE_AI_CHATS = { enabled: () => process.env.SINGLE_AI_CHATS_ENABLED === "on" };
/**
 * Whether students can use the four separate chats: the switch is on, or Orbit itself is off (ORBIT_MODE_ENABLED), so a
 * misconfigured deploy never leaves students with no AI. Every route and app/page.tsx use this one rule.
 */
export const singleAIChatsAvailable = () => SINGLE_AI_CHATS.enabled() || !ORBIT.enabled();

/** The server's message length check (#146 PR 7a round 2): the same limit as the Orbit message box. */
export const orbitMessageTooLong = (content: string) => content.length > ORBIT.messageChars;

/** Declarations only until the staged dispatcher lands. Activation needs separate approval. */
export const ADAPTIVE_ORBIT = Object.freeze({
  version: "orbit-adaptive-v1" as const,
  enabled: () => process.env.ORBIT_ADAPTIVE_ENABLED === "on",
  maxTasks: 3, maxDepth: 3, concurrency: 2, maxCalls: 8,
  maxVerifications: 1, maxEscalations: 1,
  inputTokens: ORBIT.inputTokens, finalOutputTokens: ORBIT.answerOutput,
  deadlineMs: 240_000, reservationBudgetMicros: 150_000,
  // Protect final answer/persistence time; monetary headroom is priced per turn in PR 2.
  finalizationHeadroomMs: 20_000,
  maxPlanChars: 16_000, maxTextChars: 1_000, maxReferences: 100,
  maxActivityEvents: 32,
});

/** Server-owned capability/quality priors, NOT measured rankings or live availability. */
export const ADAPTIVE_MODEL_POLICY = Object.freeze([
  { modelId: "openai-luna", floor: "basic", qualityPrior: 1, latencyPrior: 1 },
  { modelId: "anthropic-haiku-5-5", floor: "basic", qualityPrior: 1, latencyPrior: 1 },
  { modelId: "openai-default", floor: "advanced", qualityPrior: 2, latencyPrior: 2 },
  { modelId: "anthropic-default", floor: "advanced", qualityPrior: 2, latencyPrior: 2 },
  // #141: fails pre-stream on our Google key since Dec 13, so it ranks after the other advanced models; still eligible pre-dispatch.
  { modelId: "google-3-6-flash", floor: "advanced", qualityPrior: 1, latencyPrior: 1 },
  { modelId: "xai-default", floor: "advanced", qualityPrior: 2, latencyPrior: 2 },
] as const);

/** Each adaptive adapter invocation is one admitted attempt; no automatic retries. */
export const ADAPTIVE_STAGES = {
  planner: { operation: "orbit_plan", output: 1_200, timeoutMs: 30_000, final: false },
  task: { operation: "orbit_task", output: 2_000, timeoutMs: 60_000, final: false },
  verification: { operation: "orbit_verify", output: 900, timeoutMs: 30_000, final: false },
  escalation: { operation: "orbit_escalate", output: 2_000, timeoutMs: 60_000, final: false },
  synthesis: { operation: "orbit_synthesis", output: ORBIT.answerOutput, timeoutMs: ORBIT.answerTimeoutMs, final: true },
  answer: { operation: "orbit_adaptive_answer", output: ORBIT.answerOutput, timeoutMs: ORBIT.answerTimeoutMs, final: true },
  summary: { operation: "summary", output: 700, timeoutMs: 60_000, final: false },
} as const;
export type AdaptiveStage = keyof typeof ADAPTIVE_STAGES;
export type AdaptiveOperation = typeof ADAPTIVE_STAGES[AdaptiveStage]["operation"];
/** Planner/summary candidates are cheap configured priors; never silently change after dispatch. */
export const ADAPTIVE_PLANNERS = ["anthropic-haiku-5-5", "openai-luna"] as const;
/** Bounded untrusted analyses, not final student deliverables or measured quality claims. */
export const ADAPTIVE_EXECUTION = Object.freeze({
  analysisChars: 1_800, verifierChars: 900, analysisOutput: 900, verifierOutput: 300,
  verificationDomains: ["math", "code"] as readonly string[],
});

/** #146 PR 6: tool turns. A question that needs a tool goes to ONE AI, with no planner, voting or specialist.
 * The first available AI in this order answers (docs/ORBIT_TOOLS_PLAN.md section 4, row 4): Grok 4.7, then Claude
 * Sonnet 5.5, then GPT-6.1 Sol. IDs already listed above; no price, limit or model changes. It never swaps AI mid-turn.
 * The turn shares ADAPTIVE_ORBIT's $0.15 (reservationBudgetMicros), 8 calls (maxCalls) and 240 s (deadlineMs), and
 * ORBIT's 4,000-token answer cap (answerOutput). */
export const ORBIT_TOOLS = Object.freeze({
  version: "orbit-tools-v1" as const,
  searchModels: Object.freeze(["xai-default", "anthropic-default", "openai-default"] as const),
  // #146 PR 7a (plan section 4, row 3): a file question whose PDF has scanned or picture pages goes to an AI that reads PDF
  // pages (config/models.ts PDF_INPUT; Grok can't): Claude Sonnet 5.5, then GPT-6.1 Sol. Every other file or image
  // question uses searchModels. Existing IDs only; no price, limit or model change.
  pageModels: Object.freeze(["anthropic-default", "openai-default"] as const),
  // #146 PR 9b (plan section 4, row 2): a voice-conversation turn goes to a quick AI: Claude Haiku 5.5, then GPT-6 Luna.
  // Both read images and PDF pages (config/models.ts PDF_INPUT). It ignores the thinking level and answers in at most
  // VOICE_MAX_OUTPUT tokens (lib/chat/turn.ts). Existing IDs only; no price, limit or model change.
  voiceModels: Object.freeze(["anthropic-haiku-5-5", "openai-luna"] as const),
  // #146 PR 8a: the files/folder preview reads at most this many of a company's earliest and latest tool replies to name
  // it among the AIs that read the chat's files, so one unreadable row doesn't hide a company that has valid ones.
  readerRows: 5,
  // #146 PR 8c: an Orbit tool turn reads at most this many of the chat's newest messages (newest first, then in order),
  // so in a chat longer than the database's 1,000-row reply its newest question and replies are always read.
  historyRows: 1_000,
});

/** #146 PR 9a: Create image in Orbit. Only OpenAI makes Orbit's images (docs/ORBIT_TOOLS_PLAN.md section 5; the issue's
 * "only OpenAI makes images"): the server always uses IMAGE_MODELS[provider] from config/models.ts, whatever the browser
 * sends, and never tries another provider. Its flat price stays in config/models.ts. An image is its own request, so it
 * isn't counted in a tool turn's $0.15 / 8 calls; the flat price, the allowance and the rate limit bound it. */
export const ORBIT_IMAGES = Object.freeze({
  provider: "openai" as const,
  /** The longest description, in characters. A longer one is refused (400 too_long), never cut. */
  maxPrompt: 4000,
});
