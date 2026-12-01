// Daily Slack summary of what merged into main (see AGENTS.md "Agent loop").
// Posts one message to #orbit-releases listing each PR merged in the last 24 hours: title, link, size,
// whether it needed a human, and the first line of its description. Posts nothing on days with no merges.
// Uses only PR metadata the agents already wrote for teammates; no code, secrets or student data.

const HOURS = 24;

/** Escapes text for Slack mrkdwn. */
export function slackEscape(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** First plain-sentence line of a PR description, without Markdown, trimmed to `max` characters. */
export function excerpt(body, max = 180) {
  const line = String(body ?? "")
    .split(/\r?\n/)
    .map(l => l.trim())
    .find(l => l && !/^(#|>|\||```|---|🤖)/.test(l) && !/^[-*]\s*$/.test(l));
  if (!line) return "";
  const plain = line
    .replace(/^[-*]\s+/, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .trim();
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}

/** Builds the Slack message, or null when nothing merged. */
export function summarize(prs, { date }) {
  if (!prs.length) return null;
  const sorted = [...prs].sort((a, b) => Date.parse(a.merged_at) - Date.parse(b.merged_at));
  const risky = sorted.filter(pr => pr.labels?.some(l => l.name === "needs-human")).length;
  const header = `*Orbit daily summary · ${date}* · ${sorted.length} PR${sorted.length === 1 ? "" : "s"} merged to main` +
    (risky ? ` (${risky} approved by a human)` : "");
  const lines = sorted.map(pr => {
    const tag = pr.labels?.some(l => l.name === "needs-human") ? " · :raising_hand: needs-human" : "";
    const size = `+${pr.additions ?? 0} −${pr.deletions ?? 0} · ${pr.changed_files ?? 0} file${pr.changed_files === 1 ? "" : "s"}`;
    const what = excerpt(pr.body);
    return `• <${pr.html_url}|#${pr.number} ${slackEscape(pr.title)}> · ${size}${tag}` + (what ? `\n      ${slackEscape(what)}` : "");
  });
  return [header, "", ...lines].join("\n");
}

async function github(path, token) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
  });
  if (!res.ok) throw new Error(`GitHub GET ${path} failed: ${res.status}`);
  return res.json();
}

export async function run(env = process.env, now = new Date()) {
  const { SLACK_BOT_TOKEN: slackToken, SLACK_CHANNEL_ID: channel, GITHUB_TOKEN: ghToken, GITHUB_REPOSITORY: repo } = env;
  if (!slackToken) { console.log("SLACK_BOT_TOKEN is not set; nothing to do."); return; }
  if (!channel || !ghToken || !repo) throw new Error("SLACK_CHANNEL_ID, GITHUB_TOKEN and GITHUB_REPOSITORY are required.");

  const since = new Date(now.getTime() - HOURS * 3600_000).toISOString().replace(/\.\d+Z$/, "Z");
  const q = encodeURIComponent(`repo:${repo} is:pr is:merged base:main merged:>=${since}`);
  const { items = [] } = await github(`/search/issues?q=${q}&per_page=100`, ghToken);
  const prs = [];
  for (const item of items) prs.push(await github(`/repos/${repo}/pulls/${item.number}`, ghToken));

  const date = now.toLocaleDateString("en-CA", { timeZone: "America/Toronto", weekday: "short", month: "short", day: "numeric" });
  const text = summarize(prs, { date });
  if (!text) { console.log("No PRs merged in the last 24 hours; nothing posted."); return; }

  const res = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: { Authorization: `Bearer ${slackToken}`, "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ channel, text, unfurl_links: false, unfurl_media: false }),
  });
  const body = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!body.ok) throw new Error(`Slack chat.postMessage failed: ${body.error}`);
  console.log(`Posted summary of ${prs.length} PR(s).`);
}

if (process.argv[1]?.endsWith("daily-summary.mjs")) {
  run().catch(error => { console.error(error.message); process.exit(1); });
}
