import { PrismaClient } from "@prisma/client";
import { provisionAdmin } from "./accounts.js";

const db = new PrismaClient();
try {
  const result = await provisionAdmin(db, process.env);
  console.log(result === "created" ? "Administrator created." : "Administrator already exists.");
} catch (error) {
  const safeMessages = [
    "Invalid administrator configuration",
    "Invalid authentication configuration",
    "Refusing to promote an existing customer",
  ];
  console.error(
    error instanceof Error && safeMessages.includes(error.message)
      ? error.message
      : "Administrator provisioning failed.",
  );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
