// Slack channel per feature (see AGENTS.md "Features").
// - A `feature` issue is opened: create a Slack channel named from its "Slack channel" field, invite Noah and Jake,
//   post the brief there and announce it in #orbit-codex. The channel ID is saved in a marker comment on the issue.
// - A PR that says "Part of #N" is opened, labeled needs-human, merged or closed: post one line in that channel.
// - Any risky (needs-human) PR, feature or not, also gets its approval request in #orbit-releases.
// - The issue is closed: post the result, announce it in #orbit-codex and archive the channel.
// - A trusted comment on an open feature issue starts with OWNER_QUESTION: post an excerpt to the feature's channel,
//   mentioning Noah and Jake, with a link back to the comment (AGENTS.md "Features" step 7).
// Checked out from main for issues, issue_comment and pull_request events, never from PR code. Uses issue and PR metadata the
// agents wrote for teammates; no code, secrets or student data. Logs IDs only.

import { readFile } from "node:fs/promises";
import { slackEscape } from "./daily-summary.mjs";

export const MARKER = "orbit-feature-channel";
const MAX_NAME = 30;

/** Slack-safe channel name from the brief's "Slack channel" field, or feature-<number> when it is unusable. */
export function channelName(raw, number) {
  const name = String(raw ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^#/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_NAME)
    .replace(/-+$/, "");
  return /[a-z]/.test(name) ? name : `feature-${number}`;
}

/** Reads the "### Heading" sections of an issue body (the dispatcher's brief). Keys are lowercase headings. */
export function sections(body) {
  const out = {};
  let current = null;
  for (const line of String(body ?? "").split(/\r?\n/)) {
    const heading = line.match(/^###\s+(.+?)\s*$/);
    if (heading) { current = heading[1].toLowerCase(); out[current] = []; continue; }
    if (current) out[current].push(line);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join("\n").trim()]));
}

/** The feature issue a PR belongs to, from a line that starts with "Part of #N" (or "Closes #N"). */
export function linkedIssue(prBody) {
  const match = String(prBody ?? "").match(/^\s*(?:part of|closes|fixes|resolves)\s+#(\d+)\b/im);
  return match ? Number(match[1]) : null;
}

/** Channel ID saved by this workflow, trusting only comments written by github-actions. */
export function channelFromComments(comments) {
  const pattern = new RegExp(`<!--\\s*${MARKER}:\\s*(C[A-Z0-9]+)\\s*-->`);
  for (const c of comments ?? []) {
    if (c.user?.login !== "github-actions[bot]") continue;
    const match = String(c.body ?? "").match(pattern);
    if (match) return match[1];
  }
  return null;
}

const hasLabel = (item, name) => (item?.labels ?? []).some(l => (typeof l === "string" ? l : l.name) === name);
/** Author-written text as one escaped line of at most `max` characters, so it can't fake extra lines. */
export function oneLine(text, max = 120) {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  return slackEscape(flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat);
}
const link = (url, text) => `<${url}|${oneLine(text)}>`;

export function introMessage(issue) {
  const s = sections(issue.body);
  const prs = (s["pull requests"] ?? "").split(/\r?\n/).filter(l => /^\s*[-*]\s*\[[ xX]\]/.test(l)).slice(0, 15);
  return [
    `:rocket: *${oneLine(issue.title)}* · ${link(issue.html_url, `#${issue.number}`)}`,
    s.summary ? slackEscape(s.summary) : null,
    prs.length ? `\n*Pull requests*\n${prs.map(l => slackEscape(l.trim())).join("\n")}` : null,
    "\nProgress is posted here. Safe PRs merge on their own; risky ones wait for Noah or Jake to reply `approve`.",
  ].filter(Boolean).join("\n");
}

export function announceMessage(issue, channelId) {
  const summary = sections(issue.body).summary;
  return `:rocket: New feature: *${oneLine(issue.title)}* → <#${channelId}>` + (summary ? `\n${oneLine(summary, 300)}` : "");
}

export function closedMessages(issue, channelId) {
  const head = issue.state_reason === "not_planned" ? ":no_entry_sign: Stopped" : ":white_check_mark: Shipped";
  const ref = `*${oneLine(issue.title)}* (${link(issue.html_url, `#${issue.number}`)})`;
  return {
    channel: `${head}: ${ref}. This channel is now archived.`,
    feed: `${head}: ${ref} · <#${channelId}>`,
  };
}

/** Slack message metadata type for approval requests; backbone/slack/slack-approve.mjs reads it. */
export const APPROVAL_REQUEST = "orbit_approval_request";

/** An approval request for a risky PR, pinned to its current head commit. */
export function approvalRequest(pr, repo, { updated = false } = {}) {
  const ref = link(pr.html_url, `#${pr.number} ${pr.title}`);
  const sha = pr.head.sha;
  return {
    text: `:raising_hand: ${ref}${updated ? " has new commits and" : ""} needs Noah or Jake. ` +
      `Reply \`approve\` in this thread to merge commit \`${sha.slice(0, 7)}\` once checks pass. ` +
      "If more commits are pushed, a new request replaces this one.",
    metadata: { event_type: APPROVAL_REQUEST, event_payload: { repo, pr: pr.number, sha } },
  };
}

/** What to post for a PR event: { text, metadata? }, or null when the event isn't worth posting. */
export function prMessage(action, pr, label, repo) {
  const ref = link(pr.html_url, `#${pr.number} ${pr.title}`);
  const risky = hasLabel(pr, "needs-human") && !pr.draft && pr.state !== "closed";
  if (action === "closed") return { text: pr.merged ? `:white_check_mark: ${ref} merged.` : `:x: ${ref} closed without merging.` };
  if (action === "opened" || action === "reopened" || action === "ready_for_review") {
    if (pr.draft) return null;
    return risky ? approvalRequest(pr, repo) : { text: `:hammer_and_wrench: ${ref} opened. It merges on its own once checks pass.` };
  }
  if (action === "labeled" && label === "needs-human" && risky) return approvalRequest(pr, repo);
  if (action === "synchronize" && risky) return approvalRequest(pr, repo, { updated: true });
  return null;
}

/** Requests older than this are posted again: Slack approvals only reads the last 7 days. */
const REQUEST_MAX_AGE_DAYS = 6;

/** True when the channel has a recent approval request from this bot for this PR at this commit. */
export function hasRequest(messages, { pr, sha, botUser, nowMs = Date.now() }) {
  const newerThan = nowMs / 1000 - REQUEST_MAX_AGE_DAYS * 86400;
  return (messages ?? []).some(m => m.user === botUser && Number(m.ts) > newerThan &&
    m.metadata?.event_type === APPROVAL_REQUEST && m.metadata.event_payload?.pr === pr && m.metadata.event_payload?.sha === sha);
}

/** First line of a feature session's question comment for Noah and Jake (AGENTS.md "Features" step 7). */
export const OWNER_QUESTION = "<!-- orbit-owner-question -->";
const QUESTION_MAX_CHARS = 1500;
const QUESTION_MAX_LINES = 20;
const TRUSTED_ASSOCIATIONS = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);

/** True when the first non-blank line of a comment is exactly the owner-question marker. */
export function isOwnerQuestion(body) {
  const first = String(body ?? "").split(/\r?\n/).find(l => l.trim() !== "");
  return first?.trim() === OWNER_QUESTION;
}

/** Comments count only from people with write access to this repo, never from bots. */
export function trustedAuthor(comment) {
  return comment?.user?.type === "User" && TRUSTED_ASSOCIATIONS.has(comment?.author_association);
}

/** The question without its marker line, escaped and capped, as Slack quote lines. */
export function questionExcerpt(body) {
  const lines = String(body ?? "").replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex(l => l.trim() !== "");
  let rest = (start === -1 ? [] : lines.slice(start + 1)).join("\n").trim().split("\n");
  let cut = false;
  if (rest.length > QUESTION_MAX_LINES) { rest = rest.slice(0, QUESTION_MAX_LINES); cut = true; }
  let text = rest.join("\n");
  if (text.length > QUESTION_MAX_CHARS) { text = text.slice(0, QUESTION_MAX_CHARS).trimEnd(); cut = true; }
  const quoted = text ? slackEscape(text).split("\n").map(l => `> ${l}`).join("\n") : "> (no text)";
  return { text: quoted, cut };
}

/** Slack message for an owner question: script-built mentions, escaped excerpt, link to the comment. */
export function ownerQuestionMessage(issue, comment, members) {
  const mentions = (members ?? []).filter(id => /^U[A-Z0-9]+$/.test(id)).map(id => `<@${id}>`).join(" ");
  const { text, cut } = questionExcerpt(comment.body);
  return [
    `:question: ${mentions ? `${mentions} ` : ""}The feature session has a question on *${oneLine(issue.title)}* (${link(issue.html_url, `#${issue.number}`)}):`,
    text + (cut ? "\n> …" : ""),
    `${cut ? "Full question on GitHub" : "Answer on GitHub"}: <${comment.html_url}|open the comment>`,
  ].join("\n");
}

function clients(env) {
  const { SLACK_BOT_TOKEN: slackToken, GITHUB_TOKEN: ghToken, GITHUB_REPOSITORY: repo } = env;
  const gh = async (method, path, body) => {
    const res = await fetch(`https://api.github.com${path}`, {
      method,
      headers: { Authorization: `Bearer ${ghToken}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`GitHub ${method} ${path} failed: ${res.status}`);
    return res.json();
  };
  const slack = async (method, args) => {
    // chat.postMessage takes JSON; other methods (conversations.*) take form fields.
    const json = method === "chat.postMessage";
    const res = await fetch(`https://slack.com/api/${method}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${slackToken}`,
        "Content-Type": json ? "application/json; charset=utf-8" : "application/x-www-form-urlencoded",
      },
      body: json ? JSON.stringify(args) : new URLSearchParams(Object.entries(args).map(([k, v]) => [k, String(v)])).toString(),
    });
    return res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  };
  const post = async (channel, text, metadata) => {
    const body = await slack("chat.postMessage", { channel, text, unfurl_links: false, unfurl_media: false, ...(metadata ? { metadata } : {}) });
    if (!body.ok) throw new Error(`Slack chat.postMessage to ${channel} failed: ${body.error}`);
    return body;
  };
  const savedChannel = async number => channelFromComments(await gh("GET", `/repos/${repo}/issues/${number}/comments?per_page=100`));
  return { gh, slack, post, savedChannel, repo };
}

async function createChannel(slack, base) {
  for (let i = 1; i <= 9; i++) {
    const name = i === 1 ? base : `${base.slice(0, MAX_NAME - 2).replace(/-+$/, "")}-${i}`;
    const body = await slack("conversations.create", { name, is_private: false });
    if (body.ok) return body.channel;
    if (body.error !== "name_taken") throw new Error(`Slack conversations.create failed: ${body.error}`);
  }
  throw new Error(`Slack channel names ${base} to ${base}-9 are all taken.`);
}

async function onIssueOpened(issue, env, c) {
  if (!hasLabel(issue, "feature") || issue.state !== "open") { console.log(`Issue ${issue.number} is not an open feature; skipped.`); return; }
  if (await c.savedChannel(issue.number)) { console.log(`Issue ${issue.number} already has a channel; skipped.`); return; }

  const channel = await createChannel(c.slack, channelName(sections(issue.body)["slack channel"], issue.number));
  // Save the channel first, so a later failure can't make a rerun create a second channel.
  await c.gh("POST", `/repos/${c.repo}/issues/${issue.number}/comments`, {
    body: `<!-- ${MARKER}: ${channel.id} -->\nSlack channel for this feature: #${channel.name}`,
  });
  const members = (env.SLACK_FEATURE_MEMBERS ?? "").split(",").map(s => s.trim()).filter(Boolean);
  if (members.length) {
    const invited = await c.slack("conversations.invite", { channel: channel.id, users: members.join(","), force: true });
    if (!invited.ok && invited.error !== "already_in_channel") console.log(`Invite to ${channel.id} failed: ${invited.error}`);
  }
  await c.post(channel.id, introMessage(issue));
  if (env.SLACK_CODEX_CHANNEL_ID) await c.post(env.SLACK_CODEX_CHANNEL_ID, announceMessage(issue, channel.id));
  else console.log("SLACK_CODEX_CHANNEL_ID is not set; no #orbit-codex announcement.");
  console.log(`Created channel ${channel.id} for issue ${issue.number}.`);
}

async function onIssueClosed(issue, env, c) {
  if (!hasLabel(issue, "feature")) { console.log(`Issue ${issue.number} is not a feature; skipped.`); return; }
  const channelId = await c.savedChannel(issue.number);
  if (!channelId) { console.log(`Issue ${issue.number} has no channel; skipped.`); return; }
  const text = closedMessages(issue, channelId);
  await c.post(channelId, text.channel);
  if (env.SLACK_CODEX_CHANNEL_ID) await c.post(env.SLACK_CODEX_CHANNEL_ID, text.feed);
  const archived = await c.slack("conversations.archive", { channel: channelId });
  if (!archived.ok && archived.error !== "already_archived") throw new Error(`Slack conversations.archive failed: ${archived.error}`);
  console.log(`Archived channel ${channelId} for issue ${issue.number}.`);
}

/** Where to post a PR message: the feature's channel, and #orbit-releases for every approval request. */
export function targetsFor(message, { featureChannel, releasesChannel }) {
  const targets = [];
  if (featureChannel) targets.push({ channel: featureChannel, text: message.text });
  if (message.metadata && releasesChannel && releasesChannel !== featureChannel) {
    targets.push({ channel: releasesChannel, text: message.text + (featureChannel ? ` Feature channel: <#${featureChannel}>.` : "") });
  }
  return targets;
}

async function featureChannelFor(pr, c) {
  const number = linkedIssue(pr.body);
  if (!number) return null;
  const issue = await c.gh("GET", `/repos/${c.repo}/issues/${number}`);
  if (issue.pull_request || !hasLabel(issue, "feature")) return null;
  return c.savedChannel(number);
}

async function onPullRequest(action, eventPr, label, env, c) {
  // The event can describe the PR from before its labels were added (`gh pr create --label` adds them just after
  // opening), so decide from the PR as it is now. A closed PR's event is already final.
  const pr = action === "closed" ? eventPr : await c.gh("GET", `/repos/${c.repo}/pulls/${eventPr.number}`);
  const message = prMessage(action, pr, label, c.repo);
  if (!message) { console.log(`PR ${pr.number} ${action}: nothing to post.`); return; }
  const featureChannel = await featureChannelFor(pr, c);
  const targets = targetsFor(message, { featureChannel, releasesChannel: env.SLACK_RELEASES_CHANNEL_ID });
  if (!targets.length) { console.log(`PR ${pr.number} ${action}: no feature channel and not an approval request; skipped.`); return; }
  for (const { channel, text } of targets) {
    if (message.metadata) {
      // "opened" with the label also fires "labeled": post one request per commit in each channel.
      const history = await c.slack("conversations.history", { channel, limit: 100, include_all_metadata: true });
      if (!history.ok) throw new Error(`Slack conversations.history failed: ${history.error}`);
      if (hasRequest(history.messages, { pr: pr.number, sha: pr.head.sha, botUser: env.SLACK_APPROVAL_BOT_USER })) {
        console.log(`PR ${pr.number} already has a request for ${pr.head.sha.slice(0, 7)} in ${channel}; skipped.`);
        continue;
      }
    }
    await c.post(channel, text, message.metadata);
    console.log(`Posted PR ${pr.number} ${action} to ${channel}.`);
  }
}

async function onOwnerQuestion(action, comment, eventIssue, env, c) {
  const where = `Comment ${comment?.id} on issue ${eventIssue?.number}`;
  if (action !== "created") { console.log(`${where} ${action}: nothing to do.`); return; }
  if (!isOwnerQuestion(comment.body)) { console.log(`${where} is not an owner question; skipped.`); return; }
  if (!trustedAuthor(comment)) { console.log(`${where} is from an untrusted author; skipped.`); return; }
  if (eventIssue.pull_request) { console.log(`${where} is on a pull request; skipped.`); return; }
  // Decide from the issue as it is now, not as the event describes it.
  const issue = await c.gh("GET", `/repos/${c.repo}/issues/${eventIssue.number}`);
  if (issue.pull_request || !hasLabel(issue, "feature") || issue.state !== "open") {
    console.log(`${where}: not an open feature issue; skipped.`);
    return;
  }
  const channelId = await c.savedChannel(issue.number);
  if (!channelId) throw new Error(`${where}: the feature has no saved Slack channel, so the question was not posted.`);
  const members = (env.SLACK_FEATURE_MEMBERS ?? "").split(",").map(s => s.trim()).filter(Boolean);
  await c.post(channelId, ownerQuestionMessage(issue, comment, members));
  console.log(`Posted ${where} to ${channelId}.`);
}

export async function run(env = process.env) {
  if (!env.SLACK_BOT_TOKEN) { console.log("SLACK_BOT_TOKEN is not set; nothing to do."); return; }
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPOSITORY || !env.GITHUB_EVENT_PATH) {
    throw new Error("GITHUB_TOKEN, GITHUB_REPOSITORY and GITHUB_EVENT_PATH are required.");
  }
  const event = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, "utf8"));
  const c = clients(env);
  const name = env.GITHUB_EVENT_NAME;

  if (name === "issues") {
    if (event.action === "opened" || (event.action === "labeled" && event.label?.name === "feature")) return onIssueOpened(event.issue, env, c);
    if (event.action === "closed") return onIssueClosed(event.issue, env, c);
  } else if (name === "issue_comment") {
    return onOwnerQuestion(event.action, event.comment, event.issue, env, c);
  } else if (name === "pull_request" || name === "pull_request_target") {
    return onPullRequest(event.action, event.pull_request, event.label?.name, env, c);
  }
  console.log(`${name} ${event.action}: nothing to do.`);
}

if (process.argv[1]?.endsWith("feature-channels.mjs")) {
  run().catch(error => { console.error(error.message); process.exit(1); });
}
