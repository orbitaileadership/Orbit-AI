import { describe, expect, it } from 'vitest';
import type { CourseDraft, CourseItem } from './types';
import { validateDraft } from './parse';
import { draftFieldId, draftProblemMessage, draftProblems } from './draft-check';

const item = (patch: Partial<CourseItem> = {}): CourseItem => ({ title: 'Synthetic Lab 1', kind: 'assignment', due: null, weight: '', details: '', sourceId: null, status: 'todo', ...patch });
const draft = (items: CourseItem[], name = 'Synthetic Biology 1001'): CourseDraft => ({ name, term: '', instructor: '', schedule: '', officeHours: '', items });

// #145 COURSE-2: Confirm course with a blank item title used to show one vague message far above the screen.
describe('draftProblems', () => {
  it('finds nothing in a draft the server accepts', () => {
    const d = draft([item(), item({ title: 'Synthetic Midterm', kind: 'exam', due: '2026-10-20' })]);
    expect(draftProblems(d)).toEqual([]);
    expect(() => validateDraft(d)).not.toThrow();
  });

  it('names the item whose title is blank, and the server refuses the same draft', () => {
    const d = draft([item(), item({ title: '   ' })]);
    const problems = draftProblems(d);
    expect(problems).toEqual([{ field: 'title', index: 1 }]);
    expect(draftProblemMessage(problems[0])).toBe('Item 2 needs a title');
    expect(draftFieldId(problems[0])).toBe('course-draft-item-1-title');
    expect(() => validateDraft(d)).toThrow('invalid_draft');
  });

  it('marks an impossible date the same way', () => {
    const d = draft([item({ due: '2026-02-30' })]);
    expect(draftProblems(d)).toEqual([{ field: 'due', index: 0 }]);
    expect(draftProblemMessage(draftProblems(d)[0])).toBe('Item 1 needs a full date, or leave it blank');
    expect(() => validateDraft(d)).toThrow('invalid_draft');
  });

  it('lists the course name first, then items in order', () => {
    const problems = draftProblems(draft([item({ title: '' }), item({ title: '', due: 'bad' })], ' '));
    expect(problems.map(draftFieldId)).toEqual(['course-draft-name', 'course-draft-item-0-title', 'course-draft-item-1-title', 'course-draft-item-1-due']);
  });

  it('does not change the draft', () => {
    const d = draft([item({ title: '' })]);
    const before = JSON.stringify(d);
    draftProblems(d);
    expect(JSON.stringify(d)).toBe(before);
  });
});
