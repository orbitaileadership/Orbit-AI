import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ECONOMICS } from "@/config/economics";
import { ORBIT } from "@/config/orbit";
import { LandingPage } from "./landing-page";

// The signed-out home page (#146 PR 5): the Orbit pitch, prices from config and only what Orbit does today.
const html = renderToStaticMarkup(createElement(LandingPage));
const text = html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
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

  it("keeps the Monthly and Yearly buttons as toggles", () => {
    expect(html).toMatch(/aria-pressed="true"[^>]*>Monthly</);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Yearly/);
  });
});
