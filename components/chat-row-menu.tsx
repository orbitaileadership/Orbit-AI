"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Folder = { id: string; name: string };
type Edge = { top: number; bottom: number };

/** Open the menu above its button when it doesn't fit below, inside the area that would cut it off (#145 CHAT-3),
 * and there is more room above. */
export function opensUp(button: Edge, menuHeight: number, area: Edge, gap = 4): boolean {
  if (button.bottom + gap + menuHeight <= area.bottom) return false;
  return button.top - area.top > area.bottom - button.bottom;
}

/** The visible area of the nearest scrolling or clipping container (the sidebar list), within the window. */
function visibleArea(el: HTMLElement): Edge {
  let top = 0, bottom = window.innerHeight;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) {
      const r = p.getBoundingClientRect();
      top = Math.max(top, r.top);
      bottom = Math.min(bottom, r.bottom);
      break;
    }
  }
  return { top, bottom };
}

/**
 * The "⋯" menu on a chat in the sidebar, as in ChatGPT and Claude: rename, move to a folder, delete.
 * Optional (#146 PR 8d, Orbit): `touch` gives 44px targets and puts focus back on the button when the menu closes;
 * `disabled` turns the button off (a turn is running); `moveLabel` names the move item. Without them nothing changes.
 */
export function ChatRowMenu({ title, folders, folderId, onRename, onMove, onDelete, onArchive, touch = false, disabled = false, moveLabel = "Move to folder" }: {
  title: string;
  folders: Folder[];
  folderId: string | null;
  onRename: () => void;
  onMove: (folderId: string | null) => void;
  onDelete: () => void;
  onArchive?: () => void;
  touch?: boolean;
  disabled?: boolean;
  moveLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // With `touch`, a closed menu gives focus back to its button (not after Rename: the name box takes it).
  const refocus = () => { if (touch) requestAnimationFrame(() => trigger.current?.focus()); };

  // Measure before paint; again when "Move to folder" changes the menu's height.
  useLayoutEffect(() => {
    const button = root.current, panel = menu.current;
    if (!open || !button || !panel) return;
    setUp(opensUp(button.getBoundingClientRect(), panel.offsetHeight, visibleArea(button)));
  }, [open, moving]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); if (touch) requestAnimationFrame(() => trigger.current?.focus()); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, touch]);

  const close = (focusBack = true) => { setOpen(false); setMoving(false); if (focusBack) refocus(); };
  const row = `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-200${touch ? " min-h-11" : ""}`;

  return (
    <div ref={root} className="relative">
      <button ref={trigger} type="button" disabled={disabled} onClick={() => { setOpen((o) => !o); setMoving(false); }} aria-haspopup="menu" aria-expanded={open} aria-label={`Options for ${title}`} title="More"
        className={`grid ${touch ? "h-11 w-11 disabled:opacity-40" : "h-7 w-7"} place-items-center rounded-md text-ink-subtle transition hover:text-ink focus-visible:opacity-100 md:group-hover:opacity-100 ${open ? "text-ink md:opacity-100" : "md:opacity-0"}`}>
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden><circle cx="3.5" cy="8" r="1.2" fill="currentColor" /><circle cx="8" cy="8" r="1.2" fill="currentColor" /><circle cx="12.5" cy="8" r="1.2" fill="currentColor" /></svg>
      </button>
      {open && (
        <div ref={menu} role="menu" className={`model-menu absolute right-0 z-40 w-52 rounded-xl ${up ? "bottom-full mb-1 origin-bottom-right" : "top-full mt-1 origin-top-right"} border border-line bg-composer p-1 shadow-menu`}>
          {moving ? (
            <>
              <button type="button" role="menuitem" onClick={() => setMoving(false)} className={`${row} text-ink-muted`}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden><path d="M10 4L6 8l4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                {moveLabel}
              </button>
              <div className="my-1 border-t border-line" />
              <div className="max-h-56 overflow-y-auto">
                {folders.map((f) => (
                  <button key={f.id} type="button" role="menuitemradio" aria-checked={f.id === folderId} onClick={() => { onMove(f.id); close(); }} className={row}>
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    {f.id === folderId && <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                  </button>
                ))}
                {folderId && <button type="button" role="menuitem" onClick={() => { onMove(null); close(); }} className={`${row} text-ink-muted`}>Remove from folder</button>}
              </div>
            </>
          ) : (
            <>
              <button type="button" role="menuitem" onClick={() => { onRename(); close(false); }} className={row}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden><path d="M10.5 2.5l3 3L6 13H3v-3z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
                Rename
              </button>
              {folders.length > 0 && (
                <button type="button" role="menuitem" aria-haspopup="menu" onClick={() => setMoving(true)} className={row}>
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.5 1.5h4.5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
                  <span className="flex-1">{moveLabel}</span>
                  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden className="text-ink-subtle"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              )}
              {onArchive && <button type="button" role="menuitem" onClick={() => { onArchive(); close(); }} className={row}>Archive</button>}
              <div className="my-1 border-t border-line" />
              <button type="button" role="menuitem" onClick={() => { onDelete(); close(); }} className={`${row} text-danger hover:bg-danger-surface`}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden><path d="M3 4h10M6.5 4V2.5h3V4M5 4l.6 9h4.8L11 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                Delete
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
