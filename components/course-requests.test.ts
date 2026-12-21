import { afterEach, describe, expect, it, vi } from "vitest";
import { SignedOutError } from "@/lib/courses/network";
import { quizApi } from "./course-quiz";
import { sectionApi } from "./assignment-workspace";

// Feature #145 student audit, course area: quiz and section workspace requests (#145 COURSE-3 and COURSE-10).
// https://github.com/orbitaileadership/Orbit-AI/issues/145
afterEach(() => { vi.unstubAllGlobals(); });
const offline = () => {
  vi.stubGlobal("navigator", { onLine: false });
  const fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const answer = (status: number, body: object = {}) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(body, { status })));

describe("Quiz requests", () => {
  it("say nothing was saved when Start in selected AI is offline, and send one request", async () => {
    const fetch = offline();
    const error = await quizApi("/api/courses/c1/quiz", { sectionId: "s1" }).then(() => null, (e: Error) => e);
    expect(error?.message).toBe("You’re offline, so nothing was saved. Reconnect, then try again.");
    expect(error?.message).not.toMatch(/fetch|TypeError|Load failed/i);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "POST" });
  });

  it("say only that the student is offline when loading quizzes or flashcards", async () => {
    offline();
    await expect(quizApi("/api/courses/c1/quiz")).rejects.toThrow("You’re offline. Reconnect, then try again.");
  });

  it("keep the server's quiz messages", async () => {
    answer(409, { error: "quiz_launch_pending" });
    await expect(quizApi("/api/courses/c1/quiz", {})).rejects.toThrow("This quiz is being saved. Open it from Saved quizzes.");
    answer(503, { error: "db_setup" });
    await expect(quizApi("/api/courses/c1/quiz")).rejects.toThrow("Quiz sessions need the workspace database update.");
    answer(500, { error: "save_failed" });
    await expect(quizApi("/api/courses/c1/quiz", {})).rejects.toThrow("Could not open the quiz. Try again.");
    answer(200, { sessions: [] });
    await expect(quizApi("/api/courses/c1/quiz")).resolves.toEqual({ sessions: [] });
  });

  it("reject a signed-out answer without a message, so no Try again is shown", async () => {
    answer(401, { error: "not_signed_in" });
    await expect(quizApi("/api/courses/c1/quiz")).rejects.toBeInstanceOf(SignedOutError);
  });
});

describe("Section workspace requests", () => {
  it("use plain wording when the section folder can't be created or loaded offline", async () => {
    offline();
    await expect(sectionApi("/api/courses/c1/assignments/i1", "POST")).rejects.toThrow("You’re offline, so nothing was saved. Reconnect, then try again.");
    await expect(sectionApi("/api/courses/c1/assignments/i1")).rejects.toThrow("You’re offline. Reconnect, then try again.");
  });

  it("keep the server's messages", async () => {
    answer(409, { error: "course_changed" });
    await expect(sectionApi("/api/courses/c1/assignments/i1", "POST")).rejects.toThrow("This course changed in another window. Reload courses and try again.");
    answer(404, { error: "not_found" });
    await expect(sectionApi("/api/courses/c1/assignments/i1")).rejects.toThrow("Could not load this assignment workspace. Please try again.");
  });

  it("reject a waitlisted answer without a message", async () => {
    answer(403, { error: "waitlisted" });
    await expect(sectionApi("/api/courses/c1/assignments/i1")).rejects.toBeInstanceOf(SignedOutError);
  });
});
