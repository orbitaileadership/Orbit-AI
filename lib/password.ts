import { createHash, timingSafeEqual } from "node:crypto";

/** True if this is the team's password, SAVE_PASSWORD. If none is set, nothing is accepted. */
export function isTeamPassword(typed: unknown): boolean {
  const real = process.env.SAVE_PASSWORD;
  if (typeof typed !== "string" || !real) return false;
  // Compares fingerprints, so how long the check takes gives no hints about the password.
  const fingerprint = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(fingerprint(typed), fingerprint(real));
}
