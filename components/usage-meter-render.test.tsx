import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { UsageMeter, type UsageData } from './usage-meter';
const usage: UsageData = {
  live: true, allowance: 1000, spent: 100, reserved: 0,
  windows: [
    { key: 'daily', remainingPercent: 75, heldPercent: 5, nextReleaseAt: null },
    { key: 'weekly', remainingPercent: 40, heldPercent: 0, nextReleaseAt: null },
    { key: 'monthly', remainingPercent: 10, heldPercent: 0, nextReleaseAt: null },
  ],
};
it('renders three percentage bars with remaining-based colors and no student money', () => {
  const html = renderToStaticMarkup(createElement(UsageMeter, { usage, size: 'large' }));
  expect(html.match(/role="meter"/g)).toHaveLength(3);
  for (const label of ['Daily', 'Weekly', 'Monthly', '75% left', '40% left', '10% left', 'var(--success)', 'var(--warning)', 'var(--danger)']) expect(html).toContain(label);
  expect(html).not.toContain('US$'); expect(html).not.toContain('C$');
});
it('does not round a nearly exhausted allowance up to a full percent', () => {
  const html = renderToStaticMarkup(createElement(UsageMeter, { usage: { ...usage, windows: [{ ...usage.windows![0], remainingPercent: 0.9 }] } }));
  expect(html).toContain('&lt;1% left');
});
it('explains entitlement exhaustion and unavailable limits instead of showing false availability', () => {
  const render = (data: UsageData) => renderToStaticMarkup(createElement(UsageMeter, { usage: data }));
  expect(render({ ...usage, spent: 1000 })).toContain('account allowance is exhausted');
  expect(render({ ...usage, windows: undefined })).toContain('temporarily unavailable');
});
it('explains gradual recovery for each Settings window without inventing a release date', () => {
  const html = renderToStaticMarkup(createElement(UsageMeter, { usage, size: 'large' }));
  const sections = [...html.matchAll(/<section[^>]*>(.*?)<\/section>/g)].map(match => match[1]);
  expect(sections).toHaveLength(3);
  for (const [index, period] of ['24 hours', '7 days', '30 days'].entries()) {
    expect(sections[index]).toContain(`Frees up gradually over the next ${period}.`);
  }
  expect(html).not.toContain('Usage starts freeing up');
  expect(html).toContain('Includes 5% held for work in progress.');
  expect(html).toContain('Work in progress remains held until its cost is confirmed.');
});
it('preserves the precise next release alongside the rolling recovery explanation', () => {
  const nextReleaseAt = '2026-12-02T16:30:00.000Z';
  const html = renderToStaticMarkup(createElement(UsageMeter, { size: 'large', usage: {
    ...usage, windows: [{ ...usage.windows![0], nextReleaseAt }],
  } }));
  expect(html).toContain('Frees up gradually over the next 24 hours.');
  expect(html).toContain(`Usage starts freeing up ${new Date(nextReleaseAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`);
});
it('keeps unavailable and demo states free of recovery promises and fabricated bars', () => {
  for (const data of [null, { ...usage, live: false }, { ...usage, windows: [] }]) {
    const html = renderToStaticMarkup(createElement(UsageMeter, { usage: data, size: 'large' }));
    expect(html).not.toContain('role="meter"');
    expect(html).not.toContain('Frees up gradually');
  }
});
it('keeps account and trial warnings when all rolling capacity is unused', () => {
  const windows = usage.windows!.map(window => ({ ...window, remainingPercent: 100, heldPercent: 0 }));
  for (const data of [{ ...usage, windows, spent: usage.allowance }, { ...usage, windows, expiresAt: '2026-01-01T00:00:00Z', expired: true }]) {
    const html = renderToStaticMarkup(createElement(UsageMeter, { usage: data, size: 'large' }));
    expect(html.match(/Frees up gradually/g)).toHaveLength(3);
    expect(html).toContain(data.expired ? 'Rolling limits do not extend your trial.' : 'Recovering daily or weekly capacity does not refill it.');
  }
});
