"use client";

import { parseRelated } from "@/lib/chat/related";
import { STUDY_WIDGET_ERROR_TEXT } from "@/lib/courses/quiz-output";

// "Related": up to 3 follow-up questions under a completed web-search answer (lib/chat/related.ts). They are plain
// text (React-escaped; no Markdown, links or HTML) and are sent only when the student clicks one.

type ReplyLike = { kind: string; status: string; content: string };

/** Pure: the Related questions to show under a reply (none while streaming, for partial/error/image replies). */
export function relatedFor(m: ReplyLike): string[] {
  if (m.kind !== "text" || m.status !== "complete" || !m.content || m.content === STUDY_WIDGET_ERROR_TEXT) return [];
  return parseRelated(m.content).questions;
}

export function RelatedQuestions({ questions, disabled = false, onAsk }: { questions: string[]; disabled?: boolean; onAsk: (q: string) => void }) {
  if (!questions.length) return null;
  return (
    <section aria-label="Related" className="mt-4 min-w-0">
      <h3 className="mb-1 text-xs font-semibold text-ink">Related</h3>
      <ul className="divide-y divide-line border-y border-line">
        {questions.map((q) => (
          <li key={q}>
            {/* aria-disabled (not disabled) keeps keyboard focus on the button while the next reply streams. */}
            <button type="button" aria-disabled={disabled || undefined} onClick={() => { if (!disabled) onAsk(q); }}
              className="flex min-h-9 w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm text-ink-muted transition hover:bg-surface-200 hover:text-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:bg-transparent aria-disabled:hover:text-ink-muted">
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden className="shrink-0"><path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
              <span className="min-w-0 flex-1 break-words">{q}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
