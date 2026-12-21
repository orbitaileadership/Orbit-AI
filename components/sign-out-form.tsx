"use client";

import { clearingFirst } from "@/lib/browser-data";

// A Sign out button for server-rendered pages (the waitlist): forgets this browser's plugins and connector sign-ins
// (lib/browser-data.ts), then runs the sign-out action it's given.
export function SignOutForm({ action, className, buttonClassName }: { action: () => Promise<void>; className?: string; buttonClassName?: string }) {
  return (
    <form action={clearingFirst(action)} className={className}>
      <button className={buttonClassName}>Sign out</button>
    </form>
  );
}
