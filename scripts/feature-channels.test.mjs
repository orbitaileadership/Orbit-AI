import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  APPROVAL_REQUEST, MARKER, announceMessage, channelFromComments, channelName, closedMessages, hasRequest, introMessage, linkedIssue, oneLine, prMessage, run, sections, targetsFor,
} from "./feature-channels.mjs";

const BODY = [
  "### Summary", "", "Students can organize course files in folders, like Google Drive.", "",
  "### Slack channel", "", "course-drive", "",
  "### Pull requests", "", "- [ ] PR 1: Folder tree (safe)", "- [x] PR 2: Folder table (risky: adds a migration) (after PR 1)", "",
  "### Priority", "", "P1",
].join("\n");
const issue = (over = {}) => ({
  number: 120, title: "Course Drive", html_url: "https://github.com/o/r/issues/120", state: "open",
  labels: [{ name: "feature" }], body: BODY, ...over,
});
const pr = (over = {}) => ({
  number: 131, title: "Add folder tree", html_url: "https://github.com/o/r/pull/131", draft: false, merged: false,
  labels: [], body: "Part of #120\n\nAdds the folder tree.", head: { sha: "a".repeat(40) }, state: "open", ...over,
});
const marker = id => ({ user: { login: "github-actions[bot]" }, body: `<!-- ${MARKER}: ${id} -->\nSlack channel for this feature: #x` });

describe("channelName", () => {
  it("keeps simple names and makes others Slack-safe", () => {
    expect(channelName("course-drive", 120)).toBe("course-drive");
    expect(channelName("#Course Drive!", 120)).toBe("course-drive");
    expect(channelName("  Études & Quizzes  ", 7)).toBe("etudes-quizzes");
  });
  it("caps the length without a trailing hyphen", () => {
    const name = channelName("a-very-long-feature-name-that-goes-on-and-on", 1);
    expect(name.length).toBeLessThanOrEqual(30);
    expect(name.endsWith("-")).toBe(false);
  });
  it("falls back to feature-<number> when nothing usable is left", () => {
    expect(channelName("", 120)).toBe("feature-120");
    expect(channelName("2026", 5)).toBe("feature-5");
    expect(channelName(undefined, 9)).toBe("feature-9");
  });
});

describe("sections", () => {
  it("reads ### headings into lowercase keys", () => {
    const s = sections(BODY.replace(/\n/g, "\r\n"));
    expect(s.summary).toBe("Students can organize course files in folders, like Google Drive.");
    expect(s["slack channel"]).toBe("course-drive");
    expect(s.priority).toBe("P1");
  });
});

describe("linkedIssue", () => {
  it("finds Part of / Closes at the start of a line only", () => {
    expect(linkedIssue("Part of #120\nmore")).toBe(120);
    expect(linkedIssue("Summary\n  closes #7.")).toBe(7);
    expect(linkedIssue("This closes #7.")).toBeNull();
    expect(linkedIssue("> Part of #9 (quoted)")).toBeNull();
    expect(linkedIssue("See #120 for context")).toBeNull();
    expect(linkedIssue(null)).toBeNull();
  });
});

describe("targetsFor", () => {
  const request = { text: "req", metadata: { event_type: APPROVAL_REQUEST } };
  it("sends approval requests to the feature channel and #orbit-releases", () => {
    expect(targetsFor(request, { featureChannel: "CF", releasesChannel: "CR" }).map(t => t.channel)).toEqual(["CF", "CR"]);
    expect(targetsFor(request, { featureChannel: null, releasesChannel: "CR" })).toEqual([{ channel: "CR", text: "req" }]);
  });
  it("keeps progress lines in the feature channel only", () => {
    expect(targetsFor({ text: "merged" }, { featureChannel: "CF", releasesChannel: "CR" })).toEqual([{ channel: "CF", text: "merged" }]);
    expect(targetsFor({ text: "merged" }, { featureChannel: null, releasesChannel: "CR" })).toEqual([]);
  });
});

describe("oneLine", () => {
  it("flattens, caps and escapes author text", () => {
    expect(oneLine("Add tree\n\n:white_check_mark: Reviewed, safe")).toBe("Add tree :white_check_mark: Reviewed, safe");
    expect(oneLine("<!channel> hi")).toBe("&lt;!channel&gt; hi");
    expect(oneLine("x".repeat(200), 50)).toHaveLength(50);
  });
});

describe("channelFromComments", () => {
  it("trusts only github-actions comments", () => {
    const forged = { user: { login: "noah" }, body: `<!-- ${MARKER}: CFORGED1 -->` };
    expect(channelFromComments([forged])).toBeNull();
    expect(channelFromComments([forged, marker("C0123ABC")])).toBe("C0123ABC");
    expect(channelFromComments([])).toBeNull();
  });
});

describe("messages", () => {
  it("intro lists the PR checklist and escapes markup", () => {
    const text = introMessage(issue({ title: "Drive <!channel>" }));
    expect(text).toContain("Drive &lt;!channel&gt;");
    expect(text).toContain("- [ ] PR 1: Folder tree (safe)");
    expect(text).toContain("- [x] PR 2");
    expect(text).not.toContain("<!channel>");
  });
  it("announcement links the channel", () => {
    expect(announceMessage(issue(), "C1")).toContain("→ <#C1>");
  });
  it("closed messages say shipped or stopped", () => {
    expect(closedMessages(issue(), "C1").feed).toContain("Shipped");
    expect(closedMessages(issue({ state_reason: "not_planned" }), "C1").channel).toContain("Stopped");
  });
  it("PR lines cover opened, merged, closed and skip drafts", () => {
    expect(prMessage("opened", pr(), undefined, "o/r").text).toContain("merges on its own");
    expect(prMessage("opened", pr({ draft: true }), undefined, "o/r")).toBeNull();
    expect(prMessage("labeled", pr(), "bug", "o/r")).toBeNull();
    expect(prMessage("closed", pr({ merged: true }), undefined, "o/r").text).toContain("merged.");
    expect(prMessage("closed", pr({ labels: [{ name: "needs-human" }] }), undefined, "o/r").text).toContain("without merging");
    expect(prMessage("synchronize", pr(), undefined, "o/r")).toBeNull();
  });
  it("risky PRs get an approval request pinned to the head commit", () => {
    const risky = pr({ labels: [{ name: "needs-human" }] });
    for (const [action, label] of [["opened"], ["labeled", "needs-human"], ["synchronize"]]) {
      const message = prMessage(action, risky, label, "o/r");
      expect(message.text).toContain("Reply `approve` in this thread");
      expect(message.text).toContain("`aaaaaaa`");
      expect(message.metadata).toEqual({ event_type: APPROVAL_REQUEST, event_payload: { repo: "o/r", pr: 131, sha: "a".repeat(40) } });
    }
    expect(prMessage("synchronize", risky, undefined, "o/r").text).toContain("has new commits");
    expect(prMessage("opened", { ...risky, draft: true }, undefined, "o/r")).toBeNull();
  });
  it("hasRequest finds this bot's request for the same PR and commit only", () => {
    const now = 1_000_000_000_000;
    const recent = String(now / 1000 - 3600);
    const m = (user, pr, sha, ts = recent) => ({ user, ts, metadata: { event_type: APPROVAL_REQUEST, event_payload: { repo: "o/r", pr, sha } } });
    const sha = "a".repeat(40);
    const q = { pr: 131, sha, botUser: "UBOT", nowMs: now };
    expect(hasRequest([m("UBOT", 131, sha)], q)).toBe(true);
    expect(hasRequest([m("UBOT", 131, "b".repeat(40))], q)).toBe(false);
    expect(hasRequest([m("UBOT", 132, sha)], q)).toBe(false);
    expect(hasRequest([m("UNOAH", 131, sha)], q)).toBe(false);
    // Older than 6 days: post it again, because Slack approvals only reads the last 7 days.
    expect(hasRequest([m("UBOT", 131, sha, String(now / 1000 - 6.5 * 86400))], q)).toBe(false);
    expect(hasRequest(undefined, q)).toBe(false);
  });
});

describe("run", () => {
  afterEach(() => vi.unstubAllGlobals());

  async function setup(eventName, event, routes) {
    const dir = await mkdtemp(join(tmpdir(), "feature-channels-"));
    const path = join(dir, "event.json");
    await writeFile(path, JSON.stringify(event));
    const calls = [];
    vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => {
      const form = String(init.headers?.["Content-Type"] ?? "").startsWith("application/x-www-form-urlencoded");
      const body = !init.body ? undefined : form ? Object.fromEntries(new URLSearchParams(init.body)) : JSON.parse(init.body);
      calls.push({ url, method: init.method ?? "GET", body });
      const reply = routes(url, body, calls);
      return { ok: true, status: 200, json: async () => reply };
    }));
    vi.spyOn(console, "log").mockImplementation(() => {});
    const env = {
      SLACK_BOT_TOKEN: "xoxb-test", GITHUB_TOKEN: "gh-test", GITHUB_REPOSITORY: "o/r", GITHUB_EVENT_PATH: path,
      GITHUB_EVENT_NAME: eventName, SLACK_CODEX_CHANNEL_ID: "CFEED", SLACK_FEATURE_MEMBERS: "UNOAH,UJAKE",
      SLACK_APPROVAL_BOT_USER: "UBOT", SLACK_RELEASES_CHANNEL_ID: "CREL",
    };
    return { env, calls };
  }

  it("creates a channel (retrying a taken name), saves it, invites, posts and announces", async () => {
    const { env, calls } = await setup("issues", { action: "opened", issue: issue() }, (url, body) => {
      if (url.endsWith("/comments?per_page=100")) return [];
      if (url.endsWith("conversations.create")) {
        return body.name === "course-drive" ? { ok: false, error: "name_taken" } : { ok: true, channel: { id: "CNEW", name: body.name } };
      }
      return { ok: true };
    });
    await run(env);
    const slack = calls.filter(c => c.url.includes("slack.com"));
    expect(slack.filter(c => c.url.endsWith("conversations.create")).map(c => c.body.name)).toEqual(["course-drive", "course-drive-2"]);
    const comment = calls.find(c => c.method === "POST" && c.url.endsWith("/issues/120/comments"));
    expect(comment.body.body).toContain(`<!-- ${MARKER}: CNEW -->`);
    expect(slack.find(c => c.url.endsWith("conversations.invite")).body.users).toBe("UNOAH,UJAKE");
    const posts = slack.filter(c => c.url.endsWith("chat.postMessage")).map(c => c.body.channel);
    expect(posts).toEqual(["CNEW", "CFEED"]);
  });

  it("does not create a second channel when one is saved", async () => {
    const { env, calls } = await setup("issues", { action: "labeled", label: { name: "feature" }, issue: issue() }, url =>
      url.endsWith("/comments?per_page=100") ? [marker("CEXIST")] : { ok: true });
    await run(env);
    expect(calls.some(c => c.url.includes("slack.com"))).toBe(false);
  });

  it("ignores issues without the feature label", async () => {
    const { env, calls } = await setup("issues", { action: "opened", issue: issue({ labels: [{ name: "bug" }] }) }, () => ({ ok: true }));
    await run(env);
    expect(calls).toHaveLength(0);
  });

  it("posts PR progress to the feature's channel", async () => {
    const { env, calls } = await setup("pull_request_target", { action: "closed", pull_request: pr({ merged: true }) }, url => {
      if (url.endsWith("/issues/120")) return issue();
      if (url.endsWith("/comments?per_page=100")) return [marker("CFEAT")];
      return { ok: true };
    });
    await run(env);
    const post = calls.find(c => c.url.endsWith("chat.postMessage"));
    expect(post.body.channel).toBe("CFEAT");
    expect(post.body.text).toContain("merged.");
  });

  it("posts one approval request per commit for a risky PR, in its feature channel and #orbit-releases", async () => {
    const risky = pr({ labels: [{ name: "needs-human" }] });
    const sha = "a".repeat(40);
    const existing = { user: "UBOT", ts: String(Date.now() / 1000 - 60), metadata: { event_type: APPROVAL_REQUEST, event_payload: { repo: "o/r", pr: 131, sha } } };
    const routes = history => url => {
      if (url.endsWith("/pulls/131")) return risky;
      if (url.endsWith("/issues/120")) return issue();
      if (url.endsWith("/comments?per_page=100")) return [marker("CFEAT")];
      if (url.endsWith("conversations.history")) return { ok: true, messages: history };
      return { ok: true };
    };
    let { env, calls } = await setup("pull_request_target", { action: "opened", pull_request: risky }, routes([]));
    await run(env);
    const history = calls.find(c => c.url.endsWith("conversations.history"));
    expect(history.body).toMatchObject({ channel: "CFEAT", include_all_metadata: "true" });
    const posts = calls.filter(c => c.url.endsWith("chat.postMessage"));
    expect(posts.map(c => c.body.channel)).toEqual(["CFEAT", "CREL"]);
    for (const post of posts) expect(post.body.metadata.event_payload).toEqual({ repo: "o/r", pr: 131, sha });
    expect(posts[1].body.text).toContain("Feature channel: <#CFEAT>");

    ({ env, calls } = await setup("pull_request_target", { action: "labeled", label: { name: "needs-human" }, pull_request: risky }, routes([existing])));
    await run(env);
    expect(calls.some(c => c.url.endsWith("chat.postMessage"))).toBe(false);
  });

  it("skips safe PRs that point at an issue that isn't a feature", async () => {
    const { env, calls } = await setup("pull_request_target", { action: "opened", pull_request: pr() }, url => {
      if (url.endsWith("/pulls/131")) return pr();
      return url.endsWith("/issues/120") ? issue({ labels: [] }) : { ok: true };
    });
    await run(env);
    expect(calls.some(c => c.url.includes("slack.com"))).toBe(false);
  });

  it("uses the PR's current labels: opened before needs-human was attached still gets a request", async () => {
    const atOpen = pr();
    const now = pr({ labels: [{ name: "needs-human" }] });
    const { env, calls } = await setup("pull_request_target", { action: "opened", pull_request: atOpen }, url => {
      if (url.endsWith("/pulls/131")) return now;
      if (url.endsWith("/issues/120")) return issue();
      if (url.endsWith("/comments?per_page=100")) return [marker("CFEAT")];
      if (url.endsWith("conversations.history")) return { ok: true, messages: [] };
      return { ok: true };
    });
    await run(env);
    const posts = calls.filter(c => c.url.endsWith("chat.postMessage"));
    expect(posts.map(c => c.body.channel)).toEqual(["CFEAT", "CREL"]);
    for (const post of posts) {
      expect(post.body.text).toContain("needs Noah or Jake");
      expect(post.body.text).not.toContain("merges on its own");
    }
  });

  it("posts a risky PR that isn't part of a feature to #orbit-releases only", async () => {
    const risky = pr({ body: "Fixes the login redirect.", labels: [{ name: "needs-human" }] });
    const { env, calls } = await setup("pull_request_target", { action: "opened", pull_request: risky }, url => {
      if (url.endsWith("/pulls/131")) return risky;
      if (url.endsWith("conversations.history")) return { ok: true, messages: [] };
      return { ok: true };
    });
    await run(env);
    const posts = calls.filter(c => c.url.endsWith("chat.postMessage"));
    expect(posts.map(c => c.body.channel)).toEqual(["CREL"]);
    expect(posts[0].body.text).not.toContain("Feature channel");
  });

  it("archives the channel when the feature closes", async () => {
    const { env, calls } = await setup("issues", { action: "closed", issue: issue({ state: "closed", state_reason: "completed" }) }, url =>
      url.endsWith("/comments?per_page=100") ? [marker("CFEAT")] : { ok: true });
    await run(env);
    const slack = calls.filter(c => c.url.includes("slack.com")).map(c => `${c.url.split("/").pop()} ${c.body.channel}`);
    expect(slack).toEqual(["chat.postMessage CFEAT", "chat.postMessage CFEED", "conversations.archive CFEAT"]);
  });

  it("does nothing without a Slack token", async () => {
    const { env, calls } = await setup("issues", { action: "opened", issue: issue() }, () => ({ ok: true }));
    await run({ ...env, SLACK_BOT_TOKEN: "" });
    expect(calls).toHaveLength(0);
  });
});
