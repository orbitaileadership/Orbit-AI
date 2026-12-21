"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { clearingFirst } from "@/lib/browser-data";

/** The submit button of a sign-out form. While this browser's data is forgotten and the student is signed out it says
 *  "Signing out…" and ignores more clicks. It isn't `disabled`, so the page's disabled styles don't fade the text below
 *  readable contrast. */
export function SignOutButton({ className, role, icon }: { className?: string; role?: string; icon?: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button role={role} aria-disabled={pending || undefined} aria-busy={pending || undefined} className={className}
      onClick={(e) => { if (pending) e.preventDefault(); }}>
      {icon}
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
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
