'use client';
import { useEffect, useState } from 'react';
import { SettingsDialog } from '@/components/settings-dialog';
import { emptyProfile } from '@/lib/profile/personal';

export default function SettingsTest() {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const scenario = new URLSearchParams(location.search).get('scenario');
    let attempts = 0;
    const data = {
      live: scenario !== 'demo', allowance: 1000, spent: scenario === 'exhausted' ? 1000 : 100, reserved: 50,
      expiresAt: scenario === 'expired' ? '2020-01-01T00:00:00Z' : null,
      expired: scenario === 'expired', canViewCosts: scenario === 'admin',
      windows: scenario === 'empty' ? [] : ['daily', 'weekly', 'monthly'].map((key, i) => ({
        key, remainingPercent: scenario === 'unused' ? 100 : [75, 40, 0][i],
        heldPercent: scenario === 'unused' ? 0 : [5, 0, 0][i],
        nextReleaseAt: scenario === 'unused' ? null : '2026-12-02T15:30:00Z',
        ...(scenario === 'admin' ? { costs: { limit: 1000, spent: 200, reserved: 50 } } : {}),
      })),
    };
    const original = window.fetch;
    window.fetch = async input => {
      const url = String(input);
      if (url === '/api/profile') return Response.json({ profile: emptyProfile(), memories: [], ready: true });
      if (url === '/api/usage') {
        if (scenario === 'loading') return new Promise(() => {});
        if (scenario === 'error-retry' && attempts++ === 0) throw new TypeError('Synthetic offline');
        return Response.json(data);
      }
      throw new Error(`Unexpected synthetic test request: ${url}`);
    };
    queueMicrotask(() => setReady(true));
    return () => { window.fetch = original; };
  }, []);
  return ready && <SettingsDialog open={open} tab="usage" onClose={() => setOpen(false)} email="student1@example.test" appName="Synthetic Orbit" courses={[]} onOpenCourse={() => {}} isAdmin={false} />;
}
