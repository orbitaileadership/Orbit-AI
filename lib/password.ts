import { createHash, timingSafeEqual } from "node:crypto";

/** Checks a request before it can spend money. Gives back why it's refused, or null if it's allowed. */
export function whyRefused(request: Request, password: unknown): Response | null {
  const refuse = (error: string, status: number) => Response.json({ error }, { status });

  if (process.env.LIVE_MODELS !== "on") {
    return refuse("This uses paid AI, which is turned off. Set LIVE_MODELS=on to allow it.", 403);
  }
  // Other websites can't send JSON here, so they can't spend your money.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return refuse("Send JSON.", 415);

  // Until login exists, only the team is allowed: with `npm run dev` on their own computer, or with the password.
  const onOwnComputer =
    process.env.NODE_ENV === "development" &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.get("host") ?? "");
  return onOwnComputer || isTeamPassword(password) ? null : refuse("That password isn't right.", 401);
}

/** True if this is the team's password, SAVE_PASSWORD. If none is set, nothing is accepted. */
function isTeamPassword(typed: unknown): boolean {
  const real = process.env.SAVE_PASSWORD;
  if (typeof typed !== "string" || !real) return false;
  // Compares fingerprints, so how long the check takes gives no hints about the password.
  const fingerprint = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(fingerprint(typed), fingerprint(real));
}
