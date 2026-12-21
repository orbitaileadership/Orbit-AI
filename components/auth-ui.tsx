import Link from "next/link";
import type { ReactNode } from "react";
import { OrbitBackdrop, Wordmark } from "./brand";
import { ProviderLogo } from "./provider-logo";
import { INSTITUTIONS } from "@/config/institutions";
import { SchoolLogo } from "./school-logo";

export const inputClass =
  "w-full rounded-lg border border-line-strong bg-surface-200 px-4 py-3 text-base text-ink outline-none transition placeholder:text-ink-subtle focus:border-brand focus:shadow-focus";
export const primaryButtonClass =
  "inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3 font-medium text-on-brand transition hover:bg-brand-strong hover:shadow-glow disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none";
export const secondaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-line-strong px-4 py-3 font-medium text-ink transition hover:bg-surface-300 disabled:cursor-not-allowed disabled:opacity-45";
export const linkButtonClass =
  "inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-[3px] disabled:opacity-45";

const PROVIDERS = [["openai", "OpenAI"], ["anthropic", "Anthropic"], ["google", "Google"], ["xai", "xAI"]] as const;

/** Computers: what Orbit is beside the form (the home page pitch, the schools). Phones show only the form. */
function AuthAside() {
  return (
    <aside className="landing-rise hidden max-w-sm lg:block">
      <h2 className="text-[34px] font-medium leading-[1.12] tracking-tight">Four leading AIs.<br /><span className="orbit-gradient-text">One AI for school.</span></h2>
      <p className="mt-4 text-base leading-7 text-ink-muted">Orbit is one AI for school that works with AIs from OpenAI, Anthropic, Google and xAI.</p>
      <ul aria-label="AI companies Orbit works with" className="mt-5 flex flex-wrap gap-2">
        {PROVIDERS.map(([id, name]) => (
          <li key={id} className="flex items-center gap-2 rounded-xl border border-line bg-surface-100 px-3 py-2 text-sm text-ink-muted">
            <ProviderLogo provider={id} size={20} />{name}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-5 text-ink-subtle">Orbit AI isn&apos;t affiliated with or endorsed by OpenAI, Anthropic, Google or xAI. Their names and logos show which AIs Orbit uses.</p>
      <p className="mt-8 text-xs font-medium text-ink-subtle">Students sign up from</p>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        {INSTITUTIONS.map((s) => (
          <li key={s.id} className="flex items-center gap-3">
            <SchoolLogo school={s} size={40} />
            <span className="text-xs leading-5 text-ink-muted">{s.name}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function AuthShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  // No logo badges here: on a computer they sat under the wordmark, side panel and links (#146 PR 11 review).
  // The side panel already shows the four logos; rings and glow keep the look.
  return (
    <OrbitBackdrop badges={false} className="min-h-dvh">
      <main className="flex min-h-dvh items-center justify-center gap-20 px-4 py-10 text-ink">
        <AuthAside />
        <div className={`w-full ${wide ? "max-w-md" : "max-w-sm"}`}>
          <p className="mb-6 text-center"><Wordmark className="text-[22px]" /></p>
          {children}
        </div>
      </main>
    </OrbitBackdrop>
  );
}

export function AuthCard({ title, subtitle, children, footer }: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <AuthShell>
      <div className="rounded-2xl border border-line bg-surface-100 p-6 shadow-card">
        <h1 className="text-xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
      {footer && <div className="mt-4 text-center text-sm text-ink-muted">{footer}</div>}
    </AuthShell>
  );
}

export function Field({ label, id, hint, ...input }: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  id: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <input id={id} name={id} className={inputClass} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="text-xs text-ink-subtle">{hint}</p>}
    </div>
  );
}

export function FormAlert({ error, message }: { error?: string; message?: string }) {
  if (error) {
    return (
      <p role="alert" className="rounded-lg border border-danger/30 bg-danger-surface px-3 py-2 text-sm text-danger">
        {error}
      </p>
    );
  }
  if (message) {
    return (
      <p role="status" className="rounded-lg border border-line bg-info-surface px-3 py-2 text-sm text-ink">
        {message}
      </p>
    );
  }
  return null;
}

export function TextLink({ href, muted = false, children }: { href: string; muted?: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`inline-flex min-h-11 items-center underline underline-offset-[3px] ${muted ? "text-ink-muted" : "font-medium text-brand"}`}
    >
      {children}
    </Link>
  );
}
