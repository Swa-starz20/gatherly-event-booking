import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { bookingFixture, maxInt, now } from "./fixture.js";

const { api, user, event, inventory, records, book } = bookingFixture();
const add = (id: string, auth: string, seats: unknown) =>
  api.post(`/api/events/${id}/add-seats`).set("Authorization", auth).send({ seats });

it("restricts additions to administrators and rejects invalid, missing and started events", async () => {
  const [admin, customer, id, started] = await Promise.all([
    user("ADMIN"),
    user(),
    event(),
    event(3, now),
  ]);
  expect((await api.post(`/api/events/${id}/add-seats`).send({ seats: 1 })).status).toBe(401);
  expect((await add(id, customer.auth, 1)).status).toBe(403);
  expect((await add(randomUUID(), admin.auth, 1)).status).toBe(404);
  for (const quantity of [0, -1, 1.5, "2", maxInt + 1, undefined]) {
    expect((await add(id, admin.auth, quantity)).status).toBe(400);
  }
  expect((await add(started, admin.auth, 1)).body).toEqual({ error: { code: "EVENT_STARTED" } });
  expect(await inventory(started)).toBe(3);
  expect(await inventory(id)).toBe(3);
  const result = await add(id, admin.auth, 50);
  expect(result.status).toBe(200);
  expect(result.body.event.availableSeats).toBe(53);
  expect(await inventory(id)).toBe(53);
});

it("rejects overflow while allowing all confirmed tickets to be restored", async () => {
  const [admin, owner, id] = await Promise.all([user("ADMIN"), user(), event(maxInt - 1)]);
  expect((await book(id, owner.auth, 2)).status).toBe(201);
  expect((await add(id, admin.auth, 2)).body).toEqual({ error: { code: "SEAT_LIMIT_EXCEEDED" } });
  expect(await inventory(id)).toBe(maxInt - 3);
  expect((await add(id, admin.auth, 1)).status).toBe(200);
  const [booking] = await records(id);
  expect(
    (await api.post(`/api/bookings/${booking?.id}/cancel`).set("Authorization", owner.auth)).status,
  ).toBe(200);
  expect(await inventory(id)).toBe(maxInt);
  expect((await add(id, admin.auth, 1)).status).toBe(409);
});

it("keeps inventory exact when administrators and customers update it concurrently", async () => {
  const [admin, owner, id] = await Promise.all([user("ADMIN"), user(), event()]);
  const results = await Promise.all([
    add(id, admin.auth, 50),
    book(id, owner.auth, 2),
    add(id, admin.auth, 5),
  ]);
  expect(results.map((result) => result.status)).toEqual([200, 201, 200]);
  expect(await inventory(id)).toBe(56);
  expect(await records(id)).toEqual([expect.objectContaining({ userId: owner.id, tickets: 2 })]);
});
