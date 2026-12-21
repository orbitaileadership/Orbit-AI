import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from '@/test/fake-supabase';
const s = vi.hoisted(() => ({ fake: null as ReturnType<typeof fakeSupabase> | null }));
vi.mock('@/lib/api', async original => ({ ...await original<typeof import('@/lib/api')>(), requireAppUser: async () => ({ user: { id: 'u' }, supabase: s.fake!.client }) }));
import { DELETE, GET, PATCH } from './route';
const course = '11111111-1111-4111-8111-111111111111';
const file = '22222222-2222-4222-8222-222222222222';
const version = '2026-10-18T12:00:00Z';
beforeEach(() => { s.fake = fakeSupabase({ projects: [{ id: course, user_id: 'u', updated_at: version }], files: [{ id: file, project_id: course, user_id: 'u' }] }); });
const update = () => PATCH(new Request('http://localhost/api/courses/' + course, { method: 'PATCH', body: JSON.stringify({ version, draft: { name: 'Synthetic course', term: '', instructor: '', schedule: '', officeHours: '', items: [{ title: 'Final exam', kind: 'exam', due: null, weight: '', details: 'Page 2', sourceId: file, status: 'done' }] } }) }), { params: Promise.resolve({ id: course }) });
it('can mark a visual PDF assignment done after confirming a course', async () => {
  expect((await update()).status).toBe(200);
  expect((s.fake!.db.projects[0].course_data as { items: { status: string }[] }).items[0].status).toBe('done');
});
const item = '33333333-3333-4333-8333-333333333333';
const folder = '44444444-4444-4444-8444-444444444444';
const save = (extra: object) => PATCH(new Request('http://localhost/api/courses/' + course, { method: 'PATCH', body: JSON.stringify({ version, draft: { name: 'Synthetic course', term: '', instructor: '', schedule: '', officeHours: '', items: [{ id: item, title: 'Lab report', kind: 'assignment', due: null, weight: '', details: '', sourceId: null, status: 'doing', ...extra }] } }) }), { params: Promise.resolve({ id: course }) });
const saved = () => (s.fake!.db.projects[0].course_data as { items: { folderId?: string }[] }).items[0];
it('keeps an assignment folder link when the edit comes from a screen loaded before the folder existed', async () => {
  s.fake!.db.projects.push({ id: folder, user_id: 'u', is_folder: true, parent_course_id: course });
  s.fake!.db.projects[0].course_data = { name: 'Synthetic course', items: [{ id: item, title: 'Lab report', kind: 'assignment', status: 'todo', folderId: folder }] };
  expect((await save({})).status).toBe(200);
  expect(saved().folderId).toBe(folder);
});
it('drops a forged folder link that is not this course\'s folder', async () => {
  s.fake!.db.projects.push({ id: folder, user_id: 'someone-else', is_folder: true, parent_course_id: course });
  expect((await save({ folderId: folder })).status).toBe(200);
  expect(saved().folderId).toBeUndefined();
});
// #145 COURSE-6: once a course exists, the student's own section folder keeps its link; another student's is dropped.
it("keeps the student's own section folder and drops another student's folder in the same edit", async () => {
  const theirs = '55555555-5555-4555-8555-555555555555', second = '66666666-6666-4666-8666-666666666666';
  s.fake!.db.projects.push({ id: folder, user_id: 'u', is_folder: true, parent_course_id: course }, { id: theirs, user_id: 'student-b', is_folder: true, parent_course_id: course });
  const response = await PATCH(new Request('http://localhost/api/courses/' + course, { method: 'PATCH', body: JSON.stringify({ version, draft: { name: 'Synthetic course', term: '', instructor: '', schedule: '', officeHours: '', items: [
    { id: item, title: 'Lab report', kind: 'assignment', due: null, weight: '', details: '', sourceId: null, status: 'doing', folderId: folder },
    { id: second, title: 'Essay', kind: 'assignment', due: null, weight: '', details: '', sourceId: null, status: 'todo', folderId: theirs },
  ] } }) }), { params: Promise.resolve({ id: course }) });
  expect(response.status).toBe(200);
  const items = (s.fake!.db.projects[0].course_data as { items: { title: string; folderId?: string }[] }).items;
  expect(items.map(i => [i.title, i.folderId ?? null])).toEqual([['Lab report', folder], ['Essay', null]]);
});
it('rejects evidence from another course or owner', async () => {
  s.fake!.db.files[0].project_id = file; expect((await update()).status).toBe(400);
  s.fake!.db.files[0].project_id = course; s.fake!.db.files[0].user_id = 'someone-else'; expect((await update()).status).toBe(400);
});

it('hides archived course chats while retaining active chats and files', async () => {
 s.fake!.db.conversations.push({id:'active',user_id:'u',project_id:course,archived:false},{id:'archived',user_id:'u',project_id:course,archived:true});
 const result=await GET(new Request('http://localhost/api/courses/'+course),{params:Promise.resolve({id:course})});
 const body=await result.json();
 expect(body.chats.map((c:{id:string})=>c.id)).toEqual(['active']);
 expect(body.files).toHaveLength(1);
});

describe('DELETE /api/courses/:id', () => {
 const section = '55555555-5555-4555-8555-555555555555';
 const other = '66666666-6666-4666-8666-666666666666';
 const ids = { syllabus: 'f-syllabus', evidence: 'f-evidence', chunked: 'f-chunked', notes: 'f-notes', sectionFile: 'f-section', attachment: 'f-attachment', sectionAttachment: 'f-section-attachment', shared: 'f-shared', otherFile: 'f-other' };
 const fileRow = (id: string, project_id: string, extra: object = {}) => ({ id, project_id, user_id: 'u', storage_path: `u/${id}`, conversation_id: null, ...extra });
 let removed: string[][];
 let removeError: { message: string } | null;
 const del = (target = course) => DELETE(new Request('http://localhost/api/courses/' + target, { method: 'DELETE' }), { params: Promise.resolve({ id: target }) });
 const snapshot = () => JSON.stringify({ projects: s.fake!.db.projects, files: s.fake!.db.files });
 const installFake = (fake: ReturnType<typeof fakeSupabase>) => {
  s.fake = fake; removed = []; removeError = null;
  fake.client.storage.from = (() => ({ remove: async (paths: string[]) => { removed.push(paths); return { data: null, error: removeError }; } })) as never;
 };
 const seed = (rowCaps: Record<string, number> = {}) => installFake(fakeSupabase({
  projects: [
   { id: course, user_id: 'u', is_folder: false, syllabus_id: ids.syllabus, course_data: { items: [{ id: item, sourceId: ids.evidence }, { id: 'i2', sourceId: 'chunk-1' }, { id: 'i3', sourceId: null, folderId: section }] } },
   { id: section, user_id: 'u', is_folder: true, parent_course_id: course, course_data: null, syllabus_id: null },
   { id: other, user_id: 'u', is_folder: false, syllabus_id: null, course_data: { items: [{ id: 'i3', sourceId: ids.shared }] } },
  ],
  files: [
   fileRow(ids.syllabus, course), fileRow(ids.evidence, course), fileRow(ids.chunked, course), fileRow(ids.notes, course),
   fileRow(ids.sectionFile, section), fileRow(ids.attachment, course, { conversation_id: 'chat-1' }),
   fileRow(ids.sectionAttachment, section, { conversation_id: 'chat-2' }), fileRow(ids.shared, course), fileRow(ids.otherFile, other),
  ],
  file_chunks: [{ id: 'chunk-1', file_id: ids.chunked, user_id: 'u' }],
  conversations: [{ id: 'chat-1', user_id: 'u', project_id: course, section_folder_id: null }, { id: 'chat-2', user_id: 'u', project_id: course, section_folder_id: section }],
  messages: [{ id: 'm1', conversation_id: 'chat-1', user_id: 'u' }],
 }, rowCaps));
 beforeEach(() => seed());
 const fileIds = () => s.fake!.db.files.map(f => f.id).sort();
 const file = (id: string) => s.fake!.db.files.find(f => f.id === id);

 it('deletes the course, its section folders and their files, storage first', async () => {
  const res = await del();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
  expect(s.fake!.db.projects.map(p => p.id)).toEqual([other]);
  // The course's own syllabus and reviewed evidence (direct file and via a chunk) are deleted, not retained.
  expect(removed).toEqual([[ids.syllabus, ids.evidence, ids.chunked, ids.notes, ids.sectionFile].map(id => `u/${id}`)]);
  expect(fileIds()).toEqual([ids.attachment, ids.otherFile, ids.sectionAttachment, ids.shared].sort());
 });

 it('keeps chat attachments and other courses\' evidence, detached from the course', async () => {
  await del();
  for (const id of [ids.attachment, ids.sectionAttachment, ids.shared]) expect(file(id)?.project_id).toBeNull();
  expect(file(ids.otherFile)?.project_id).toBe(other);
 });

 it('does not touch chats or messages', async () => {
  const before = JSON.stringify({ c: s.fake!.db.conversations, m: s.fake!.db.messages });
  await del();
  expect(JSON.stringify({ c: s.fake!.db.conversations, m: s.fake!.db.messages })).toBe(before);
 });

 it('returns 404 and changes nothing for another student\'s course', async () => {
  for (const p of s.fake!.db.projects) if (p.id === course || p.id === section) p.user_id = 'someone-else';
  for (const f of s.fake!.db.files) if (f.project_id === course || f.project_id === section) f.user_id = 'someone-else';
  const before = snapshot();
  expect((await del()).status).toBe(404);
  expect(snapshot()).toBe(before);
  expect(removed).toEqual([]);
 });

 it('returns 404 for a malformed id without touching anything', async () => {
  const before = snapshot();
  const res = await del('not-a-uuid');
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: 'not_found' });
  expect(snapshot()).toBe(before);
  expect(removed).toEqual([]);
 });

 it('refuses a folder id', async () => {
  const before = snapshot();
  expect((await del(section)).status).toBe(404);
  expect(snapshot()).toBe(before);
  expect(removed).toEqual([]);
 });

 it('stops before any change when the file inventory is incomplete', async () => {
  seed({ files: 2 });
  const before = snapshot();
  const res = await del();
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: 'load_failed' });
  expect(snapshot()).toBe(before);
  expect(removed).toEqual([]);
 });

 it('stops before any change when the course evidence inventory is incomplete', async () => {
  // The course and its one folder still load; ownedCourseEvidenceFiles sees 1 of 3 projects and throws.
  seed({ projects: 1 });
  const before = snapshot();
  const res = await del();
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: 'load_failed' });
  expect(snapshot()).toBe(before);
  expect(removed).toEqual([]);
 });

 it('keeps the course and section rows when storage removal fails', async () => {
  removeError = { message: 'storage down' };
  const res = await del();
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: 'delete_failed' });
  expect(s.fake!.db.projects.map(p => p.id).sort()).toEqual([course, section, other].sort());
  // Like folder delete, kept files were already detached; no file row was deleted.
  expect(s.fake!.db.files).toHaveLength(9);
 });

 it('deletes a course with no folders or files', async () => {
  installFake(fakeSupabase({ projects: [{ id: course, user_id: 'u', is_folder: false }] }));
  expect((await del()).status).toBe(200);
  expect(s.fake!.db.projects).toEqual([]);
  expect(removed).toEqual([]);
 });
});

// Student-tester (#133 PR 1): a student can create a plain folder with "Course (optional)" set, or move an existing
// folder into a course (POST/PATCH /api/projects with courseId). That folder is not a graded section, and the delete
// dialog only promises to remove "the course, its graded sections and the files uploaded to them".
describe('DELETE /api/courses/:id with a student-made folder linked to the course', () => {
 const section = '77777777-7777-4777-8777-777777777777';
 const notes = '88888888-8888-4888-8888-888888888888';
 let removed: string[][];
 beforeEach(() => {
  s.fake = fakeSupabase({
   projects: [
    { id: course, user_id: 'u', is_folder: false, syllabus_id: null, course_data: { items: [{ id: 'i1', title: 'Lab report 1', sourceId: null, folderId: section }] } },
    { id: section, user_id: 'u', is_folder: true, parent_course_id: course, course_data: null, syllabus_id: null },
    { id: notes, user_id: 'u', is_folder: true, parent_course_id: course, course_data: null, syllabus_id: null, name: 'My own notes' },
   ],
   files: [
    { id: 'f-section', project_id: section, user_id: 'u', storage_path: 'u/f-section', conversation_id: null },
    { id: 'f-notes', project_id: notes, user_id: 'u', storage_path: 'u/f-notes', conversation_id: null },
   ],
  });
  removed = [];
  s.fake.client.storage.from = (() => ({ remove: async (paths: string[]) => { removed.push(paths); return { data: null, error: null }; } })) as never;
 });

 it('deletes the graded section but keeps a plain folder the student linked to the course, and its files', async () => {
  const res = await DELETE(new Request('http://localhost/api/courses/' + course, { method: 'DELETE' }), { params: Promise.resolve({ id: course }) });
  expect(res.status).toBe(200);
  expect(s.fake!.db.projects.some(p => p.id === section)).toBe(false);
  expect(removed.flat()).toContain('u/f-section');
  // Expected: the student's own folder survives (detached, as before this PR) and its file is not removed from storage.
  expect(s.fake!.db.projects.some(p => p.id === notes)).toBe(true);
  expect(removed.flat()).not.toContain('u/f-notes');
  expect(s.fake!.db.files.some(f => f.id === 'f-notes')).toBe(true);
 });
});
