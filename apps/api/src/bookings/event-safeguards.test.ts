import { expect, it } from "vitest";
import { bookingFixture, future } from "./fixture.js";

const { api, user, event, records, inventory, book, db } = bookingFixture();
const remove = (id: string, auth: string) =>
  api.delete(`/api/events/${id}`).set("Authorization", auth);
const edit = (id: string, auth: string, body: object) =>
  api.put(`/api/events/${id}`).set("Authorization", auth).send(body);
const cancel = (id: string, auth: string) =>
  api.post(`/api/bookings/${id}/cancel`).set("Authorization", auth);
const later = new Date(future.getTime() + 86_400_000);

it("rejects deletion with confirmed or cancelled history and still deletes unbooked events", async () => {
  const [admin, owner, id, empty] = await Promise.all([user("ADMIN"), user(), event(), event()]);
  expect((await remove(empty, admin.auth)).status).toBe(204);
  const created = await book(id, owner.auth, 2);
  expect(created.status).toBe(201);
  expect((await remove(id, admin.auth)).body).toEqual({ error: { code: "EVENT_HAS_BOOKINGS" } });
  expect((await cancel(created.body.booking.id, owner.auth)).status).toBe(200);
  expect((await remove(id, admin.auth)).body).toEqual({ error: { code: "EVENT_HAS_BOOKINGS" } });
  expect(await inventory(id)).toBe(3);
  expect(await records(id)).toEqual([expect.objectContaining({ status: "CANCELLED" })]);
});

it("blocks rescheduling with confirmed bookings but permits price and name changes", async () => {
  const [admin, owner, id] = await Promise.all([user("ADMIN"), user(), event()]);
  const created = await book(id, owner.auth, 2);
  expect(created.status).toBe(201);
  expect((await edit(id, admin.auth, { startsAt: later })).body).toEqual({
    error: { code: "EVENT_HAS_CONFIRMED_BOOKINGS" },
  });
  expect(
    (await edit(id, admin.auth, { startsAt: future, pricePaise: 500, name: "New name" })).status,
  ).toBe(200);
  expect((await edit(id, admin.auth, { availableSeats: 300 })).status).toBe(400);
  expect(await inventory(id)).toBe(1);
  expect(await records(id)).toEqual([
    expect.objectContaining({ unitPricePaise: 1250, totalPricePaise: 2500n }),
  ]);
  expect((await cancel(created.body.booking.id, owner.auth)).status).toBe(200);
  expect((await edit(id, admin.auth, { startsAt: later })).status).toBe(200);
});

it("serializes deletion against booking without losing inventory or creating an orphan", async () => {
  const [admin, owner, id] = await Promise.all([user("ADMIN"), user(), event()]);
  const [placed, removed] = await Promise.all([book(id, owner.auth, 2), remove(id, admin.auth)]);
  if (placed.status === 201) {
    expect(removed.status).toBe(409);
    expect(await inventory(id)).toBe(1);
    expect(await records(id)).toEqual([expect.objectContaining({ id: placed.body.booking.id })]);
  } else {
    expect([placed.status, removed.status]).toEqual([404, 204]);
    expect(await db.event.findUnique({ where: { id } })).toBeNull();
    expect(await records(id)).toEqual([]);
  }
});

it("coordinates concurrent booking, cancellation and rescheduling", async () => {
  const [admin, owner, id] = await Promise.all([user("ADMIN"), user(), event()]);
  const initial = await book(id, owner.auth, 2);
  expect(initial.status).toBe(201);
  const [moved, cancelled, placed] = await Promise.all([
    edit(id, admin.auth, { startsAt: later }),
    cancel(initial.body.booking.id, owner.auth),
    book(id, owner.auth, 1),
  ]);
  expect([cancelled.status, placed.status]).toEqual([200, 201]);
  expect([200, 409]).toContain(moved.status);
  expect(await inventory(id)).toBe(2);
  expect(await records(id)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: initial.body.booking.id, status: "CANCELLED" }),
      expect.objectContaining({ id: placed.body.booking.id, status: "CONFIRMED" }),
    ]),
  );
  const stored = await db.event.findUniqueOrThrow({ where: { id } });
  expect(stored.startsAt).toEqual(moved.status === 200 ? later : future);
});

it("enforces booking amounts, cancellation consistency and restrictive references in PostgreSQL", async () => {
  const [owner, id] = await Promise.all([user(), event()]);
  const created = await book(id, owner.auth, 2);
  expect(created.status).toBe(201);
  const bookingId = created.body.booking.id as string;
  for (const data of [
    { tickets: 0 },
    { unitPricePaise: -1 },
    { totalPricePaise: 1n },
    { status: "CANCELLED" as const },
  ]) {
    await expect(db.booking.update({ where: { id: bookingId }, data })).rejects.toThrow(
      /check constraint/,
    );
  }
  await expect(db.user.delete({ where: { id: owner.id } })).rejects.toMatchObject({
    code: "P2003",
  });
  await expect(db.event.delete({ where: { id } })).rejects.toMatchObject({ code: "P2003" });
  expect(await inventory(id)).toBe(1);
  expect(await records(id)).toEqual([
    expect.objectContaining({ tickets: 2, totalPricePaise: 2500n, status: "CONFIRMED" }),
  ]);
});
