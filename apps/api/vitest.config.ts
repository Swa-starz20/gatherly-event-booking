import { defineConfig } from "vitest/config";
import { config } from "dotenv";

config({ path: "../../.env.test" });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL must point to the dedicated gatherly_test database.");
}

const testDatabase = new URL(databaseUrl);
if (
  testDatabase.protocol !== "postgresql:" ||
  !["localhost", "127.0.0.1"].includes(testDatabase.hostname) ||
  testDatabase.port !== "5433" ||
  testDatabase.pathname !== "/gatherly_test" ||
  testDatabase.username !== "gatherly_test" ||
  !["", "?schema=public"].includes(testDatabase.search) ||
  testDatabase.hash !== ""
) {
  throw new Error(
    "Refusing to run tests unless DATABASE_URL targets the local gatherly_test database.",
  );
}

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    testTimeout: 10_000,
  },
});
