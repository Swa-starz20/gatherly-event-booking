import { Prisma, type Booking, type Event, type PrismaClient } from "@prisma/client";
import type { RequestHandler } from "express";
import { z } from "zod";
import { authError } from "../auth/accounts.js";

export const maxInventory = 2_147_483_647;
export const positiveQuantity = z.number().int().min(1).max(maxInventory);

export async function lockEvent(tx: Prisma.TransactionClient, id: string) {
  const [event] = await tx.$queryRaw<Pick<Event, "id" | "startsAt" | "pricePaise">[]>`
    SELECT "id", "startsAt", "pricePaise" FROM "Event" WHERE "id" = ${id} FOR UPDATE
  `;
  return event;
}

export function bookingJson<T extends Booking>(booking: T) {
  return { ...booking, totalPricePaise: booking.totalPricePaise.toString() };
}

const bookingInput = z.strictObject({ tickets: positiveQuantity });

export function createBooking(db: PrismaClient): RequestHandler<{ id: string }> {
  return async (req, res) => {
    const parsed = bookingInput.safeParse(req.body);
    if (!parsed.success) return authError(res, 400, "INVALID_INPUT");
    const { tickets } = parsed.data;
    const { id } = req.params;
    const { userId } = res.locals.auth as { userId: string };
    try {
      const result = await db.$transaction(async (tx) => {
        const event = await lockEvent(tx, id);
        if (!event) return { status: 404, code: "NOT_FOUND" } as const;
        const now = new Date();
        if (event.startsAt <= now) return { status: 409, code: "EVENT_STARTED" } as const;
        const updated = await tx.event.updateMany({
          where: { id, startsAt: { gt: now }, availableSeats: { gte: tickets } },
          data: { availableSeats: { decrement: tickets } },
        });
        if (!updated.count) return { status: 409, code: "INSUFFICIENT_SEATS" } as const;
        const booking = await tx.booking.create({
          data: {
            userId,
            eventId: id,
            tickets,
            unitPricePaise: event.pricePaise,
            totalPricePaise: BigInt(tickets) * BigInt(event.pricePaise),
            bookedAt: now,
          },
        });
        return { booking };
      });
      if ("code" in result && result.code) return authError(res, result.status, result.code);
      res.status(201).json({ booking: bookingJson(result.booking) });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
        return authError(res, 401, "UNAUTHENTICATED");
      }
      throw error;
    }
  };
}
