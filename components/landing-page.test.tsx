import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ECONOMICS } from "@/config/economics";
import { ORBIT } from "@/config/orbit";
import { LandingPage } from "./landing-page";

// The signed-out home page (#146 PR 5): the Orbit pitch, prices from config and only what Orbit does today.
const render = () => renderToStaticMarkup(createElement(LandingPage));
const toText = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
vi.stubEnv("SCHOOL_EMAILS_ONLY", "");
const html = render();
const text = toText(html);
vi.unstubAllEnvs();
const cad = (micros: number) => micros / 1e6;

describe("landing page pitch", () => {
  it("has one h1 with the student price from config", () => {
    const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)];
    expect(h1s).toHaveLength(1);
    const h1 = h1s[0][1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    expect(h1).toBe(`Four leading AIs. One $${cad(ECONOMICS.subscriptionCadMicros)} plan.`);
  });

  it("says under the headline that the price is the student plan, in CAD, and not open yet", () => {
    const sub = text.slice(text.indexOf("Four leading AIs."), text.indexOf("Get Started", text.indexOf("Four leading AIs.")));
    expect(sub).toContain(`$${cad(ECONOMICS.subscriptionCadMicros)} a month is the student plan`);
    expect(sub).toContain("Canadian dollars");
    expect(sub).toContain("not open yet");
  });

  it("shows trial, Student and Regular prices and the monthly usage from config", () => {
    expect(text).toContain("Free trial");
    expect(text).toContain(`CAD $${cad(ECONOMICS.subscriptionCadMicros)} /month`);
    expect(text).toContain(`CAD $${cad(ECONOMICS.regularSubscriptionCadMicros)} /month`);
    expect(text).toContain(`Save ${ECONOMICS.annualDiscountPercent}%`);
    expect(text).toContain(`Includes CAD $${cad(ECONOMICS.monthlyAllowanceCadMicros)} of AI usage a month`);
    expect(text).toContain("Prices are in Canadian dollars. AI usage is measured in US dollars.");
    expect(text).toContain(`${ECONOMICS.trialDays} days · US$${ECONOMICS.trialAllowanceUsdMicros / 1e6} of AI usage in total`);
    expect(text).toContain(`Your monthly usage is CAD $${cad(ECONOMICS.monthlyAllowanceCadMicros)} converted to US dollars at the current exchange rate.`);
    expect(text).not.toContain("configured CAD/USD");
    expect(text.match(/Access is subject to availability/g)).toHaveLength(1);
    expect(text).not.toContain("For students");
    expect(text.match(/Paid subscriptions are not available yet\./g)).toHaveLength(2);
    expect(text).toContain(`Start with a ${ECONOMICS.trialDays}-day free trial.`);
    expect(text).toContain(`The trial ends after ${ECONOMICS.trialDays} days`);
    expect(text).toContain(`up to ${ORBIT.maxAttachments} text documents`);
  });

  it("drops claims the product doesn't back up", () => {
    for (const phrase of ["Built by students", "Choose your AI", "as many subscriptions", "Reply to Claude", "Claude Sonnet", "web search", "voice", "Python", "image", "plugin"]) {
      expect(text.toLowerCase(), phrase).not.toContain(phrase.toLowerCase());
    }
    expect(text).not.toMatch(/unlimited/i);
    expect(text).not.toMatch(/\bvot(e|es|ed|ing)\b/i);
  });

  it("says Orbit isn't affiliated with the AI companies or the schools", () => {
    expect(text).toContain("isn't affiliated with or endorsed by OpenAI, Anthropic, Google or xAI");
    expect(text).toContain("isn't affiliated with or endorsed by these schools");
    expect(text).toContain("AI can make mistakes");
  });
});

describe("landing page sign-up email line", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("by default says a listed school needs its own email and Other school takes any email", () => {
    expect(text).toContain("A listed school needs that school’s email. Not listed? Pick “Other school” to sign up with any email.");
    expect(text).not.toContain("Any other email works too");
  });

  it("with SCHOOL_EMAILS_ONLY=on says Other school needs a school email", () => {
    vi.stubEnv("SCHOOL_EMAILS_ONLY", "on");
    const onlyText = toText(render());
    expect(onlyText).toContain("Not listed? Pick “Other school” and use a school email from any university or college.");
    expect(onlyText).not.toContain("with any email");
  });
});

describe("landing page structure", () => {
  it("links only to sign-up, log-in, pricing and the footer pages; no payment link", () => {
    const hrefs = new Set([...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]));
    expect([...hrefs].sort()).toEqual(["#main", "#pricing", "/", "/contact", "/login", "/privacy", "/signup", "/terms"]);
    expect(text).not.toMatch(/checkout|buy now|subscribe/i);
    expect(ECONOMICS.paymentsEnabled).toBe(false);
  });

  it("shows the Orbit graphic and the drawn preview as decoration", () => {
    expect(html).toMatch(/<div aria-hidden="true" class="orbit-hero relative shrink-0/);
    expect(html).toMatch(/<div aria-hidden="true" class="landing-preview /);
    expect(text).toContain("Ask Orbit…");
  });

  it("gives the home logo and footer links a 44px touch target", () => {
    expect(html.match(/<a [^>]*aria-label="Orbit AI home"[^>]*>/)?.[0]).toContain("min-h-11");
    const footer = html.slice(html.indexOf("<footer"));
    for (const href of ["/privacy", "/terms", "/contact"]) {
      const link = footer.match(new RegExp(`<a [^>]*href="${href}"[^>]*>`))?.[0] ?? "";
      expect(link, href).toContain("min-h-11");
    }
  });

  it("Settings → Motion \"Reduced\" also clears animation delays, so nothing starts hidden", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const rule = css.match(/:root\[data-motion="reduced"\] \*[^{]*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("animation-delay: 0s !important");
  });

  it("keeps the Monthly and Yearly buttons as toggles", () => {
    expect(html).toMatch(/aria-pressed="true"[^>]*>Monthly</);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Yearly/);
  });
});
