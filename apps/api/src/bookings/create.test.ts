import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { bookingFixture, maxInt, now } from "./fixture.js";

const { api, db, user, event, token, inventory, records, book } = bookingFixture();

it("persists the owner, inventory and exact historical paise, including totals larger than safe JSON integers", async () => {
  const owner = await user();
  const id = await event(maxInt, undefined, maxInt);
  const response = await book(id, owner.auth, maxInt);
  const total = BigInt(maxInt) ** 2n;
  expect(response.status).toBe(201);
  const expected = {
    userId: owner.id,
    eventId: id,
    tickets: maxInt,
    unitPricePaise: maxInt,
    status: "CONFIRMED",
    cancelledAt: null,
  };
  expect(response.body.booking).toMatchObject({
    ...expected,
    id: expect.any(String),
    totalPricePaise: total.toString(),
    bookedAt: now.toISOString(),
  });
  expect(await inventory(id)).toBe(0);
  await db.event.update({ where: { id }, data: { pricePaise: 5 } });
  expect(await records(id)).toEqual([
    expect.objectContaining({
      ...expected,
      id: response.body.booking.id,
      totalPricePaise: total,
      bookedAt: now,
    }),
  ]);
});

it("rejects unauthenticated, invalid, unknown, started and insufficient requests without mutations", async () => {
  const owner = await user();
  const id = await event();
  const started = await event(3, now);
  expect((await api.post(`/api/events/${id}/book`).send({ tickets: 1 })).status).toBe(401);
  for (const body of [
    { tickets: 0 },
    { tickets: -1 },
    { tickets: 1.5 },
    { tickets: "1" },
    { tickets: maxInt + 1 },
    {},
    { tickets: 1, userId: owner.id },
  ]) {
    expect(
      (await api.post(`/api/events/${id}/book`).set("Authorization", owner.auth).send(body)).body,
    ).toEqual({ error: { code: "INVALID_INPUT" } });
  }
  expect(
    (
      await api
        .post(`/api/events/${id}/book`)
        .set("Authorization", owner.auth)
        .type("json")
        .send("{")
    ).status,
  ).toBe(400);
  expect((await book(randomUUID(), owner.auth, 1)).status).toBe(404);
  expect((await book(started, owner.auth, 1)).body).toEqual({ error: { code: "EVENT_STARTED" } });
  expect((await book(id, owner.auth, 4)).body).toEqual({ error: { code: "INSUFFICIENT_SEATS" } });
  for (const eventId of [id, started]) {
    expect(await inventory(eventId)).toBe(3);
    expect(await records(eventId)).toEqual([]);
  }
});

it("rolls back the decrement when the owner foreign key rejects the booking insert", async () => {
  const id = await event();
  expect((await book(id, token(randomUUID()), 2)).status).toBe(401);
  expect(await inventory(id)).toBe(3);
  expect(await records(id)).toEqual([]);
});

it("allows just one concurrent booking when seats cannot satisfy both", async () => {
  const [a, b, id] = await Promise.all([user(), user(), event()]);
  const outcomes = await Promise.all([book(id, a.auth, 2), book(id, b.auth, 2)]);
  expect(outcomes.map((outcome) => outcome.status).sort()).toEqual([201, 409]);
  const winner = outcomes.find((outcome) => outcome.status === 201);
  expect(await inventory(id)).toBe(1);
  expect(await records(id)).toEqual([
    expect.objectContaining({ id: winner?.body.booking.id, tickets: 2 }),
  ]);
});
