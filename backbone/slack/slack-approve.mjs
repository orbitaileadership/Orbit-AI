// Slack approvals for risky PRs (see AGENTS.md "Agent loop" and "Features").
// When an allowed Slack account replies "approve" in a request's thread, this script squash-merges the PR once
// GitHub reports it clean (every required check passed), pinned to the commit that was approved. The main
// ruleset still applies. Requests come from two places:
//
// 1. GitHub's Slack app posts needs-human PRs to #orbit-releases. An approval counts when the PR's head commit
//    was pushed before the Slack post and nothing was pushed or force-pushed after it.
// 2. The Feature channels workflow (backbone/slack/feature-channels.mjs) posts approval requests for feature PRs in
//    each feature's channel, as the Orbit Approvals bot, with the PR number and exact head commit in the
//    message metadata. An approval merges only that commit; after new commits a new request is posted.
//
// Logs PR numbers, channel IDs and Slack user IDs only, never message text.

const APPROVAL = /^\s*approved?\s*[.!]*\s*$/i;
const LOOKBACK_DAYS = 7;

/** True when a Slack reply is exactly "approve" or "approved" (any case, optional ! or .). */
export function isApproval(text) {
  return typeof text === "string" && APPROVAL.test(text);
}

/**
 * PR number of a GitHub Slack-app post for this repository. Read only from the link GitHub generates: the
 * attachment's title_link, or the URL at the very start of its title in Slack link markup ("<url|#97 PR title>").
 * Text after the "|" (the PR title, which the author controls) is never searched.
 */
export function prNumberFrom(message, { repo, githubBotUser }) {
  if (!message?.bot_id || message.user !== githubBotUser) return null;
  const escaped = repo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const url = `https://github\\.com/${escaped}/pull/(\\d+)`;
  const linkPattern = new RegExp(`^${url}(?:[?#][^\\s|<>]*)?$`, "i");
  const titlePattern = new RegExp(`^<${url}(?:[?#][^\\s|<>]*)?\\|`, "i");
  const numbers = new Set((message.attachments ?? [])
    .flatMap(a => [a.title_link?.match(linkPattern)?.[1], a.title?.match(titlePattern)?.[1]])
    .filter(Boolean));
  return numbers.size === 1 ? Number([...numbers][0]) : null;
}

/** Slack message metadata type of approval requests (same value as APPROVAL_REQUEST in feature-channels.mjs). */
export const APPROVAL_REQUEST = "orbit_approval_request";
const SHA = /^[0-9a-f]{40}$/;

/**
 * PR number and pinned commit of an approval request posted by the Orbit Approvals bot, or null. Only the
 * bot's own posts count: only the Feature channels workflow holds its token, and no agent does.
 */
export function requestFrom(message, { repo, approvalBotUser }) {
  if (!approvalBotUser || !message?.bot_id || message.user !== approvalBotUser) return null;
  if (message.subtype && message.subtype !== "bot_message") return null;
  const meta = message.metadata;
  if (meta?.event_type !== APPROVAL_REQUEST) return null;
  const { repo: metaRepo, pr, sha } = meta.event_payload ?? {};
  if (metaRepo !== repo || !Number.isInteger(pr) || pr <= 0 || typeof sha !== "string" || !SHA.test(sha)) return null;
  return { pr, sha };
}

/** Approvals in a thread: replies from allowed people (not bots, not edits) that say approve, after the post. */
function approvalsIn(parent, replies, allowed) {
  return (replies ?? [])
    .filter(r => r.ts !== parent.ts && Number(r.ts) > Number(parent.ts) && !r.bot_id && (!r.subtype || r.subtype === "thread_broadcast"))
    .filter(r => allowed.has(r.user) && isApproval(r.text))
    .map(r => ({ user: r.user, ts: r.ts }));
}

/**
 * Collects approvals per approval request posted by the Orbit Approvals bot.
 * @returns Array<{ pr, sha, channel, postedAt, approvals }>
 */
export function collectRequestApprovals(threads, { repo, approvalBotUser, approvers }) {
  const allowed = new Set(approvers);
  const out = [];
  for (const { channel, parent, replies } of threads) {
    const request = requestFrom(parent, { repo, approvalBotUser });
    if (!request) continue;
    const approvals = approvalsIn(parent, replies, allowed);
    if (approvals.length) out.push({ ...request, channel, postedAt: parent.ts, approvals });
  }
  return out;
}

/**
 * Decides whether to merge a PR for an approval request pinned to one commit.
 * @param pr GitHub REST pull request (with mergeable_state)
 * @param post { sha, postedAt, approvals }
 */
export function decidePinned(pr, post) {
  if (pr.state !== "open") return { act: false, reason: "not open" };
  if (pr.draft) return { act: false, reason: "draft" };
  if (pr.base?.ref !== "main") return { act: false, reason: "base is not main" };
  if (!pr.labels?.some(l => l.name === "needs-human")) return { act: false, reason: "no needs-human label" };
  if (pr.head?.sha !== post.sha) return { act: false, reason: "new commits since the approval request" };
  if (!post.approvals.length) return { act: false, reason: "no approval" };
  if (pr.mergeable_state !== "clean") return { act: false, reason: `waiting for checks (${pr.mergeable_state ?? "unknown"})` };
  const by = post.approvals.reduce((a, b) => (Number(b.ts) > Number(a.ts) ? b : a));
  return { act: true, by };
}

/**
 * Collects approvals per Slack post.
 * @param threads [{ parent, replies }] where parent is the GitHub post and replies its thread
 * @returns Array<{ pr, postedAt, approvals: Array<{ user, ts }> }>
 */
export function collectApprovals(threads, { repo, githubBotUser, approvers }) {
  const allowed = new Set(approvers);
  const out = [];
  for (const { parent, replies } of threads) {
    const pr = prNumberFrom(parent, { repo, githubBotUser });
    if (!pr) continue;
    const approvals = approvalsIn(parent, replies, allowed);
    if (approvals.length) out.push({ pr, postedAt: parent.ts, approvals });
  }
  return out;
}

/**
 * Decides whether to merge a PR.
 * @param pr GitHub REST pull request (with mergeable_state)
 * @param post { postedAt, approvals } for one Slack post about this PR
 * @param history { headPushedAtMs, lastForcePushAtMs } from GitHub
 */
export function decide(pr, post, { headPushedAtMs, lastForcePushAtMs }) {
  if (pr.state !== "open") return { act: false, reason: "not open" };
  if (pr.draft) return { act: false, reason: "draft" };
  if (pr.base?.ref !== "main") return { act: false, reason: "base is not main" };
  if (!pr.labels?.some(l => l.name === "needs-human")) return { act: false, reason: "no needs-human label" };
  const postedMs = Number(post.postedAt) * 1000;
  if (!Number.isFinite(headPushedAtMs)) return { act: false, reason: "push time of latest commit unknown" };
  if (headPushedAtMs >= postedMs) return { act: false, reason: "new commits since the Slack post" };
  if (Number.isFinite(lastForcePushAtMs) && lastForcePushAtMs >= postedMs) return { act: false, reason: "force-pushed since the Slack post" };
  const valid = post.approvals.filter(a => Number(a.ts) > Number(post.postedAt));
  if (!valid.length) return { act: false, reason: "no approval" };
  if (pr.mergeable_state !== "clean") return { act: false, reason: `waiting for checks (${pr.mergeable_state ?? "unknown"})` };
  const by = valid.reduce((a, b) => (Number(b.ts) > Number(a.ts) ? b : a));
  return { act: true, by };
}

async function slack(method, params, token) {
  const res = await fetch(`https://slack.com/api/${method}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!body.ok) throw new Error(`Slack ${method} failed: ${body.error}`);
  return body;
}

async function slackPaged(method, params, key, token, maxPages = 10) {
  const out = [];
  let cursor;
  for (let i = 0; i < maxPages; i++) {
    const body = await slack(method, { ...params, limit: "200", ...(cursor ? { cursor } : {}) }, token);
    out.push(...(body[key] ?? []));
    cursor = body.response_metadata?.next_cursor;
    if (!cursor) return out;
  }
  console.log(`Slack ${method}: stopped after ${maxPages} pages.`);
  return out;
}

async function github(path, token, init = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(init.body ? { "Content-Type": "application/json" } : {}) },
  });
  const text = await res.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { message: `non-JSON response (${res.status})` }; }
  if (!res.ok) throw new Error(`GitHub ${init.method ?? "GET"} ${path} failed: ${res.status} ${body.message ?? ""}`);
  return body;
}

/** When the head commit reached GitHub (earliest check suite; author-set commit dates are not trusted) and the latest force-push. */
async function pushHistory(repo, pr, token) {
  const { check_suites: suites = [] } = await github(`/repos/${repo}/commits/${pr.head.sha}/check-suites?per_page=100`, token);
  const suiteTimes = suites.map(s => Date.parse(s.created_at)).filter(Number.isFinite);
  const timeline = await github(`/repos/${repo}/issues/${pr.number}/timeline?per_page=100`, token);
  const forceTimes = timeline.filter(e => e.event === "head_ref_force_pushed").map(e => Date.parse(e.created_at)).filter(Number.isFinite);
  return {
    headPushedAtMs: suiteTimes.length ? Math.min(...suiteTimes) : null,
    lastForcePushAtMs: forceTimes.length ? Math.max(...forceTimes) : null,
  };
}

/**
 * Head branch to delete after a merge, or null. Only branches in this repository (never a fork's), and never
 * main or the default branch.
 */
export function branchToDelete(pr, repo) {
  const ref = pr?.head?.ref;
  if (typeof ref !== "string" || !ref) return null;
  if (pr.head.repo?.full_name !== repo) return null;
  if (ref === "main" || ref === pr.base?.repo?.default_branch) return null;
  return ref;
}

/**
 * Deletes a merged PR's head branch. GitHub's "Automatically delete head branches" does not fire for merges made
 * with GITHUB_TOKEN, so this does it. 404/422 mean it is already gone. Never throws: a failure is logged (PR
 * number, ref and HTTP status only) and does not change the merge result.
 */
async function deleteBranch(repo, pr, token) {
  const ref = branchToDelete(pr, repo);
  if (!ref) return;
  const path = `/repos/${repo}/git/refs/heads/${ref.split("/").map(encodeURIComponent).join("/")}`;
  try {
    const res = await fetch(`https://api.github.com${path}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    });
    if (res.ok) console.log(`PR #${pr.number}: deleted branch ${ref}.`);
    else if (res.status !== 404 && res.status !== 422) console.log(`PR #${pr.number}: merged, but deleting branch ${ref} failed (HTTP ${res.status}).`);
  } catch {
    console.log(`PR #${pr.number}: merged, but deleting branch ${ref} failed (no response).`);
  }
}

/** Squash-merges a PR at exactly `sha`, leaves a comment and deletes its head branch. */
async function merge(repo, pr, sha, by, where, token) {
  await github(`/repos/${repo}/pulls/${pr.number}/merge`, token, { method: "PUT", body: JSON.stringify({ merge_method: "squash", sha }) });
  console.log(`PR #${pr.number}: merged at ${sha.slice(0, 7)}, approved by ${by.user}${where}.`);
  await github(`/repos/${repo}/issues/${pr.number}/comments`, token, { method: "POST", body: JSON.stringify({ body: `Merged after a Slack approval by Slack user \`${by.user}\`${where}, at commit ${sha.slice(0, 7)}.` }) })
    .catch(error => console.log(`PR #${pr.number}: merged, but the comment failed (${error.message}).`));
  await deleteBranch(repo, pr, token);
}

/** Approval requests with replies in every channel the Orbit Approvals bot is a member of. */
async function requestThreads({ repo, approvalBotUser, oldest }, token) {
  const channels = await slackPaged("users.conversations", { types: "public_channel", exclude_archived: "true" }, "channels", token);
  const threads = [];
  let failed = 0;
  for (const { id: channel } of channels) {
    // One unreadable channel (rate limit, removed bot) must not block approvals in the others.
    try {
      const messages = await slackPaged("conversations.history", { channel, oldest, include_all_metadata: "true" }, "messages", token);
      const parents = messages.filter(m => m.reply_count > 0 && requestFrom(m, { repo, approvalBotUser }));
      for (const parent of parents) threads.push({ channel, parent, replies: await slackPaged("conversations.replies", { channel, ts: parent.ts }, "messages", token) });
    } catch (error) {
      failed++;
      console.error(`Channel ${channel}: ${error.message}`);
    }
  }
  console.log(`Found ${threads.length} approval request(s) with replies in ${channels.length} channel(s).`);
  return { threads, failed };
}

export async function run(env = process.env) {
  const { SLACK_BOT_TOKEN: slackToken, SLACK_CHANNEL_ID: channel, SLACK_APPROVERS, SLACK_GITHUB_BOT_USER: githubBotUser, SLACK_APPROVAL_BOT_USER: approvalBotUser, GITHUB_TOKEN: ghToken, GITHUB_REPOSITORY: repo } = env;
  if (!slackToken) { console.log("SLACK_BOT_TOKEN is not set; nothing to do."); return; }
  if (!channel || !SLACK_APPROVERS || !githubBotUser || !ghToken || !repo) throw new Error("SLACK_CHANNEL_ID, SLACK_APPROVERS, SLACK_GITHUB_BOT_USER, GITHUB_TOKEN and GITHUB_REPOSITORY are required.");
  const approvers = SLACK_APPROVERS.split(",").map(s => s.trim()).filter(Boolean);

  const oldest = String(Math.floor(Date.now() / 1000) - LOOKBACK_DAYS * 86400);
  const threaded = (await slackPaged("conversations.history", { channel, oldest }, "messages", slackToken)).filter(m => m.reply_count > 0);
  const parents = threaded.filter(m => prNumberFrom(m, { repo, githubBotUser }));
  // IDs only, so a wrong bot setting is visible in the log without exposing message text.
  for (const m of threaded.filter(m => !parents.includes(m))) console.log(`Skipped threaded post ${m.ts}: user=${m.user ?? "none"} bot_id=${m.bot_id ?? "none"} attachments=${m.attachments?.length ?? 0} fields=${(m.attachments ?? []).map(a => Object.keys(a).sort().join("+")).join(",") || "none"}.`);
  console.log(`Found ${parents.length} GitHub PR post(s) with replies in the last ${LOOKBACK_DAYS} days.`);
  const threads = [];
  for (const parent of parents) threads.push({ parent, replies: await slackPaged("conversations.replies", { channel, ts: parent.ts }, "messages", slackToken) });

  let failures = 0;
  const merged = new Set();
  for (const post of collectApprovals(threads, { repo, githubBotUser, approvers })) {
    if (merged.has(post.pr)) continue;
    try {
      const pr = await github(`/repos/${repo}/pulls/${post.pr}`, ghToken);
      const decision = decide(pr, post, await pushHistory(repo, pr, ghToken));
      if (!decision.act) { console.log(`PR #${post.pr}: skipped (${decision.reason}).`); continue; }
      await merge(repo, pr, pr.head.sha, decision.by, "", ghToken);
      merged.add(pr.number);
    } catch (error) {
      failures++;
      console.error(`PR #${post.pr}: ${error.message}`);
    }
  }

  // Approval requests in feature channels, each pinned to one commit.
  if (!approvalBotUser) console.log("SLACK_APPROVAL_BOT_USER is not set; feature-channel requests skipped.");
  else {
    let requests = [];
    try {
      const { threads, failed } = await requestThreads({ repo, approvalBotUser, oldest }, slackToken);
      failures += failed;
      requests = collectRequestApprovals(threads, { repo, approvalBotUser, approvers });
    } catch (error) {
      failures++;
      console.error(`Feature-channel requests: ${error.message}`);
    }
    for (const post of requests) {
      if (merged.has(post.pr)) continue;
      try {
        const pr = await github(`/repos/${repo}/pulls/${post.pr}`, ghToken);
        const decision = decidePinned(pr, post);
        if (!decision.act) { console.log(`PR #${post.pr} (${post.channel}): skipped (${decision.reason}).`); continue; }
        await merge(repo, pr, post.sha, decision.by, ` in ${post.channel}`, ghToken);
        merged.add(pr.number);
      } catch (error) {
        failures++;
        console.error(`PR #${post.pr}: ${error.message}`);
      }
    }
  }
  if (failures) throw new Error(`${failures} PR(s) failed; see above.`);
}

if (process.argv[1]?.endsWith("slack-approve.mjs")) {
  run().catch(error => { console.error(error.message); process.exit(1); });
}
