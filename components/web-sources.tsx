"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent as ReactFocusEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { hideRelatedMarkers } from "@/lib/chat/related";
import { domainOf } from "@/lib/search/web";
import type { Source } from "./answer-text";

// Web-search answers: a "Sources" row of compact cards above the answer, a list of every web source, and the
// numbered [W#] chip with a hover/tap popover. Only data already saved with the reply is shown (title, site, link);
// nothing is fetched from the sites, so the browser makes no third-party requests.

/** Cards shown in the row before a "+N more" card (a UI constant, not a cost setting). */
export const VISIBLE_SOURCE_CARDS = 4;

/** Pure: only the web results ([W#]) among a reply's sources. */
export const webSourcesOf = (sources: Source[] | undefined): Source[] => (sources ?? []).filter((s) => s.kind === "web");

/** Pure: the URL if it is a real http(s) link, else null (never a `javascript:` or other scheme). */
export function safeUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** Pure: the site name shown on a card (saved domain, else the URL's host, else a plain fallback). */
export function siteOf(s: Pick<Source, "fileName" | "url">): string {
  const saved = s.fileName?.trim();
  if (saved) return saved;
  const url = safeUrl(s.url);
  return url ? domainOf(url) : "Web page";
}

/** Pure: the page title. Saved labels read "<domain> — <title>"; only that prefix is removed. */
export function titleOf(s: Pick<Source, "fileName" | "label" | "url">): string {
  const label = (s.label ?? "").trim();
  const prefix = s.fileName ? `${s.fileName} — ` : "";
  const title = prefix && label.startsWith(prefix) ? label.slice(prefix.length).trim() : "";
  return title || label || s.url?.trim() || siteOf(s);
}

// Second-level labels that sit under a country code (bbc.co.uk, statcan.gc.ca): skip them for the badge.
const SECOND_LEVEL = new Set(["co", "com", "org", "net", "gov", "gc", "ac", "edu", "go", "or", "ne", "gob", "mil"]);

/** Pure: the badge letter for a site: first letter of the registrable-looking name (en.wikipedia.org → "W"). */
export function badgeLetter(site: string): string {
  const raw = site.trim().toLowerCase();
  if (!/[a-z0-9]/.test(raw)) return "?";
  let host = raw;
  try {
    host = new URL(raw.includes("://") ? raw : `https://${raw}`).hostname;
  } catch {
    // keep the raw text
  }
  host = host.replace(/^www\./, "");
  const isIp = /^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[");
  const labels = host.split(".").filter(Boolean);
  let name = labels[0] ?? "";
  if (!isIp && labels.length > 1) {
    const rest = labels.slice(0, -1); // drop the top-level domain
    if (rest.length > 1 && SECOND_LEVEL.has(rest[rest.length - 1])) rest.pop();
    name = rest[rest.length - 1];
  }
  const ch = /[a-z0-9]/.exec(isIp ? host : name)?.[0] ?? /[a-z0-9]/.exec(raw)?.[0];
  return ch ? ch.toUpperCase() : "?";
}

/** Pure: cited sources first (in order of first [W#] in the text), then the uncited ones by number. */
export function orderWebSources(sources: Source[], text: string): Source[] {
  const byN = new Map(sources.map((s) => [s.n, s]));
  const out: Source[] = [];
  const prose = text.replace(/```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]+`/g, "");
  for (const m of prose.matchAll(/\[W(\d+)\]/g)) {
    const s = byN.get(Number(m[1]));
    if (s && !out.includes(s)) out.push(s);
  }
  return [...out, ...[...sources].filter((s) => !out.includes(s)).sort((a, b) => a.n - b.n)];
}

/** Pure: the cards shown in the row and how many are behind "+N more". */
export function splitVisible<T>(items: T[], max = VISIBLE_SOURCE_CARDS): { visible: T[]; more: number } {
  return items.length > max ? { visible: items.slice(0, max), more: items.length - max } : { visible: items, more: 0 };
}

function Badge({ site }: { site: string }) {
  return (
    <span aria-hidden className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-surface-300 text-[11px] font-semibold text-ink">
      {badgeLetter(site)}
    </span>
  );
}

function SourceCard({ source }: { source: Source }) {
  const site = siteOf(source);
  const title = titleOf(source);
  const url = safeUrl(source.url);
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <Badge site={site} />
        <span className="min-w-0 truncate text-xs text-ink-muted">{site}</span>
      </span>
      <span className="mt-1 line-clamp-2 break-words text-xs font-medium leading-snug text-ink">{title}</span>
    </>
  );
  const cls = "flex w-44 shrink-0 flex-col rounded-xl border border-line bg-surface-200 px-2.5 py-2 text-left sm:w-auto sm:min-w-0";
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" title={title} aria-label={`${title} (${site}), opens in a new tab`}
      className={`${cls} no-underline transition hover:border-line-strong hover:bg-surface-300`}>
      {body}
    </a>
  ) : (
    <div className={cls} title={title}>{body}</div>
  );
}

/** The "Sources" row above a web-search answer. Renders nothing when the reply has no web sources. */
export function WebSourcesRow({ sources, text }: { sources: Source[] | undefined; text: string }) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const web = webSourcesOf(sources);
  if (web.length === 0) return null;
  const ordered = orderWebSources(web, hideRelatedMarkers(text, true)); // a [W#] inside the Related line never reorders cards
  const { visible, more } = splitVisible(ordered);
  const toggle = () => setExpanded((v) => !v);
  return (
    <section aria-label="Sources" className="mb-3 min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-ink">Sources</h3>
        <button type="button" onClick={toggle} aria-expanded={expanded} aria-controls={listId}
          className="min-h-6 rounded-md px-1.5 py-0.5 text-xs font-medium text-ink-muted transition hover:bg-surface-200 hover:text-ink">
          {expanded ? "Hide all sources" : `View all sources (${web.length})`}
        </button>
      </div>
      <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
        {visible.map((s) => <SourceCard key={s.n} source={s} />)}
        {more > 0 && (
          <button type="button" onClick={toggle} aria-expanded={expanded} aria-controls={listId}
            aria-label={`+${more} more sources`}
            className="grid w-24 shrink-0 place-items-center rounded-xl border border-line bg-surface-200 px-2.5 py-2 text-xs font-medium text-ink-muted transition hover:border-line-strong hover:bg-surface-300 hover:text-ink sm:w-auto">
            +{more} more
          </button>
        )}
      </div>
      <ol id={listId} hidden={!expanded} className="mt-2 space-y-1.5 rounded-xl border border-line bg-surface-200 p-2.5">
        {ordered.map((s) => {
          const url = safeUrl(s.url);
          const site = siteOf(s);
          const title = titleOf(s);
          return (
            <li key={s.n} className="flex min-w-0 items-start gap-2 text-xs">
              <span aria-hidden className="mt-0.5 grid h-4 min-w-4 shrink-0 place-items-center rounded-full bg-surface-300 px-1 text-[10px] font-semibold text-ink">{s.n}</span>
              <span className="min-w-0 flex-1">
                {url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="block break-words font-medium text-ink underline underline-offset-[3px]">
                    {title}<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <span className="block break-words font-medium text-ink">{title}</span>
                )}
                <span className="block truncate text-ink-muted">{site}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// Only one citation popover open at a time across the page.
const OPEN_EVENT = "orbit:web-cite-open";
const POPOVER_GAP = 6;
const VIEWPORT_MARGIN = 8;

/** Pure: where to put the popover so it stays inside the viewport (fixed coordinates). */
export function popoverPosition(chip: { left: number; top: number; bottom: number }, size: { width: number; height: number }, viewport: { width: number; height: number }): { left: number; top: number } {
  const maxLeft = Math.max(VIEWPORT_MARGIN, viewport.width - size.width - VIEWPORT_MARGIN);
  const left = Math.min(Math.max(chip.left, VIEWPORT_MARGIN), maxLeft);
  const below = chip.bottom + POPOVER_GAP;
  const top = below + size.height > viewport.height - VIEWPORT_MARGIN && chip.top - POPOVER_GAP - size.height >= VIEWPORT_MARGIN ? chip.top - POPOVER_GAP - size.height : below;
  return { left, top };
}

/**
 * A [W#] chip in the answer. With a saved source it is a button that opens a small card (title, site, "Open page");
 * without one (still streaming) it is a plain number.
 */
export function WebCitationChip({ n, source }: { n: number; source?: Source }): ReactNode {
  const id = useId();
  const popId = `${id}-pop`;
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const close = useCallback((refocus = false) => {
    cancelClose();
    setOpen(false);
    setPinned(false);
    setPos(null);
    if (refocus) chipRef.current?.focus();
  }, []);
  const show = useCallback((pin: boolean) => {
    cancelClose();
    setOpen(true);
    if (pin) setPinned(true);
    window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
  }, [id]);

  const place = useCallback(() => {
    const chip = chipRef.current?.getBoundingClientRect();
    const pop = popRef.current;
    if (!chip || !pop) return;
    setPos(popoverPosition(chip, { width: pop.offsetWidth, height: pop.offsetHeight }, { width: document.documentElement.clientWidth, height: window.innerHeight }));
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onOther = (e: Event) => { if ((e as CustomEvent).detail !== id) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(true); };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!chipRef.current?.contains(t) && !popRef.current?.contains(t)) close();
    };
    window.addEventListener(OPEN_EVENT, onOther);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener(OPEN_EVENT, onOther);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, id, close, place]);

  useEffect(() => cancelClose, []);

  if (!source) return <sup className="md-cite" aria-label={`Web source ${n}`}>{n}</sup>;

  const site = siteOf(source);
  const title = titleOf(source);
  const url = safeUrl(source.url);
  const hoverOpen = (e: ReactPointerEvent) => { if (e.pointerType === "mouse") show(false); };
  const hoverClose = (e: ReactPointerEvent) => {
    if (e.pointerType !== "mouse" || pinned) return;
    cancelClose();
    closeTimer.current = setTimeout(() => close(), 200);
  };

  // Keyboard focus moved past the chip and its card: close it (focus stays where the student moved it).
  const leaveFocus = (e: ReactFocusEvent) => {
    const next = e.relatedTarget as Node | null;
    // No relatedTarget = a click on non-focusable text (e.g. inside the card); outside taps are handled by pointerdown.
    if (open && next && !chipRef.current?.contains(next) && !popRef.current?.contains(next)) close();
  };

  return (
    <span className="md-cite-wrap" onPointerEnter={hoverOpen} onPointerLeave={hoverClose} onBlur={leaveFocus}>
      <button ref={chipRef} type="button" className="md-cite md-cite-web" aria-label={`Web source ${n}: ${site}`} aria-expanded={open} aria-controls={popId}
        onClick={() => (open && pinned ? close() : show(true))}>
        {n}
      </button>
      <span ref={popRef} id={popId} role="group" aria-label={`Source ${n}`} hidden={!open} className="md-cite-pop"
        style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: "hidden" }}>
        <span className="md-cite-pop-site">
          <Badge site={site} />
          <span className="min-w-0 truncate">{site}</span>
        </span>
        <span className="md-cite-pop-title">{title}</span>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="md-cite-pop-link">
            Open page<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </span>
    </span>
  );
}
