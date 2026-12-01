// Project-level, synthetic-only browser regression. Install Playwright outside
// the app and pass its index.mjs path via PLAYWRIGHT_MODULE.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const artifacts = fileURLToPath(new URL('./artifacts/', import.meta.url));
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const results = [];
try {
  for (const [name, viewport] of [['phone', { width: 375, height: 812 }], ['desktop', { width: 1280, height: 800 }]]) {
    const context = await browser.newContext({ viewport, locale: 'en-CA', timezoneId: 'America/Toronto' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      return ['localhost', '127.0.0.1'].includes(url.hostname) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const open = async scenario => {
      await page.goto(`http://127.0.0.1:3107/settings?scenario=${scenario}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.locator('dialog[open]').waitFor();
    };
    await open('normal');
    const sections = page.locator('section[aria-label$="usage limit"]');
    await sections.first().waitFor();
    assert.equal(await page.getByRole('meter').count(), 3);
    for (const [index, period] of ['24 hours', '7 days', '30 days'].entries()) {
      assert.match(await sections.nth(index).innerText(), new RegExp(`Frees up gradually over the next ${period}\\.`));
      assert.match(await sections.nth(index).innerText(), /Usage starts freeing up Dec 2, 10:30 a\.m\.|Usage starts freeing up Dec 2, 10:30 AM\./);
    }
    assert.equal(await page.getByText('Includes 5% held for work in progress.').count(), 1);
    assert.equal(await page.getByText(/Admin · US\$/).count(), 0);
    await page.screenshot({ path: `${artifacts}/${name}-normal-top.png` });
    await sections.last().scrollIntoViewIfNeeded();
    assert(await sections.last().isVisible());
    const layout = await page.evaluate(() => {
      const dialog = document.querySelector('dialog');
      const rows = [...document.querySelectorAll('section[aria-label$="usage limit"]')];
      return { width: innerWidth, height: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth || dialog.scrollWidth > dialog.clientWidth || rows.some(row => row.scrollWidth > row.clientWidth), lineWidthsFit: rows.every(row => [...row.querySelectorAll('p')].every(p => p.getBoundingClientRect().width <= row.getBoundingClientRect().width + 1)) };
    });
    assert.deepEqual({ width: layout.width, height: layout.height }, viewport);
    assert.equal(layout.overflow, false);
    assert.equal(layout.lineWidthsFit, true);
    await page.screenshot({ path: `${artifacts}/${name}-normal-bottom.png` });
    // Reach the budget disclosure with the keyboard, without programmatic focus.
    await page.locator('input[placeholder="Search"]').click();
    let reachedSummary = false;
    for (let i = 0; i < 35; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement?.tagName === 'SUMMARY')) { reachedSummary = true; break; }
    }
    assert(reachedSummary, 'Keyboard reaches budget disclosure');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('details').getAttribute('open'), '');
    // Search mistakes can be cleared without losing Usage content.
    await page.locator('input[placeholder="Search"]').fill('😅 Électricité no match');
    await page.getByText('No settings match', { exact: false }).waitFor();
    await page.locator('input[placeholder="Search"]').fill('');
    assert.equal(await page.getByRole('meter').count(), 3);

    await open('error-retry');
    await page.locator('dialog').getByRole('alert').waitFor();
    assert.match(await page.locator('dialog').getByRole('alert').innerText(), /Couldn't load your usage/);
    assert.equal(await page.getByRole('meter').count(), 0);
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.getByRole('meter').first().waitFor();
    assert.equal(await page.getByRole('meter').count(), 3);
    for (const scenario of ['unused', 'empty', 'demo', 'expired', 'exhausted', 'loading', 'admin']) {
      await open(scenario);
      if (['unused', 'expired', 'exhausted', 'admin'].includes(scenario)) await page.getByRole('meter').first().waitFor();
      if (scenario === 'unused') {
        assert.equal(await page.getByText(/Frees up gradually over the next/).count(), 3);
        assert.equal(await page.getByText(/Usage starts freeing up/).count(), 0);
        assert.equal(await page.getByText('100% left', { exact: true }).count(), 3);
      }
      if (scenario === 'empty') { await page.getByRole('status').waitFor(); assert.match(await page.getByRole('status').innerText(), /temporarily unavailable/); }
      if (scenario === 'demo') await page.getByText('Usage limits · Demo mode', { exact: true }).waitFor();
      if (scenario === 'loading') await page.getByText('Loading…', { exact: true }).waitFor();
      if (['empty', 'demo', 'loading'].includes(scenario)) {
        assert.equal(await page.getByRole('meter').count(), 0);
        assert.equal(await page.getByText(/Frees up gradually over the next/).count(), 0);
      }
      if (scenario === 'expired') assert.match(await page.getByRole('status').innerText(), /Rolling limits do not extend your trial/);
      if (scenario === 'exhausted') assert.match(await page.getByRole('status').innerText(), /Recovering daily or weekly capacity does not refill it/);
      if (scenario === 'admin') assert.equal(await page.getByText(/Admin · US\$/).count(), 3);
    }
    assert.deepEqual(errors, []);
    results.push({ viewport: name, ...layout, scenarios: ['normal', 'unused', 'error-retry', 'empty', 'demo', 'expired', 'exhausted', 'loading', 'admin'], keyboardDisclosure: true, browserErrors: errors });
    await context.close();
  }
  await writeFile(`${artifacts}/results.json`, JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} finally { await browser.close(); }
