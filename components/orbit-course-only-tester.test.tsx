// #146 PR 7b, student-tester round 1. Pure helpers only (the repository has no DOM test environment). Synthetic data.
// These follow the screen's send logic in components/orbit-chat.tsx:
//   const offered = courseOnlyOffered({ course: Boolean(course), on: courseOnly, quiz: quizChat || firstQuizTurn });
//   orbitRequestBody({ ..., courseOnly: offered ? courseOnly : undefined })
import { describe, expect, it } from "vitest";
import { courseOnlyOffered, orbitRequestBody } from "./orbit-chat";

const send = (s: { course: boolean; courseOnly: boolean; quiz?: boolean }) => {
  const offered = courseOnlyOffered({ course: s.course, on: s.courseOnly, quiz: s.quiz ?? false });
  return orbitRequestBody({ content: "Synthetic follow-up", thinkingLevel: "auto", startQuiz: false, attachmentIds: [], conversationId: "00000000-0000-4000-8000-000000000001", courseOnly: offered ? s.courseOnly : undefined });
};

describe("tester round 1: a chat that left its course with Only my course material saved on", () => {
  // Browser, both sizes: a course-only chat moved out of its course (PATCH projectId: null, or its course deleted)
  // opens with the chip on. Sending is refused ("Only my course material needs a course…"). The student presses the
  // chip's ×, the chip goes and Tools no longer lists the item, but the next send omits courseOnly, so the server
  // still reads course_only = true and refuses again with course_only_no_course. A reload shows the chip again: the chat
  // can never be used.
  it("after the student turns it off there, the next send says courseOnly: false so the server saves it off", () => {
    expect(send({ course: false, courseOnly: true })).toMatchObject({ courseOnly: true });
    // The student pressed ×: the screen's state is now off and the chat still has no course.
    expect(send({ course: false, courseOnly: false })).toMatchObject({ courseOnly: false });
  });
});
