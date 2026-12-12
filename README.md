# Gatherly

Event ticket booking system for Incubyte's Software Craftsperson Apprentice assessment.

## Getting started

Requirements: Node.js 24, npm 11, and Docker Compose.

1. Copy `.env.example` to `.env` and `.env.test.example` to `.env.test`. Set an independently generated `JWT_SECRET` in the ignored `.env` file.
2. Run `npm ci`, `npm run db:up`, `npm run db:generate`, and `npm run db:migrate:deploy` for local development.
3. Optionally run `node --env-file=.env apps/api/scripts/seed-demo.mjs` from the root to add three fictional events to a fresh development database. Reruns preserve existing fixture dates, inventory and bookings.
4. Run `npm run dev` and open `http://localhost:5173`. Vite proxies `/api` to `http://127.0.0.1:3000`. Set the public `VITE_API_BASE_URL` (including `/api`) before building if you need a different proxy or an API origin configured for browser access.
5. Apply migrations to the isolated test database with `node --env-file=.env.test node_modules/prisma/build/index.js migrate deploy --schema apps/api/prisma/schema.prisma`. Use a shell without a preset `DATABASE_URL` for the local migration commands. Run `npm test`, `npm run lint`, `npm run format:check`, `npm run typecheck`, and `npm run build`.

Development and test PostgreSQL use separate databases, credentials, ports and volumes. Browser sessions keep bearer tokens in React memory. Reloading or closing the page ends the local session. This avoids persistent browser token storage, though scripts running in the page can still act as the signed-in user.

## My AI Usage

ChatGPT provided the assessment plan and project requirements in the user-provided brief. Codex implemented the foundation, authentication, event and booking APIs, customer frontend, and CI work. Earlier assessment-related ChatGPT planning and the technical conversation must both be preserved for submission. No human review is claimed here.

Earlier commits used the AI co-author address supplied in the assessment instructions. GitHub unexpectedly associated that address with an unrelated real account that did not contribute to Gatherly. Subsequent AI-assisted commits use the non-resolving placeholder addresses recorded in `AGENTS.md` to identify AI assistance accurately. Existing commits were deliberately preserved to maintain authentic TDD evidence. The original co-author trailer structure and AI disclosure requirements remain intact. Incubyte approval of the substituted addresses has not been claimed.

See [requirements](docs/REQUIREMENTS.md), [architecture](docs/ARCHITECTURE.md), [progress](docs/PROGRESS.md), and [AI preservation workflow](prompts/README.md).
