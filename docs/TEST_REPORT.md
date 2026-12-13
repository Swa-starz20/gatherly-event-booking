# Gatherly verification report

Date: December 13, 2026 (IST). Validated security checkpoint: `1b3fd83`. Environment: Node.js 24.24.0, npm 11.21.3, PostgreSQL 16 in Docker Compose.

| Check                       | Command or method                                                                                                      | Observed result                                                                                                          |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| API and frontend regression | `npm test`                                                                                                             | 42 API tests in 12 files and 13 frontend tests in 4 files passed. 55 total.                                              |
| Code quality and build      | `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build`                                           | Passed at Batch 4A, including both production builds.                                                                    |
| Prisma                      | `npm run db:validate`, `npm run db:generate`, Prisma `migrate deploy`, `migrate status` and `migrate diff --exit-code` | All three migrations deployed to a fresh isolated test schema. Development and test schemas showed no drift.             |
| Dependencies                | `npm ls --all --json`, `npm audit --json --fetch-retries=1`                                                            | Installed tree had no problems. Four high findings in the Prisma CLI/config dependency chain, with no critical findings. |
| Clean install               | Isolated `npm ci` and cache-preferred retry                                                                            | Both stalled before lifecycle scripts and were stopped. Clean install and production pruning remain unverified.          |

Real PostgreSQL integration tests cover concurrent booking and cancellation, rollback, restrictive foreign keys, quantity and inventory checks, authorization and event mutation conflicts. Security tests exercised production CORS and preflight, JWT validation, role checks, throttling, body limits and safe errors. The built API served an authenticated database read and rejected an unapproved origin. The affected Prisma CLI/config modules did not appear in the observed CommonJS cache during that smoke test. npm still lists the advisory chain through Prisma Client's optional peer. See [Batch 4A evidence and advisory links](PROGRESS.md#batch-4a-release-verification).

## Browser evidence

- **Customer checkpoint** `b08a93c` verified registration, login, filtering, booking, history and cancellation against local Vite, Express and PostgreSQL. Inventory went 18 → 16 → 18.
- **Administrator checkpoint** `52e6333` verified creation, editing, seat addition, duplicate codes, customer route rejection, customer booking, blocked deletion and rescheduling, deletion of an unbooked event, and cancellation restoring inventory. Desktop and mobile were checked.
- **Submission batch** captured the customer and administrator screens listed in the README from the running local app with fictional data. This was a screenshot walkthrough, with no new full regression, coverage measurement or comprehensive browser suite.

Hosted GitHub Actions was unverified. The authorized connector returned HTTP 404 for the pushed security checkpoint. No hosted deployment was verified. Original RED and GREEN references are recorded in [PROGRESS.md](PROGRESS.md).
