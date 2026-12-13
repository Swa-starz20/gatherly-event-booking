# Authentication API

Send JSON to both endpoints. A public user contains `id`, `name`, `email`, and `role` (`CUSTOMER` or `ADMIN`).

| Endpoint                  | JSON request                | Success                             |
| ------------------------- | --------------------------- | ----------------------------------- |
| `POST /api/auth/register` | `{ name, email, password }` | `201 { user }` with role `CUSTOMER` |
| `POST /api/auth/login`    | `{ email, password }`       | `200 { token, user }`               |

Email is trimmed and lowercased. Passwords require at least eight characters and at most 72 UTF-8 bytes. Extra fields, including `role`, are rejected.

Errors use `{ error: { code } }`. Codes are `INVALID_INPUT` (400), `INVALID_CREDENTIALS` (401 for either bad password or unknown email), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `EMAIL_IN_USE` (409), `PAYLOAD_TOO_LARGE` (413), and `INTERNAL_ERROR` (500).

Pass `Authorization: Bearer <token>` on protected routes. Mount `authenticate()` before `requireRole("ADMIN")`. Verified identity is available in `res.locals.auth` as `{ userId, role }`. HS256 tokens carry an expiry and reflect the user's role at issuance.

## Setup and provisioning

Configure `JWT_SECRET` with an independently generated random secret of at least 32 bytes. Set `JWT_TTL_SECONDS` to override the 3600-second default. bcrypt defaults to 12 rounds and accepts lower costs only under explicit test configuration.

The local development Compose database is published at `127.0.0.1:5434`. Update any existing local development URL that still points at port 5432. Apply committed migrations with `npm run db:migrate:deploy` against the intended database before starting the API.

Supply `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` through a trusted environment or an ignored local env file. Verify `DATABASE_URL` selects the intended environment, then run `npm --workspace @gatherly/api run admin:provision`. If an administrator already exists with that email, the command succeeds without changing credentials. If a customer owns the email, it exits with an error. Remove temporary credential settings after provisioning.

## Production API settings

- Set `NODE_ENV=production` and generate an independent secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Put the result in the server environment only. Startup rejects missing or invalid authentication configuration. Set `DATABASE_URL` to the production database and apply migrations before starting the built server with `node apps/api/dist/server.js` from the repository root.
- Serve the frontend and API from the same origin, or set `WEB_ORIGIN` to the frontend's exact HTTPS origin, such as `https://gatherly.example`, without a trailing slash. Set `VITE_API_BASE_URL` at web build time when the API is on a separate origin. The API allows authorization and JSON headers in preflight and uses bearer tokens without cookies.
- API JSON bodies are limited to 16 KiB. In production, login and registration share 30 attempts per minute per source address on each API process and return `429 TOO_MANY_REQUESTS` with `Retry-After`. Leave proxy trust unset for direct connections. Set `TRUST_PROXY_HOPS=1` only if every request comes through exactly one trusted ingress that overwrites forwarded headers and prevents direct access. Use ingress throttling for limits across replicas.
- API errors return stable JSON codes without stack traces or submitted payloads. HS256 tokens expire according to `JWT_TTL_SECONDS`. They remain valid until expiry unless the signing key is rotated.
