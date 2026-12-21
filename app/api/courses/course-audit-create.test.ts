import { beforeEach, expect, it, vi } from 'vitest';

// Feature #145 student audit, course area: manual course creation through POST /api/courses.
// https://github.com/orbitaileadership/Orbit-AI/issues/145
const s = vi.hoisted(() => ({ inserts: [] as Record<string, unknown>[], ownedFolders: [] as string[], reads: 0, auth: null as Response | null }));
vi.mock('@/lib/api', async original => ({
  ...await original<typeof import('@/lib/api')>(),
  requireAppUser: async () => s.auth ? { error: s.auth } : ({
    user: { id: 'student-a' },
    supabase: {
      from: () => {
        const q: Record<string, unknown> = {};
        const chain = () => q;
        Object.assign(q, {
          select: () => { s.reads++; return q; }, eq: chain, in: chain,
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
const OWN_FOLDER = '00000000-0000-4000-8000-0000000000f1';
const draft = (items: Record<string, unknown>[]) => ({ name: 'Synthetic Chem 1001', term: '', instructor: '', schedule: '', officeHours: '', items });
const item = (extra: Record<string, unknown> = {}) => ({ title: 'Problem set 1', kind: 'assignment', due: null, weight: '', details: '', sourceId: null, ...extra });
const post = (body: unknown) => POST(new Request('http://localhost/api/courses', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));

beforeEach(() => { s.inserts = []; s.ownedFolders = []; s.reads = 0; s.auth = null; });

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

// #145 COURSE-6, fixed in #145 PR 4: POST used to store any folderId it was sent. It now uses keepOwnedFolders, as
// PATCH and syllabus confirm do. A course that doesn't exist yet can't contain folders, so every link is dropped.
it('does not store a folder link the student does not own', async () => {
  const response = await post({ draft: draft([item({ folderId: OTHER_STUDENTS_FOLDER, details: 'Bring a calculator', weight: '10%' })]) });
  expect(response.status).toBe(200);
  const saved = s.inserts[0]?.course_data as { items: Record<string, unknown>[] };
  expect(saved.items[0].folderId).toBeUndefined();
  expect(saved.items[0]).toMatchObject({ title: 'Problem set 1', kind: 'assignment', details: 'Bring a calculator', weight: '10%' });
});

it("also drops the student's own loose folder on create, without reading or writing any folder row", async () => {
  s.ownedFolders = [OWN_FOLDER];
  const response = await post({ draft: draft([item({ folderId: OWN_FOLDER }), item({ title: 'Lab 1' })]) });
  expect(response.status).toBe(200);
  const saved = s.inserts[0]?.course_data as { items: { title: string; folderId?: string }[] };
  expect(saved.items.map(i => [i.title, i.folderId ?? null])).toEqual([['Problem set 1', null], ['Lab 1', null]]);
  // No folder lookup (the insert returns its own id) and no other insert.
  expect(s.reads).toBe(0);
  expect(s.inserts).toHaveLength(1);
});

it("saves the course for the signed-in student, never a user_id from the body", async () => {
  const response = await post({ user_id: 'student-b', draft: { ...draft([item()]), user_id: 'student-b' } });
  expect(response.status).toBe(200);
  expect(s.inserts[0]).toMatchObject({ user_id: 'student-a' });
});

it('refuses a signed-out student (401) and a waitlisted account (403) without saving anything', async () => {
  s.auth = Response.json({ error: 'not_signed_in' }, { status: 401 });
  const signedOut = await post({ draft: draft([item()]) });
  expect(signedOut.status).toBe(401);
  expect(await signedOut.json()).toEqual({ error: 'not_signed_in' });
  s.auth = Response.json({ error: 'waitlisted' }, { status: 403 });
  expect((await post({ draft: draft([item()]) })).status).toBe(403);
  expect(s.inserts).toHaveLength(0);
});
