// Sign-in and sign-up forms when the request never gets an answer (#145 CHAT-7, CHAT-9).
// A failed server action request rejects in the browser; without this, Next replaces the page with
// "This page couldn't load" and the form is lost on reload.

import { startTransition, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { unreachableMessage } from "@/lib/courses/network";

export type AuthFormState = { step: string; email: string; error?: string; message?: string };

/**
 * The state after a request that got no answer: the same step, the email that was typed and the plain connection
 * message. No `result`: the request may have reached the server (an account or a code email may exist).
 * Passwords and codes are never put in the state; they stay in the page's inputs.
 */
export function unreachableState<S extends AuthFormState>(prev: S, data: FormData): S {
  const email = data.get("email");
  return { step: prev.step, email: typeof email === "string" ? email : prev.email, error: unreachableMessage() } as S;
}

/**
 * Wraps a sign-in or sign-up server action for useActionState. A failed request becomes unreachableState; Next's
 * redirect() (a successful sign-in) and notFound() errors are rethrown so navigation still happens. `answered`
 * is called with each state the server returned.
 */
export function keepFormOnFailure<S extends AuthFormState>(
  action: (prev: S, data: FormData) => Promise<S>,
  answered?: (state: S) => void,
) {
  return async (prev: S, data: FormData): Promise<S> => {
    let next: S;
    try {
      next = await action(prev, data);
    } catch (error) {
      unstable_rethrow(error);
      return unreachableState(prev, data);
    }
    answered?.(next);
    return next;
  };
}

/**
 * onSubmit for an auth form: runs its action without React's automatic form reset, so typed values (passwords
 * included) stay in their boxes after an error. Keep the form's `action` prop too: React queues a submit made before
 * the page hydrates and replays it through that action. Give each step's <form> its own `key`: with no reset, React
 * would otherwise reuse the password input as the code input and keep its value.
 */
export function submitWithoutReset(dispatch: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    // The pressed button's intent ("signin", "verify", "resend", "back"); FormData(form) leaves buttons out.
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.name) data.append(submitter.name, submitter.value);
    startTransition(() => dispatch(data));
  };
}
