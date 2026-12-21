# Tester report: feature/146-orbit-only-4b (#146 PR 4b)

7 bugs found. All are minor and none is a blocker. Three of them come from this PR's changes (1, 5a, 6). The rest were already there before this PR but break checklist items 14, 16 or 19, or are outside 4b's files.

- **Commit tested:** `d64664d` in `/home/user/Orbit-AI-4b`. Dev server ran on port 3047 through `safe-env.sh` against local Supabase at `127.0.0.1:54321`, with `LIVE_MODELS=off`.
- **Live model calls:** none. Every reply was a demo reply.
- **Accounts:** two synthetic accounts.
  - `orbitonly4b-a@example.test` was seeded with Wikipedia installed, one personal skill, 3 memories and one course (`PSYC 1000 - Intro to Psychology`).
  - `orbitonly4b-b@example.test` had no seed data.
- **Browser:** headless Chromium (Playwright), run by scripts outside the repo in `/tmp/claude-0/s/782726663303/scratchpad/pr4b/`. Screenshots are in `.../pr4b/shots/`. No real phone was used.
- **Sizes and themes:** 375×812 (touch) and 1280×800, light and dark. Chat text size Large was checked on the Plugins page and in Settings. The default chat is ChatGPT, so the `openai` provider theme is what students see on these screens.

## Bugs

### 1. Billing says "Both plans include…" while the second plan is hidden (minor, from this PR)
- **Where:** Settings > Billing, both sizes. `components/settings-dialog.tsx` ~line 412.
- **Steps:**
  1. Sign in as A.
  2. Open Settings > Billing.
- **Expected:** with the details section closed, the visible text makes sense on its own.
- **Actual:** the only plan shown is "ORBIT STUDENT CAD $30 / month", and the next line says "Both plans include CAD $20 converted to USD in usage each month." The Regular plan that "both" refers to is inside the closed "Yearly and Regular prices" section.
- The numbers are the same as before and come from `ECONOMICS`: $324/year ($27/month), Regular $40/month or $432/year, $20 allowance, 7-day trial with USD $3. "Coming soon" is disabled with the title "Payments aren't turned on yet", and the Payments row says "you won't be charged".

### 2. Settings > Courses lists folders, and its empty state points to a button that isn't in the sidebar (minor; checklist item 14 not met; the text predates this PR)
- **Where:** Settings > Courses, both sizes. `components/settings-dialog.tsx:519`. The list comes from `projects[provider]` in `app/chat/chat-app.tsx:1425`.
- **Steps:**
  1. Sign in as A, who has the course "PSYC 1000" in the sidebar.
  2. Open Settings > Courses. It says: `No courses in ChatGPT yet. Create one with "New course" in the sidebar.`
  3. Close Settings. Click sidebar > Folders > New folder, enter "Study group — Économie 🌍" and create it.
  4. Open Settings > Courses again.
- **Expected:** the tab lists the student's courses, and the sentence points to a control that makes one appear here.
- **Actual:**
  - The sidebar has no "New course" button; "New course" is inside the Courses hub.
  - A course made with "New course" never appears in this tab.
  - After step 3 the tab lists the folder "Study group — Économie 🌍", and its Edit button opens **"Folder settings"**.
  - So the heading "Course instructions" and the empty-state sentence are both wrong for a student.
- **What this PR changed here:** the Edit button is 63×44 with the name "Edit Study group — Économie 🌍". That part works.

### 3. Phone Settings strip: Tab moves focus onto tabs that are mostly off-screen (minor, keyboard)
- **Where:** Settings at 375×812, the sideways section strip (`settings-dialog.tsx` ~line 221).
- **Steps:**
  1. At 375 wide, open Settings. Focus starts in Search.
  2. Press Tab 5 times.
- **Expected:** the focused tab scrolls fully into view.
- **Actual:**
  - Focus lands on "Usage", but only 23 of its 100 px are visible and the strip doesn't scroll (`scrollLeft=0`). The focus ring is cut off at the screen edge (screenshot `shots/strip-kbd-usage.png`).
  - "Memory" has the same problem (22 of 114 px visible), and "Import AI data" shows 126 of 157 px.
  - Chrome only scrolls a focused element into view when it is completely hidden, so tabs that are partly visible stay cut off.
  - Pressing Enter does fix it: the new `scrollIntoView` effect brings the current tab into view (`scrollLeft=76`).
  - Touch is fine: a drag scrolls the strip (0 → 318 px) and a tap selects the tab.
- **Suggested fix:** scroll on focus too, not only when the current tab changes.

### 4. Focus doesn't go back to the opening control on close (minor; checklist item 16; the close code wasn't changed by this PR)
Each case below was measured as the focused element right after closing.
- **Plugin sheets:** closing with ✕ or by tapping or clicking outside puts focus on `BODY`. Escape does return focus to the row or the Soon button.
- **Settings:** Escape, ✕ and outside click all put focus on `BODY` at both sizes. The control that opened it is a menu item in the account menu, which has already closed.
- **Composer dialogs:** Tools > Add from apps > GitHub, Zotero and YouTube put focus on `BODY` after Escape.
- **These do return focus:** Search chats (to "Search chats"), Archived chats (to "Archived chats"), New folder (to "New folder"), and the Add menu (to Add).
- **Steps for the sheet case:**
  1. Open Plugins.
  2. Tap Gmail's "Soon".
  3. Tap the backdrop (or press ✕).
  4. The next Tab starts from the top of the page.

### 5. Text under 4.5:1 contrast in the ChatGPT theme (minor; checklist item 19)
In the `openai` theme `--ink-subtle` is `#8f8f8f`. Ratios measured from computed styles:

| Where | Text | Light | Dark |
|---|---|---|---|
| **a. Plugins > Add menu, first item (new in this PR)** | "Write instructions in your own words" | **2.74:1** | **3.52:1** |
| Add menu, second item | "A SKILL.md or .txt file" | 3.23:1 | 4.08:1 |
| Every plugin sheet | "Try asking" heading and the permissions line ("… Your sign-in stays in this browser.") | 3.23:1 | 4.08:1 |
| Archived chats | "No archived chats." | 3.23:1 | |
| GitHub dialog | "Public repositories work without signing…" | 3.23:1 | |
| Zotero dialog | "read-only" | 2.94:1 | |
| YouTube dialog | "Only Gemini can watch videos…" | 3.23:1 | |

- **Why 5a is new:** the menu now focuses its first item when it opens, and the new `focus:bg-surface-300` puts that item's hint on `#ececec`.
- **What's older:** everything after 5a is the provider-theme `ink-subtle` problem that the #138 checklists already noted.
- **What passes:** the Plugins page itself, the Soon buttons and all of Settings. For example, Soon is `#5d5d5d` on white in light and `#b4b4b4` on `#212121` in dark, both well above 4.5:1.

### 6. "Yearly and Regular prices" and "How your budget works" no longer look tappable (minor, from this PR)
- **Where:** Settings > Billing, and Settings > Usage when the meter is shown.
- **Cause:** the PR added `flex` to both `<summary>` elements. In Chrome that removes the disclosure triangle, so the closed section reads as a plain grey line with nothing to show it opens (screenshot `shots/settings-Billing-375-light-a.png`).
- **What still works:** tapping, Enter and Space all open and close it, and it is 293×44.
- **Suggested fix:** keep a visible chevron or marker.

### 7. One "Western" is left in the composer's app list (minor; outside 4b's files)
- **Where:** `app/chat/chat-app.tsx:697`, in the OneDrive entry under Tools > Add from apps: `hint: "Western or personal files"`.
- **When students see it:** right now the row says "Coming soon" because Microsoft sign-in isn't set up. Once it is, every student will see "Western".
- **Scope:** that file belongs to PR 3, so 4b can't change it. It should be fixed in PR 3 or a later PR.
- **What 4b fixed:** the Outlook and OneDrive rows and sheets on the Plugins page no longer say "Western", and neither does any other text on that page.

## Things I noticed (not counted as bugs in 4b)
- **Phone controls 4b didn't change that are under 44 px** (checklist item 21 only covers changed controls):
  - plugin sheet "Use in chats" toggle 36×20, Uninstall 66×24, and the Disconnect text link;
  - Billing "Coming soon" 138×40 (disabled);
  - New folder dialog Cancel 85×40;
  - sidebar "New folder" icon 28×28.
- **Accented search:** "WIKIPÉDIA" or "Wikipédia" finds nothing ("No plugins found"); "wiki" works.
- **Duplicate skill uploads:** uploading the same SKILL.md again makes another copy of "Résumé helper ✍️" without any warning. A ended up with three.
- **Another student's memory ID:** account B calling `DELETE /api/memories/<A's memory id>` gets `200 {ok:true}`. Nothing is deleted: A's memory was still there afterwards. "Not found" would be the clearer reply.
- **Back button:** the browser's Back from a plugin section view (for example Research) leaves Plugins for the chat. This is the known, still-open PLUGINS-7.
- **Demo mode Usage:** Usage shows "Usage limits · Demo mode / Replies are sample answers right now, so nothing is used." with no meter. So I couldn't check the meter, trial end or "How your budget works" text live. Nothing on the tab says "unlimited".

## Results by flow

| # | Flow | 375 | 1280 | Notes |
|---|---|---|---|---|
| 1 | Add menu: Escape closes and focuses Add | pass | pass | Focus goes to "Add" and `aria-expanded` becomes false |
| 1 | Add menu: tap or click outside closes | pass | pass | Mouse leave no longer closes it |
| 1 | Add menu: Tab out closes | pass | pass | Tab, Tab moves to Search plugins; Shift+Tab, Shift+Tab moves to Connections. Shift+Tab onto Add keeps it open, which is right because Add is inside the menu's area |
| 1 | Add menu: keyboard | pass | pass | Enter or Space opens it and the first item gets focus. Up, Down, Home and End work and wrap. Double-clicking Add opens and closes it |
| 1 | Create skill, Upload skill | pass | pass | The file picker accepts `.md,.txt`. A valid SKILL.md shows "Added “Résumé helper ✍️”". A .txt with no name says "That file isn't a skill (needs a name and instructions)." So does a 400 KB random .txt |
| 2 | Soon on Gmail, Outlook, Notion, Wolfram and the rest (13 buttons) | 73×44 | 73×44 | 16px. Names like "Gmail isn't available yet — see details". Each opens the Coming soon sheet |
| 3 | GitHub sheet | pass | pass | "Public repositories" appears exactly once ("Public repositories already work. Signing in to GitHub isn't set up on this server yet.") |
| 4 | Outlook and OneDrive rows and sheets | pass | pass | No "Western". Outlook: "school or work Microsoft accounts". OneDrive: "school, work or personal" |
| 5 | Every action in the PR table | pass | pass | See the next table |
| 5 | Failed save while offline | pass | pass | See the next table |
| 6 | Settings, every tab | pass | pass | See the Settings table |
| 7 | Dialogs | pass | pass | See the Dialogs table (focus return: bug 4) |
| 8 | Signed out | pass | pass | See "Access and isolation" |

### Plugin and skill actions (A, 375 dark and 1280 light)

| Action | Result |
|---|---|
| Plugins and Skills tabs | pass |
| Search: "wiki", "  github  " | pass |
| Search: "zzzz 🙃 é" | shows "No plugins found / Try another name, like GitHub or Gmail." |
| Search: 500 characters | no sideways scroll |
| Open a plugin; section view (Research) | pass |
| Connections (44×44) | the sheet lists every sign-in plugin. Connect is 98×44 and opens GitHub's sheet |
| Install with + (44×44) | shows "Crossref installed"; a double-click sends one PUT |
| Installed ✓ | pass |
| Install button in the arXiv sheet | pass, shows "arXiv installed" |
| Uninstall | pass, shows "Wikipedia uninstalled" |
| Use in chats, off and on | pass |
| Try asking | puts the prompt in the composer: "What does Wikipedia say about the Krebs cycle? Link the article." |
| Built-in skill (Flashcard maker): Install, Use in chats, Uninstall | pass |
| Personal skill: create | pass. Create is disabled when empty or only spaces. Emoji and accents are kept, and a long name is capped at 60 characters |
| Personal skill: edit and Save | pass, shows "Skill saved" |
| Personal skill: Delete | pass, shows "Skill deleted" |
| Close: ✕ (44×44), Escape, outside tap | all close the sheet |
| Busy lock (PUT delayed 3 s, then failed) | `aria-busy=true`; Uninstall, Install and the checkbox are disabled. Escape (twice) and an outside click don't close the sheet. ✕ does, and the failure then shows as a toast |
| Failed save: alert | "Couldn't save that change. Check your connection and try again." takes focus (`P role=alert`) |
| Failed save: retry | retrying after the network returns works and the alert goes away |
| Real offline: Use in chats | the toggle is undone and the alert takes focus |
| Real offline: Create skill | the text is kept |
| Back online: double-clicking Create skill | saves exactly one skill |
| Reload during a save | nothing is saved, and the screen matches the server |

### Settings, every tab (A unless noted)

| Tab | Result |
|---|---|
| **All tabs, 375** (light, dark, Large) | No sideways scroll on the page or in the dialog body; no text under 16px; 44 px tabs |
| **All tabs, 1280** (light, dark) | No sideways scroll; no contrast failures inside Settings |
| Strip, opened from "Usage & limits" | Usage is scrolled into view (`scrollLeft=76`). Keyboard focus: bug 3 |
| General | Theme Dark and Light (46×44), text size Large (71×44), width Wide (66×44), motion Reduced (94×44). Each one saves to `orbit.appearance` and is still set after a reload |
| Profile | Name "Zoë 🌸 Nguyễn", a long program name and long About text. Saving offline shows "Couldn't save. Try again." and keeps the form. Back online, a double-click on Save shows "Saved." and the server has the name. Save is 77×44 |
| Account | A long email wraps. Sign out (96×44) shows "Signing out…" and is disabled, then goes to `/login`. Afterwards localStorage only has `polar.app.v1` |
| Usage | "Loading…" shows briefly. Offline it shows "Couldn't load your usage. Try again" (Try again is 75×44). Back online, Try again loads it. The meter can't be seen in demo mode (see above) |
| Billing | Bugs 1 and 6. Numbers are unchanged, "Coming soon" is disabled, and Payments says you won't be charged |
| Privacy | fits |
| Memory | Add works with a 300-character accented memory, and Add is disabled for spaces. Delete is 73×44. "Delete all memories" (145×44): Cancel keeps all 3; Delete all leaves 0 on the server too. B sees "No memories yet." |
| Courses | Bug 2. Edit is 44 px tall and named "Edit <name>" |
| Import AI data | fits, 16px |
| Search | "zzz 😅" shows "No settings match “zzz 😅”."; "price" shows Billing |

### Dialogs (fit, ✕, Escape, focus)

| Dialog | 375 | 1280 | ✕ | Focus on open | Focus on close |
|---|---|---|---|---|---|
| Search chats | fits, no sideways scroll even with 200 characters typed | fits | 44×44 | search input | "Search chats" |
| Archived chats | fits | fits | 44×44 | ✕ | "Archived chats" |
| New folder / Folder settings | fits | fits | no ✕ (Cancel, Escape) | name input | "New folder" |
| GitHub (Tools > Add from apps) | fits | fits | 44×44 | ✕ | BODY (bug 4) |
| Zotero, YouTube | fit | fit | 44×44 | ✕ | BODY (bug 4) |
| OneDrive, Notion, mail | not reachable | not reachable | | | |
| Plugin sheets and Connections | 337 px wide, no sideways scroll | 620 px | 44×44 | ✕ | Escape: row; ✕ or outside: BODY (bug 4) |
| Settings | full screen | 1040 px | 44×44 phone, 36×36 desktop | Search | BODY (bug 4) |

- OneDrive, Notion and mail aren't reachable because they show "Coming soon" without sign-in keys.
- The folder dialog's "+ Add files" button that this PR enlarged appears in Folder settings.

### Access and isolation
- **Signed out:**
  - `/` returns 200 with the landing page and none of A's data.
  - `/chat` redirects (307) to `/login`.
  - These all return 401 `not_signed_in`: `GET /api/extensions`, `/api/usage`, `/api/profile` and `/api/courses`; `PUT /api/extensions`; `POST` and `DELETE /api/memories`; `PUT /api/profile`.
  - `GET /api/memories` returns 405 because that route has no GET; memories come through `/api/profile`.
- **Two accounts in one browser:**
  1. A signed out from Settings > Account.
  2. B signed in on the same browser.
  3. B saw none of A's plugins (the Installed area says "Nothing installed yet"), skills (Personal shows only "Create a skill"), memories, profile, folders or courses.
  4. B's Connections sheet showed only the default "Public access only" or "Coming soon" states.
- **B using A's IDs:**
  - `DELETE /api/memories/<A id>` returns 200 and changes nothing.
  - `PUT /api/extensions` to uninstall A's skill ID returns 200 and only affects B's own rows.
  - A's skill and memory were still there afterwards.

## Not checked
- **Real phones and Safari or Firefox:** only Chromium was used. Bug 3 is specific to how Chrome scrolls a focused element into view.
- **Usage meter, trial end and "How your budget works" text:** not visible in demo mode, and the reserve-and-settle wording needs a budget row or live models. Live model tests aren't allowed for #146.
- **Connected Google, Microsoft, Notion or GitHub accounts:** Connect and Disconnect for each sign-in type and the mail and OneDrive dialogs can't be reached without connector keys. Only GitHub's "public access" state and Zotero were checked.
- **Light text over the dark backdrop of a page that hasn't loaded yet:** not measured.

## Test files
None added or changed. The bugs above are copy, focus and contrast problems that are easier to check in a browser. Vitest here has no DOM, and Settings sets its tab in an effect, so these screens can't be rendered on a chosen tab in a unit test.

## Scratch (not committed)
- Scripts: `/tmp/claude-0/s/782726663303/scratchpad/pr4b/*.mjs`
- Screenshots: `/tmp/claude-0/s/782726663303/scratchpad/pr4b/shots/`
- Dev server log: `/tmp/claude-0/s/782726663303/scratchpad/pr4b/dev.log`

The dev server on port 3047 is stopped. The servers on 3003 and 3044 were not touched.

## Round 2 — 2026-12-21 — `1e6a5b1`

2 bugs found. Both are minor focus problems that the round 1 fix left partly unsolved. Everything else on the round 2 list passes.

- **Commit tested:** `1e6a5b1` (includes the merge `2eb7d70` of origin/main) in `/home/user/Orbit-AI-4b`. The dev server ran on port 3047 through `safe-env.sh`, against local Supabase at `127.0.0.1:54321`, with `LIVE_MODELS=off`. It is stopped now.
- **Live model calls:** none.
- **Accounts:** the same synthetic `orbitonly4b-a@example.test` and `orbitonly4b-b@example.test`. Plugins that the test installed on A were removed afterwards, so A again has only Wikipedia (enabled). One synthetic memory was added to A for the two-account check.
- **Browser:** headless Chromium (Playwright) at 375×812 (touch) and 1280×800, light and dark. Scripts are in `/tmp/claude-0/s/782726663303/scratchpad/pr4b/r2/` and screenshots in `.../r2/shots/`. Nothing from there is committed.

### Bug R2-1. Add > Create skill: closing the sheet puts focus on BODY (minor)
- **Where:** Plugins page at both sizes, light and dark. The sheet is opened from the Add menu's "Create skill" item, `components/plugins-page.tsx:145`. That item has already unmounted when the sheet's `rememberFocus` runs, so there is nothing to return to.
- **Steps:**
  1. Sign in as A and open Plugins.
  2. Press Add, then choose "Create skill".
  3. Close the sheet with ✕, Escape or a tap outside.
- **Expected:** focus goes back to Add, the control the student used.
- **Actual:** `document.activeElement` is `BODY` for all three ways of closing, and the next Tab starts from the top of the page.
- **For comparison:** the Skills > Personal "+ Create a skill" tile does return focus to the tile, including after a successful create.

### Bug R2-2. Phone: after Settings closes, focus sits on a button in the closed sidebar, off-screen (minor)
- **Where:** 375×812, light and dark.
- **Cause:**
  - `app/chat/chat-app.tsx:1574` and `:1578` close the sidebar before Settings opens.
  - `settingsFocusTarget` (`components/settings-dialog.tsx` ~line 70) then picks the first `[data-account-menu]` that has client rects.
  - The sidebar is slid off-screen rather than hidden, so its account button still has rects.
- **Steps:**
  1. At 375 wide, sign in as A.
  2. Tap Open menu, then the account button ("O orbitonly4b-a@example.test"), then Settings.
  3. Close Settings with Escape or ✕. There is nothing outside to tap, because Settings fills the phone screen (375×812).
- **Expected:** focus lands on a control the student can see, such as Open menu or the account button in a reopened sidebar.
- **Actual:**
  - Focus is on the account button at x = −276, which is completely off-screen. There is no visible focus ring (screenshot `r2/shots/settings-close-focus-375-light-kbd-esc.png`).
  - Tab then goes to Open menu, and Shift+Tab goes back to the hidden button.
  - Same result whether opened by tap or keyboard, in light and dark.
  - The sidebar's "Usage & limits" shortcut behaves the same way: after Escape, focus is on "Usage & limits" at x = −276.
- **Desktop 1280 passes:** Escape, ✕ and an outside click all land on "Account and settings" in the compact rail, in light and dark, by mouse and keyboard.
- **Related, older:** the closed phone sidebar stays in the Tab order.

### Round 2 results

| Check | 375 | 1280 | Notes |
|---|---|---|---|
| Plugin sheet from a row (Wikipedia), ✕ / Escape / outside | pass | pass | Returns to "Wikipedia settings" (light and dark) |
| Sheet from Soon (Gmail by keyboard, Notion by tap), ✕ / Escape / outside | pass | pass | Returns to "… isn't available yet — see details" |
| Sheet from the installed ✓ | pass | pass | Returns to "… installed — open settings" |
| + install | pass | pass | Usually opens no sheet. Focus moves to the ✓ that replaces +. Zotero's + opened its sheet, and ✕ returned focus to "Zotero installed — open settings" |
| Skill row (personal), ✕ / Escape / outside | pass | pass | Returns to the row |
| Connections, ✕ / Escape / outside | pass | pass | Returns to Connections |
| Sheet opened from Connections (GitHub "Connect"), ✕ / Escape / outside | pass | pass | Returns to Connections |
| Add > Create skill, ✕ / Escape / outside | **fail** | **fail** | BODY (bug R2-1) |
| Settings from account menu, Escape / ✕ / outside | **fail** (off-screen, bug R2-2) | pass | Outside click isn't possible on the phone (full screen) |
| Phone strip: Tab through every item, then Shift+Tab back | pass | n/a | All 10 items, from General to "Plugins & skills", are fully inside the strip when focused; `scrollLeft` goes from 0 to 862. Desktop list doesn't move |
| Billing > "Yearly and Regular prices" chevron | pass | pass | Visible chevron, turns 90° when open; tap/click, Enter and Space toggle it; 293×44 phone, 550×44 desktop; light and dark |
| Usage > "How your budget works" chevron | pass | pass | Demo mode shows no meter, so `/api/usage` was stubbed in the browser with `live: true`. Same chevron, toggle and 44 px results; no text under 4.5:1 |
| Billing text with the section closed | pass | pass | Visible: "Every paid plan includes CAD $20 converted to USD in usage each month. Free trial: 7 days with USD $3 total usage." No "Both plans". Inside: "Student yearly: CAD $324/year paid upfront (CAD $27/month), with the same monthly usage." and "Regular: CAD $40/month or CAD $432/year paid upfront." "Coming soon" is still disabled |
| Settings > Folders, empty (B) | pass | pass | Heading "Folder instructions". "No folders in ChatGPT yet. To add one, open Folders in the sidebar and choose New folder." |
| Settings > Folders, list (A) | pass | pass | "Study group — Économie 🌍 · No instructions · Edit" |
| Settings search | pass | pass | "course", "courses", "COURSE", "folder" and "Folders" all find Folders. No strip item is still called "Courses" |
| Profile note | pass | pass | "Every AI app uses this to fit answers to you. Folder and course instructions win if they say something different." |
| Add menu hint contrast (focused / at rest) | pass | pass | openai theme: light 5.57 / 6.58, dark 5.49 / 6.37. Default theme: light 7.38 / 8.15, dark 7.24 / 8.59. anthropic, google and xai are all 5.27 or higher |
| Account menu: Send feedback | pass | pass | Goes to `/feedback` |
| Account menu: Sign out | pass | pass | Goes to `/login`; localStorage keeps only `polar.app.v1` |
| Add menu dismissal | pass | pass | Escape (focus goes to Add), outside tap, Tab out, double-click |
| Soon buttons | pass | pass | All 13 are 73×44 |
| GitHub sheet | pass | pass | "public repositories" appears exactly once |
| "Western" | pass | pass | Not on the Plugins page, and not in the GitHub, Outlook or OneDrive sheets |
| Failed-save lock | pass | pass | `aria-busy`, 2 disabled controls, Escape and outside don't close the sheet. The alert takes focus. After ✕, focus returns to the row. Wikipedia stays enabled on the server |
| Settings sideways scroll | pass | pass | Every tab, light and dark |
| Signed out | pass | pass | `/chat` and `/plugins` return 307 to `/login`. These all return 401 `not_signed_in`: `GET`/`PUT /api/extensions`, `/api/usage`, `GET`/`PUT /api/profile`, `/api/courses`, `POST /api/memories` and `DELETE /api/memories/<id>` |
| Two accounts | pass | pass | B sees none of A's plugins, skills, memories, profile or folders. As B: `PATCH` and `DELETE /api/projects/<A's folder id>` return 404 `not_found`; `DELETE /api/memories/<A's id>` returns 200 (known from round 1); `PUT` uninstall of A's skill id returns 200 but only touches B's rows. A's folder, memory and skill were all still there afterwards |

**Seen, not counted:** the account menu items (Settings, Send feedback, Sign out) are 40 px tall. This PR didn't change them.

**Not checked:** real phones, Safari and Firefox; connected sign-in accounts; the live usage meter (it was stubbed).

**Test files:** none added or changed. Both bugs depend on what is focused and where it sits on screen, which needs a real DOM. Vitest here has no DOM, and the fix could take more than one form (focus Add, focus Open menu, or reopen the sidebar), so a unit test would fix one implementation in place.

## Round 3 — 2026-12-21 — `cccbc91`

1 bug found. It is minor, it was there before this PR, and it is already deferred to #145. Both round 2 bugs (R2-1 and R2-2) are fixed. Everything else on the round 3 list passes.

- **Commit tested:** `cccbc91` in `/home/user/Orbit-AI-4b`. It includes the merge `594b005` of origin/main `d2607f7` (PR 3).
  - origin/main has since moved to `b14eb5a` (#145 PR 4), which is not merged into this branch yet.
  - `git diff origin/main...HEAD` lists the same 18 files as before. None of them is `app/chat/chat-app.tsx` or `components/orbit-chat.tsx`.
- **Server:** port 3047, started through `safe-env.sh`, against local Supabase, with `LIVE_MODELS=off`. It is stopped now.
- **Live model calls:** none.
- **Accounts:** `orbitonly4b-a@example.test` and `orbitonly4b-b@example.test`. A ends as it started: Wikipedia is enabled, with the same 4 skills and 1 memory. The test skill created through the tile was deleted again.
- **Browser:** headless Chromium (Playwright) at 375×812 (touch) and 1280×800, light and dark.
  - Scripts are in `/tmp/claude-0/s/782726663303/scratchpad/pr4b/r3/` and screenshots in `.../r3/shots/`. Nothing from there is committed.
- **Unit tests:** `npx vitest run components/settings-dialog.test.tsx components/plugins-page.simplify.test.tsx` passed 27 of 27.

### Bug R3-1. Phone: Shift+Tab from "Open menu" goes to the account button in the closed sidebar, off-screen (minor, pre-existing, out of 4b scope)
- **Where:** 375×812, light and dark. The DOM order in `app/chat/chat-app.tsx` (sidebar `aside` at ~1492) and `components/orbit-chat.tsx` (sidebar, account at ~425) puts the slid-away sidebar before the top bar. The sidebar is still in the Tab order. This is the round 2 "Related, older" note, which the reviewer agreed to leave for #145 (PR 3's R4-1).
- **Steps:**
  1. At 375 wide, sign in as A. Switch to ChatGPT, or stay on Orbit.
  2. Tap Open menu, then the account button, then Settings. Or, on either screen, tap Open menu, then "Usage & limits".
  3. Press Escape, or tap ✕.
  4. Press Shift+Tab.
- **Expected:** focus moves to a control the student can see.
- **Actual:**
  - Step 3 is now right: focus lands on the visible "Open menu" button (16,15), with a 2 px ring.
  - Step 4 then moves focus to "O orbitonly4b-a@example.test" at x = −276, with no visible focus. Tab brings it back to Open menu.
  - This does not happen on the Orbit screen's account menu path: there, Settings leaves the Orbit sidebar open, so focus returns to the visible account button, and Shift+Tab goes to the visible "Usage & limits".
- **This PR adds nothing new here.** Fixing it needs the sidebar files from PR 3 and #145.

### Round 3 results

| Check | 375 | 1280 | Notes |
|---|---|---|---|
| Settings from the account menu: Escape and ✕, by pointer and by keyboard (phone); also an outside click (desktop) | pass | pass | Light and dark, on the Orbit and ChatGPT screens. Phone ChatGPT lands on "Open menu" (16,15). Phone Orbit lands on the account button (12,752) in the Orbit sidebar, which stays open. Desktop lands on "Account and settings" (18,744) every time |
| Settings from "Usage & limits": Escape and ✕, by pointer and by keyboard (phone); also an outside click (desktop) | pass | pass | Phone lands on "Open menu" (16,15) on both screens. Desktop lands on "Usage & limits" (88,748) |
| Focus ring after closing Settings | pass | pass | After keyboard use and after Escape, `:focus-visible` gives a 2 px outline: light `rgb(21,87,224)` or `rgb(13,13,13)` in the openai theme; dark `rgb(77,163,255)` or `rgb(236,236,236)`. A pointer tap on ✕ shows no ring, which is normal `:focus-visible` behaviour |
| Shift+Tab right after closing Settings | **fail** (R3-1, pre-existing) | pass | On the phone, Orbit's account menu path is fine (goes to "Usage & limits", visible). The other phone paths go to the hidden account button |
| Add > Create skill, close by ✕, Escape and outside tap | pass | pass | Focus goes to Add every time, by pointer and by keyboard, in light and dark. With the keyboard, `:focus-visible` is on for ✕ and Escape. R2-1 is fixed |
| "+ Create a skill" tile | pass | pass | Escape, ✕ and a successful create all return focus to the tile |
| Plugin, Soon, ✓, skill row and Connections sheets | pass | pass | Each returns to its own opener. A sheet opened from Connections (GitHub "Connect") returns to Connections |
| Busy lock | pass | pass | `aria-busy`, 2 disabled controls, and Escape and outside tap don't close the sheet. "Couldn't save that change. Check your connection and try again." takes focus. After ✕, focus is on "Wikipedia settings". Wikipedia is still enabled on the server |
| Orbit opens by default | pass | pass | `/` shows Orbit with one "Tools" button (phone 87×36 at 33,533) and "Ask Orbit anything" |
| Settings and Plugins from the Orbit screen, and back | pass | pass | Settings opens from Orbit. Settings > "Plugins & skills" closes Settings and shows Plugins with no sideways scroll. Desktop: the rail's "Orbit" button goes back to Orbit. Phone: browser Back, or Open menu > New chat > "Orbit mode", goes back to Orbit |
| Settings > Folders | pass | pass | A: "Folder instructions :: Study group — Économie 🌍 No instructions Edit". B: "No folders in ChatGPT yet. …". Searches for course, courses, COURSE, folder and Folders all find Folders. No item is called "Courses" |
| Billing text | pass | pass | With the section closed, it is the same as round 2. Open: the Student yearly and Regular lines. "Coming soon" is still there |
| Chevrons | pass | pass | 293×44 on the phone. Turns 90° when open. Tap, Space and Enter all work |
| Contrast | pass | pass | Add menu hint ≥ 5.27:1, focused and at rest, in all 5 themes, light and dark. No Folders or Billing text is under 4.5:1 |
| Sideways scroll | pass | pass | No sideways scroll on any Settings tab, the Plugins page, or the Orbit screen |
| Account menu | pass | pass | Send feedback goes to `/feedback`. Sign out goes to `/login`, and localStorage keeps only `polar.app.v1` |
| Signed out | pass | pass | `/chat` and `/plugins` return 307 to `/login`. `/` is the public landing page and shows no account data. These all return 401 `not_signed_in`: `GET`/`PUT /api/extensions`, `/api/usage`, `GET`/`PUT /api/profile`, `/api/courses`, `GET /api/projects`, `PATCH /api/projects/<id>`, `POST /api/memories` and `DELETE /api/memories/<id>` |
| Two accounts | pass | pass | B sees none of A's plugins, skills, memories, profile or folders, in the UI or through the API. As B: `PATCH` and `DELETE /api/projects/<A's id>` return 404 `not_found`. `DELETE /api/memories/<A's id>` returns 200 (known from round 1). `PUT` uninstall of A's skill id returns 200 and changes nothing of A's. A's folder, memory and skill were all still there afterwards |

**Seen, not counted (not this PR's files):**
- On the phone, the Plugins page has no app switcher. Getting back to Orbit takes Back, or Open menu > New chat > "Orbit mode".
- On the phone, the account menu's Settings closes the sidebar on the ChatGPT screen but not on the Orbit screen (`chat-app.tsx:1483`). "Usage & limits" closes it on both screens.
- The Tools button is 36 px tall, and the account menu items are 40 px.

**Not checked:** real phones, Safari and Firefox; the live usage meter; a merge with origin/main `b14eb5a`.

**Test files:** none added or changed. The one bug is outside this PR's files and needs a real DOM to show.
