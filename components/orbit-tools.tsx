"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { THINKING_LEVELS, type ThinkingLevel } from "@/config/thinking";
import { ClipIcon } from "./tools-menu";
import { IMAGE_TEXT, ImageIcon } from "./orbit-image";
import { StudyModeGroup } from "./orbit-study-mode";
import type { StudyMode } from "@/lib/chat/context";

export type OrbitThinking = ThinkingLevel | "auto";

/** Orbit's thinking choices, in menu order. Same values as before: "auto" is sent as no thinkingLevel. */
export const ORBIT_THINKING_OPTIONS: { value: OrbitThinking; label: string }[] = [
  { value: "auto", label: "Auto" },
  ...THINKING_LEVELS.map((level) => ({ value: level, label: level[0].toUpperCase() + level.slice(1) })),
];
export const thinkingLabel = (value: OrbitThinking) => ORBIT_THINKING_OPTIONS.find((o) => o.value === value)?.label ?? value;
export const THINKING_NOTE = "Higher thinking can take longer and use more of your allowance.";
/** A second tap or click this soon after opening is part of a double tap, so it doesn't close the menu again. */
export const DOUBLE_TAP_MS = 400;
/** True for the second tap or click of a double tap. Keyboard activation (detail 0) is never ignored. */
export const isDoubleTap = (open: boolean, detail: number, msSinceOpen: number) => open && detail > 0 && msSinceOpen < DOUBLE_TAP_MS;
const GAP = 8; // the menu's mb-2/mt-2 gap to the button, plus room to the edge

/**
 * Where the menu fits. `top`/`bottom` are the visible area (below the header, inside any scroll box), `button` the Tools
 * button's top and bottom, `need` the menu's full height. Opens upward when it fits there, else downward when it fits
 * there, else toward the bigger side and scrolls inside.
 */
export function placeMenu(area: { top: number; bottom: number }, button: { top: number; bottom: number }, need: number) {
  const above = button.top - area.top - 2 * GAP, below = area.bottom - button.bottom - 2 * GAP;
  const up = need <= above ? true : need <= below ? false : above >= below;
  return { up, max: Math.max(120, Math.min(480, up ? above : below)) };
}

/** The part of the screen the menu may use: under the chat header and inside the nearest scrolling box. */
function visibleArea(from: HTMLElement) {
  let top = 0, bottom = window.innerHeight;
  const header = from.closest("main")?.querySelector(":scope > header");
  if (header) top = Math.max(top, header.getBoundingClientRect().bottom);
  for (let el = from.parentElement; el; el = el.parentElement) {
    if (!/(auto|scroll|hidden)/.test(getComputedStyle(el).overflowY)) continue;
    const r = el.getBoundingClientRect();
    top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom);
    break;
  }
  return { top, bottom };
}

/** What the Search the web item says under its name. */
export const SEARCH_HINT_OFF = "Search first and show sources";
export const SEARCH_HINT_ON = "On: every question in this chat searches first";

/** #146 PR 7b: what "Only my course material" says in Tools, by the message box and when it turns search off. */
export const COURSE_ONLY_TEXT = {
  item: "Only my course material",
  hintOff: "Answers only from your course files, with sources",
  hintOn: "On: answers come only from your course files",
  chip: "My course material only",
  remove: "Turn off Only my course material",
  searchOff: "Search the web is off while Only my course material is on.",
  courseOff: "Only my course material is off while Search the web is on.",
} as const;

/** #146 PR 8a: what Run Python and Folder say in Tools and by the message box. */
export const PYTHON_TEXT = {
  item: "Run Python",
  hintOff: "Let Orbit run code to calculate, chart and check data",
  hintOn: "On for this chat: Orbit can run Python",
  chip: "Run Python",
  remove: "Turn off Run Python",
  once: "Run Python: this message",
  removeOnce: "Don't run Python for this message",
  suggestion: "Run Python for this?",
} as const;
export const FOLDER_TEXT = {
  item: "Folder",
  hintOff: "Let Orbit read and change files in a folder on your computer",
  hintOn: (name: string) => `On: ${name}`,
  chip: (name: string) => `Folder: ${name}`,
  remove: (name: string) => `Stop using folder ${name}`,
} as const;

/**
 * Orbit's one Tools button. It holds only what Orbit does: add files, Search the web (#146 PR 6), Only my course
 * material (#146 PR 7b), removing the chosen course, thinking level, Create image (#146 PR 9a), Run Python and Folder
 * (#146 PR 8a, after Create image), and Add from apps and Plugins (#146 PR 8b, D7 order).
 */
export function OrbitTools(p: {
  onAddFiles: () => void;
  addFilesHint: string;
  canAddFiles: boolean;
  course: { name: string } | null;
  onClearCourse?: () => void; // omitted when the course can't change (a saved chat keeps its course)
  thinking: OrbitThinking;
  onThinking: (value: OrbitThinking) => void;
  search?: boolean; // "Search the web": on means every question in this chat searches first, until turned off
  onSearch?: (on: boolean) => void;
  courseOnly?: boolean; // "Only my course material" (#146 PR 7b): saved with the chat; omitted where it isn't offered
  onCourseOnly?: (on: boolean) => void;
  image?: boolean; // "Create image" (#146 PR 9a): on means the next message makes an image, then it turns off
  onImage?: (on: boolean) => void;
  canImage?: boolean; // false while files are attached
  python?: boolean; // "Run Python" (#146 PR 8a): on for this chat (screen state only); omitted where not offered (quiz chats)
  onPython?: (on: boolean) => void;
  folder?: string | null; // the chosen folder's name while the folder chip shows (#146 PR 8a)
  onFolder?: () => void; // opens the folder picker and settings; omitted where not offered (quiz chats)
  // #146 PR 8b (D7): "Add from apps" right after Add files, and "Plugins" right after Folder. Omitted where not offered.
  onApps?: () => void; // opens the Add from apps list (no YouTube in Orbit, D6)
  canApps?: boolean;
  plugins?: readonly string[]; // the names of the plugins chosen for this chat ("None" when empty)
  onPlugins?: () => void; // opens the plugin chooser for this chat
  // #146 PR 8c: Study mode (after Folder); omitted where the mode can't change (a course quiz chat).
  study?: { mode: StudyMode; onMode: (mode: StudyMode) => void; quizBlocked: string | null };
  disabled?: boolean;
  defaultOpen?: boolean; // tests render the open menu without a browser
}) {
  const [open, setOpen] = useState(Boolean(p.defaultOpen));
  const [place, setPlace] = useState<{ up: boolean; max: number }>({ up: true, max: 480 });
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null);

  const openedAt = useRef(0);
  const thinkingId = useId();

  const items = () => Array.from(menu.current?.querySelectorAll<HTMLButtonElement>("[data-tools-item]:not(:disabled)") ?? []);
  const close = (focusButton: boolean) => { setOpen(false); if (focusButton) button.current?.focus(); };

  function toggle(e: ReactMouseEvent) {
    // A tap or click (detail > 0) right after opening is the second half of a double tap: keep the menu open.
    // Keyboard Enter/Space (detail 0) and a later single tap still toggle.
    if (isDoubleTap(open, e.detail, performance.now() - openedAt.current)) return;
    if (!open) openedAt.current = performance.now();
    setOpen(!open);
  }

  // Once the menu is drawn, measure it and the space around the button, then open whichever way it fits.
  useLayoutEffect(() => {
    const m = menu.current, r = root.current?.getBoundingClientRect();
    if (!open || !m || !r || !root.current) return;
    const need = m.scrollHeight + (m.offsetHeight - m.clientHeight);
    setPlace(placeMenu(visibleArea(root.current), r, need));
  }, [open, p.course?.name]);

  useEffect(() => { if (p.disabled) setOpen(false); }, [p.disabled]); // eslint-disable-line react-hooks/set-state-in-effect
  useEffect(() => {
    if (!open) return;
    items()[0]?.focus({ preventScroll: true }); // don't scroll the page after the menu was measured and placed
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close(true); } };
    const onFocus = (e: FocusEvent) => { if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open]);

  function onMenuKey(e: ReactKeyboardEvent) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const list = items();
    if (!list.length) return;
    e.preventDefault();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? list.length - 1
      : e.key === "ArrowDown" ? (at + 1) % list.length : (at - 1 + list.length) % list.length;
    list[next]?.focus();
  }

  const item = "flex w-full min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-surface-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent";
  const icon = "grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-200";

  return (
    <div ref={root} className="relative shrink-0">
      <button ref={button} type="button" data-orbit-tools onClick={toggle} disabled={p.disabled} aria-haspopup="menu" aria-expanded={open}
        className={`flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-sm font-medium text-ink-muted transition hover:bg-surface-200 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40 ${open ? "bg-surface-200 text-ink" : ""}`}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className={`transition-transform ${open ? "rotate-45" : ""}`}>
          <path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        Tools
      </button>

      {open && (
        <div ref={menu} role="menu" aria-label="Tools" onKeyDown={onMenuKey} style={{ maxHeight: place.max }}
          className={`model-menu absolute left-0 z-40 w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl ${place.up ? "bottom-full mb-2 origin-bottom-left" : "top-full mt-2 origin-top-left"} border border-line bg-composer p-1.5 shadow-menu`}>
          <button type="button" role="menuitem" data-tools-item className={item} disabled={!p.canAddFiles} onClick={() => { close(false); p.onAddFiles(); }}>
            <span className={icon}><ClipIcon /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-ink">Add files</span>
              <span className="block text-xs text-ink-muted">{p.addFilesHint}</span>
            </span>
          </button>

          {p.onApps && (
            <button type="button" role="menuitem" data-tools-item className={item} aria-haspopup="dialog" disabled={p.canApps === false}
              onClick={() => { const open = p.onApps!; close(true); open(); }}>
              <span className={icon}><AppsIcon /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{APPS_TEXT.item}</span>
                <span className="block text-xs text-ink-muted">{APPS_TEXT.hint}</span>
              </span>
            </button>
          )}

          {p.onSearch && (
            <button type="button" role="menuitemcheckbox" aria-checked={Boolean(p.search)} data-tools-item className={item}
              onClick={() => p.onSearch!(!p.search)}>
              <span className={icon}><GlobeIcon /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">Search the web</span>
                <span className="block text-xs text-ink-muted">{p.search ? SEARCH_HINT_ON : SEARCH_HINT_OFF}</span>
              </span>
              {p.search && <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="shrink-0 text-brand"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </button>
          )}

          {p.onCourseOnly && (
            <button type="button" role="menuitemcheckbox" aria-checked={Boolean(p.courseOnly)} data-tools-item className={item}
              onClick={() => p.onCourseOnly!(!p.courseOnly)}>
              <span className={icon}><BookIcon /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{COURSE_ONLY_TEXT.item}</span>
                <span className="block text-xs text-ink-muted">{p.courseOnly ? COURSE_ONLY_TEXT.hintOn : COURSE_ONLY_TEXT.hintOff}</span>
              </span>
              {p.courseOnly && <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="shrink-0 text-brand"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </button>
          )}

          {p.onImage && (
            <button type="button" role="menuitemcheckbox" aria-checked={Boolean(p.image)} data-tools-item className={item} disabled={p.canImage === false && !p.image}
              onClick={() => { const set = p.onImage!; close(false); set(!p.image); }}>
              <span className={icon}><ImageIcon /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{IMAGE_TEXT.mode}</span>
                <span className="block text-xs text-ink-muted">{p.image ? IMAGE_TEXT.hintOn : p.canImage === false ? IMAGE_TEXT.hintFiles : IMAGE_TEXT.hintOff}</span>
              </span>
              {p.image && <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="shrink-0 text-brand"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </button>
          )}

          {p.onPython && (
            <button type="button" role="menuitemcheckbox" aria-checked={Boolean(p.python)} data-tools-item className={item}
              onClick={() => p.onPython!(!p.python)}>
              <span className={icon}><CodeIcon /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{PYTHON_TEXT.item}</span>
                <span className="block text-xs text-ink-muted">{p.python ? PYTHON_TEXT.hintOn : PYTHON_TEXT.hintOff}</span>
              </span>
              {p.python && <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="shrink-0 text-brand"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </button>
          )}

          {p.onFolder && (
            <button type="button" role="menuitem" data-tools-item className={item} aria-haspopup="dialog"
              // Tester round 1 (bug 1): Tools takes focus before the dialog opens, so closing the dialog (Escape, or
              // after Choose folder) returns focus there, not to the page.
              onClick={() => { const open = p.onFolder!; close(true); open(); }}>
              <span className={icon}><FolderIcon /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{FOLDER_TEXT.item}</span>
                <span className="block break-words text-xs text-ink-muted">{p.folder ? FOLDER_TEXT.hintOn(p.folder) : FOLDER_TEXT.hintOff}</span>
              </span>
              {p.folder && <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="shrink-0 text-brand"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </button>
          )}

          {p.onPlugins && (
            <button type="button" role="menuitem" data-tools-item className={item} aria-haspopup="dialog"
              onClick={() => { const open = p.onPlugins!; close(true); open(); }}>
              <span className={icon}><PlugIcon /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{APPS_TEXT.plugins}</span>
                <span className="block break-words text-xs text-ink-muted">{p.plugins?.length ? `On: ${p.plugins.join(", ")}` : APPS_TEXT.none}</span>
              </span>
              {Boolean(p.plugins?.length) && <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="shrink-0 text-brand"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </button>
          )}

          {p.study && <StudyModeGroup mode={p.study.mode} quizBlocked={p.study.quizBlocked} itemClass={item}
            onMode={(mode) => { const set = p.study!.onMode; close(true); set(mode); }} />}

          {/* The course name is already shown in the course line above the message box, so the menu only offers to clear it. */}
          {p.course && p.onClearCourse && (
            <button type="button" role="menuitem" data-tools-item className={item} aria-label={`Remove course ${p.course.name}`}
              onClick={() => { const clear = p.onClearCourse!; close(true); clear(); }}>
              <span className={icon}><BookIcon /></span>
              <span className="min-w-0 flex-1 text-sm font-medium text-ink">Remove course</span>
            </button>
          )}

          <div role="group" aria-labelledby={thinkingId} aria-describedby={`${thinkingId}-note`} className="px-1 pb-1 pt-2">
            <p role="presentation" id={thinkingId} className="px-2 text-sm font-medium text-ink">Thinking level: {thinkingLabel(p.thinking)}</p>
            <p role="presentation" id={`${thinkingId}-note`} className="px-2 pb-2 text-xs text-ink-muted">{THINKING_NOTE}</p>
            <div className="grid grid-cols-4 gap-1">
              {ORBIT_THINKING_OPTIONS.map((o) => (
                <button key={o.value} type="button" role="menuitemradio" aria-checked={p.thinking === o.value} data-tools-item
                  onClick={() => p.onThinking(o.value)}
                  className={`min-h-11 rounded-xl px-1 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${p.thinking === o.value ? "bg-surface-300 font-medium text-ink" : "text-ink-muted hover:bg-surface-200 hover:text-ink"}`}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** #146 PR 8b: what Add from apps and Plugins say in Tools. */
export const APPS_TEXT = {
  item: "Add from apps",
  hint: "Files from Drive, OneDrive, GitHub, mail, calendars, Notion or Zotero",
  plugins: "Plugins",
  none: "None",
} as const;

function AppsIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden>
      <path d="M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

function PlugIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden>
      <path d="M6 2v3M10 2v3M4.5 5h7v3a3.5 3.5 0 0 1-7 0zM8 11.5V14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CodeIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden>
      <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden>
      <path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.5 1.5h4.5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden>
      <path d="M8 4c-1.5-1-3.5-1.3-5.5-1v9.5c2-.3 4 0 5.5 1 1.5-1 3.5-1.3 5.5-1V3c-2-.3-4 0-5.5 1zm0 0v9.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}

export function GlobeIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden>
      <circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2.2 8h11.6M8 2.2c1.7 1.6 2.5 3.5 2.5 5.8S9.7 12.2 8 13.8C6.3 12.2 5.5 10.3 5.5 8S6.3 3.8 8 2.2z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}
