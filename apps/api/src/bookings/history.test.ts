import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { bookingFixture, future, maxInt, now } from "./fixture.js";

const { api, db, user, event, inventory, records, book, token } = bookingFixture();
const cancel = (id: string, auth: string) =>
  api.post(`/api/bookings/${id}/cancel`).set("Authorization", auth);
const history = (auth: string) => api.get("/api/bookings/me").set("Authorization", auth);

async function setup() {
  const [owner, other, id] = await Promise.all([user(), user(), event()]);
  const created = await book(id, owner.auth, 2);
  expect(created.status).toBe(201);
  return { owner, other, id, bookingId: created.body.booking.id as string };
}

it("returns only the caller's bookings with event details and deterministic ordering", async () => {
  const { owner, other, id, bookingId } = await setup();
  const next = await event();
  vi.setSystemTime(new Date(now.getTime() + 1));
  const second = await book(next, owner.auth, 1);
  await book(next, other.auth, 1);
  expect((await api.get("/api/bookings/me")).status).toBe(401);
  const result = await history(owner.auth);
  expect(result.status).toBe(200);
  expect(result.body.bookings.map((row: { id: string }) => row.id)).toEqual([
    second.body.booking.id,
    bookingId,
  ]);
  expect(result.body.bookings[1]).toMatchObject({
    userId: owner.id,
    eventId: id,
    tickets: 2,
    unitPricePaise: 1250,
    totalPricePaise: "2500",
    status: "CONFIRMED",
    bookedAt: now.toISOString(),
    cancelledAt: null,
    event: { id, name: "Concert", venue: "Hall", startsAt: future.toISOString() },
  });
});

it("rejects unauthenticated, non-owner, unknown and started cancellations", async () => {
  const { owner, other, id, bookingId } = await setup();
  expect((await api.post(`/api/bookings/${bookingId}/cancel`)).status).toBe(401);
  expect((await cancel(randomUUID(), owner.auth)).status).toBe(404);
  expect((await cancel(bookingId, other.auth)).status).toBe(403);
  vi.setSystemTime(future);
  expect((await cancel(bookingId, token(owner.id))).body).toEqual({
    error: { code: "EVENT_STARTED" },
  });
  expect(await inventory(id)).toBe(1);
  expect(await records(id)).toEqual([
    expect.objectContaining({ status: "CONFIRMED", cancelledAt: null }),
  ]);
});

it("cancels exactly once under concurrency and preserves historical fields", async () => {
  const { owner, id, bookingId } = await setup();
  const outcomes = await Promise.all([
    cancel(bookingId, owner.auth),
    cancel(bookingId, owner.auth),
  ]);
  expect(outcomes.map((outcome) => outcome.status).sort()).toEqual([200, 409]);
  expect((await cancel(bookingId, owner.auth)).body).toEqual({
    error: { code: "BOOKING_CANCELLED" },
  });
  expect(await inventory(id)).toBe(3);
  expect(await records(id)).toEqual([
    expect.objectContaining({
      id: bookingId,
      tickets: 2,
      unitPricePaise: 1250,
      totalPricePaise: 2500n,
      bookedAt: now,
      cancelledAt: now,
      status: "CANCELLED",
    }),
  ]);
  expect((await history(owner.auth)).body.bookings[0].status).toBe("CANCELLED");
});

it("rolls back the status transition if restoring seats would overflow", async () => {
  const { owner, id, bookingId } = await setup();
  await db.event.update({ where: { id }, data: { availableSeats: maxInt } });
  expect((await cancel(bookingId, owner.auth)).body).toEqual({
    error: { code: "SEAT_LIMIT_EXCEEDED" },
  });
  expect(await inventory(id)).toBe(maxInt);
  expect(await records(id)).toEqual([
    expect.objectContaining({ status: "CONFIRMED", cancelledAt: null }),
  ]);
});
