"use client";

import { useActionState, useState } from "react";
import { Field, FormAlert, linkButtonClass, primaryButtonClass } from "@/components/auth-ui";
import { keepFormOnFailure, submitWithoutReset } from "@/components/auth-action";
import { PASSWORD_MIN } from "@/lib/auth/password";
import { signUpAction, type SignUpState } from "./actions";

/** school: an id from config/institutions or "other"; name/domains shape the email field. */
export function SignUpForm({ school, name, domain }: { school: string; name?: string; domain?: string }) {
  const [state, action, pending] = useActionState<SignUpState, FormData>(keepFormOnFailure(signUpAction), {
    step: "details",
    email: "",
  });
  // Picking another school hides the details error shown for the last one (#145 CHAT-9); the next submit shows
  // whatever the server says then. Only the error goes: the form and what was typed stay.
  const [shownSchool, setShownSchool] = useState(school);
  const [hidden, setHidden] = useState<SignUpState | null>(null);
  if (school !== shownSchool) {
    setShownSchool(school);
    if (state.step === "details" && state.error) setHidden(state);
  }
  const error = hidden === state ? undefined : state.error;

  if (state.step === "verify") {
    return (
      <form key="verify" action={action} onSubmit={submitWithoutReset(action)} className="flex flex-col gap-4">
        <input type="hidden" name="institution" value={school} />
        <FormAlert error={state.error} message={state.message} />
        <input type="hidden" name="email" value={state.email} />
        <Field label="Verification code" id="code" required autoComplete="one-time-code" inputMode="numeric"
          maxLength={10} placeholder="123456" autoFocus />
        <button type="submit" name="intent" value="verify" disabled={pending} className={primaryButtonClass}>
          {pending ? "Checking…" : "Verify email"}
        </button>
        <div className="flex justify-between">
          <button type="submit" name="intent" value="resend" formNoValidate disabled={pending} className={linkButtonClass}>
            Send a new code
          </button>
          <button type="submit" name="intent" value="back" formNoValidate disabled={pending} className={linkButtonClass}>
            Change email
          </button>
        </div>
      </form>
    );
  }

  return (
    <form key="details" action={action} onSubmit={submitWithoutReset(action)} className="flex flex-col gap-4">
      <input type="hidden" name="institution" value={school} />
      <FormAlert error={error} message={state.message} />
      <Field label={name ? `${name} email` : "Email"} id="email" type="email" required autoComplete="email" inputMode="email"
        placeholder={`you@${domain ?? "example.com"}`} defaultValue={state.email} key={state.email} />
      <Field label="Password" id="password" type="password" required autoComplete="new-password"
        minLength={PASSWORD_MIN} hint={`At least ${PASSWORD_MIN} characters, with a letter and a number.`} />
      <Field label="Confirm password" id="confirm" type="password" required autoComplete="new-password"
        minLength={PASSWORD_MIN} />
      <button type="submit" name="intent" value="signup" disabled={pending} className={primaryButtonClass}>
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
