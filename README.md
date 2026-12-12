# Gatherly

Event ticket booking system for Incubyte's Software Craftsperson Apprentice assessment.

## Getting started

Requirements: Node.js 24, npm 11, and Docker Compose.

1. Copy `.env.example` to `.env` and `.env.test.example` to `.env.test`.
2. Run `npm ci` and `npm run db:up`.
3. Run `npm run db:generate`, then `npm run dev`.
4. Run `npm test`, `npm run lint`, `npm run format:check`, `npm run typecheck`, and `npm run build` for the foundation checks.

Development and test PostgreSQL run as separate services, with separate databases, credentials, ports, and persistent volumes. No application schema is defined until its feature batch.

## My AI Usage

ChatGPT provided the assessment plan and project requirements in the user-provided brief. Codex implemented the project foundation and authentication, event, and CI work. Earlier assessment-related ChatGPT planning and the technical conversation must both be preserved for submission. No human review is claimed here.

Earlier commits used the AI co-author address supplied in the assessment instructions. GitHub unexpectedly associated that address with an unrelated real account that did not contribute to Gatherly. Subsequent AI-assisted commits use the non-resolving placeholder addresses recorded in `AGENTS.md` to identify AI assistance accurately. Existing commits were deliberately preserved to maintain authentic TDD evidence. The original co-author trailer structure and AI disclosure requirements remain intact. Incubyte approval of the substituted addresses has not been claimed.

See [requirements](docs/REQUIREMENTS.md), [architecture](docs/ARCHITECTURE.md), [progress](docs/PROGRESS.md), and [AI preservation workflow](prompts/README.md).
