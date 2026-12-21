// Client-side check of a course draft before Confirm, so the screen can point at the field to fix (#145 COURSE-2).
// It mirrors the server's refusals in lib/courses/parse.ts validateDraft for the fields a student types; the server still
// validates everything and refuses invalid data as before. Pure: it reads the draft and never changes it.
import { validDate } from './parse';
import type { CourseDraft } from './types';

export type DraftProblem = { field: 'name' } | { field: 'title' | 'due'; index: number };

/** Problems in display order: course name first, then each item's title and date. */
export function draftProblems(draft: CourseDraft): DraftProblem[] {
  const out: DraftProblem[] = [];
  if (!draft.name.trim()) out.push({ field: 'name' });
  draft.items.forEach((item, index) => {
    if (!item.title.trim()) out.push({ field: 'title', index });
    if (item.due !== null && !validDate(item.due)) out.push({ field: 'due', index });
  });
  return out;
}

/** The short message shown next to the field, naming the item as the form labels it ("Item 2"). */
export function draftProblemMessage(problem: DraftProblem) {
  if (problem.field === 'name') return 'The course needs a name';
  return problem.field === 'title' ? `Item ${problem.index + 1} needs a title` : `Item ${problem.index + 1} needs a full date, or leave it blank`;
}

/** Stable id of the input a problem points at, so the form can focus it and link its message. */
export function draftFieldId(problem: DraftProblem) {
  return problem.field === 'name' ? 'course-draft-name' : `course-draft-item-${problem.index}-${problem.field}`;
}
