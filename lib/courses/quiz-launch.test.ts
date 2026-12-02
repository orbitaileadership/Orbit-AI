import { describe, expect, it } from 'vitest';
import { claimQuizSubmit, consumeQuizSubmit } from './quiz-launch';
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
