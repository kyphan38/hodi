# hodi Technical Guide

Architecture, offline sync, security rules, Cloud Functions, and contributor notes for `hodi`. For the product overview and Quick Start, see [`../README.md`](../README.md).

## Related docs

- [`roadmap/ROADMAP.md`](../roadmap/ROADMAP.md) - core invariants, data model, and design decisions.
- [`src/app/(main)/guide/page.tsx`](<../src/app/(main)/guide/page.tsx>) - in-app plain-English user guide (`/guide/`).
- [`docs/plans/done/`](plans/done/) - completed implementation plans (history only; code wins when they differ).

## What is different from server-rendered apps

Unlike apps with Next.js API routes and server-side session guards, `hodi` ships as a static site. The browser talks directly to Firestore, and Cloud Functions exist only for AI calls that require `GEMINI_API_KEY`.

- **Static export (`output: 'export'`):** Routes that take a date or period use query strings (`/day/?d=2026-10-04`, `/review/?p=2026-W40`, `/print/?y=2026`) with `trailingSlash: true` and `skipTrailingSlashRedirect: true` in `next.config.ts`. Hosting redirects live in `vercel.json` so `/__/auth/handler` stays untouched for Firebase sign-in.
- **Client-only sign-in:** No session cookie, no `firebase-admin`, no server middleware in the Next.js app. Firebase Auth stores the session in IndexedDB without a popup/redirect resolver on load, so opening the app avoids loading the Google iframe until a sign-in click occurs. `hodi.uid` in `localStorage` renders the writing screen right away.
- **Same-domain auth proxy:** On production HTTPS hosts, `resolveAuthDomain()` in `src/lib/firebase-client.ts` uses the app's own domain so Safari on iPhone and iPad does not block cross-site sign-in storage. `vercel.json` proxies `/__/auth/*` to `<project-id>.firebaseapp.com`.
- **Service worker caching:** `public/sw.js` configures the shared `public/sw-core.js` worker (`version: "hodi-v2"`). Precached app routes are served stale-while-revalidate so pages open immediately on poor connections, `/_next/static/` and `/icons/` are cache-first, and `/__/` is skipped. Journal data never comes from the service worker; it lives in Firestore's persistent cache.
- **Paper UI & privacy:** One neutral-gray background (`#fafafa` light, `#111111` dark), system font stack only, no web fonts, no cards, no tab bar. The top bar fades while typing (`opacity: 0.12`). `html.veiled` blurs the screen when the app is hidden, and Settings offers an optional device-only passkey lock (Face ID / Touch ID after 5 minutes away).

## Routes

| Route | Purpose |
|---|---|
| `/` | Today's page: block editor, prompt picker, voice input, review invites, arrived letters, On this day |
| `/days/` | Search bar, sealed/opened letters, 12-month heatmap (zoomable to monthly calendar), timeline |
| `/day/?d=YYYY-MM-DD` | Past day read view (or block editor via `edit` / `⌘E`, opens straight in edit when blank) |
| `/review/?p=<period>` | Weekly (`YYYY-Www`), monthly (`YYYY-MM`), or yearly (`YYYY`) review with folded period pages |
| `/insight/` | Optional AI screen: range analysis, talk, kept lessons, meaning search, theme over time, year summary |
| `/print/?y=YYYY` | Printable year-as-a-book view (cover, months, entries, reviews; Save as PDF) |
| `/settings/` | Theme, text size, daily question toggle, typewriter mode, custom questions, AI toggle/language, lock, export `.md`, sign out |
| `/guide/` | In-app user guide |
| `/login/` | Google Sign-In screen |

## Day boundary (04:00)

A `hodi` day runs from `04:00` to `04:00` device local time. Writing at `01:00` still belongs to the previous day's page. Every calculation of "today" goes through `dayOf()` in `src/shared/day/day.ts` (never UTC `toISOString().slice(0, 10)`). Leaving the app open past `04:00` switches to the new page when returning to the tab, or after 10 minutes without typing.

## Offline storage and merge design

`src/hooks/usePage.ts` runs three layers so typed words are never lost:

1. **Immediate draft (`src/lib/draft.ts`):** every keystroke writes synchronously to `localStorage`, keyed by `{uid}/{collection}/{id}`. Synced drafts from other pages are pruned on write; unsynced drafts remain until confirmed.
2. **Debounced Firestore write (`src/lib/pages.ts`):** roughly 1 second after typing pauses, `setDoc` writes to Firestore. Offline, writes sit in `persistentLocalCache` (multi-tab) and sync on reconnect.
3. **Flush on leave (`src/hooks/useSaveOnLeave.ts`):** hiding the tab, leaving the page, or unmounting flushes any pending write.

No write happens before the first server snapshot arrives (`fromCache === false`), preventing a stale cache copy from replacing newer text saved on another device. If the remote document changes while local unsaved text exists, `mergeTexts()` (`src/lib/page-data.ts`) keeps both versions instead of overwriting either side: if one contains the other it keeps the longer text, otherwise remote comes first followed by a blank line and local.

The small status dot in the corner shows sync state from Firestore snapshot metadata (`hasPendingWrites`): hollow means on this device, filled means synced to the cloud. Signing out clears `localStorage` drafts and terminates/clears Firestore IndexedDB persistence.

## Plain-text block format

Each day stays a single plain-text Firestore document so export, search, heatmap, and word counts work with zero extra schema. `src/lib/blocks.ts` parses and serializes blocks separated by blank lines:

```text
· 08:10
› What drained you today?
Long meeting, tired.

· 21:40
A good cup of coffee.
```

Time stamps (`· HH:MM`) and question lines (`› ...`) render faintly while reading, are excluded from word counts, and are skipped when choosing a day's first line in the timeline. `parseBlocks(serializeBlocks(x))` round-trips exact text, including trailing blank lines while typing.

## Firestore data model & read budget

All user data sits under `users/{uid}/` in database `(default)` (`asia-southeast1`):

| Collection | Doc ID | Writer | Notes |
|---|---|---|---|
| `entries` | `YYYY-MM-DD` | Client | One page per day (`date`, `md`, `text`, `words`, `prompt`, timestamps) |
| `reviews` | `YYYY-Www`, `YYYY-MM`, `YYYY` | Client | Weekly, monthly, and yearly reviews |
| `letters` | Auto ID | Client | Letters to the future (`openOn`, `openedAt`); sealed until `openOn` |
| `questions` | Auto ID | Client | User's own prompts; removing archives them |
| `lessons` | Auto ID | Client | Steps kept from AI advice; archived, never deleted |
| `aiNotes`, `aiChats`, `intentions`, `meta`, `yearSums` | Various | Cloud Functions | Read-only from the browser |
| `aiUsage/{YYYY-MM}` | Month | Cloud Functions | Token/cost tracking; blocked from client reads/writes |

Firestore vector index in `firestore.indexes.json` indexes `embedding` (768 dimensions, flat) on the `chunks` collection group for semantic search and theme-over-time queries.

Read budget:

| Action | Reads |
|---|---|
| Open Today | 1 document (`users/{uid}/entries/{today}`), served from cache first |
| Any session across app pages | One listener each on `entries`, `reviews`, and `lessons` in `JournalContext` |

At roughly 365 entry docs per year, normal usage stays far below the 50k reads/day free tier.

## Security rules

`firestore.rules` is generated from `firestore.rules.template` and gitignored so the owner's email never sits in the repository. Rules check three things:

- **Email + verified flag + UID:** `request.auth.token.email == '__ALLOWED_USER_EMAIL__'`, `email_verified == true`, and `request.auth.uid == uid`. Another Google account signing in to the same project cannot read or write anything, even under its own UID.
- **No deletes (`allow delete: if false`):** entries, reviews, letters, questions, and lessons are never deleted from the client; removable items are archived.
- **Strict field validation:** `hasOnly(...)` allowlists fields, ID patterns, string lengths (200k chars for pages, 20k for letters, 300 for prompts/questions, 2k for lessons), and integer timestamps. AI collections are read-only for the client and written exclusively by Cloud Functions via Admin SDK.

## Cloud Functions (AI)

AI is off by default in Settings. When enabled, callable functions in `functions/src/` (`asia-southeast1`, Node.js 24, `maxInstances: 2`) hold `GEMINI_API_KEY` and enforce the same `ALLOWED_USER_EMAIL` guard:

- `functions/src/index.ts`: `ping`, `daily` (question pick + promise follow-up), `search` (vector search), `analyze` (range analysis, 300s timeout, 512MiB), `talk`.
- `functions/src/more.ts`: `transcribe` (voice-to-text, works even with AI off), `yearSummary` (300s, 512MiB), `theme` (theme over time), `lessonFor` (closest kept lesson after `done`).
- Default models in `functions/src/shared.ts`: `gemini-3.8-flash` (`GEMINI_MODEL`) for most calls, and `gemini-helium` (`GEMINI_MODEL_ANALYZE`) for `analyze` and `yearSummary`. Errors never log journal text.

## Keyboard shortcuts

On Windows, `Ctrl` works like `⌘`.

| Key | Where | Does |
|---|---|---|
| `⌘S` | Any editor | Saves now instead of browser Save Page |
| `⌘Enter` | Today, editing a past day | Closes the current block and shows the next prompt |
| `⌘E` | Past day | Toggles edit and read mode |
| `←` / `→` | Past day (reading) | Previous / next written day (swipe on iPhone) |
| `/` | Anywhere | Focuses search on `/days/` |
| `Esc` | Editor / search / elsewhere | Leaves editor, clears search, or returns to Today |

## Production setup

1. Create a Firebase project with Authentication (Google enabled) and Firestore `(default)` in `asia-southeast1`.
2. Add your hosting domain under Authentication > Settings > Authorized domains.
3. Copy `.env.example` to `.env.local` and fill the `NEXT_PUBLIC_FIREBASE_*` values, `NEXT_PUBLIC_ALLOWED_USER_EMAIL`, and `ALLOWED_USER_EMAIL`.
4. Generate and deploy rules and indexes: `npm run rules && firebase deploy --only firestore`.
5. For AI and voice transcription, set the secret (`firebase functions:secrets:set GEMINI_API_KEY`), configure `ALLOWED_USER_EMAIL` for Functions, and deploy with `firebase deploy --only functions`.
6. Deploy the static site (for example, Vercel) with the `NEXT_PUBLIC_*` environment variables and update the Firebase Hosting auth proxy destination in `vercel.json` to match `<project-id>.firebaseapp.com`.

## Commands

```bash
npm install
npm run dev                  # dev server (requires .env.local)
npm run emu                  # auth + firestore + functions emulators (needs Java 21)
npm run dev:emu              # app against local emulators
npm test                     # node:test unit tests (TZ=Asia/Ho_Chi_Minh)
npm run test:rules           # rules verification script
npm run typecheck            # next typegen + tsc --noEmit
npm run fn:typecheck         # Cloud Functions typecheck
npm run lint                 # ESLint
npm run check                # typecheck + lint + test
npm run build                # static export into out/
npm run rules                # build firestore.rules from template
npm run fn:env               # generate functions env for emulator
npm run icons                # regenerate PNG icons from public/branding/hodi-icon.svg
node scripts/seed-emu.mjs <uid>   # seed ~1 year of sample pages in the emulator only
```

## Common gotchas

- **Java 21 required:** `firebase-tools` emulators fail on Java 17. Prefix with `PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH` when needed.
- **Emulator sign-in skips Google popup:** `dev:emu` signs in with an unsigned fake Google credential for the allowed email because test browsers often block cross-origin popup/redirect iframes.
- **`firestore.rules` is generated:** always edit `firestore.rules.template` and re-run `npm run rules` before deploying.
- **No service worker in dev:** `registerServiceWorker()` only registers when `NODE_ENV === 'production'`. Test offline opens by building with `npm run build` and serving `out/` statically.
- **Vercel auth handler redirect:** keep `skipTrailingSlashRedirect: true` in `next.config.ts` and the `/__/auth/*` proxy first in `vercel.json` so `/__/auth/handler` never gets redirected with a trailing slash.

## Motion

Motion is kept minimal by design (`docs/plans/done/PLAN-motion.md`). Nothing shifts while typing, opening the app, or changing routes, and the privacy blur (`html.veiled`) stays instant. Shared classes live at the end of `src/app/globals.css` (`fade-in`, `breathe`, `settle`, `zoom` with `--ease-soft`), and `prefers-reduced-motion` turns all animations and transitions off.

- `src/lib/motion.ts` exports `reducedMotion()` (unit tested).
- Status dot plays `settle` once on save, then rests faintly.
- Heatmap switches between year grid and monthly calendar using `zoom` (180ms).
- Waiting labels in Insight breathe slowly (`3.2s`); newly arrived AI output fades in once, while saved results render immediately.
- Today fades in the next question (`fade-in`, opacity only) after `done`, `another`, or picking a topic; the opening prompt and active textarea never remount or animate.
