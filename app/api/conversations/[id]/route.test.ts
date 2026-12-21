import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from '@/test/fake-supabase';

const state = vi.hoisted(() => ({ db: null as ReturnType<typeof fakeSupabase> | null, signedOut: false }));
vi.mock('@/lib/api', async original => ({
  ...await original<typeof import('@/lib/api')>(),
  requireAppUser: async () => state.signedOut
    ? { error: Response.json({ error: 'not_signed_in' }, { status: 401 }) }
    : { user: { id: 'student' }, supabase: state.db!.client },
}));
import { DELETE, GET, PATCH } from './route';
import { CHAT_TITLE_MAX_CHARS } from '@/config/context';

const chatId = '11111111-1111-4111-8111-111111111111';
const fileId = '22222222-2222-4222-8222-222222222222';
const remove = () => DELETE(new Request(`http://localhost/api/conversations/${chatId}`, { method: 'DELETE' }), { params: Promise.resolve({ id: chatId }) });

beforeEach(() => {
  state.signedOut = false;
  state.db = fakeSupabase({
    conversations: [{ id: chatId, user_id: 'student' }],
    files: [{ id: fileId, conversation_id: chatId, user_id: 'student', project_id: null, storage_path: 'student/file' }],
  });
  state.db.storage['student/file'] = { bytes: new Uint8Array([1]), type: 'text/plain' };
});

it('preserves an attachment saved to a course when its chat is deleted', async () => {
  state.db!.db.files[0].project_id = 'course';
  expect((await remove()).status).toBe(200);
  expect(state.db!.db.conversations).toEqual([]);
  expect(state.db!.db.files[0].conversation_id).toBeNull();
  expect(state.db!.storage['student/file']).toBeDefined();
});

it('preserves reviewed evidence even if the file was previously detached from its course', async () => {
  state.db!.db.projects.push({ id: 'course', user_id: 'student', course_data: { items: [{ sourceId: 'chunk' }] } });
  state.db!.db.file_chunks.push({ id: 'chunk', file_id: fileId, user_id: 'student' });
  expect((await remove()).status).toBe(200);
  expect(state.db!.db.files[0].conversation_id).toBeNull();
  expect(state.db!.storage['student/file']).toBeDefined();
});

it('removes storage for an ordinary chat-only attachment', async () => {
  expect((await remove()).status).toBe(200);
  expect(state.db!.storage['student/file']).toBeUndefined();
});

it('rejects another owner’s conversation before touching attachments', async () => {
  state.db!.db.conversations[0].user_id = 'other';
  expect((await remove()).status).toBe(404);
  expect(state.db!.storage['student/file']).toBeDefined();
});

it('keeps the conversation when storage removal fails', async () => {
  vi.spyOn(state.db!.client.storage, 'from').mockReturnValue({ remove: async () => ({ data: null, error: { message: 'unavailable' } }) } as unknown as ReturnType<ReturnType<typeof fakeSupabase>['client']['storage']['from']>);
  expect((await remove()).status).toBe(500);
  expect(state.db!.db.conversations).toHaveLength(1);
});

it('refuses deletion if the attachment inventory is truncated', async () => {
  state.db = fakeSupabase({ conversations: [{ id: chatId, user_id: 'student' }], files: [{ id: fileId, conversation_id: chatId, user_id: 'student', project_id: 'course' }] }, { files: 0 });
  expect((await remove()).status).toBe(500);
  expect(state.db.db.conversations).toHaveLength(1);
  expect(state.db.db.files[0].conversation_id).toBe(chatId);
});

it('exposes a prepared quiz start only while its first turn is ready', async () => {
  const conversation = state.db!.db.conversations[0];
  conversation.mode = 'quiz';
  conversation.study_config = { format: 'mcq', count: 5, section_id: 'section', start_state: 'ready' };
  const request = () => GET(new Request(`http://localhost/api/conversations/${chatId}`), { params: Promise.resolve({ id: chatId }) } as never);
  expect((await (await request()).json()).quizStartReady).toBe(true);
  (conversation.study_config as { start_state: string }).start_state = 'started';
  expect((await (await request()).json()).quizStartReady).toBe(false);
});

// #145 CHAT-11: the rename boxes and the server share one limit, so what the student sees is what is saved.
const rename = (title: string) => PATCH(new Request(`http://localhost/api/conversations/${chatId}`, { method: 'PATCH', body: JSON.stringify({ title }) }), { params: Promise.resolve({ id: chatId }) });

it('keeps a chat name to the shared 120-character limit', async () => {
  expect(CHAT_TITLE_MAX_CHARS).toBe(120);
  expect((await rename(`  ${'n'.repeat(200)}  `)).status).toBe(200);
  expect(state.db!.db.conversations[0].title).toBe('n'.repeat(CHAT_TITLE_MAX_CHARS));
});

it('still refuses to rename another student’s chat', async () => {
  state.db!.db.conversations[0].user_id = 'other';
  expect((await rename('Synthetic name')).status).toBe(404);
  expect(state.db!.db.conversations[0].title).toBeUndefined();
});

// #145 TOOLS-10: moving a chat into another student's folder or course is "not found" and changes nothing.
// The fake database is not RLS-aware, so the route's own user filter is what keeps student A's folders out.
describe('PATCH /api/conversations/:id folder ownership', () => {
  const otherFolder = '33333333-3333-4333-8333-333333333333';
  const otherCourse = '44444444-4444-4444-8444-444444444444';
  const ownFolder = '55555555-5555-4555-8555-555555555555';
  const ownCourse = '66666666-6666-4666-8666-666666666666';
  const ownSection = '77777777-7777-4777-8777-777777777777';
  const missing = '88888888-8888-4888-8888-888888888888';
  const move = (projectId: unknown, id = chatId) => PATCH(new Request(`http://localhost/api/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ projectId }) }), { params: Promise.resolve({ id }) } as never);

  beforeEach(() => {
    state.db!.db.conversations[0].project_id = ownCourse;
    state.db!.db.projects.push(
      { id: otherFolder, user_id: 'other', is_folder: true },
      { id: otherCourse, user_id: 'other', is_folder: false },
      { id: ownFolder, user_id: 'student', is_folder: true },
      { id: ownCourse, user_id: 'student', is_folder: false },
      { id: ownSection, user_id: 'student', is_folder: true, parent_course_id: ownCourse },
    );
  });

  for (const [label, id] of [["another student's folder", otherFolder], ["another student's course", otherCourse], ['a missing folder', missing]] as const) {
    it(`answers 404 for ${label} and changes nothing`, async () => {
      const res = await move(id);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
      expect(state.db!.db.conversations[0].project_id).toBe(ownCourse);
    });
  }

  it("still moves into the student's own folder, course and section folder, and null removes the folder", async () => {
    for (const id of [ownFolder, ownCourse, ownSection, null]) {
      expect((await move(id)).status).toBe(200);
      expect(state.db!.db.conversations[0].project_id).toBe(id);
    }
  });

  it("still answers 404 for another student's conversation", async () => {
    state.db!.db.conversations[0].user_id = 'other';
    expect((await move(ownFolder)).status).toBe(404);
    expect(state.db!.db.conversations[0].project_id).toBe(ownCourse);
  });

  it('refuses a signed-out request with no data', async () => {
    state.signedOut = true;
    const res = await move(ownFolder);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'not_signed_in' });
  });
});

// #146 PR 8d: managing Orbit chats goes through the same routes. An Orbit chat is stored as provider "openai" with
// orbit_mode true. Another student's Orbit chat is "not found" and unchanged; signed out is 401 with nothing written.
describe('Orbit chats (#146 PR 8d)', () => {
  const ownCourse = '66666666-6666-4666-8666-666666666666';
  const otherCourse = '44444444-4444-4444-8444-444444444444';
  const ctx = { params: Promise.resolve({ id: chatId }) } as never;
  const patch = (body: object) => PATCH(new Request(`http://localhost/api/conversations/${chatId}`, { method: 'PATCH', body: JSON.stringify(body) }), ctx);
  const get = () => GET(new Request(`http://localhost/api/conversations/${chatId}`), ctx);

  beforeEach(() => {
    Object.assign(state.db!.db.conversations[0], { provider: 'openai', orbit_mode: true, title: 'Synthetic Orbit chat', project_id: null, archived: false });
    state.db!.db.projects.push({ id: ownCourse, user_id: 'student', is_folder: false }, { id: otherCourse, user_id: 'other', is_folder: false });
    state.db!.db.messages.push(
      ...Array.from({ length: 130 }, (_, i) => ({ id: `m${i}`, conversation_id: chatId, user_id: 'student', seq: i, role: i % 2 ? 'assistant' : 'user', kind: 'text', content: `Synthetic ${i}`, status: 'complete', attachment_ids: [] })),
    );
  });

  it('renames, moves into an own course and archives an Orbit chat', async () => {
    expect((await patch({ title: 'Osmosis notes' })).status).toBe(200);
    expect((await patch({ projectId: ownCourse })).status).toBe(200);
    expect((await patch({ archived: true })).status).toBe(200);
    expect(state.db!.db.conversations[0]).toMatchObject({ title: 'Osmosis notes', project_id: ownCourse, archived: true, orbit_mode: true });
  });

  it("answers 404 for another student's course and keeps the chat where it was", async () => {
    expect((await patch({ projectId: otherCourse })).status).toBe(404);
    expect(state.db!.db.conversations[0].project_id).toBeNull();
  });

  it('GET returns every saved message for the whole-chat export, beyond the 100 Orbit shows', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect((await res.json()).messages).toHaveLength(130);
  });

  it("refuses another student's Orbit chat with 404 for rename, move, archive, delete and export, and changes nothing", async () => {
    state.db!.db.conversations[0].user_id = 'other';
    for (const body of [{ title: 'Taken' }, { projectId: ownCourse }, { archived: true }]) expect((await patch(body)).status).toBe(404);
    expect((await remove()).status).toBe(404);
    expect((await get()).status).toBe(404);
    expect(state.db!.db.conversations[0]).toMatchObject({ title: 'Synthetic Orbit chat', project_id: null, archived: false });
  });

  it('answers 404 for a bad chat id', async () => {
    const bad = { params: Promise.resolve({ id: 'not-a-uuid' }) } as never;
    expect((await GET(new Request('http://localhost/api/conversations/not-a-uuid'), bad)).status).toBe(404);
    expect((await PATCH(new Request('http://localhost/api/conversations/not-a-uuid', { method: 'PATCH', body: '{"title":"x"}' }), bad)).status).toBe(404);
  });

  it('signed out: 401 not_signed_in for GET, PATCH and DELETE, and nothing written', async () => {
    state.signedOut = true;
    for (const res of [await get(), await patch({ title: 'Signed out' }), await remove()]) {
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'not_signed_in' });
    }
    expect(state.db!.db.conversations[0]).toMatchObject({ title: 'Synthetic Orbit chat', archived: false });
  });
});
