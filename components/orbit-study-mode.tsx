"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { StudyMode } from "@/lib/chat/context";
import { missedConcepts, type QuizState } from "@/lib/chat/quiz";
import { editProblem, RETRY_TEXT, retryLabel } from "@/lib/orbit/retry";
import { MODE_LABELS } from "./tools-menu";

// lib/chat/context.ts is server-only, so the client takes the modes (same order) from the four chats' labels.
const STUDY_MODES = Object.keys(MODE_LABELS) as StudyMode[];

// #146 PR 8c: study modes, quiz progress, "Memory updated", and Try again / Regenerate / Edit on the Orbit screen
// (docs/reviews/feature-146-orbit-only-8c.md items 27, 34, 35, 36, 41 and 42). The wording and layout follow the four
// chats (app/chat/chat-app.tsx), with Orbit's 44px targets and 16px text.

/** What students read about study modes in Orbit. */
export const STUDY_TEXT = {
  group: "Study mode",
  note: "Saved with this chat until you change it.",
  // Reviewer round 9 (R9-1): the server's orbit_quiz_private also covers chats that have used plugins or Add from apps.
  quizPrivate: "Quiz me isn't available in chats with files, your folder or Only my course material. The same goes for chats that have used plugins or Add from apps.",
  quizTools: "Quiz me turned off Search the web, Run Python, the folder and Only my course material for this chat.",
  locked: "This course quiz keeps its study mode.",
  memory: "Memory updated",
  manage: "Manage",
  manageLabel: "Manage memory in Settings",
  practise: "Practise what I missed",
  nothing: "Nothing to review yet — nice.",
  chipRemove: "Switch back to Chat mode",
} as const;

/** Pure: the chip by the message box while a study mode other than Chat is on (item 34, tester round 1 bug 5). */
export const studyChipLabel = (mode: StudyMode) => `Study mode: ${MODE_LABELS[mode].label}`;

export const isStudyMode = (value: unknown): value is StudyMode => typeof value === "string" && (STUDY_MODES as string[]).includes(value);

/** Pure: the message "Practise what I missed" sends (the four chats' wording). */
export const practiseText = (concepts: readonly string[]) => `Quiz me again on what I missed: ${concepts.join(", ")}.`;

/** Pure: the refusal text for 8c's codes, or null for codes the screen already words. */
export function studyErrorText(code: unknown): string | null {
  switch (code) {
    case "orbit_retry_stale": return RETRY_TEXT.stale;
    case "orbit_retry_quiz": return RETRY_TEXT.quiz;
    case "orbit_retry_folder": return "Turn the folder back on in Tools to try this answer again.";
    case "orbit_quiz_private": return STUDY_TEXT.quizPrivate;
    case "orbit_mode_locked": return STUDY_TEXT.locked;
    default: return null;
  }
}

/** Pure: why Quiz me can't be chosen here, or null. The server checks the same (lib/orbit/study.ts). */
export function quizRefusal(i: { files: boolean; folder: boolean; courseOnly: boolean }) {
  return i.files || i.folder || i.courseOnly ? STUDY_TEXT.quizPrivate : null;
}

/**
 * The Study mode group inside Orbit's Tools menu (after Folder, item 38): Chat, Explain, Hints only and Quiz me, as
 * menuitemradio buttons like Thinking level. Quiz me is disabled, with its reason, where the server would refuse it.
 */
export function StudyModeGroup({ mode, onMode, quizBlocked, itemClass }: { mode: StudyMode; onMode: (mode: StudyMode) => void; quizBlocked: string | null; itemClass: string }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} aria-describedby={`${id}-note`} className="px-1 pb-1 pt-2">
      <p role="presentation" id={id} className="px-2 text-sm font-medium text-ink">{STUDY_TEXT.group}: {MODE_LABELS[mode].label}</p>
      <p role="presentation" id={`${id}-note`} className="px-2 pb-1 text-xs text-ink-muted">{STUDY_TEXT.note}</p>
      {STUDY_MODES.map((value) => {
        const blocked = value === "quiz" && mode !== "quiz" ? quizBlocked : null;
        // Tester round 1 (bug 2): an unavailable Quiz me stays focusable (aria-disabled, not disabled), so the arrow keys
        // reach it and a screen reader reads the reason as its description. Nothing is dimmed with opacity, so the reason
        // keeps text-ink-muted's contrast (4.5:1 or better in both themes).
        return (
          <button key={value} type="button" role="menuitemradio" aria-checked={mode === value} data-tools-item className={`${itemClass} aria-disabled:cursor-not-allowed aria-disabled:hover:bg-transparent`}
            aria-disabled={blocked ? true : undefined} aria-describedby={blocked ? `${id}-${value}-why` : undefined}
            onClick={() => { if (!blocked) onMode(value); }}>
            <span className="min-w-0 flex-1">
              <span className={`block text-sm font-medium ${blocked ? "text-ink-muted" : "text-ink"}`}>{MODE_LABELS[value].label}</span>
              <span id={blocked ? `${id}-${value}-why` : undefined} className="block text-xs text-ink-muted">{blocked ?? MODE_LABELS[value].hint}</span>
            </span>
            {mode === value && <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="shrink-0 text-brand"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
          </button>
        );
      })}
    </div>
  );
}

/** Quiz progress for an Orbit quiz chat (item 35): kept by the server, shown once a question was asked. */
export function QuizProgress({ quiz, busy, onPractise }: { quiz: QuizState | null; busy: boolean; onPractise: (text: string) => void }) {
  if (!quiz || quiz.asked <= 0) return null;
  const toReview = missedConcepts(quiz).slice(0, 6);
  return (
    <div role="status" className="mx-auto mb-2 flex max-w-3xl flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border border-line bg-surface-200 px-4 py-2.5 text-[16px]">
      <span className="font-medium tabular-nums">Score {quiz.correct}/{quiz.asked}</span>
      {/* Tester round 1 (bug 3): on a phone the list takes its own full-width line instead of a narrow column. */}
      <span className="min-w-0 basis-full text-ink-muted sm:basis-auto sm:flex-1">
        {toReview.length ? <>To review: {toReview.map((c) => (c.wrong > 1 ? `${c.concept} (missed ${c.wrong}×)` : c.concept)).join(", ")}</> : STUDY_TEXT.nothing}
      </span>
      {toReview.length > 0 && (
        <button type="button" disabled={busy} onClick={() => onPractise(practiseText(toReview.map((c) => c.concept)))}
          className="inline-flex min-h-11 items-center rounded-full bg-brand px-4 text-sm font-medium text-on-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50">
          {STUDY_TEXT.practise}
        </button>
      )}
    </div>
  );
}

/** "Memory updated" under an Orbit reply that saved memories (item 27), with Manage (Settings → Memory). */
export function MemoryUpdated({ items, onManage }: { items: readonly string[] | undefined; onManage?: () => void }) {
  if (!items?.length) return null;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[16px] text-ink-muted">
      <span className="rounded-full bg-surface-200 px-2.5 py-1 text-sm font-medium">{STUDY_TEXT.memory}</span>
      <span className="min-w-0">{items.join(" · ")}</span>
      {onManage && <button type="button" aria-label={STUDY_TEXT.manageLabel} onClick={onManage} className="inline-flex min-h-11 items-center px-1 font-medium underline underline-offset-[3px] hover:text-ink">{STUDY_TEXT.manage}</button>}
    </p>
  );
}

/** Try again (a reply that didn't finish) or Regenerate (a finished one), under the newest reply only. */
export function RetryButton({ status, disabled, onRetry }: { status: string | undefined; disabled: boolean; onRetry: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onRetry}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ink-muted transition hover:bg-surface-200 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40">
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden><path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.5h-2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {retryLabel(status)}
    </button>
  );
}

/**
 * Edit on the newest question: the button, or the edit box with Save and send and Cancel. Escape cancels; focus goes
 * back to Edit when the box closes. Empty or too-long text is refused here, and the box stays (item 41).
 * revealClass applies to the closed Edit button only (the hover-only reveal under the question); the open box is always
 * fully visible (tester round 1, bug 1).
 */
export function EditQuestion({ text, maxChars, disabled, onSave, revealClass = "", restore, onRestoreUsed }: { text: string; maxChars: number; disabled: boolean; onSave: (text: string) => void; revealClass?: string;
  // Tester round 4 (R4-2): a refused edit reopens with its words (each new key once). The box reports it has taken them
  // (onRestoreUsed, also on Cancel), so the parent clears them and a later mount opens as a closed Edit button.
  restore?: Readonly<{ text: string; key: number }>; onRestoreUsed?: () => void }) {
  const [editing, setEditing] = useState(restore !== undefined), [draft, setDraft] = useState(restore?.text ?? text), [problem, setProblem] = useState<string | null>(null);
  const [restored, setRestored] = useState(restore?.key);
  if (restore && restore.key !== restored) { setRestored(restore.key); setDraft(restore.text); setEditing(true); setProblem(null); }
  const editButton = useRef<HTMLButtonElement>(null), box = useRef<HTMLTextAreaElement>(null), reopen = useRef(false);
  const errorId = useId();
  useEffect(() => { if (editing) box.current?.focus(); else if (reopen.current) { reopen.current = false; editButton.current?.focus(); } }, [editing]);
  useEffect(() => { if (restore) onRestoreUsed?.(); }, [restore, onRestoreUsed]);
  // Tester round 5 (B5-1): a reopened box is brought fully into view after the chat's own scrolls (to the bottom and to
  // the alert, run in the same render), so on a phone it doesn't sit under the top bar. "nearest" moves it only as far
  // as needed, so the alert below stays in view when both fit.
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (restored === undefined) return;
    const frame = requestAnimationFrame(() => wrap.current?.scrollIntoView?.({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [restored]);
  const close = () => { reopen.current = true; setProblem(null); setEditing(false); onRestoreUsed?.(); };
  if (!editing) {
    return (
      <button ref={editButton} type="button" disabled={disabled} aria-label={RETRY_TEXT.editLabel} onClick={() => { setDraft(text); setEditing(true); }}
        className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 text-sm font-medium text-ink-muted transition hover:bg-surface-200 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40 ${revealClass}`}>
        {RETRY_TEXT.edit}
      </button>
    );
  }
  const save = () => {
    const found = editProblem(draft, maxChars);
    if (found) { setProblem(found === "empty" ? RETRY_TEXT.empty : RETRY_TEXT.tooLong(maxChars)); return; }
    reopen.current = false; setProblem(null); setEditing(false); onSave(draft.trim());
  };
  return (
    <div ref={wrap} className="w-full max-w-[85%] rounded-2xl border border-line bg-surface-100 p-2">
      <textarea ref={box} aria-label={RETRY_TEXT.box} aria-invalid={problem ? true : undefined} aria-describedby={problem ? errorId : undefined} value={draft} rows={3}
        onChange={(e) => { setDraft(e.target.value); setProblem(null); }}
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); save(); } }}
        className="max-h-52 w-full resize-y bg-transparent px-2 py-1.5 text-base text-ink outline-none" />
      {problem && <p id={errorId} role="alert" className="px-2 pb-1 text-sm text-ink">{problem}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={close} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-ink-muted hover:bg-surface-200 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">{RETRY_TEXT.cancel}</button>
        <button type="button" disabled={disabled} onClick={save} className="inline-flex min-h-11 items-center rounded-full bg-brand px-4 text-sm font-medium text-on-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50">{RETRY_TEXT.save}</button>
      </div>
    </div>
  );
}
