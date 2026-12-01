No bugs found

- Date: December 1, 2026. Application commit: `37320f2` on `feature/usage-recovery-timing`.
- Scope: Settings → Usage recovery explanations. Synthetic data only; no paid provider calls or shared database access.

## Phone and desktop browser checks

Passed at **375×812** and **1280×800** in fresh headless Chrome contexts using the project-level Playwright runner `test/usage-settings-browser/browser-check.mjs`. The isolated local Next harness imports the actual `SettingsDialog`, `UsageMeter` and `app/globals.css`; only profile/usage responses are synthetic. All browser requests are restricted to loopback. The browser plugin surfaces were unavailable, and native Chrome control stopped because the current URL could not be determined; the project test runner never attached to the user's existing browser.

Start the isolated harness from the repository root with `node node_modules/next/dist/bin/next dev test/usage-settings-browser --webpack -H 127.0.0.1 -p 3107`. Then run (Playwright installed in a separate temporary package directory, with no app dependency changes):

```powershell
$env:PLAYWRIGHT_MODULE = Join-Path $env:TEMP 'orbit-usage-browser-test/node_modules/playwright/index.mjs'
node test/usage-settings-browser/browser-check.mjs
```

Runner exited **0**. Both viewports passed all nine scenarios:

1. Normal: all three bars show gradual recovery over 24 hours / 7 days / 30 days; supplied exact start times, percentages and held-work copy remain visible. Students see no monetary details.
2. Unused windows: all three explanations remain present; no release timestamp is invented.
3. Failed network → retry: a synthetic failed usage fetch shows "Couldn't load your usage. Try again" and no bars; clicking Try again restores all three bars.
4. Missing/empty windows: truthful unavailable status, no bars or fabricated recovery lines.
5. Demo: sample-answer explanation, no bars or recovery promises.
6. Expired trial: warning explicitly says rolling limits do not extend the trial.
7. Exhausted allowance: warning explicitly says recovering daily/weekly capacity does not refill the account allowance.
8. Loading: Loading remains visible without fabricated bars or recovery lines.
9. Admin response: existing server-authorized monetary details still render.

At both sizes, measured document/dialog/usage-row horizontal overflow was **false**, all recovery paragraphs fit their rows, and scrolling reached the Monthly section. Inspected the actual phone and desktop screenshots: text remained readable, bars and labels did not overlap, and the Settings controls remained reachable. Keyboard Tab reached the budget disclosure and Enter opened it. Entering an accented/emoji search with no matches and clearing it preserved the Usage content. No browser page errors occurred.

The runner writes screenshots and `results.json` into `test/usage-settings-browser/artifacts/`. The JSON records this run; screenshots are disposable local verification output. The test-only harness is not a production route.

## Access checks

Added `test/usage-access.test.ts`: synthetic 401/403 guard denials return before any usage read; two synthetic account IDs are passed consistently to allowance, recent-cost and rolling-window reads. The GET handler derives identity from its authenticated guard and takes no caller-selected account argument. Reviewer independently ran the access tests together with the existing usage-route and updated component tests: **15 passed**.

## Limitations

No live signed-in staging session, real two-account browser/RLS journey, real provider output, shared migration, merge or deployment was tested. Mocked access tests prove route behavior given the guard result, not the live authentication system or database policies. Upload/form-validation mistakes are outside this read-only copy change; the relevant navigation/search mistake and network-retry cases were exercised.

Tests/harness added: `test/usage-access.test.ts` and `test/usage-settings-browser/` (isolated Next harness plus standalone browser runner). No application code was changed by student_tester.
