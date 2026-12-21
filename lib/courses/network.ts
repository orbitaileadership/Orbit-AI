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

/** Sent on window when a course request finds the student signed out; CourseWorkspace then goes to `/` (#145 COURSE-10). */
export const SIGNED_OUT_EVENT = 'orbit:course-signed-out';

/**
 * The same rule as chat's handleAuth (app/chat/chat-app.tsx): 401 (signed out), 403 (waitlisted, lib/api.ts) or a
 * response that was redirected (sent to sign-in) means the student must go back to `/`. Other errors are not auth.
 */
export function isSignedOut(response: Pick<Response, 'status' | 'redirected'>) {
  return response.status === 401 || response.status === 403 || response.redirected;
}

/** Thrown after a signed-out response. It has no message to show: the app is already on its way to `/`. */
export class SignedOutError extends Error {
  constructor() { super(''); this.name = 'SignedOutError'; }
}

/**
 * fetch that rejects with the plain message above instead of the browser's network error. A signed-out response
 * asks the app to go to `/` (SIGNED_OUT_EVENT) and rejects with SignedOutError, so no "try again" is shown.
 */
export async function courseFetch(input: string, init: RequestInit | undefined, result?: string) {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch {
    throw new Error(unreachableMessage(result));
  }
  if (isSignedOut(response)) {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    throw new SignedOutError();
  }
  return response;
}

/**
 * The error to show after a background course-list reload fails. A message already showing (for example
 * "…so nothing was saved…" from a failed save) is kept; only an empty error takes the reload's message.
 */
export function reloadError(current: string, next: string) {
  return current || next;
}
