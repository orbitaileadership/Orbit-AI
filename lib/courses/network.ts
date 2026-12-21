// Plain wording for a course or calendar request that never reached Orbit (#145 COURSE-3, #146 PR 4a).
// The browser's own text ("Failed to fetch") means nothing to a student, so every course save path uses this.

/** What didn't happen, by request method, e.g. "nothing was saved". GET loads have no result to name. */
export function unsavedResult(method: string) {
  const m = method.toUpperCase();
  return m === 'GET' ? undefined : m === 'DELETE' ? 'nothing was deleted' : 'nothing was saved';
}

/** "You’re offline, so nothing was saved. Reconnect, then try again." or the "couldn’t be reached" form when online. */
export function unreachableMessage(result?: string) {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return offline
    ? `You’re offline${result ? `, so ${result}` : ''}. Reconnect, then try again.`
    : `Orbit couldn’t be reached${result ? `, so ${result}` : ''}. Check your connection, then try again.`;
}

/** fetch that rejects with the plain message above instead of the browser's network error. */
export async function courseFetch(input: string, init: RequestInit | undefined, result?: string) {
  try {
    return await fetch(input, init);
  } catch {
    throw new Error(unreachableMessage(result));
  }
}

/**
 * The error to show after a background course-list reload fails. A message already showing (for example
 * "…so nothing was saved…" from a failed save) is kept; only an empty error takes the reload's message.
 */
export function reloadError(current: string, next: string) {
  return current || next;
}
