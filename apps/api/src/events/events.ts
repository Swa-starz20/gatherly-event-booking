import { Prisma, type PrismaClient } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { authenticate, authError, requireRole } from "../auth/accounts.js";

import { createBooking, lockEvent, maxInventory, positiveQuantity } from "../bookings/bookings.js";

const code = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .transform((value) => value.toUpperCase());
const text = (limit: number) => z.string().trim().min(1).max(limit);
const timestamp = z
  .string()
  .datetime({ offset: true })
  .refine((value) => Date.parse(value) > Date.now());
const nonNegativeInt = z.number().int().min(0).max(2_147_483_647);
const queryFilters = z
  .strictObject({
    name: z.string().trim().min(1).max(160).optional(),
    venue: z.string().trim().min(1).max(160).optional(),
    category: z.string().trim().min(1).max(80).optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
    minPricePaise: z.string().regex(/^\d+$/).transform(Number).pipe(nonNegativeInt).optional(),
    maxPricePaise: z.string().regex(/^\d+$/).transform(Number).pipe(nonNegativeInt).optional(),
  })
  .refine((query) => !query.from || !query.to || Date.parse(query.from) <= Date.parse(query.to))
  .refine(
    (query) =>
      query.minPricePaise === undefined ||
      query.maxPricePaise === undefined ||
      query.minPricePaise <= query.maxPricePaise,
  );
const createEvent = z.strictObject({
  eventCode: code,
  name: text(160),
  venue: text(160),
  category: text(80),
  startsAt: timestamp,
  pricePaise: nonNegativeInt,
  availableSeats: nonNegativeInt,
});
const seatAddition = z.strictObject({ seats: positiveQuantity });
const updateEvent = z
  .strictObject({
    eventCode: code.optional(),
    name: text(160).optional(),
    venue: text(160).optional(),
    category: text(80).optional(),
    startsAt: timestamp.optional(),
    pricePaise: nonNegativeInt.optional(),
  })
  .refine((value) => Object.keys(value).length > 0);
export function eventRoutes(db: PrismaClient, env: NodeJS.ProcessEnv) {
  const router = Router();
  router.post("/", authenticate(env), requireRole("ADMIN"), async (req, res) => {
    const input = createEvent.safeParse(req.body);
    if (!input.success) return authError(res, 400, "INVALID_INPUT");
    try {
      const event = await db.event.create({
        data: { ...input.data, startsAt: new Date(input.data.startsAt) },
      });
      return res.status(201).json({ event });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return authError(res, 409, "EVENT_CODE_IN_USE");
      }
      throw error;
    }
  });
  router.get("/", authenticate(env), async (_req, res) => {
    const events = await db.event.findMany({
      where: { startsAt: { gt: new Date() } },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    });
    res.json({ events });
  });
  router.get("/search", authenticate(env), async (req, res) => {
    const parsed = queryFilters.safeParse(req.query);
    if (!parsed.success) return authError(res, 400, "INVALID_INPUT");
    const query = parsed.data;
    const now = new Date();
    const startsAt = query.from
      ? {
          gte: new Date(Math.max(now.getTime(), Date.parse(query.from))),
          ...(query.to ? { lte: new Date(query.to) } : {}),
        }
      : { gt: now, ...(query.to ? { lte: new Date(query.to) } : {}) };
    const events = await db.event.findMany({
      where: {
        startsAt,
        ...(query.name ? { name: { contains: query.name, mode: "insensitive" } } : {}),
        ...(query.venue ? { venue: { contains: query.venue, mode: "insensitive" } } : {}),
        ...(query.category ? { category: { equals: query.category, mode: "insensitive" } } : {}),
        ...(query.minPricePaise !== undefined || query.maxPricePaise !== undefined
          ? {
              pricePaise: {
                ...(query.minPricePaise !== undefined ? { gte: query.minPricePaise } : {}),
                ...(query.maxPricePaise !== undefined ? { lte: query.maxPricePaise } : {}),
              },
            }
          : {}),
      },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    });
    res.json({ events });
  });
  router.post("/:id/book", authenticate(env), createBooking(db));
  router.post("/:id/add-seats", authenticate(env), requireRole("ADMIN"), async (req, res) => {
    const input = seatAddition.safeParse(req.body);
    if (!input.success) return authError(res, 400, "INVALID_INPUT");
    const { id } = req.params;
    const { seats } = input.data;
    const result = await db.$transaction(async (tx) => {
      const event = await lockEvent(tx, id);
      if (!event) return { status: 404, code: "NOT_FOUND" } as const;
      const now = new Date();
      if (event.startsAt <= now) return { status: 409, code: "EVENT_STARTED" } as const;
      const [{ reserved } = { reserved: 0n }] = await tx.$queryRaw<{ reserved: bigint }[]>`
        SELECT COALESCE(SUM("tickets"), 0) AS "reserved" FROM "Booking"
        WHERE "eventId" = ${id} AND "status" = 'CONFIRMED'
      `;
      const remaining = BigInt(maxInventory - seats) - reserved;
      if (remaining < 0n) return { status: 409, code: "SEAT_LIMIT_EXCEEDED" } as const;
      const [updated] = await tx.event.updateManyAndReturn({
        where: { id, startsAt: { gt: now }, availableSeats: { lte: Number(remaining) } },
        data: { availableSeats: { increment: seats } },
      });
      if (!updated) return { status: 409, code: "SEAT_LIMIT_EXCEEDED" } as const;
      return { event: updated };
    });
    if ("code" in result && result.code) return authError(res, result.status, result.code);
    res.json({ event: result.event });
  });
  router.put("/:id", authenticate(env), requireRole("ADMIN"), async (req, res) => {
    const input = updateEvent.safeParse(req.body);
    if (!input.success) return authError(res, 400, "INVALID_INPUT");
    try {
      const data = Object.fromEntries(
        Object.entries(input.data).filter(([, value]) => value !== undefined),
      ) as Prisma.EventUpdateInput;
      const { id } = req.params;
      const result = await db.$transaction(async (tx) => {
        const current = await lockEvent(tx, id);
        if (!current) return { status: 404, code: "NOT_FOUND" } as const;
        if (input.data.startsAt) {
          const startsAt = new Date(input.data.startsAt);
          if (startsAt <= new Date()) return { status: 400, code: "INVALID_INPUT" } as const;
          if (startsAt.getTime() !== current.startsAt.getTime()) {
            const confirmed = await tx.booking.findFirst({
              where: { eventId: id, status: "CONFIRMED" },
              select: { id: true },
            });
            if (confirmed) return { status: 409, code: "EVENT_HAS_CONFIRMED_BOOKINGS" } as const;
          }
          data.startsAt = startsAt;
        }
        const event = await tx.event.update({ where: { id }, data });
        return { event };
      });
      if ("code" in result && result.code) return authError(res, result.status, result.code);
      return res.json({ event: result.event });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        return authError(res, 404, "NOT_FOUND");
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return authError(res, 409, "EVENT_CODE_IN_USE");
      }
      throw error;
    }
  });
  router.delete("/:id", authenticate(env), requireRole("ADMIN"), async (req, res) => {
    try {
      const { id } = req.params;
      const result = await db.$transaction(async (tx) => {
        const event = await lockEvent(tx, id);
        if (!event) return { status: 404, code: "NOT_FOUND" } as const;
        const booking = await tx.booking.findFirst({
          where: { eventId: id },
          select: { id: true },
        });
        if (booking) return { status: 409, code: "EVENT_HAS_BOOKINGS" } as const;
        await tx.event.delete({ where: { id } });
        return { status: 204 } as const;
      });
      if ("code" in result && result.code) return authError(res, result.status, result.code);
      return res.sendStatus(204);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        return authError(res, 404, "NOT_FOUND");
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        return authError(res, 409, "EVENT_HAS_BOOKINGS");
      }
      throw error;
    }
  });
  return router;
}
