import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";

const database = new PrismaClient();

afterAll(async () => {
  await database.$disconnect();
});

describe("test database connection", () => {
  it("connects only to the dedicated test database", async () => {
    const identity = await database.$queryRaw<Array<{ database: string; role: string }>>`
      SELECT current_database() AS database, current_user AS role
    `;

    expect(identity).toEqual([{ database: "gatherly_test", role: "gatherly_test" }]);
  });
});
