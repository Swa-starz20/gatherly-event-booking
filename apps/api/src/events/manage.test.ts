import { randomUUID } from "node:crypto";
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
const ids: string[] = [];
async function seed() {
  const event = await db.event.create({
    data: {
      eventCode: randomUUID().toUpperCase(),
      name: "Editing event",
      venue: "Hall",
      category: "Music",
      startsAt: new Date("2035-04-10T19:30:00Z"),
      pricePaise: 10000,
      availableSeats: 12,
    },
  });
  ids.push(event.id);
  return event;
}
const update = (id: string, token: string, body: object) =>
  request(app).put(`/api/events/${id}`).set("Authorization", `Bearer ${token}`).send(body);
afterAll(async () => {
  if (ids.length) await db.event.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

it("lets admins update permitted fields while preserving inventory", async () => {
  const event = await seed();
  const result = await update(event.id, admin, { name: "Updated", pricePaise: 15000 });
  expect(result.status).toBe(200);
  expect(result.body.event.name).toBe("Updated");
  expect(result.body.event.pricePaise).toBe(15000);
  expect(result.body.event.availableSeats).toBe(12);
  expect((await update(event.id, admin, { availableSeats: 0 })).status).toBe(400);
  expect((await update(event.id, admin, { name: "" })).status).toBe(400);
  expect(await db.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
    name: "Updated",
    pricePaise: 15000,
    availableSeats: 12,
  });
});

it("enforces event roles and reports unknown IDs", async () => {
  const event = await seed();
  expect((await update(event.id, customer, { name: "No" })).status).toBe(403);
  expect(
    (
      await request(app)
        .put("/api/events/unknown")
        .set("Authorization", `Bearer ${admin}`)
        .send({ name: "No" })
    ).status,
  ).toBe(404);
  expect(
    (
      await request(app)
        .delete(`/api/events/${event.id}`)
        .set("Authorization", `Bearer ${customer}`)
    ).status,
  ).toBe(403);
});

it("rejects normalized code conflicts, allows an unchanged code, and deletes events", async () => {
  const first = await seed();
  const second = await seed();
  expect(
    (await update(first.id, admin, { eventCode: ` ${first.eventCode.toLowerCase()} ` })).status,
  ).toBe(200);
  expect(
    (await update(second.id, admin, { eventCode: first.eventCode.toLowerCase() })).status,
  ).toBe(409);
  expect(
    (await request(app).delete(`/api/events/${first.id}`).set("Authorization", `Bearer ${admin}`))
      .status,
  ).toBe(204);
  expect(await db.event.findUnique({ where: { id: first.id } })).toBeNull();
  expect(
    (await request(app).delete("/api/events/unknown").set("Authorization", `Bearer ${admin}`))
      .status,
  ).toBe(404);
});
