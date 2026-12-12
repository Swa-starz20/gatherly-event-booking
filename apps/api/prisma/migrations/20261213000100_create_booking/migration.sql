CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

CREATE TABLE "Booking" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "tickets" INTEGER NOT NULL,
    "unitPricePaise" INTEGER NOT NULL,
    "totalPricePaise" BIGINT NOT NULL,
    "bookedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "cancelledAt" TIMESTAMP(3),
    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Booking_valid_amounts" CHECK ("tickets" > 0 AND "unitPricePaise" >= 0 AND "totalPricePaise" = "tickets"::BIGINT * "unitPricePaise"),
    CONSTRAINT "Booking_valid_cancellation" CHECK (("status" = 'CANCELLED') = ("cancelledAt" IS NOT NULL)),
    CONSTRAINT "Booking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Booking_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "Booking_userId_bookedAt_id_idx" ON "Booking"("userId", "bookedAt", "id");
CREATE INDEX "Booking_eventId_status_idx" ON "Booking"("eventId", "status");
