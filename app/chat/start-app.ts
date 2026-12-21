import { PROVIDERS, type ProviderId } from "@/config/models";

/**
 * The app a student sees when /chat opens: always Orbit (#146 PR 3).
 * A saved separate AI is kept only as the chat that loads behind Orbit, one tap away in the rail or switcher.
 * The saved value is just an app name; anything else falls back to the first AI.
 */
export function startApp(saved: string | null | undefined): { orbit: true; provider: ProviderId } {
  const provider = saved && PROVIDERS.includes(saved as ProviderId) ? (saved as ProviderId) : "openai";
  return { orbit: true, provider };
}
