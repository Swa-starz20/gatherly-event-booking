# Gatherly Progress

## AI attribution correction

- Earlier commits retain the co-author addresses supplied in the assessment brief. GitHub associated the address with an unrelated account that did not contribute. Historical commits and original conversation files remain unchanged.
- New AI-assisted commits use `Co-authored-by: OpenAI Codex <codex@example.invalid>` and `Co-authored-by: ChatGPT <chatgpt@example.invalid>` when applicable. No Incubyte approval of this substitution is claimed.

## Developer-led product quality sprint

- The developer reviewed the previous running release and withheld acceptance pending product improvements. Discovery now prioritizes search and events, advanced filters use a disclosure with an applied count, and booking hands focus from quantity to confirmation.
- RED `aa0763b` → GREEN `a7771e3`. Visual refinements `a26a49e` and `a25fc3d`. Final local regression passed 42 API and 15 frontend tests, lint, formatting, type checks and both builds.
- Real browser verification covered the new filter and booking behaviors, restored inventory after cancellation, representative admin operations and mobile layouts. See [before and after screenshots and limitations](QUALITY_REVIEW.md).
- Next action: developer acceptance review, completion of AI evidence and submission through the approved assessor channel. The previous prepared release bundle for `b6a254d` is superseded.

## Batch 4A release verification

- Added an exact production HTTPS browser origin policy, a 16 KiB JSON limit, stable API error bodies, and a bounded production throttle for login and registration. Verified HTTP preflight and origin rejection, JWT validation and failure to start with invalid authentication settings, protected routes, administrator authorization, and request limits. Security RED `6eb4ab9` recorded three intended failures and GREEN `f9bacf1` passed the targeted security and authentication tests.
- Full regression passed with 42 API tests and 13 frontend tests. Lint, formatting, both type checks and both production builds passed. The built API returned 200 for an authenticated PostgreSQL read and 403 for an unapproved browser origin. Earlier customer and administrator browser verification remains recorded below. Coverage and a new browser suite were deferred. The hosted Actions lookup for `f9bacf1` returned 404 with the available connector.
- Scanned tracked files and all reachable Git refs through the security commit for token and private key signatures, credential-shaped URLs, and secret assignments. Reviewed matches without emitting values. The scan found development and test fixtures and placeholder syntax, with no production credentials identified.
- The registry audit reported four high dependency findings and no critical findings. They trace through Prisma 6.19.0 and `@prisma/config` to [deepmerge-ts](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) and Effect [context handling](https://github.com/advisories/GHSA-38f7-945m-qr2g) and [schema handling](https://github.com/advisories/GHSA-7589-6fvf-x4pw). The optional Prisma Client peer causes the CLI chain to appear in npm's production dependency tree. The built API database smoke did not load the affected CLI modules in the observed CommonJS cache. Audit remediation requires a Prisma major upgrade.
- Prisma validation and client generation passed. All three migrations deployed and were current in a fresh isolated schema on the test database. The existing development and test schemas had no Prisma drift. Production setup and trusted proxy requirements are documented in [AUTH.md](AUTH.md).
- The current installation passed the dependency tree check and both builds. Two isolated `npm ci` attempts stalled before lifecycle scripts started and were stopped. The second preferred cached packages and bounded network retries. A fresh install and production pruning remain unverified.
- Next task: finalize the README, review and preserve original AI conversation records or permitted links, capture screenshots and verification reports, and verify repository accessibility for submission.

## Administrator frontend checkpoint

- Added the protected `/admin/events` workspace for upcoming events. Administrators can create and edit events, add seats, and delete eligible events after confirmation. Customer and guest access use the existing session and route handling.
- `apps/web/src/AdminEvents.tsx` owns management forms and operation feedback. `App.tsx` protects navigation, `api.ts` handles update and delete requests and conflict responses, and `styles.css` provides the responsive layout. No backend or dependency changes were needed.
- TDD: `802c0c8` → `375407a`. The original run observed all three tests fail on missing administrator UI before the RED commit. During GREEN, fixtures were corrected to enter the intended route and return the actual API statuses. The browser found disabled controls after a rejected deletion, reproduced in RED `3b2d9fa` and fixed in GREEN `b76a1a2`.
- Final checks passed: 39 API tests and 13 frontend tests, lint, formatting, both type checks, and both builds.
- Local Playwright with Vite, Express and PostgreSQL verified administrator login, creation, editing without inventory or timestamp changes, seat addition, duplicate code feedback, customer route rejection and discovery, customer booking, booking-history deletion and rescheduling conflicts, successful deletion of an unbooked event, and cancellation restoring 14 available seats. The management list and editor fit at 390 px and the workflow was also exercised at 1440 px.
- The workspace lists upcoming events only. Hosted CI was outside this verification.
- Next task: prepare the release and submission, including production environment verification and the required submission artifacts.

## Customer frontend checkpoint

- Added `/register`, `/login`, `/events`, and `/bookings`. Customers can filter real upcoming events, select tickets, book, see historical totals and cancel eligible bookings. Authentication keeps bearer tokens in memory and clears the session when a protected API call returns 401.
- `apps/web/src/api.ts` defines the browser API contracts. `App.tsx` owns navigation and session state, `Discover.tsx` owns filtering and ticket selection, `Bookings.tsx` owns history and cancellation, and `styles.css` defines the customer visual foundation.
- RED → GREEN: authentication `8394970` → `48d5d09`; discovery and booking `b6c81ef` → `9800958`; history and cancellation `f893230` → `ba52515`; conflict persistence after refresh `938c058` → `e854faf`. Router patch and navigation timing follow-up `7f7f0ae`.
- Final `npm test` passed 39 API tests in 11 files and 10 frontend tests in three files. Lint, formatting, both type checks and both production builds passed. CI invokes the combined suite.
- Existing Playwright browser tools verified real registration, login, filtered discovery, a two-ticket booking, history and cancellation against local Vite, Express and development PostgreSQL. Inventory went 18 → 16 → 18 and the booking became cancelled. Discovery and history fit a 390 px viewport without horizontal overflow. Keyboard skip focus and post-login navigation were also verified.
- Added React Router DOM 7.18.7, React Testing Library 16.3.0, Testing Library DOM 10.4.1 and jsdom 27.2.0. Web tests share Vitest 4.1.12. The compatible router update cleared its reported advisories; the four existing Prisma toolchain findings remain.
- Optional fictional event seed targets only the dedicated local development database. Verified rejection of the test database and an idempotent rerun in development. Reloading requires login again. Hosted CI and the full release browser suite were deferred.
- The administrator interface followed this checkpoint and is recorded above.

## Booking and backend checkpoint

- Implemented booking, private booking history, owner cancellation and administrator seat addition. Event deletion now rejects any booking history and rescheduling rejects a changed start time while confirmed bookings exist. [API contracts](REQUIREMENTS.md) detail frontend payloads and error codes.
- RED → GREEN: creation `799b893` → `ce73797` (4 tests); history and cancellation `ae2b87a` → `35e5647` (4 tests), followed by TypeScript narrowing fix `36c1c1c`; seat addition `2fad713` → `931633e` (3 tests); event safeguards `293a360` → `48bf6ca` (8 targeted tests including existing event management tests).
- Booking, cancellation, seat addition, edit and delete coordinate on the same PostgreSQL event row under the default Read Committed isolation. Each transaction takes that lock before checking mutable state or changing bookings. Cancellation reads the immutable booking association first and transitions status only after the event lock. Conditional updates enforce inventory and status bounds. Writes for the same event serialize. Transactions roll back on failure and the API does not automatically retry failed writes.
- Seat additions reject started events and reserve capacity to restore confirmed quantities. The signed 32-bit quantity and unit price bounds guarantee the exact product fits PostgreSQL BIGINT. The API returns that total as a decimal string. The database enforces amount, cancellation state and restrictive foreign key constraints.
- Additive migration `20261213000100_create_booking` applied to dedicated development (5434) and test (5433) databases. Both reported three migrations applied and no Prisma schema differences. No database reset was used. Prisma validation and generation passed.
- Full regression passed with 39 tests across 11 files. ESLint, formatting, API/web type checks and production builds passed. Real database tests covered foreign key and overflow rollback, concurrent inventory changes, duplicate cancellation, event mutation races, check constraints and restrictive references.
- Key files: `apps/api/src/bookings/bookings.ts` (creation and shared lock), `apps/api/src/bookings/history.ts` (history and cancellation), `apps/api/src/events/events.ts` (administrative safeguards and inventory) and `apps/api/prisma/schema.prisma` (persistence).
- Next incomplete task: implement and verify the frontend flows against the existing backend contracts when assigned.

## Event management checkpoint

- Added administrator-only event creation, update, and deletion. Authenticated customers and administrators can list upcoming events and search with name, venue, category, inclusive start-time bounds, and inclusive paise price bounds. Search combines filters with AND.
- Event API request, response, and error contracts are in [REQUIREMENTS.md](REQUIREMENTS.md). IDs use UUIDs, event codes are trimmed and uppercased, timestamps require an explicit offset and persist in UTC, prices use integer paise, and database checks reject negative prices and seat counts.
- Event search RED commits: `10319bd` (filters and listing), `02ae73d` (exact-time inclusive boundary), and `1b0c835` (empty price filter). Management RED: `fc6df45`. Their failures were observed before the corresponding implementation changes. The event GREEN implementation is `90bfdc6`.
- TDD chronology note: creation acceptance tests first failed before test execution because the event route module did not exist. The module was then implemented before a dedicated RED commit was recorded. No RED history was reconstructed. Creation persistence and validation tests now pass as part of the verified suite.
- Migration `20261212000200_create_event` has been applied to both dedicated databases. `migrate deploy` reports no pending migrations for test (5433) or development (5434). Prisma schema validation and client generation pass.
- Full regression passes: 23 tests across seven files. Lint, format check, type checks, API/web builds, dependency checks, and the real PostgreSQL nonnegative price/inventory constraint checks pass.
- Booking-dependent safeguards were deferred at the event checkpoint and completed in the booking checkpoint above.
- The next assigned task after the event checkpoint was booking and transactional inventory, now complete above.

## Hosted CI recovery

- The workflow at `1b1cd99` ran account tests on a healthy but unmigrated PostgreSQL service. Prisma returned P2021 because `public.User` was missing. Connectivity and API health could pass without the user table.
- Commit `62486aa` added `npm run db:migrate:deploy` before tests. The workflow now names both steps explicitly. Both inherit the same job-level `DATABASE_URL` for the isolated `gatherly_test` service, which has a PostgreSQL readiness check.
- Reproduced the missing table failure on disposable PostgreSQL 16.6. Prisma validation and generation passed, the committed user migration applied, and all 11 tests across four files passed against that same database. The original test container was restarted with its volume intact. Lint, type checks, formatting, and both production builds passed.

## Authentication checkpoint

- Customer registration and JWT login are implemented with strict input validation, normalized unique emails, bcrypt, and explicit public user fields. JWT authentication and role middleware are tested through a test-only Express harness.
- Administrator provisioning uses explicit environment settings, preserves existing administrator credentials on repeat runs, and refuses customer promotion. See [Authentication API](AUTH.md).
- Registration and login RED `616913d` (five route failures), GREEN `1b1cd99` (five passed). Access and provisioning RED `fc2563b` (four missing-behavior failures), GREEN `62486aa` (four passed).
- The additive `20261212000100_create_user` migration applied to dedicated test and development databases. A separate PostgreSQL process occupied Windows port 5432, so Gatherly development now binds to loopback port 5434 and retains its volume. Test remains on port 5433, with the Vitest URL guard tightened to reject unexpected connection parameters. CI applies migrations before running tests.
- Local verification passed: 11 tests across four files, ESLint, formatting, type checks, both builds, Prisma validation and client generation, and npm dependency-tree checks. Installed bcrypt 6.0.0 and jsonwebtoken 9.0.2 with matching TypeScript declarations. npm audit reported only the four previously documented Prisma toolchain findings.
- JWT roles remain valid until token expiry. The authentication API adds no rate limiting in this batch.
- Next incomplete task: implement event management and search when assigned, using the existing administrator authorization middleware and strict RED–GREEN TDD.

## Batch 1A foundation

## Completed

- Confirmed Git root is this Gatherly workspace on `main`; the unrelated profile-level `.git` remains untouched. `origin` is the intended GitHub HTTPS URL. Identity is configured and developer-confirmed GCM is available.
- Preserved the active assessment session reference: `%USERPROFILE%\.codex\sessions\2026\12\12\rollout-2026-12-12T18-13-12-01a26a47-5fb1-7730-a545-bff341521ac6.jsonl`. Keep the original intact; final export and completeness check happen during release.
- Runtime versions: Node 24.24.0, npm 11.21.3, Git 2.55.0.windows.3, Docker 27.4.0, Compose 2.31.0-desktop.2.
- npm’s initial stall was sandbox DNS (`ENOTFOUND registry.npmjs.org`). After approved network access, removed only verified non-linked `node_modules` directories inside this workspace and its defective uncommitted lockfile. Clean `npm install` and reproducibility `npm ci` both succeeded with required lifecycle scripts. `npm ls --depth=0` is valid; `@prisma/fetch-engine@6.19.0` is present with resolved URL and integrity metadata.
- Applied npm-audit-confirmed compatible updates: concurrently 9.2.5, typescript-eslint 8.75.0, Vitest 4.1.12, Vite 7.3.8, and Zod 4.6.7. Four high advisories remain in Prisma CLI/config (`prisma` 6.19.0, `@prisma/config`, `deepmerge-ts`, `effect`). npm’s fix requires Prisma 7.10.1, a major stack change, so Prisma 6 remains pinned for this foundation.
- PostgreSQL 16 Compose services are healthy. Read-only SQL verified `gatherly_dev:gatherly_dev` and `gatherly_test:gatherly_test`. Vitest configuration fails closed unless using local `gatherly_test` on port 5433 with its dedicated user; deliberate development-URL rejection passed. Real Prisma test-database connection smoke test passes.
- Prisma schema validation and client generation pass. Prisma scripts explicitly load root `.env`; the initial validation exposed and fixed their missing environment loading. Development and deploy migration commands are configured; no speculative models or empty migrations exist.
- Genuine TDD: commit `3e4d3c7` captured the health acceptance test failing with 404; commit `cec3d9e` added the minimal route and the targeted test passed.
- Full checks pass: `npm test` (2 tests, including Express/Supertest and PostgreSQL); `npm run lint`; `npm run format:check`; `npm run typecheck`; `npm run build`; `npm run db:validate`; `npm run db:generate`; npm install/ci and dependency-tree verification.
- `.env` and `.env.test` are ignored; generated TypeScript build metadata is ignored. CI uses Node 24 and a dedicated PostgreSQL test service, and its scripts align with local validation.

## Git checkpoints

- `13d3da76672e8e2d6d63e722ad55e0c648b338a2` — validated foundation baseline, pushed to `origin/main`.
- `3e4d3c7` — genuine RED test commit.
- `cec3d9e` — GREEN health endpoint commit; pushed to `origin/main` after confirming remote history. Remote HEAD matched local HEAD at push verification.
- All commits carry the required Codex and ChatGPT co-author trailers. No force push or history rewrite was used.

## Decisions and remaining limitations

- Four high npm audit findings remain as described above; resolving them requires evaluating a Prisma 7 major upgrade.
- No frontend business functionality or domain schema is included in this foundation.
- Session preservation means the identified original file remains intact; final export is deferred until release.
