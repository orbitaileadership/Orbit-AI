import { beforeEach, expect, it, vi } from 'vitest';

// Feature #145 student audit, course area: manual course creation through POST /api/courses.
// https://github.com/orbitaileadership/Orbit-AI/issues/145
const s = vi.hoisted(() => ({ inserts: [] as Record<string, unknown>[], ownedFolders: [] as string[] }));
vi.mock('@/lib/api', async original => ({
  ...await original<typeof import('@/lib/api')>(),
  requireAppUser: async () => ({
    user: { id: 'student-a' },
    supabase: {
      from: () => {
        const q: Record<string, unknown> = {};
        const chain = () => q;
        Object.assign(q, {
          select: chain, eq: chain, in: chain,
          // keepOwnedFolders-style lookups: the student owns no folders in this course.
          then: (resolve: (v: unknown) => void) => resolve({ data: s.ownedFolders.map(id => ({ id })), error: null }),
          insert: (row: Record<string, unknown>) => { s.inserts.push(row); return { select: () => ({ single: async () => ({ data: { id: '00000000-0000-4000-8000-0000000000c1' }, error: null }) }) }; },
        });
        return q;
      },
    },
  }),
}));
import { POST } from './route';

const OTHER_STUDENTS_FOLDER = '00000000-0000-4000-8000-0000000000f9';
const draft = (items: Record<string, unknown>[]) => ({ name: 'Synthetic Chem 1001', term: '', instructor: '', schedule: '', officeHours: '', items });
const item = (extra: Record<string, unknown> = {}) => ({ title: 'Problem set 1', kind: 'assignment', due: null, weight: '', details: '', sourceId: null, ...extra });
const post = (body: unknown) => POST(new Request('http://localhost/api/courses', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));

beforeEach(() => { s.inserts = []; s.ownedFolders = []; });

it('rejects a manual course whose graded item has a blank title without saving anything', async () => {
  const response = await post({ draft: draft([item({ title: '   ' })]) });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: 'invalid_draft' });
  expect(s.inserts).toHaveLength(0);
});

it('creates a manual course with accented and emoji text', async () => {
  const response = await post({ draft: { ...draft([item({ title: 'Lab étude \u{1F9EC}' })]), name: 'Biologie Évolution \u{1F9EC}' } });
  expect(response.status).toBe(200);
  expect(s.inserts[0]).toMatchObject({ user_id: 'student-a', name: 'Biologie Évolution \u{1F9EC}' });
});

// #145 COURSE-6: PATCH and syllabus confirm drop folder links the student doesn't own (keepOwnedFolders), but POST
// stores any folderId it is sent. No data leaks (every later read filters by user_id), but the saved course points at
// another student's folder id.
it.fails('does not store a folder link the student does not own', async () => {
  const response = await post({ draft: draft([item({ folderId: OTHER_STUDENTS_FOLDER })]) });
  expect(response.status).toBe(200);
  const saved = s.inserts[0]?.course_data as { items: { folderId?: string }[] };
  expect(saved.items[0].folderId).toBeUndefined();
});
