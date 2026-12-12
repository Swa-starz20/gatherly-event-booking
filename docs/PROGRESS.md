# Batch 1A-R Progress

## Completed

- Confirmed Git root is this Gatherly workspace on fresh `main`; the unrelated profile-level `.git` remains untouched. `origin` is the intended GitHub HTTPS URL. Identity is configured; developer-confirmed GCM is present. `git ls-remote --heads origin` exited 0 with no remote branches.
- Preserved the active assessment session reference: `%USERPROFILE%\.codex\sessions\2026\12\12\rollout-2026-12-12T18-13-12-01a26a47-5fb1-7730-a545-bff341521ac6.jsonl`. Keep original intact; export and verify completeness at release.
- Runtime versions: Node 24.24.0, npm 11.21.3, Git 2.55.0.windows.3, Docker 27.4.0, Compose 2.31.0-desktop.2.
- npm blocker was sandbox DNS (`ENOTFOUND registry.npmjs.org`); approved network access reached the official registry. Removed only Gatherly's checked, non-linked generated `node_modules` directories and malformed uncommitted lockfile. Clean `npm install` completed with foreground Prisma/esbuild lifecycle scripts; `npm ci` then reproduced successfully. `npm ls --depth=0` is valid. `@prisma/fetch-engine@6.19.0` has complete resolved/integrity metadata and is installed.
- Audit initially showed 17 findings. Applied compatible non-major updates: concurrently 9.2.5, typescript-eslint 8.75.0, Vitest 4.1.12, Vite 7.3.8, and Zod 4.6.7. Remaining 4 high findings are Prisma CLI/config transitives (`prisma` 6.19.0, `@prisma/config`, `deepmerge-ts`, and `effect`); npm only offers Prisma 7.10.1 as a fix, a major stack change. No automatic major upgrade was made.
- PostgreSQL 16 development and test Compose services both became healthy. Read-only SQL returned `gatherly_dev:gatherly_dev` and `gatherly_test:gatherly_test` respectively. Test runner rejects any URL except local `gatherly_test` on port 5433 with its dedicated user. Real Prisma connection smoke test passes.
- Prisma validation and client generation pass. Prisma commands now explicitly load root `.env`; the prior validation exposed and corrected this script issue. Migration dev/deploy commands are configured; no schema models or migrations exist yet.
- `npm run typecheck`, `npm run lint`, `npm run format:check`, and `npm run build` pass. `npm test` passes against PostgreSQL when run with loopback access. Test runner rejects the development DB URL before test execution. `.env` and `.env.test` are ignored; generated `tsbuildinfo` is ignored.

## Remaining

- Add an Express application smoke test through a genuine health-endpoint RED commit, then implement and commit GREEN. No health endpoint exists yet.
- Review CI consistency, rerun the full checks, refresh this report, commit the validated foundation, push safely, and verify remote synchronization. No commits or pushes have been made yet.

## Exact next task

- Commit the validated foundation baseline, then use strict RED-GREEN TDD for a minimal Express health endpoint and integration smoke test. Complete regression, review CI, commit GREEN, push without force, and verify remote HEAD. Stop before authentication and all other business features.
