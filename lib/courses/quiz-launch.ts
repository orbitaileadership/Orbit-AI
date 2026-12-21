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

// While a course quiz launch is opening its saved chat, hold a send until that
// chat's messages and settings have loaded, so it can't go out early.
export function quizLaunchBlocksSend(launchConversationId: string | undefined, activeId: string | undefined, messagesLoaded: boolean, settingsLoaded: boolean) {
  return Boolean(launchConversationId) && launchConversationId === activeId && (!messagesLoaded || !settingsLoaded);
}
