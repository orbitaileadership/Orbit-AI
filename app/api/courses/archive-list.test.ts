import { beforeEach, expect, it, vi } from 'vitest';
import { fakeSupabase } from '@/test/fake-supabase';
const s = vi.hoisted(() => ({ fake: null as ReturnType<typeof fakeSupabase> | null }));
vi.mock('@/lib/api', async original => ({ ...await original<typeof import('@/lib/api')>(), requireAppUser: async () => ({ user: { id: 'u' }, supabase: s.fake!.client }) }));
import { GET } from './route';

const data = { name: 'Synthetic', items: [] };
const rows = () => [
 { id: 'active-b', user_id: 'u', is_folder: false, name: 'Synthetic Biology', course_data: data, archived_at: null },
 { id: 'active-a', user_id: 'u', is_folder: false, name: 'Synthetic Algebra', course_data: data },
 { id: 'old', user_id: 'u', is_folder: false, name: 'Synthetic Old Term', course_data: data, archived_at: '2026-11-01T00:00:00Z' },
 { id: 'newer', user_id: 'u', is_folder: false, name: 'Synthetic Duplicate', course_data: data, archived_at: '2026-12-01T00:00:00Z' },
 { id: 'folder', user_id: 'u', is_folder: true, name: 'Synthetic folder', course_data: null, parent_course_id: 'old' },
 { id: 'theirs', user_id: 'someone-else', is_folder: false, name: 'Synthetic other student', course_data: data, archived_at: null },
 { id: 'theirs-archived', user_id: 'someone-else', is_folder: false, name: 'Synthetic other archived', course_data: data, archived_at: '2026-12-02T00:00:00Z' },
];
beforeEach(() => { s.fake = fakeSupabase({ projects: rows() }); });
const ids = (list: { id: string }[]) => list.map(c => c.id);

it('lists only active courses by default and archived ones, newest archive first, separately', async () => {
 const res = await GET();
 expect(res.status).toBe(200);
 const body = await res.json();
 expect(ids(body.courses)).toEqual(['active-a', 'active-b']);
 expect(ids(body.archived)).toEqual(['newer', 'old']);
 expect(body.archived[0].archived_at).toBe('2026-12-01T00:00:00Z');
});

it('never lists another student\'s courses', async () => {
 const body = await (await GET()).json();
 expect([...ids(body.courses), ...ids(body.archived)]).not.toContain('theirs');
 expect([...ids(body.courses), ...ids(body.archived)]).not.toContain('theirs-archived');
});

it('treats every course as active and the archived list as empty before migration 0029', async () => {
 s.fake = fakeSupabase({ projects: rows() }, {}, { missingColumns: ['archived_at'] });
 const res = await GET();
 expect(res.status).toBe(200);
 const body = await res.json();
 expect(ids(body.courses).sort()).toEqual(['active-a', 'active-b', 'newer', 'old']);
 expect(body.archived).toEqual([]);
});

it('still preserves courses when neither the folder nor the archive column exists', async () => {
 s.fake = fakeSupabase({ projects: rows().filter(r => !r.is_folder).map(r => { const copy: Record<string, unknown> = { ...r }; delete copy.is_folder; delete copy.archived_at; return copy; }) }, {}, { missingColumns: ['archived_at', 'is_folder'] });
 const body = await (await GET()).json();
 expect(ids(body.courses).sort()).toEqual(['active-a', 'active-b', 'newer', 'old']);
 expect(body.archived).toEqual([]);
});
