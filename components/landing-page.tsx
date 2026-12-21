import Link from "next/link";
import { Pricing } from "./pricing";
import { Wordmark, OrbitBackdrop } from "./brand";
import { OrbitHero } from "./orbit-hero";
import { OrbitGlyph } from "./app-rail";
import { primaryButtonClass } from "./auth-ui";
import { INSTITUTIONS } from "@/config/institutions";
import { SchoolLogo } from "./school-logo";
import { ECONOMICS } from "@/config/economics";
import { ORBIT } from "@/config/orbit";
import { schoolEmailsOnly } from "@/lib/auth/eligibility";

const cad = (micros: number) => micros / 1e6;
const studentPrice = cad(ECONOMICS.subscriptionCadMicros);

const benefits = [
  { title: "One chat, four AIs", body: "Ask Orbit anything. It brings in AIs from four companies, picks one to lead each answer and saves your chats.",
    icon: <><circle cx="10" cy="10" r="2.2" /><ellipse cx="10" cy="10" rx="7" ry="3.2" transform="rotate(-25 10 10)" /></> },
  { title: "Your courses in one place", body: "Add a syllabus to see your deadlines. Then ask questions with your course notes in view.",
    icon: <path d="M3 6a1.5 1.5 0 0 1 1.5-1.5h3.5l1.5 1.5h6A1.5 1.5 0 0 1 17 7.5v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14z" /> },
  { title: "Study with quizzes", body: `Turn notes into practice quizzes and flashcards. Attach up to ${ORBIT.maxAttachments} text documents to a message.`,
    icon: <path d="M4 6.5h12M4 10h8M4 13.5h10" /> },
];

/** A drawn preview of an Orbit chat (not a screenshot): courses, one question, Orbit's answer and the message box. */
function AppPreview() {
  return (
    <div aria-hidden className="landing-preview mx-auto mt-14 max-w-4xl overflow-hidden rounded-2xl border border-line bg-surface-000 text-left shadow-menu">
      <div className="flex items-center gap-1.5 border-b border-line bg-surface-100 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-surface-300" /><span className="h-2.5 w-2.5 rounded-full bg-surface-300" /><span className="h-2.5 w-2.5 rounded-full bg-surface-300" />
      </div>
      <div className="flex min-h-[18rem]">
        <div className="hidden w-48 shrink-0 flex-col gap-1.5 border-r border-line bg-surface-100 p-3 text-sm text-ink-muted md:flex">
          <span className="mb-1 font-medium text-ink">Courses</span>
          {["ECON 1021", "CS 2210", "BIO 1001"].map((c) => <span key={c} className="rounded-lg px-2 py-1.5">{c}</span>)}
          <span className="mb-1 mt-3 font-medium text-ink">Recents</span>
          {["Midterm review plan", "Elasticity practice", "Lab 3 questions"].map((c, i) => <span key={c} className={`truncate rounded-lg px-2 py-1.5 ${i === 0 ? "bg-surface-300 text-ink" : ""}`}>{c}</span>)}
        </div>
        <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-6">
          <div className="ml-auto max-w-[85%] rounded-2xl bg-bubble px-4 py-2 text-sm">Make me a study plan for the ECON midterm from my syllabus.</div>
          <div className="mt-4 space-y-2 text-sm">
            <p className="flex items-center gap-2 font-medium"><OrbitGlyph size={20} /> Orbit</p>
            <p>Here&apos;s a 6-day plan built from your syllabus (weeks 1–5):</p>
            <div className="h-2 w-11/12 rounded-full bg-surface-200" />
            <div className="h-2 w-9/12 rounded-full bg-surface-200" />
            <div className="h-2 w-10/12 rounded-full bg-surface-200" />
          </div>
          <div className="mt-6 flex items-center gap-3 rounded-2xl border border-line bg-composer px-4 py-3 shadow-composer sm:mt-auto">
            <span className="text-lg leading-none text-ink-muted">+</span>
            <p className="text-sm text-ink-subtle">Ask Orbit…</p>
            <span className="orbit-send ml-auto h-7 w-7 shrink-0 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  // Must match sign-up (lib/auth/eligibility.ts): a listed school always needs its own email; "Other school" takes any
  // email by default, or only a school email when SCHOOL_EMAILS_ONLY=on.
  const otherSchool = schoolEmailsOnly()
    ? "Not listed? Pick “Other school” and use a school email from any university or college."
    : "A listed school needs that school’s email. Not listed? Pick “Other school” to sign up with any email.";
  return (
    <div className="orbit-landing min-h-dvh bg-surface-000 text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand focus:p-3 focus:text-on-brand">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-line bg-surface-000/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/" aria-label="Orbit AI home" className="inline-flex min-h-11 items-center"><Wordmark className="text-xl" markSize={30} /></Link>
          <nav aria-label="Main navigation" className="flex items-center gap-4 text-sm">
            <a href="#pricing" className="rounded-lg py-3 text-ink-muted hover:text-ink">Pricing</a>
            <Link href="/login" className="rounded-lg px-2 py-3 text-ink-muted hover:text-ink">Log In</Link>
            <Link href="/signup" className={`${primaryButtonClass} !w-auto !px-4 !py-2.5`}>Get Started</Link>
          </nav>
        </div>
      </header>
      <main id="main">
        <OrbitBackdrop className="landing-hero relative overflow-hidden">
          <section className="relative mx-auto max-w-5xl px-5 pb-16 pt-16 text-center sm:px-8 sm:pt-24">
            <div className="landing-rise flex justify-center"><OrbitHero size={176} /></div>
            <h1 className="landing-rise mt-8 text-[clamp(2.5rem,6vw,4.5rem)] font-medium leading-[1.08] tracking-tight [animation-delay:60ms]">Four leading AIs.<br /><span className="orbit-gradient-text">One ${studentPrice} plan.</span></h1>
            <p className="landing-rise mx-auto mt-6 max-w-xl text-base leading-7 text-ink-muted [animation-delay:120ms] sm:text-lg">Orbit is one AI for school that works with AIs from OpenAI, Anthropic, Google and xAI. ${studentPrice} a month is the student plan, in Canadian dollars. Paid plans are not open yet.</p>
            <div className="landing-rise flex flex-wrap items-center justify-center gap-3 [animation-delay:180ms]">
              <Link href="/signup" className={`${primaryButtonClass} mt-8 !w-auto !px-8`}>Get Started <span aria-hidden="true">→</span></Link>
            </div>
            <p className="mx-auto mt-4 max-w-xl text-xs leading-5 text-ink-subtle">Start with a {ECONOMICS.trialDays}-day free trial. Pick your school to create an account. Access is subject to availability.</p>
            <AppPreview />
          </section>
        </OrbitBackdrop>
        <section aria-labelledby="schools" className="border-y border-line bg-surface-100">
          <div className="mx-auto max-w-6xl px-5 py-10 text-center sm:px-8">
            <h2 id="schools" className="text-sm font-medium text-ink-muted">Sign up with your school email at</h2>
            <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-8">
              {INSTITUTIONS.map((s) => (
                <li key={s.id} className="flex flex-col items-center gap-2.5">
                  <SchoolLogo school={s} size={80} className="shadow-card" />
                  <span className="max-w-[9rem] text-xs leading-5 text-ink-muted">{s.name}</span>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-xs text-ink-subtle">{otherSchool} Orbit AI isn&apos;t affiliated with or endorsed by these schools.</p>
          </div>
        </section>
        <section aria-label="Why Orbit AI" className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
          <div className="grid gap-4 md:grid-cols-3">
            {benefits.map((benefit) => (
              <article key={benefit.title} className="rounded-2xl border border-line bg-surface-100 p-6 transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-card">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-surface-300 text-brand">
                  <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{benefit.icon}</svg>
                </span>
                <h2 className="mt-4 text-lg font-medium">{benefit.title}</h2>
                <p className="mt-3 text-sm leading-6 text-ink-muted">{benefit.body}</p>
              </article>
            ))}
          </div>
          <p className="mt-5 text-xs leading-5 text-ink-subtle">Model availability and features vary. AI can make mistakes; review generated answers and deadlines.</p>
          <p className="mt-2 text-xs leading-5 text-ink-subtle">Orbit AI isn&apos;t affiliated with or endorsed by OpenAI, Anthropic, Google or xAI. Their names and logos show which AIs Orbit uses.</p>
        </section>
        <Pricing />
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-xs text-ink-muted sm:px-8">
          <p>© 2026 Orbit AI</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-5">{[["/privacy", "Privacy"], ["/terms", "Terms"], ["/contact", "Contact"]].map(([href, label]) => <Link key={href} href={href} className="inline-flex min-h-11 items-center">{label}</Link>)}</nav>
        </div>
      </footer>
    </div>
  );
}
