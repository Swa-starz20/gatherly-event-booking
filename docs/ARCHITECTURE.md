# Proposed Architecture

- TypeScript on Node.js 24: Express API and React/Vite web app, organized as a feature-oriented modular monolith in npm workspaces.
- PostgreSQL 16 with Prisma; Zod validation; JWT authentication and bcrypt password hashing.
- Vitest, Supertest, React Testing Library, and focused Playwright tests. ESLint, Prettier, and GitHub Actions provide code quality and CI.
- Supabase, Render, and Vercel are candidate deployment targets; select final hosting during release planning.
- Store timestamps in UTC. Demonstration currency is INR, represented as integer paise.
- Combined event search filters use AND semantics.
- Administrator accounts require explicit environment configuration for provisioning. Public registration always creates customers. PostgreSQL enforces email uniqueness, bcrypt hashes passwords, and JWT middleware verifies HS256 signatures and required claims. See [Authentication API](AUTH.md).
- Preserve booking records and their historical prices. Once the Booking model exists, reject event deletion when bookings exist.
- General event updates cannot bypass inventory safeguards. Once confirmed bookings exist, restrict rescheduling.
- Inventory operations use atomic conditional updates and transactions. Development, test, and production use isolated databases and credentials.
- Resolve remaining domain and operational details in the corresponding feature batch.
