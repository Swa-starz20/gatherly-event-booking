# Gatherly verification report

Date: December 13, 2026 (IST). Sprint implementation checkpoint: `a25fc3d`. Earlier security checkpoint: `1b3fd83`. Environment: Node.js 24.24.0, npm 11.21.3, PostgreSQL 16 in Docker Compose.

| Check                       | Command or method                                                                                                      | Observed result                                                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| API and frontend regression | `npm test`                                                                                                             | 42 API tests in 12 files and 15 frontend tests in 4 files passed. 57 total.                                                                     |
| Code quality and build      | `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build`                                           | Passed in the product quality sprint, including both production builds.                                                                         |
| Prisma                      | `npm run db:validate`, `npm run db:generate`, Prisma `migrate deploy`, `migrate status` and `migrate diff --exit-code` | All three migrations deployed to a fresh isolated test schema. Development and test schemas showed no drift.                                    |
| Dependencies                | `npm ls --all --json`, `npm audit --json --fetch-retries=1`                                                            | Installed tree had no problems. Four high findings in the Prisma CLI/config dependency chain, with no critical findings.                        |
| Clean install               | Isolated `npm ci` and cache-preferred retry                                                                            | Both local Windows attempts stalled before lifecycle scripts. Hosted Linux `npm ci` passed at `98a624b`. Production pruning remains unverified. |

Real PostgreSQL integration tests cover concurrent booking and cancellation, rollback, restrictive foreign keys, quantity and inventory checks, authorization and event mutation conflicts. Security tests exercised production CORS and preflight, JWT validation, role checks, throttling, body limits and safe errors. The built API served an authenticated database read and rejected an unapproved origin. The affected Prisma CLI/config modules did not appear in the observed CommonJS cache during that smoke test. npm still lists the advisory chain through Prisma Client's optional peer. See [Batch 4A evidence and advisory links](PROGRESS.md#batch-4a-release-verification).

## Browser evidence

- **Customer checkpoint** `b08a93c` verified registration, login, filtering, booking, history and cancellation against local Vite, Express and PostgreSQL. Inventory went 18 → 16 → 18.
- **Administrator checkpoint** `52e6333` verified creation, editing, seat addition, duplicate codes, customer route rejection, customer booking, blocked deletion and rescheduling, deletion of an unbooked event, and cancellation restoring inventory. Desktop and mobile were checked.
- **Submission batch** captured the customer and administrator screens listed in the README from the running local app with fictional data. This was a screenshot walkthrough, with no new full regression, coverage measurement or comprehensive browser suite.

**Product quality sprint:** the local browser verified the new filter disclosure, combined filters, empty results, reset, both focus transitions, booking and cancellation, and representative administrator CRUD and duplicate-code recovery. See [before and after evidence](QUALITY_REVIEW.md). No backend or migration changes were made in this sprint.

[Hosted GitHub Actions](https://github.com/Swa-starz20/gatherly-event-booking/actions/runs/49108938252) passed at `98a624b`. The public job record confirmed `npm ci`, Prisma validation and generation, migrations, tests, type checks, lint, formatting and builds. The follow-up CSS width correction also passed a local build and browser walkthrough. Final evidence edits are documentation only. No hosted deployment was verified. Original RED and GREEN references are recorded in [PROGRESS.md](PROGRESS.md).
