import { randomUUID } from "node:crypto";
import { PrismaClient, type Role } from "@prisma/client";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeEach, vi } from "vitest";
import { createApp } from "../app.js";

export const now = new Date("2035-01-01T12:00:00Z");
export const future = new Date("2035-01-02T12:00:00Z");
export const maxInt = 2_147_483_647;

export function bookingFixture() {
  const db = new PrismaClient();
  const secret = "test-only-booking-signing-key-at-least-32-bytes";
  const api = request(createApp({ JWT_SECRET: secret, NODE_ENV: "test", BCRYPT_ROUNDS: "4" }));
  const events: string[] = [];
  const users: string[] = [];
  beforeEach(() => vi.setSystemTime(now));
  afterEach(async () => {
    vi.useRealTimers();
    await db.booking.deleteMany({ where: { eventId: { in: events } } });
    await db.event.deleteMany({ where: { id: { in: events.splice(0) } } });
    await db.user.deleteMany({ where: { id: { in: users.splice(0) } } });
  });
  afterAll(() => db.$disconnect());

  const token = (id: string, role: Role = "CUSTOMER") =>
    `Bearer ${jwt.sign({ role }, secret, { subject: id, expiresIn: 3600 })}`;
  async function user(role: Role = "CUSTOMER") {
    const account = await db.user.create({
      data: {
        name: "Test",
        email: `${randomUUID()}@example.invalid`,
        passwordHash: "unused",
        role,
      },
    });
    users.push(account.id);
    return { id: account.id, auth: token(account.id, role) };
  }
  async function event(availableSeats = 3, startsAt = future, pricePaise = 1250) {
    const row = await db.event.create({
      data: {
        eventCode: randomUUID(),
        name: "Concert",
        venue: "Hall",
        category: "Music",
        startsAt,
        pricePaise,
        availableSeats,
      },
    });
    events.push(row.id);
    return row.id;
  }
  const inventory = async (id: string) =>
    (await db.event.findUniqueOrThrow({ where: { id } })).availableSeats;
  const records = (eventId: string) => db.booking.findMany({ where: { eventId } });
  const book = (id: string, auth: string, tickets: number) =>
    api.post(`/api/events/${id}/book`).set("Authorization", auth).send({ tickets });
  return { db, api, user, event, token, inventory, records, book };
}
