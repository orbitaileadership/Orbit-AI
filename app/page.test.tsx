import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Home from "./page";

test("the page shows only the Orbit wordmark and one line", () => {
  const html = renderToStaticMarkup(<Home />);
  expect(html.replace(/<[^>]+>/g, "")).toBe("Orbit AIA new Orbit is on the way.");
  expect(html).toMatch(/<main.*<h1>/);
  expect(html).not.toMatch(/<(a|button|form|input)\b/);
});
