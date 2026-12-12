import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, expect, it } from "vitest";
import { vi } from "vitest";
import { createApp } from "../app.js";

const db = new PrismaClient();
const secret = "test-only-signing-key-with-more-than-32-bytes";
const token = jwt.sign({ role: "CUSTOMER" }, secret, { subject: "search-user", expiresIn: 3600 });
const app = createApp({ JWT_SECRET: secret, NODE_ENV: "test", BCRYPT_ROUNDS: "4" });
const ids: string[] = [];
const at = (iso: string) => new Date(iso);
async function seed(
  name: string,
  venue: string,
  category: string,
  startsAt: string,
  pricePaise: number,
  availableSeats = 5,
) {
  const event = await db.event.create({
    data: {
      eventCode: randomUUID().toUpperCase(),
      name,
      venue,
      category,
      startsAt: at(startsAt),
      pricePaise,
      availableSeats,
    },
  });
  ids.push(event.id);
  return event;
}
const search = (query = "", bearer = token) =>
  request(app).get(`/api/events/search${query}`).set("Authorization", `Bearer ${bearer}`);
afterAll(async () => {
  if (ids.length) await db.event.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

it("lists upcoming events only, including sold-out, in deterministic chronological order", async () => {
  const later = await seed("Later", "Hall", "Music", "2035-04-12T10:00:00Z", 100);
  const earlier = await seed("Sold out", "Hall", "Music", "2035-04-11T10:00:00Z", 100, 0);
  await seed("Past", "Hall", "Music", "2020-01-01T10:00:00Z", 100);
  const response = await request(app).get("/api/events").set("Authorization", `Bearer ${token}`);
  expect(response.status).toBe(200);
  const seededIds = new Set([earlier.id, later.id]);
  expect(
    response.body.events
      .filter((event: { id: string }) => seededIds.has(event.id))
      .map((event: { id: string }) => event.id),
  ).toEqual([earlier.id, later.id]);
});

it("searches case-insensitive name and venue, exact category, and inclusive date and price bounds with AND semantics", async () => {
  const match = await seed("Night Orchestra", "Grand Hall", "Music", "2035-04-10T14:00:00Z", 10000);
  await seed("Night Market", "Grand Hall", "Food", "2035-04-10T14:00:00Z", 10000);
  await seed("Night Orchestra", "Park", "Music", "2035-04-10T14:00:00Z", 10000);
  const query = new URLSearchParams({
    name: "NIGHT",
    venue: "hall",
    category: "mUsIc",
    from: "2035-04-10T14:00:00Z",
    to: "2035-04-10T14:00:00Z",
    minPricePaise: "10000",
    maxPricePaise: "10000",
  });
  const response = await search(`?${query}`);
  expect(response.status).toBe(200);
  expect(response.body.events.map((e: { id: string }) => e.id)).toEqual([match.id]);
});

it("returns an empty collection for no match and rejects malformed or inverted filters", async () => {
  expect((await search("?name=absent")).body).toEqual({ events: [] });
  for (const query of [
    "?from=not-a-date",
    "?from=2035-04-12T00:00:00Z&to=2035-04-11T00:00:00Z",
    "?minPricePaise=-1",
    "?minPricePaise=10.5",
    "?minPricePaise=",
    "?minPricePaise=20&maxPricePaise=10",
    "?category=",
  ])
    expect((await search(query)).status).toBe(400);
  expect((await request(app).get("/api/events")).status).toBe(401);
});

it("includes the exact from boundary while excluding events already started", async () => {
  const boundary = new Date("2035-04-15T12:00:00.000Z");
  vi.useFakeTimers();
  vi.setSystemTime(boundary);
  try {
    const currentToken = jwt.sign({ role: "CUSTOMER" }, secret, {
      subject: "search-user",
      expiresIn: 3600,
    });
    const event = await seed("At boundary", "Hall", "Music", boundary.toISOString(), 500);
    await seed("Just before", "Hall", "Music", new Date(boundary.getTime() - 1).toISOString(), 500);
    const result = await search(
      `?from=${encodeURIComponent(boundary.toISOString())}`,
      currentToken,
    );
    expect(result.status).toBe(200);
    expect(result.body.events.map((row: { id: string }) => row.id)).toEqual([event.id]);
  } finally {
    vi.useRealTimers();
  }
});
