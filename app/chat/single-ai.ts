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

/**
 * #146 PR 10 fix round 1: how the two screens sit together. Switch on: as on main (one shows at a time). Switch off:
 * Orbit always shows, and an open old chat covers only Orbit's chat area, so on a computer (md and up) Orbit's sidebar
 * (its chats, Older chats, Settings and Sign out) stays beside it; on a phone the old chat fills the screen and Back to
 * Orbit returns. olderOpen tells Orbit to hide its own chat area (kept as it was, not reset).
 */
export function olderLayout(singleAI: boolean, orbitMode: boolean) {
  if (singleAI) return { orbitHidden: !orbitMode, olderOpen: false, chatClass: "flex h-dvh" };
  return { orbitHidden: false, olderOpen: !orbitMode, chatClass: "fixed inset-0 z-40 flex md:left-72" };
}

/**
 * Pure (fix round 2): an old chat renamed or moved in Orbit's sidebar, patched in the old-chat screen's lists, so its
 * header, Export names and folder chip show the new values at once. Lists without it are returned unchanged.
 */
export function patchConvs<K extends string, C extends { id: string }>(convs: Record<K, C[] | null>, id: string, patch: Partial<C>): Record<K, C[] | null> {
  let changed = false;
  const next = Object.fromEntries((Object.entries(convs) as [K, C[] | null][]).map(([k, list]) => {
    if (!list?.some((c) => c.id === id)) return [k, list];
    changed = true;
    return [k, list.map((c) => (c.id === id ? { ...c, ...patch } : c))];
  })) as Record<K, C[] | null>;
  return changed ? next : convs;
}
