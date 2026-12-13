# Gatherly

Gatherly is an event discovery and ticket booking application for the Incubyte Software Craftsperson Apprentice assessment.

- **Customers** register, sign in, discover upcoming events, filter by name, venue, category, date and price, book tickets, and cancel eligible bookings.
- **Administrators** create and edit upcoming events, add seats, and delete events without booking history. Confirmed bookings prevent rescheduling. Public registration creates customers.

## Stack and architecture

The npm workspaces contain a React 19 and Vite frontend with Tailwind CSS and an Express 5 API with TypeScript, Zod, Prisma 6 and PostgreSQL 16. Vitest, Supertest and React Testing Library cover backend integration and frontend behavior. The API checks HS256 bearer tokens, validates input, and enforces administrator access and booking ownership. bcrypt hashes passwords.

Booking, cancellation, seat addition and event changes coordinate through a PostgreSQL lock on the affected event row. Conditional updates enforce inventory and status bounds. The booking and inventory changes commit together, and cancellation restores seats once. Bookings store historical prices in integer paise, with totals returned as decimal strings. [Developer guide](docs/ARCHITECTURE.md) · [API contracts](docs/REQUIREMENTS.md) · [Authentication and production settings](docs/AUTH.md)

## Run locally

Use **Node.js 24**, **npm 11**, and **Docker with Compose v2**. Verification used Node 24.24.0 and npm 11.21.3. Local ports 3000, 5173, 5433 and 5434 must be available. Run commands from the repository root in a shell without a preset `DATABASE_URL`.

1. Copy `.env.example` to `.env` and `.env.test.example` to `.env.test`. These examples point to separate local PostgreSQL services. Set `JWT_SECRET` in the ignored `.env` to an independently generated value, such as one from `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep it on the server.
2. Install the pinned dependencies and prepare development PostgreSQL:

   ```sh
   npm ci
   npm run db:up
   npm run db:generate
   npm run db:migrate:deploy
   ```

   Two isolated Windows clean-install attempts stalled before lifecycle scripts. The working installation passed checks locally, and the Linux GitHub Actions job completed a fresh `npm ci`.

3. Optionally seed fictional events. Existing fixtures and their inventory are preserved on reruns:

   ```sh
   node --env-file=.env apps/api/scripts/seed-demo.mjs
   ```

4. For administrator access, set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in your local shell or ignored `.env`. Use your own credentials. Run `npm --workspace @gatherly/api run admin:provision` and clear any temporary environment variables afterwards. The command refuses to promote an existing customer.
5. Run `npm run dev` or run `npm run dev:api` and `npm run dev:web` in separate shells. Open [localhost:5173](http://localhost:5173). Vite proxies `/api` to the API at port 3000. A split-origin setup needs `VITE_API_BASE_URL` including `/api` at build time and the frontend's exact HTTPS `WEB_ORIGIN` on the production API.

Register a customer, then sign in and open **Discover** to choose tickets. Use **My Bookings** to review or cancel a booking. Sign in with the provisioned administrator account and open **Manage Events** to manage upcoming events. Sessions are held in memory, so reloading the page requires signing in again.

## Tests and checks

Prepare the isolated test database before running the suite:

```sh
node --env-file=.env.test node_modules/prisma/build/index.js migrate deploy --schema apps/api/prisma/schema.prisma
npm test
npm run lint
npm run format:check
npm run typecheck
npm run build
```

The API test runner rejects database URLs outside the configured local test database. On December 13, 2026, the product quality sprint passed **42 API tests and 15 frontend tests**, lint, formatting, type checks and both builds. The [test report](docs/TEST_REPORT.md) records the real browser checks and the [quality review](docs/QUALITY_REVIEW.md) compares screenshots.

## Application screenshots

![Gatherly desktop event discovery with filters and fictional upcoming events](docs/screenshots/02-discovery.png)

| Customer                                                                                                                                                                                                                                                 | Administrator                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [Sign in](docs/screenshots/01-login.png)                                                                                                                                                                                                                 | [Manage events](docs/screenshots/07-admin-events.png)                                                       |
| [Discovery](docs/screenshots/02-discovery.png) · [Filter results](docs/screenshots/03-filtering.png)                                                                                                                                                     | [Create event](docs/screenshots/08-admin-create.png)                                                        |
| [Booking confirmation](docs/screenshots/04-booking-confirmation.png) · [My Bookings](docs/screenshots/05-my-bookings.png) · [Mobile bookings](docs/screenshots/06-my-bookings-mobile.png) · [Mobile discovery](docs/screenshots/10-discovery-mobile.png) | [Add seats](docs/screenshots/09-admin-add-seats.png) · [Mobile admin](docs/screenshots/11-admin-mobile.png) |

## Known limitations

The management list contains upcoming events. Bearer sessions require reauthentication after reload and issued tokens expire on the server. Local Windows clean installation and production pruning remain unverified. [Hosted CI passed](https://github.com/Swa-starz20/gatherly-event-booking/actions/runs/49108938252) at validated application release `98a624b`, including a clean Linux install and migrations. Four high npm findings remain in Prisma's CLI/config dependency chain. No live deployment is documented.

## My AI Usage

OpenAI Codex assisted with implementation, tests, debugging, browser verification and Git operations. ChatGPT assisted with interpreting requirements, architecture guidance, developing prompts, review and test planning. The developer directed scope and decisions, reviewed checkpoints, and independently verified or supervised parts of the work such as Git and Docker readiness. The developer also reviewed the running baseline, withheld acceptance, and directed the product quality sprint. Codex assisted with the discovery layout, filter and focus changes. Acceptance of the improved version is pending.

AI helped draft changes and surface edge cases. Observed test failures, passing tests, local PostgreSQL checks and browser walkthroughs were used to validate behavior. AI suggestions still required correction. The event creation cycle is a documented deviation: the first test run failed on a missing module before the assertions ran, and implementation began before a dedicated RED commit was recorded. That sequence was preserved. The administrator RED was observed before implementation, and its fixture setup was corrected during GREEN. See [progress and commit evidence](docs/PROGRESS.md).

Early commits used the AI co-author address supplied in assessment guidance. GitHub associated it with an unrelated account that did not contribute. Later applicable commits use non-resolving `example.invalid` addresses. The original commits remain intact, and Incubyte approval of the substituted addresses has not been confirmed. The [AI evidence manifest](prompts/AI_EVIDENCE.md) records the original session and pending exports.

See the [submission checklist](docs/SUBMISSION.md) for verification and the remaining developer actions.
