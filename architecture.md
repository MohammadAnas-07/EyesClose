# EyesClose: architecture

Last updated 2026-11-29.

## The one rule

Form answers and generated letters never leave the user's device. Everything below follows from that.

## The pieces

```
Browser (the whole product)                     Server (tiny, optional pieces only)
----------------------------                    -----------------------------------
React app (web/)                                Vercel functions (api/ -> server/src/), Mumbai
  - smart form (state in memory only)             - POST /api/waitlist (email + consent)   built
  - checklist built from content/ data            - POST /api/leave    (email, deletes)    built
  - letters built from content/ data              - POST feedback      (planned)
  - PDF made in the browser (pdf-lib)             - POST count         (planned)
Home page only: waitlist.js -> /api/waitlist    Postgres (Supabase, Mumbai)
                                                  - waitlist table (email, consent_at, created_at)
                                                No email service. No email is sent.
```

### Pages

- `/`: the landing page. Plain HTML and CSS (`web/index.html`). Its only script is our own `/menu.js`, which closes the
  phone menu after a link is tapped. It reads and sends nothing, and the menu works without it.
- `/help` and `/help/<slug>`: the harder situations pages. Plain HTML and CSS, no script. Built at build time from
  `content/help/*.json` into the shells in `web/help/`. A help file with a claim that lacks a source, a date or
  `verifiedBy` fails the build. Unknown `/help/...` paths get the 404 page.
- `/start` and anything under it: the app (`web/start/index.html`, React).
- `/data`: how we handle data. Plain HTML (`web/data/index.html`). It has not been checked by a professional yet.
- `/leave`, `/leave/done`, `/leave/check`, `/leave/error`: leave the waitlist. Plain HTML, no script. The form posts
  to `/api/leave`, which answers with a redirect (303) to one of the result pages, so it works without JavaScript.
- Anything else: `web/404.html`, with a 404 status.

Vite builds all four as separate entries. `vercel.json` rewrites `/start`, `/start/*` and `/data`; Vercel serves
`404.html` for unknown paths. `vite preview` copies these rules, so routing is tested locally
(`web/src/site.test.ts`).

### What runs in the browser

Everything the user sees and does: the form, the checklist, the letters, the PDFs and the share link.
Form state lives in React memory. It is not written to localStorage, IndexedDB or cookies. Closing the tab
clears it. (An opt-in "save on this device" may come later; see prd.md open question 3.)

### What runs on a server

Only small endpoints, and none of them touch case data:

- **Waitlist (built):** `POST /api/waitlist` takes JSON with exactly `email`, `consent` and `extra` (a
  honeypot people never see). `POST /api/leave` takes a plain form with only `email` and deletes the row. Both
  accept same-origin requests only (`Sec-Fetch-Site: same-origin`, or an exact `Origin` match; `Origin: null` is
  refused), 1 KB bodies, and give the same answer whether or not the address is on the list. Rate limits are in
  memory per server instance: 10 tries per caller per 10 minutes (shared by both), and one real write per address
  per 10 minutes. These reset on a cold start, so the database also enforces a hard cap of 5,000 rows and 500 new
  rows per UTC day (docs/database.md). Callers are keyed by Vercel's `x-real-ip`, hashed with a random salt made at start-up; no IP is
  stored. Logs hold only a database error code, never an address. The only outbound connection is to Postgres.
- **Feedback:** a short message and a consent flag. The form tells people not to type personal details.
- **Counter:** an event name such as `checklist_downloaded`. No answers, no user id, no cookie, no IP stored.

The server package (`server/`) is plain TypeScript functions, unit tested with plain `Request` objects, and
re-exported as Vercel functions from `api/`.

## How PDFs are made

- Library: **pdf-lib** (recommended, see prd.md open question 4). It runs in the browser, needs no server and
  no canvas, and the standard Helvetica font is built in, so no font file is downloaded. English text only,
  which the standard font covers.
- The library is loaded with a dynamic `import()` only when the user taps "Download", so the first page stays light.
- Page size A4, margins 20mm, black text on white, normal letter spacing, 11 to 12pt body text.
- Letters include blank lines (for example `Account number: ________________`) for details the user writes by hand.
- **Latin letters only in name fields.** Helvetica (WinAnsi encoding) cannot draw Devanagari or other scripts,
  and pdf-lib throws an error on characters it cannot encode. So name fields allow only `A-Z`, `a-z`, space,
  `.`, `-` and `'` (pattern `^[A-Za-z .'-]+$`). Validation runs on input and again right before the PDF is built,
  so the PDF step never sees an unsupported character. The friendly message is:
  "Please type the name using English letters (A to Z) only. For example: Sunita Sharma." (See prd.md.)
- Fallback: every letter is also a print-friendly HTML page (`@media print`), so a phone's own
  "Print / Save as PDF" works if pdf-lib fails.

## How letter and checklist content is stored

- Content lives in `content/` as JSON files, one item per file, reviewed through pull requests.
- Each item has `id`, `version`, `source` (official URL), `lastChecked` (date), and `verifiedBy`
  (reviewer, or `null`). See content/README.md.
- A schema check runs in CI so no item can be merged without a source and date.
- The app shows "Not yet checked by a professional" on any item where `verifiedBy` is `null`.
- Content is bundled into the app at build time, so it works offline and no request reveals which
  institutions a user picked.

## How we prove "nothing leaves your phone"

1. **Strict Content-Security-Policy** (set in `vercel.json`): `default-src 'none'`, then only `'self'` for
   scripts, styles, fonts and `connect-src`, `img-src 'self' data:`, Trusted Types required, `form-action 'none'`,
   `frame-ancestors 'none'`, no inline scripts, no third-party origins. `vite preview` sends the same headers, so
   the policy is tested locally. `web/src/csp.test.ts` fails if it is loosened. PDF downloads use a `blob:` link,
   which the CSP does not need to allow.
   A third-party script cannot load, and the page cannot send data to any other site.
   One exception, on `/leave` only: `form-action 'self'`, so its plain form can post to our own `/api/leave`
   without JavaScript. Every other page keeps `form-action 'none'`. `vercel.json` gives `/leave*` its own CSP rule
   and every other path the strict one, so the two never overlap; `csp.test.ts` pins both.
2. **No third-party scripts at all.** No tag managers, session recording, chat widgets or ad pixels.
   Fonts are self-hosted.
3. **No analytics that can see answers.** Only the first-party counter, which takes an event name from a fixed list.
4. **Code rule:** code in the form, letter and help folders, and the plain page scripts, may not call `fetch`,
   `XMLHttpRequest`, `navigator.sendBeacon`, `WebSocket` or `EventSource`. An ESLint rule enforces this. One file
   is excepted, for `fetch` only: `web/public/waitlist.js`, which posts to our own `/api/waitlist`.
   `web/src/network-rule.test.ts` fails if the exception grows, if app code uses that file, or if its payload
   gains a field.
5. **Network test:** an end-to-end test fills the form with marker values, generates a PDF, and checks every
   network request. It fails if any request carries a marker value or goes to another origin. See docs/test.md.
6. **Plain words on screen:** "Your answers stay on your phone. Nothing is sent to us." Anyone can check with
   the browser's network tab.
7. **Error monitoring (later):** if Sentry is ever added, it must not capture form values, breadcrumbs of
   inputs, or session replays. That setup waits for its own chunk.

## Offline

Recommended (prd.md open question 8): a service worker caches the app shell, content and the PDF library
after the first visit. Then the form, checklist and letters work with no network.

## Local development

- `npm run dev` starts the web app.
- `npm run db:up` starts local Postgres (only needed for the database tests and the waitlist). See docs/database.md.
- See docs/build.md.
