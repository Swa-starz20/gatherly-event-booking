# Developer guide

## Follow a request

React routes render customer and administrator screens. The typed client in `apps/web/src/api.ts` sends JSON and bearer authorization through Vite's local `/api` proxy to Express. `apps/api/src/app.ts` mounts the security policy and feature routes. Zod validates input before Prisma writes to PostgreSQL. The frontend stores sessions in React memory and clears them after a protected request returns 401.

Accounts in `apps/api/src/auth/accounts.ts` use bcrypt and HS256 JWTs with an expiry. Public registration always creates a customer. Administrator provisioning is explicit. Frontend role checks shape navigation, while API middleware enforces role or booking ownership before mutation.

## Follow the inventory

1. A booking transaction locks the event row, checks the start time and conditionally decrements available seats. It writes the booking and the current price in the same transaction.
2. Cancellation looks up the booking and its owner, locks the same event, checks the start time and conditionally changes confirmed status to cancelled. Seat restoration happens in the same transaction. A second cancellation cannot restore seats again.
3. Seat additions, edits and deletes coordinate on that event row. Additions leave enough capacity to restore all confirmed tickets. Locked event changes enforce the confirmed-booking scheduling restriction. Restrictive PostgreSQL foreign keys protect history even if a direct delete is attempted.

Event ticket price is integer paise. Booking rows keep historical unit price and a BIGINT total, serialized as a decimal string to avoid JavaScript number rounding. Checks in the SQL migrations protect amounts, status timestamps, event prices and inventory. Prisma schema and migrations live under `apps/api/prisma`. Development and tests use distinct local databases.

## Trade-offs and evidence

Per-event locking serializes competing mutations for the same event and leaves unrelated events independent. Transactions roll back on failure. The API does not retry writes automatically. Production throttling is per process, and session tokens remain valid until expiry unless the signing key is rotated. An integration failure should be investigated alongside the database state and API response, especially when a write may already have committed.

For genuine TDD, commit a targeted test after observing its intended failure, then commit the smallest passing implementation. Keep the original chronology and record deviations in the checkpoint. Security commits `6eb4ab9` → `f9bacf1` illustrate this process. The [progress log](PROGRESS.md) records other cycles, including the event creation deviation. See [API contracts](REQUIREMENTS.md) and [verification results](TEST_REPORT.md).
