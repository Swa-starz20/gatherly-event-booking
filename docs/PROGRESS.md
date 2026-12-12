# Gatherly Progress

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
