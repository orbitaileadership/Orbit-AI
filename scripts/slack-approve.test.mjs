import { describe, expect, it } from "vitest";
import { collectApprovals, decide, isApproval, prNumberFrom } from "./slack-approve.mjs";

const repo = "orbitaileadership/Orbit-AI";
const githubBotUser = "UGITHUB";
const approvers = ["UNOAH", "UJAKE"];
const opts = { repo, githubBotUser, approvers };
const post = (n, ts = "100.0", extra = {}) => ({ ts, user: githubBotUser, bot_id: "BGITHUB", attachments: [{ title_link: `https://github.com/${repo}/pull/${n}?utm_source=github-slack-app`, text: "body" }], ...extra });
const pr = (over = {}) => ({ number: 97, state: "open", draft: false, base: { ref: "main" }, labels: [{ name: "needs-human" }], mergeable_state: "clean", head: { sha: "abc1234" }, ...over });

describe("isApproval", () => {
  it("accepts approve and approved in any case", () => {
    for (const t of ["approve", "Approve", " APPROVED ", "approve!"]) expect(isApproval(t)).toBe(true);
  });
  it("rejects anything else", () => {
    for (const t of ["approve this later", "don't approve", "ok", "", undefined, "`approve`", "/approve"]) expect(isApproval(t)).toBe(false);
  });
});

describe("prNumberFrom", () => {
  it("reads the number from the GitHub app's title link", () => {
    expect(prNumberFrom(post(97), opts)).toBe(97);
  });
  it("ignores posts from anyone but the GitHub app", () => {
    expect(prNumberFrom(post(97, "1", { bot_id: undefined }), opts)).toBeNull();
    expect(prNumberFrom(post(97, "1", { user: "UOTHERBOT" }), opts)).toBeNull();
    expect(prNumberFrom(post(97, "1", { user: "UNOAH", bot_id: undefined }), opts)).toBeNull();
  });
  it("ignores PR links in the title or body text", () => {
    const msg = { ts: "1", user: githubBotUser, bot_id: "BGITHUB", attachments: [{ title: `see https://github.com/${repo}/pull/5`, text: `https://github.com/${repo}/pull/6`, title_link: `https://github.com/${repo}/pull/97` }] };
    expect(prNumberFrom(msg, opts)).toBe(97);
  });
  it("reads the link GitHub puts at the start of the title in Slack link markup", () => {
    const titled = (title) => ({ ts: "1", user: githubBotUser, bot_id: "BGITHUB", attachments: [{ title, pretext: "Pull request opened" }] });
    expect(prNumberFrom(titled(`<https://github.com/${repo}/pull/97?utm_source=github-slack-app&amp;utm_medium=notifications|#97 Risky-merge test>`), opts)).toBe(97);
    // The PR title (after "|") is author-controlled and must never supply the number.
    expect(prNumberFrom(titled(`<https://github.com/${repo}/pull/97|#97 see <https://github.com/${repo}/pull/5|x>>`), opts)).toBe(97);
    expect(prNumberFrom(titled(`#97 <https://github.com/${repo}/pull/5|x>`), opts)).toBeNull();
    expect(prNumberFrom(titled(`<https://github.com/someone/else/pull/5|#5>`), opts)).toBeNull();
  });
  it("rejects other repositories, look-alike hosts and ambiguous posts", () => {
    expect(prNumberFrom({ ts: "1", user: githubBotUser, bot_id: "BGITHUB", attachments: [{ title_link: "https://github.com/someone/else/pull/5" }] }, opts)).toBeNull();
    expect(prNumberFrom({ ts: "1", user: githubBotUser, bot_id: "BGITHUB", attachments: [{ title_link: `https://evil.example/?https://github.com/${repo}/pull/5` }] }, opts)).toBeNull();
    expect(prNumberFrom({ ts: "1", user: githubBotUser, bot_id: "BGITHUB", attachments: [{ title_link: `https://github.com/${repo}/pull/5` }, { title_link: `https://github.com/${repo}/pull/6` }] }, opts)).toBeNull();
  });
});

describe("collectApprovals", () => {
  it("keeps approvals from allowed people and ignores everyone else", () => {
    const parent = post(97);
    const replies = [
      parent,
      { ts: "101.0", user: "UNOAH", text: "approve" },
      { ts: "102.0", user: "USTRANGER", text: "approve" },
      { ts: "103.0", user: "UJAKE", text: "looks good" },
      { ts: "104.0", user: "UJAKE", text: "approve", bot_id: "B1" },
      { ts: "105.0", user: "UJAKE", text: "approve", subtype: "channel_join" },
      { ts: "106.0", user: "UJAKE", text: "approve", subtype: "thread_broadcast" },
    ];
    expect(collectApprovals([{ parent, replies }], opts)).toEqual([
      { pr: 97, postedAt: "100.0", approvals: [{ user: "UNOAH", ts: "101.0" }, { user: "UJAKE", ts: "106.0" }] },
    ]);
  });
  it("skips posts that are not GitHub PR posts for this repository", () => {
    expect(collectApprovals([{ parent: { ts: "1", text: "hi" }, replies: [{ ts: "2", user: "UNOAH", text: "approve" }] }], opts)).toEqual([]);
  });
});

describe("decide", () => {
  const slackPost = { postedAt: "200.0", approvals: [{ user: "UNOAH", ts: "300.0" }] }; // posted at 200 s, approved at 300 s
  const history = { headPushedAtMs: 150_000, lastForcePushAtMs: null }; // head pushed at 150 s, before the post

  it("merges an approved, clean needs-human PR with no pushes since the post", () => {
    expect(decide(pr(), slackPost, history)).toEqual({ act: true, by: { user: "UNOAH", ts: "300.0" } });
  });
  it("refuses when commits were pushed after the Slack post", () => {
    expect(decide(pr(), slackPost, { headPushedAtMs: 250_000 })).toMatchObject({ act: false, reason: "new commits since the Slack post" });
  });
  it("refuses when the branch was force-pushed after the Slack post", () => {
    expect(decide(pr(), slackPost, { headPushedAtMs: 150_000, lastForcePushAtMs: 220_000 })).toMatchObject({ act: false, reason: "force-pushed since the Slack post" });
  });
  it("refuses when the push time is unknown", () => {
    expect(decide(pr(), slackPost, { headPushedAtMs: null }).act).toBe(false);
  });
  it("waits while checks are not clean", () => {
    for (const state of ["blocked", "unstable", "behind", "dirty", "unknown", undefined]) {
      expect(decide(pr({ mergeable_state: state }), slackPost, history).act).toBe(false);
    }
  });
  it.each([
    ["closed", { state: "closed" }],
    ["draft", { draft: true }],
    ["other base", { base: { ref: "dev" } }],
    ["no label", { labels: [] }],
  ])("does nothing when %s", (_, over) => {
    expect(decide(pr(over), slackPost, history).act).toBe(false);
  });
  it("picks the most recent approval", () => {
    expect(decide(pr(), { postedAt: "200.0", approvals: [{ user: "UNOAH", ts: "250.0" }, { user: "UJAKE", ts: "300.0" }] }, history).by.user).toBe("UJAKE");
  });
});
