import { PROVIDERS, type ProviderId } from "@/config/models";
import { ProviderLogo } from "./provider-logo";

// Shares of the graphic's size. A badge lifted to 110% still ends inside the box: 34.5% + 28% / 2 * 1.1 < 50%.
const RING = 0.345, BADGE = 0.28;

/**
 * Orbit's signature visual, drawn like the logo: a solid centre and one bold ring, with the AI apps on the ring.
 * Decorative only. `busy` speeds the orbit up (used while the AIs vote); `lead` lifts the chosen app.
 * shrink-0 matters: everything inside is absolutely positioned, so a flex parent could otherwise squash it to nothing.
 */
export function OrbitHero({ size = 200, busy = false, lead = null, unavailableProviders = [] }: { size?: number; busy?: boolean; lead?: ProviderId | null; unavailableProviders?: readonly ProviderId[] }) {
  const participants = PROVIDERS.filter(p => !unavailableProviders.includes(p));
  const badge = Math.round(size * BADGE);
  return (
    <div aria-hidden className={`orbit-hero relative shrink-0 ${busy ? "orbit-hero-busy" : ""}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full"><circle cx="50" cy="50" r={RING * 100} fill="none" strokeWidth="3.5" className="stroke-ink" /></svg>
      <div className="orbit-hero-core absolute inset-[32%] rounded-full bg-ink" />
      <div className="orbit-hero-ring absolute inset-0">
        {participants.map((p, i) => {
          const angle = (i / participants.length) * 2 * Math.PI - Math.PI / 4;
          return (
            <span key={p} className="absolute" style={{ left: `${50 + 100 * RING * Math.cos(angle)}%`, top: `${50 + 100 * RING * Math.sin(angle)}%`, transform: "translate(-50%, -50%)" }}>
              <span className={`orbit-hero-badge grid place-items-center rounded-full border-2 bg-surface-000 transition-[scale,border-color] duration-500 ${lead === p ? "scale-110 border-brand" : "border-transparent"}`}
                style={{ width: badge, height: badge }}>
                <ProviderLogo provider={p} size={Math.round(badge * 0.88)} />
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
