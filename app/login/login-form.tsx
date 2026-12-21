"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, FormAlert, linkButtonClass, primaryButtonClass } from "@/components/auth-ui";
import { keepFormOnFailure, submitWithoutReset } from "@/components/auth-action";
import { signInAction, type SignInState } from "./actions";

export function LoginForm({ initialMessage }: { initialMessage?: string }) {
  // A rejected sign-in clears the password (a new attempt); a lost connection keeps it, since nothing was checked.
  const clearPassword = (next: SignInState) => {
    const password = next.step === "credentials" ? document.getElementById("password") : null;
    if (password instanceof HTMLInputElement) password.value = "";
  };
  const [state, action, pending] = useActionState<SignInState, FormData>(keepFormOnFailure(signInAction, clearPassword), {
    step: "credentials",
    email: "",
    message: initialMessage,
  });

  if (state.step === "verify") {
    return (
      <form key="verify" action={action} onSubmit={submitWithoutReset(action)} className="flex flex-col gap-4">
        <FormAlert error={state.error} message={state.message} />
        <input type="hidden" name="email" value={state.email} />
        <Field label="Verification code" id="code" required autoComplete="one-time-code" inputMode="numeric"
          maxLength={10} placeholder="123456" autoFocus />
        <button type="submit" name="intent" value="verify" disabled={pending} className={primaryButtonClass}>
          {pending ? "Checking…" : "Verify and sign in"}
        </button>
        <div className="flex justify-between">
          <button type="submit" name="intent" value="resend" formNoValidate disabled={pending} className={linkButtonClass}>
            Send a new code
          </button>
          <button type="submit" name="intent" value="back" formNoValidate disabled={pending} className={linkButtonClass}>
            Back
          </button>
        </div>
      </form>
    );
  }

  return (
    <form key="credentials" action={action} onSubmit={submitWithoutReset(action)} className="flex flex-col gap-4">
      <FormAlert error={state.error} message={state.message} />
      <Field label="Email" id="email" type="email" required autoComplete="email" inputMode="email"
        placeholder="you@example.com" defaultValue={state.email} key={state.email} />
      <Field label="Password" id="password" type="password" required autoComplete="current-password" />
      <div className="-my-2 text-right">
        <Link href="/reset" className="inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-[3px]">
          Forgot password?
        </Link>
      </div>
      <button type="submit" name="intent" value="signin" disabled={pending} className={primaryButtonClass}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
