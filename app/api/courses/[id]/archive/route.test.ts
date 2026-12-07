import { beforeEach, expect, it, vi } from 'vitest';
import { fakeSupabase } from '@/test/fake-supabase';
const s = vi.hoisted(() => ({ fake: null as ReturnType<typeof fakeSupabase> | null, signedOut: false }));
vi.mock('@/lib/api', async original => ({ ...await original<typeof import('@/lib/api')>(), requireAppUser: async () => s.signedOut ? { error: Response.json({ error: 'unauthorized' }, { status: 401 }) } : ({ user: { id: 'u' }, supabase: s.fake!.client }) }));
import { POST } from './route';

const course = '11111111-1111-4111-8111-111111111111';
const folder = '22222222-2222-4222-8222-222222222222';
const theirs = '33333333-3333-4333-8333-333333333333';
const version = '2026-10-18T12:00:00Z';
const tables = () => ({
 projects: [
  { id: course, user_id: 'u', is_folder: false, name: 'Synthetic course', updated_at: version, syllabus_id: 'f1', course_data: { name: 'Synthetic course', items: [{ id: 'i1', folderId: folder }] }, archived_at: null },
  { id: folder, user_id: 'u', is_folder: true, parent_course_id: course, name: 'Synthetic section', archived_at: null },
  { id: theirs, user_id: 'someone-else', is_folder: false, name: 'Synthetic other', course_data: { name: 'x', items: [] }, archived_at: null },
 ],
 files: [{ id: 'f1', project_id: course, user_id: 'u', storage_path: 'u/f1', conversation_id: null }],
 conversations: [{ id: 'c1', user_id: 'u', project_id: course, section_folder_id: folder }],
 messages: [{ id: 'm1', conversation_id: 'c1', user_id: 'u' }],
 course_calendar_events: [{ id: 'e1', user_id: 'u', course_id: course }],
});
beforeEach(() => { s.signedOut = false; s.fake = fakeSupabase(tables()); });
const post = (body: unknown, id = course) => POST(new Request(`http://localhost/api/courses/${id}/archive`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), { params: Promise.resolve({ id }) });
const row = (id = course) => s.fake!.db.projects.find(p => p.id === id)!;
const snapshot = () => JSON.stringify(s.fake!.db);

it('archives with the server time and changes nothing else', async () => {
 const before = JSON.parse(snapshot());
 const res = await post({ archived: true, archived_at: '1999-01-01T00:00:00Z' });
 expect(res.status).toBe(200);
 const at = row().archived_at as string;
 expect(Date.now() - Date.parse(at)).toBeLessThan(5000);
 expect((await res.json()).course).toEqual({ id: course, archived_at: at });
 // Only archived_at changed: same details, version, folders, files, chats, messages and events.
 const after = JSON.parse(snapshot());
 after.projects[0].archived_at = null;
 expect(after).toEqual(before);
});

it('restores an archived course', async () => {
 row().archived_at = '2026-11-01T00:00:00Z';
 const res = await post({ archived: false });
 expect(res.status).toBe(200);
 expect(row().archived_at).toBeNull();
 expect(row().updated_at).toBe(version);
});

it('is idempotent and keeps the original archive time', async () => {
 row().archived_at = '2026-11-01T00:00:00Z';
 expect((await post({ archived: true })).status).toBe(200);
 expect(row().archived_at).toBe('2026-11-01T00:00:00Z');
 row().archived_at = null;
 const res = await post({ archived: false });
 expect(res.status).toBe(200);
 expect((await res.json()).course).toEqual({ id: course, archived_at: null });
});

it('returns 404 and changes nothing for another student\'s course, a folder or a malformed id', async () => {
 const before = snapshot();
 for (const id of [theirs, folder, 'not-a-uuid']) {
  const res = await post({ archived: true }, id);
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: 'not_found' });
 }
 expect(snapshot()).toBe(before);
});

it('accepts only a boolean archived field', async () => {
 const before = snapshot();
 for (const body of [{}, { archived: 'true' }, { archived: 1 }, { archived: null }, [true], 'not json']) expect((await post(body)).status).toBe(400);
 expect(snapshot()).toBe(before);
});

it('returns the sign-in error unchanged when signed out', async () => {
 s.signedOut = true;
 expect((await post({ archived: true })).status).toBe(401);
});

it('answers db_setup and changes nothing before migration 0029', async () => {
 s.fake = fakeSupabase(tables(), {}, { missingColumns: ['archived_at'] });
 const before = snapshot();
 for (const archived of [true, false]) {
  const res = await post({ archived });
  expect(res.status).toBe(503);
  expect((await res.json()).error).toBe('db_setup');
 }
 expect(snapshot()).toBe(before);
});
