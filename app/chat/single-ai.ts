/**
 * #146 PR 10: where a course launch goes (beside start-app.ts, which stays as it was). With the four separate chats
 * switched off (singleAI false), a launch that would start a new chat in one of them starts it in Orbit instead; a
 * launch that reopens an old chat (it carries that chat's conversationId) keeps its app and opens read-only. A ready
 * quiz in an old chat is never sent automatically (submitQuiz is dropped). Switch on: the launch is unchanged.
 */
export function launchFor<L extends { provider: string; conversationId?: string; submitQuiz?: unknown }>(launch: L, singleAI: boolean): L {
  if (singleAI || launch.provider === "orbit") return launch;
  if (!launch.conversationId) return { ...launch, provider: "orbit" };
  if (launch.submitQuiz === undefined) return launch;
  const rest = { ...launch };
  delete rest.submitQuiz;
  return rest;
}
