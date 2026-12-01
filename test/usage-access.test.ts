import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  userId: 'student-a',
  denial: 0,
  usage: vi.fn(),
  recent: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  json: (body: unknown, status = 200) => Response.json(body, { status }),
  requireAppUser: async () => state.denial
    ? { error: Response.json({ error: state.denial === 401 ? 'not_signed_in' : 'waitlisted' }, { status: state.denial }) }
    : { user: { id: state.userId, email: `${state.userId}@example.test` } },
}));
vi.mock('@/lib/billing/budget', () => ({ getUsage: state.usage, recentAnswerCosts: state.recent }));
vi.mock('@/lib/providers', () => ({ isLive: () => true, liveProviders: () => ['openai'] }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc: state.rpc }) }));
vi.mock('@/lib/analytics/admin', () => ({ isAnalyticsAdmin: () => false }));

import { GET } from '@/app/api/usage/route';

beforeEach(() => {
  state.userId = 'student-a';
  state.denial = 0;
  state.usage.mockReset().mockImplementation(async (id: string) => ({ allowance: 1000, spent: id === 'student-a' ? 100 : 200, reserved: 0 }));
  state.recent.mockReset().mockResolvedValue({});
  state.rpc.mockReset().mockResolvedValue({ error: null, data: { ok: true, windows: ['daily', 'weekly', 'monthly'].map(key => ({ key, limit_micros: 1000, spent_micros: 100, reserved_micros: 0, next_release_at: null })) } });
});

it.each([401, 403])('returns guard denial %s before reading any private usage', async denial => {
  state.denial = denial;
  const response = await GET();
  expect(response.status).toBe(denial);
  expect(await response.json()).toEqual({ error: denial === 401 ? 'not_signed_in' : 'waitlisted' });
  expect(state.usage).not.toHaveBeenCalled();
  expect(state.recent).not.toHaveBeenCalled();
  expect(state.rpc).not.toHaveBeenCalled();
});

it('uses each authenticated student for all usage reads and accepts no caller-selected account', async () => {
  expect(GET.length).toBe(0);
  expect(await (await GET()).json()).toMatchObject({ spent: 100, canViewCosts: false });
  state.userId = 'student-b';
  expect(await (await GET()).json()).toMatchObject({ spent: 200, canViewCosts: false });
  expect(state.usage.mock.calls).toEqual([['student-a'], ['student-b']]);
  expect(state.recent.mock.calls).toEqual([['student-a'], ['student-b']]);
  expect(state.rpc.mock.calls).toEqual([
    ['usage_windows', { p_user_id: 'student-a' }],
    ['usage_windows', { p_user_id: 'student-b' }],
  ]);
});
