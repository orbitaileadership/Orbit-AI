// Slack approvals for risky PRs (see AGENTS.md "Agent loop").
// GitHub's Slack app posts needs-human PRs to #orbit-releases. When an allowed Slack account replies
// "approve" in that post's thread, this script squash-merges the PR once GitHub reports it clean
// (every required check passed), pinned to the commit that was approved. The main ruleset still applies.
//
// An approval covers only what was posted: it counts when the PR's head commit was pushed before the
// Slack post and nothing was pushed or force-pushed after it. Otherwise the PR needs a human merge on GitHub.
// Logs PR numbers and Slack user IDs only, never message text.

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
    const approvals = (replies ?? [])
      .filter(r => r.ts !== parent.ts && !r.bot_id && (!r.subtype || r.subtype === "thread_broadcast"))
      .filter(r => allowed.has(r.user) && isApproval(r.text))
      .map(r => ({ user: r.user, ts: r.ts }));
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

export async function run(env = process.env) {
  const { SLACK_BOT_TOKEN: slackToken, SLACK_CHANNEL_ID: channel, SLACK_APPROVERS, SLACK_GITHUB_BOT_USER: githubBotUser, GITHUB_TOKEN: ghToken, GITHUB_REPOSITORY: repo } = env;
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
      await github(`/repos/${repo}/pulls/${pr.number}/merge`, ghToken, { method: "PUT", body: JSON.stringify({ merge_method: "squash", sha: pr.head.sha }) });
      merged.add(pr.number);
      console.log(`PR #${pr.number}: merged at ${pr.head.sha.slice(0, 7)}, approved by ${decision.by.user}.`);
      await github(`/repos/${repo}/issues/${pr.number}/comments`, ghToken, { method: "POST", body: JSON.stringify({ body: `Merged after a Slack approval by Slack user \`${decision.by.user}\`, at commit ${pr.head.sha.slice(0, 7)}.` }) })
        .catch(error => console.log(`PR #${pr.number}: merged, but the comment failed (${error.message}).`));
    } catch (error) {
      failures++;
      console.error(`PR #${post.pr}: ${error.message}`);
    }
  }
  if (failures) throw new Error(`${failures} PR(s) failed; see above.`);
}

if (process.argv[1]?.endsWith("slack-approve.mjs")) {
  run().catch(error => { console.error(error.message); process.exit(1); });
}
