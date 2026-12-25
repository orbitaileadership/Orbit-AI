import { createHash, timingSafeEqual } from "node:crypto";

// Guesses aren't limited, so the password must also be random: 20 random characters can't be guessed.
const MIN_LENGTH = 20;

/** True if this is the team's password, SAVE_PASSWORD. If none is set, or it's too short, nothing is accepted. */
export function isTeamPassword(typed: unknown): boolean {
  const real = process.env.SAVE_PASSWORD ?? "";
  if (typeof typed !== "string" || real.length < MIN_LENGTH) return false;
  // Compares fingerprints, so how long the check takes gives no hints about the password.
  const fingerprint = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(fingerprint(typed), fingerprint(real));
}
