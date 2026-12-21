import { describe, expect, it } from 'vitest';
import { quizLaunchBlocksSend } from './quiz-launch';

// Student-tester cases for CHAT-1 (#145): the guard only holds the launched chat, never a blank one.
describe('quiz launch send guard, student-tester cases', () => {
  it('lets a blank chat send when the student pressed New chat while a quiz launch was still loading', () => {
    expect(quizLaunchBlocksSend('conv-x', undefined, false, false)).toBe(false);
  });

  it('treats an empty launch chat id like no id', () => {
    expect(quizLaunchBlocksSend('', undefined, false, false)).toBe(false);
  });

  it('keeps blocking the launched chat while neither its messages nor its settings have loaded', () => {
    expect(quizLaunchBlocksSend('conv-x', 'conv-x', false, false)).toBe(true);
  });
});
