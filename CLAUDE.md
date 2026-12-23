# CLAUDE.md

Start with `README.md` for setup, roles and structure. This file covers what isn't obvious from the code.

## Architecture notes

- **JavaScript, not TypeScript.** shadcn/ui primitives in `src/components/ui/` are `.jsx`. Use the `@/` import alias for anything under `src/`.
- **Server logic lives in `src/app/actions/`**, one `"use server"` file per area (`auth`, `events`, `registrations`, `ngo-partners`, `team-logins`, `stats`, `companies`, …). `actions/index.js` re-exports them all, so pages and tests import from `@/app/actions`. Add new data operations to the file for their area (and export it from `index.js` if the file is new) rather than adding API routes. Every export of a `"use server"` file is a callable endpoint, so shared helpers go in `src/lib/` (for example `getSession` in `src/lib/session.js`), never as exports of an actions file. The only API routes are `/api/upload` and `/api/file`, which opens stored PDF and Word files (link to them with `fileHref()` from `src/lib/storedFile.js`, never directly; upload from the browser with `uploadFile()`). Do not add setup, seeding, reset or cron routes: admin bootstrap and data maintenance live in `scripts/` and run locally against `.env.local`.
- **Auth is a custom JWT cookie** (`auth-token`, HS256 via `jose`, 30-day expiry). It is signed in `src/app/actions/auth.js` (`login`) and read with `getCurrentUser()` from `src/lib/auth.js`.
- **`src/middleware.js` only protects page routes** (`/dashboard`, `/admin`, `/reports`, …). Its matcher excludes `/api/*`, so every API route and server action has to check auth and role itself through `getCurrentUser()`. For anything scoped to a company, use the helpers in `src/lib/company.js` (`resolveCompanyAccess`, `eventVisibilityFilter`, `canSeeEvent`, `canManageEvent`). Public events have `companyId: null`. `User.spocId` is a record only and never controls access.
- **Company admin actions** live in `src/app/actions/companies.js`.
- **Roles:** `admin`, `employee`, `ngo`, `org_spoc`, `org_member`, `volunteer`. Approval status (`pending`/`approved`/`rejected`) is checked separately from role. SPOCs and corporate employees (`org_member`) belong to a `Company` via `companyId`. All of a company's SPOCs share its data.
- **Denormalized data:** `User.totalVolunteerHours` caches hours and is updated when attendance is marked. Event registrations are embedded in `User.eventRegistrations`, not stored in a separate collection.
- **Page pattern:** `page.js` (server, fetches data) → `*Client.js` (client, renders it) → `loading.js` (skeleton).

## Working rules

- Never hardcode credentials (Mongo URIs, Cloudinary keys, passwords). Read them from `process.env` and add any new variable to `.env.example`.
- Scripts in `scripts/` load `.env.local` and run against whatever database `MONGODB_URI` points at. That may be production. Two exceptions: `migrate-companies` reads the file given with `--env` (default `.env.local`) and prints the target before writing; `seed-qa` refuses any host outside the test cluster.
- Tests: `npm test` (Vitest with mongodb-memory-server, in `tests/`). Run it before pushing. Also verify with `npm run build` and by exercising the flow in `npm run dev` under the relevant role.
- Record user-facing feature changes in `docs/FEATURES.md`.
