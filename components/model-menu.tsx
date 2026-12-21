"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getModel, isPremium, MENU_MAIN, modelsFor, type ModelOption, type ProviderId } from "@/config/models";

type Sub = null | "more";
type Edge = { top: number; bottom: number };

/** Where the menu fits (#145 PR 5b): above or below the box it is positioned against (the composer), whichever has
 * more room, and at most as tall as that room. A taller list scrolls inside it. */
export function menuPlacement(anchor: Edge, viewportHeight: number, gap = 8, margin = 8): { up: boolean; maxHeight: number } {
  const above = anchor.top - gap - margin;
  const below = viewportHeight - anchor.bottom - gap - margin;
  const up = above >= below;
  return { up, maxHeight: Math.max(0, Math.floor(up ? above : below)) };
}

const Check = () => (
  <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden className="shrink-0 text-brand"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Chevron = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden className="shrink-0 text-ink-subtle"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
/** The quiet pill the apps use for models that cost more ("Requires usage credits" in Claude). */
const PremiumTag = () => (
  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-surface-200 px-1.5 py-0.5 text-xs font-medium text-ink-muted">
    <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M8 7.2v3.6M8 5.1v.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
    Uses more budget
  </span>
);

/**
 * Model picker in the style of the apps' own: this app's current models first (no descriptions, a check on the
 * selected one, number keys 1–9) and older models under "More models ›". Each app offers only its own models
 * (product decision, Oct 19 2026). It sits at the bottom right of the composer in every app.
 */
export function ModelMenu({ provider, app, value, onChange, disabled }: {
  provider: ProviderId;     // provider of the selected model
  app?: ProviderId;         // the app whose menu this is (defaults to provider)
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const home = app ?? provider;
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<Sub>(null);
  const [wide, setWide] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ up: boolean; maxHeight: number } | null>(null);
  const current = getModel(value);
  const own = modelsFor(home);
  const main = MENU_MAIN[home].map((id) => own.find((m) => m.id === id)).filter((m): m is ModelOption => Boolean(m));
  const more = own.filter((m) => !main.includes(m));

  function pick(id: string) { onChange(id); setOpen(false); setSub(null); }

  useEffect(() => {
    if (!open) return;
    setWide(window.matchMedia("(min-width: 640px)").matches); // eslint-disable-line react-hooks/set-state-in-effect
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) { setOpen(false); setSub(null); } };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { if (sub) setSub(null); else setOpen(false); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts (Ctrl/Cmd+1 tab switching) alone
      const n = Number(e.key);
      if (!sub && n >= 1 && n <= main.length && !(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement)) {
        onChange(main[n - 1].id); setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, sub, main, onChange]);

  // Measure before paint, against the panel's positioning box (the composer on phones, this menu from sm up).
  useLayoutEffect(() => {
    const anchor = panel.current?.offsetParent;
    if (!open || !anchor) return;
    setPlace(menuPlacement(anchor.getBoundingClientRect(), window.innerHeight));
  }, [open, sub, wide]);

  const item = (m: ModelOption, index?: number) => (
    <button key={m.id} type="button" role="menuitemradio" aria-checked={m.id === value} onClick={() => pick(m.id)}
      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[16px] text-ink transition-colors hover:bg-surface-200 ${m.id === value ? "font-medium" : ""}`}>
      <span className="truncate">{m.short}</span>
      {isPremium(m) && <PremiumTag />}
      <span className="ml-auto flex shrink-0 items-center">
        {m.id === value ? <Check /> : index !== undefined && index < 9 ? <span className="w-4 text-right text-sm tabular-nums text-ink-subtle">{index + 1}</span> : null}
      </span>
    </button>
  );
  const subRow = (key: Exclude<Sub, null>, label: string, note?: string) => (
    <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={sub === key}
      onClick={() => setSub(sub === key ? null : key)} onMouseEnter={() => { if (wide) setSub(key); }}
      className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[16px] text-ink transition-colors hover:bg-surface-200 ${sub === key ? "bg-surface-200" : ""}`}>
      {label}
      {note && <span className="ml-auto truncate text-sm text-ink-subtle">{note}</span>}
      <span className={note ? "" : "ml-auto"}><Chevron /></span>
    </button>
  );
  const subList = sub === "more" ? more.map((m) => item(m)) : null;
  const moreSelected = Boolean(current && more.includes(current));

  // Opens to the left from the composer's right edge: upward when there is more room above (the usual case), else down.
  const up = place?.up ?? true;
  const panelPos = up ? "bottom-full right-0 mb-2 origin-bottom-right" : "top-full right-0 mt-2 origin-top-right";
  const flyoutPos = up ? "right-full bottom-0 mr-1.5 origin-bottom-right" : "right-full top-0 mr-1.5 origin-top-right";
  const maxHeight = place?.maxHeight;

  return (
    <div ref={root} className="sm:relative">
      <button type="button" onClick={() => { setOpen((o) => !o); setSub(null); }} disabled={disabled} aria-haspopup="menu" aria-expanded={open}
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-ink-muted transition hover:bg-surface-300 hover:text-ink disabled:opacity-50 ${open ? "bg-surface-300 text-ink" : ""}`}>
        {current?.short ?? "Model"}
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div ref={panel} role="menu" className={`model-menu absolute z-40 w-80 rounded-2xl border border-line bg-composer p-1.5 shadow-menu ${panelPos}`}>
          {/* The list scrolls here, not on the panel, so the desktop "More models" flyout beside it isn't clipped. */}
          <div className="overflow-y-auto overscroll-contain" style={maxHeight !== undefined ? { maxHeight: Math.max(0, maxHeight - 14) } : undefined}>
          {wide || !sub ? (
            <>
              {main.map((m, i) => item(m, i))}
              {more.length > 0 && <div className="mx-3 my-1.5 border-t border-line" />}
              {more.length > 0 && subRow("more", "More models", moreSelected ? current?.short : undefined)}
            </>
          ) : (
            <>
              <button type="button" onClick={() => setSub(null)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-ink-muted hover:bg-surface-200">
                <span className="rotate-180"><Chevron /></span>More models
              </button>
              <div>{subList}</div>
            </>
          )}
          </div>
          {wide && sub && (
            <div role="menu" className={`model-menu absolute w-72 overflow-y-auto rounded-2xl border border-line bg-composer p-1.5 shadow-menu ${flyoutPos}`} style={{ maxHeight: maxHeight ?? "70vh" }}>
              {subList}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
