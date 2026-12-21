"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { clearingFirst } from "@/lib/browser-data";

/** The submit button of a sign-out form: disabled while this browser's data is forgotten and the student is signed
 *  out, so a second click doesn't start it again. */
export function SignOutButton({ className, role, children = "Sign out" }: { className?: string; role?: string; children?: ReactNode }) {
  const { pending } = useFormStatus();
  return <button role={role} disabled={pending} aria-busy={pending || undefined} className={`${className ?? ""} disabled:opacity-60`}>{children}</button>;
}

// A Sign out button for server-rendered pages (the waitlist): forgets this browser's plugins and connector sign-ins
// (lib/browser-data.ts), then runs the sign-out action it's given.
export function SignOutForm({ action, className, buttonClassName }: { action: () => Promise<void>; className?: string; buttonClassName?: string }) {
  return (
    <form action={clearingFirst(action)} className={className}>
      <SignOutButton className={buttonClassName} />
    </form>
  );
}
