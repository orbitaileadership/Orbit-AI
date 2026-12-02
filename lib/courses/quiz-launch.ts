import type { QuizSubmitIntent } from './types';

// Kept only on the workspace launch object: never persisted or reconstructed
// from a saved quiz. An effect replay shares its owner; a remount does not.
export function claimQuizSubmit(intent: QuizSubmitIntent | undefined, owner: object) {
  if (!intent || intent.consumed || (intent.owner && intent.owner !== owner)) return false;
  intent.owner = owner;
  return true;
}

export function consumeQuizSubmit(intent: QuizSubmitIntent | undefined) {
  if (intent) intent.consumed = true;
}
