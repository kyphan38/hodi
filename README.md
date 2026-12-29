# hodi

A quiet daily journal for one person. Open it and today's page is ready to write.

Most journal apps are crowded with streaks, toolbars, and social feeds. `hodi` stays simple: one plain-text page per day, a clean gray look, offline support, and optional AI notes on a separate page.

![Today writing view in hodi](docs/screenshots/today.png)
*Today view: earlier notes stay above as a quiet list while the next question waits below.*

| | |
|---|---|
| ![Notes on the last seven days, with dates](docs/screenshots/insight.png) **AI look back, with dates** | ![Search by meaning and a theme over time](docs/screenshots/search.png) **Search by meaning & themes** |
| ![Days heatmap and timeline](docs/screenshots/days.png) **Days, heatmap & list** | ![A year of pages ready to print](docs/screenshots/book.png) **The year as a book** |

## How It Works

```mermaid
flowchart LR
  A["1. Open today (starts 04:00)"] --> B["2. Write one note"]
  B --> C["3. Save local + sync"]
  C --> D["4. Search, review & export"]
```

Each letter saves on your device right away, then syncs to Firestore about 1 second later. If you edit on two devices, both texts are merged safely.

## What's Inside

- **Quiet writing:** answer one short question or free write, use voice-to-text, and keep each day in one plain-text page.
- **Search & past days:** fast search works with or without Vietnamese accents, plus a year grid, **On this day**, and letters for your future self.
- **Reviews & export:** simple weekly, monthly, and yearly reviews, Markdown (`.md`) download, and a print view for the whole year.
- **Optional AI (off by default):** Gemini Cloud Functions can summarize a date range or find related notes without changing your original text.

## Quick Start

Needs Node.js 24+ and Java 21 (optional AI features need Cloud Functions with your own `GEMINI_API_KEY`):

```bash
npm install

# Terminal 1: create emulator rules and start Auth + Firestore emulators
npm run rules -- --emu
PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH firebase emulators:start --only auth,firestore --project demo-hodi

# Terminal 2: run the app with emulators
npm run dev:emu
```

Open `http://localhost:3000`, sign in as `dev@hodi.test`, and run `node scripts/seed-emu.mjs <uid>` for sample notes. Tests: `npm run check`.

## Security & Scope

- **One-user database gate:** static files talk directly to Firestore, and `firestore.rules` check both UID and verified owner email (strangers are blocked even under their own UID).
- **Safe cache & AI key:** the offline worker only caches app files, never your journal text. Optional AI keeps `GEMINI_API_KEY` inside Cloud Functions Secret Manager.
- **Stack & docs:** Next.js 16 (static site), React 19, TypeScript, Tailwind CSS 4, Firebase, Gemini. More details in [`docs/technical-guide.md`](docs/technical-guide.md). [MIT License](LICENSE).
