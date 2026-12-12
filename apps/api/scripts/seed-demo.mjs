import console from "node:console";
import process from "node:process";
import { URL } from "node:url";
import { PrismaClient } from "@prisma/client";

const url = new URL(process.env.DATABASE_URL ?? "about:blank");
if (
  url.protocol !== "postgresql:" ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.port !== "5434" ||
  url.pathname !== "/gatherly_dev" ||
  url.username !== "gatherly_dev" ||
  !["", "?schema=public"].includes(url.search) ||
  url.hash
) {
  throw new Error("Demo fixtures require the dedicated local gatherly_dev database.");
}

const fixtures = [
  {
    eventCode: "DEMO-PAPER-MOON",
    name: "Paper Moon Sessions",
    venue: "Violet Room",
    category: "Music",
    pricePaise: 125050,
    availableSeats: 18,
  },
  {
    eventCode: "DEMO-FORM-AND-INK",
    name: "Form & Ink Studio",
    venue: "Marigold Works",
    category: "Workshop",
    pricePaise: 89000,
    availableSeats: 12,
  },
  {
    eventCode: "DEMO-SMALL-STAGES",
    name: "Small Stages Festival",
    venue: "Juniper Hall",
    category: "Theatre",
    pricePaise: 159900,
    availableSeats: 24,
  },
];

const db = new PrismaClient({ datasourceUrl: url.toString() });
try {
  const week = 7 * 24 * 60 * 60 * 1000;
  for (const [index, fixture] of fixtures.entries()) {
    await db.event.upsert({
      where: { eventCode: fixture.eventCode },
      update: {},
      create: { ...fixture, startsAt: new Date(Date.now() + (index + 1) * week) },
    });
  }
  console.log("Fictional Gatherly events are available in the local development database.");
} finally {
  await db.$disconnect();
}
