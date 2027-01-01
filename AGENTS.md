# Agent instructions (hodi)

Workspace rules in `../AGENTS.md` also apply (small files, English in code, no em dash, no co-author, minimal UI copy).

hodi is a minimal daily journal: a static Next.js PWA that talks straight to
Firestore. There is no server code - data is protected by `firestore.rules`.

## Read first

- `roadmap/ROADMAP.md` - invariants, data model, stages. Do not change an
  invariant without asking the owner.
- Keep it minimal. New ideas go to "Later" in the roadmap, not into the code.

## Git commits

Follow `.cursor/rules/git-commits.mdc`.

Format: `<type>(<scope>): <summary>`

Commit only. Do not push unless explicitly asked.

## Code layout: keep files small
- Firestore and Cloud Function calls live in `src/lib/` (`pages.ts`, `insight-data.ts`,
  `ai.ts`), not in components. One folder per big screen, like `components/insight/`.

## UI copy: as little as possible
- In-app guide pages are the exception to minimal UI copy (`src/app/(main)/guide/page.tsx`). Update it with every feature change.

## Map
- Types & page builders: `src/types/hodi.ts`, `src/lib/page-data.ts` (`Entry` satisfies `HubHodiEntryDoc` - `hub` `/api/today` reads `users/{uid}/entries` `date` and `words`).
- Firestore & client AI: `src/lib/pages.ts`, `src/lib/insight-data.ts`, `src/lib/ai.ts`.
- Screens: `src/app/(main)/{page,day,days,review,insight,print,settings,guide}/page.tsx`.
- Cloud Functions (Gemini & search): `functions/src/{index,prompts,more-prompts,deeper,chunks,dates}.ts` (tested in `test/`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
