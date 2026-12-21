import { describe, expect, it } from 'vitest';
import { claimQuizSubmit, consumeQuizSubmit, quizLaunchBlocksSend } from './quiz-launch';
import type { QuizSubmitIntent } from './types';

describe('ephemeral course quiz submit intent', () => {
  it('does not reconstruct intent from saved-session ready state', () => {
    expect(claimQuizSubmit(undefined, {})).toBe(false);
  });

  it('permits effect replay only for the original mounted consumer', () => {
    const intent: QuizSubmitIntent = {}, mountedChat = {};
    expect(claimQuizSubmit(intent, mountedChat)).toBe(true);
    expect(claimQuizSubmit(intent, mountedChat)).toBe(true);
    expect(claimQuizSubmit(intent, {})).toBe(false);
  });

  it('shares consumption across later effects and remounted consumers', () => {
    const intent: QuizSubmitIntent = {}, owner = {};
    expect(claimQuizSubmit(intent, owner)).toBe(true);
    consumeQuizSubmit(intent);
    expect(claimQuizSubmit(intent, owner)).toBe(false);
    expect(claimQuizSubmit(intent, {})).toBe(false);
  });

  it('does not affect a later explicit Start action', () => {
    const first: QuizSubmitIntent = {}, next: QuizSubmitIntent = {}, owner = {};
    claimQuizSubmit(first, owner);
    consumeQuizSubmit(first);
    expect(claimQuizSubmit(next, owner)).toBe(true);
  });
});

describe('quiz launch send guard', () => {
  it('lets the first message in a blank chat send', () => {
    // No quiz launch, no open chat, nothing loaded for the draft key yet.
    expect(quizLaunchBlocksSend(undefined, undefined, false, false)).toBe(false);
  });

  it('holds a send while the launched chat has no messages yet', () => {
    expect(quizLaunchBlocksSend('conv-x', 'conv-x', false, true)).toBe(true);
  });

  it('holds a send while the launched chat has no settings yet', () => {
    expect(quizLaunchBlocksSend('conv-x', 'conv-x', true, false)).toBe(true);
  });

  it('allows a send once the launched chat has loaded', () => {
    expect(quizLaunchBlocksSend('conv-x', 'conv-x', true, true)).toBe(false);
  });

  it('does not hold a send in a different open chat', () => {
    expect(quizLaunchBlocksSend('conv-x', 'conv-y', false, false)).toBe(false);
  });

  it('lets a blank chat send when New chat was pressed while a quiz launch was still loading', () => {
    expect(quizLaunchBlocksSend('conv-x', undefined, false, false)).toBe(false);
  });

  it('treats an empty launch chat id like no id', () => {
    expect(quizLaunchBlocksSend('', undefined, false, false)).toBe(false);
  });
});
