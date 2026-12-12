import { PrismaClient } from "@prisma/client";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, expect, it } from "vitest";
import { createApp } from "../app.js";

const db = new PrismaClient();
const secret = "test-only-signing-key-with-more-than-32-bytes";
const app = createApp({ JWT_SECRET: secret, NODE_ENV: "test", BCRYPT_ROUNDS: "4" });
const admin = jwt.sign({ role: "ADMIN" }, secret, { subject: "admin", expiresIn: 3600 });
const customer = jwt.sign({ role: "CUSTOMER" }, secret, { subject: "customer", expiresIn: 3600 });
const created: string[] = [];
const body = (eventCode: string) => ({
  eventCode,
  name: "  Folk Night  ",
  venue: "Town Hall",
  category: "Music",
  startsAt: "2035-04-10T19:30:00+05:30",
  pricePaise: 12000,
  availableSeats: 80,
});
async function create(token: string, data: object) {
  return request(app).post("/api/events").set("Authorization", `Bearer ${token}`).send(data);
}
afterAll(async () => {
  if (created.length) await db.event.deleteMany({ where: { eventCode: { in: created } } });
  await db.$disconnect();
});

it("lets administrators create an event and persists normalized code and UTC time", async () => {
  const code = `  ${crypto.randomUUID().toLowerCase()}  `;
  created.push(code.trim().toUpperCase());
  const response = await create(admin, body(code));
  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    event: {
      id: expect.any(String),
      eventCode: code.trim().toUpperCase(),
      name: "Folk Night",
      venue: "Town Hall",
      category: "Music",
      startsAt: "2035-04-10T14:00:00.000Z",
      pricePaise: 12000,
      availableSeats: 80,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    },
  });
  const saved = await db.event.findUniqueOrThrow({
    where: { eventCode: code.trim().toUpperCase() },
  });
  expect(saved.pricePaise).toBe(12000);
});

it("requires an administrator", async () => {
  expect((await request(app).post("/api/events").send(body("ONE"))).status).toBe(401);
  expect((await create(customer, body("TWO"))).status).toBe(403);
});

it("rejects invalid event fields and timestamps", async () => {
  const base = body("INVALID");
  for (const overrides of [
    { name: " " },
    { pricePaise: -1 },
    { pricePaise: 1.5 },
    { pricePaise: 2147483648 },
    { availableSeats: -1 },
    { availableSeats: 1.5 },
    { availableSeats: 2147483648 },
    { startsAt: "2035-04-10T19:30:00" },
    { startsAt: "2020-01-01T00:00:00Z" },
    { extra: "no" },
  ])
    expect((await create(admin, { ...base, ...overrides })).status).toBe(400);
});

it("rejects duplicate normalized codes, including concurrent creation", async () => {
  const code = crypto.randomUUID().toUpperCase();
  created.push(code);
  expect((await create(admin, body(code))).status).toBe(201);
  expect((await create(admin, body(` ${code.toLowerCase()} `))).status).toBe(409);
  const concurrentCode = crypto.randomUUID().toUpperCase();
  created.push(concurrentCode);
  const responses = await Promise.all([
    create(admin, body(concurrentCode)),
    create(admin, body(concurrentCode)),
  ]);
  expect(responses.map((result) => result.status).sort()).toEqual([201, 409]);
});

it("enforces nonnegative prices and inventory in PostgreSQL", async () => {
  const common = {
    eventCode: crypto.randomUUID().toUpperCase(),
    name: "Constraint check",
    venue: "Hall",
    category: "Music",
    startsAt: new Date("2035-04-10T19:30:00Z"),
    pricePaise: 0,
    availableSeats: 0,
  };
  await expect(
    db.event.create({ data: { ...common, eventCode: crypto.randomUUID(), pricePaise: -1 } }),
  ).rejects.toThrow();
  await expect(
    db.event.create({ data: { ...common, eventCode: crypto.randomUUID(), availableSeats: -1 } }),
  ).rejects.toThrow();
});
