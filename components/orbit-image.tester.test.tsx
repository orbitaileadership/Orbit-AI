// #146 PR 9a student-tester round 1: what a failed Create image reply says. Pure render, no network.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IMAGE_TEXT, OrbitImageReply } from "./orbit-image";

const noop = () => {};
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("failed image reply (tester round 1)", () => {
  it("says 'Try again' once, not as the sentence and then again as the button", () => {
    const html = renderToStaticMarkup(createElement(OrbitImageReply, {
      m: { kind: "image", content: "a lighthouse at dusk", status: "error", error: IMAGE_TEXT.failed }, last: true, disabled: false, onRetry: noop,
    }));
    // The whole line is one role="alert", so a screen reader reads it all: "The image couldn't be created. Try again. Try again"
    expect(html).toContain("Try again</button>");
    expect(text(html).match(/Try again/g)).toHaveLength(1);
  });
});
