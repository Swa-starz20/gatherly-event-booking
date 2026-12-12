# Acceptance Criteria

## Authentication

- `POST /api/auth/register` creates a customer; public input cannot grant administrator role.
- `POST /api/auth/login` authenticates credentials and returns a JWT.
- Protected endpoints reject missing, invalid, and expired JWTs; authorization distinguishes customers from administrators.

## Events

- Admins can create, update, and delete events with `POST /api/events`, `PUT /api/events/:id`, and `DELETE /api/events/:id`; non-admins are rejected.
- `GET /api/events` returns upcoming events. `GET /api/events/search` supports name, venue, category, date range, and price range filters.
- Events have a unique ID, normalized unique event code, name, venue, category, date/time, ticket price, and available seats.

### Event API contract

- Create accepts `{ eventCode, name, venue, category, startsAt, pricePaise, availableSeats }` and returns `201 { event }`.
- Update accepts a non-empty subset of `eventCode`, `name`, `venue`, `category`, `startsAt`, and `pricePaise`. It returns `200 { event }`. Supplying `availableSeats` is invalid.
- Delete returns `204` for an event without booking history. Any booking history blocks deletion with `409 EVENT_HAS_BOOKINGS`. Changing the start time while confirmed bookings exist returns `409 EVENT_HAS_CONFIRMED_BOOKINGS`. Listing and search return `200 { events }` in start-time then ID order.
- Listing and search require a valid bearer token. Create, update, and delete require the administrator role.
- Search parameters are `name`, `venue`, `category`, `from`, `to`, `minPricePaise`, and `maxPricePaise`. Text filters combine with AND. Name and venue are case-insensitive partial matches. Category is a case-insensitive exact match. Date and price bounds are inclusive.
- Shared error shapes are `{ error: { code } }`: `INVALID_INPUT` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), and `EVENT_CODE_IN_USE` (409).

## Bookings

- All four endpoints require a bearer token. Seat addition also requires the administrator role. Any authenticated account can book.
- `POST /api/events/:id/book` accepts `{ tickets: 2 }` and returns `201 { booking }`. Booking and inventory decrement commit together.
- `POST /api/events/:id/add-seats` accepts `{ seats: 50 }` and returns `200 { event }` with updated inventory. Additions are limited to upcoming events and must leave room to restore all confirmed tickets.
- `GET /api/bookings/me` returns `200 { bookings }`, scoped to the caller and ordered by booking time then ID, both descending. Each item includes current `event: { id, eventCode, name, venue, category, startsAt }`.
- `POST /api/bookings/:id/cancel` returns `200 { booking }`. Only the owner can cancel, and only before the event starts. Cancellation and seat restoration commit together, at most once.
- A booking contains `id`, `userId`, `eventId`, `tickets`, `unitPricePaise`, `totalPricePaise`, `bookedAt`, `status` and `cancelledAt`. IDs are UUIDs and timestamps are UTC ISO strings. Status is `CONFIRMED` or `CANCELLED`. `cancelledAt` is null until cancellation. Unit price is an integer and total price is a decimal string in paise. Both are historical prices. Quantity fields accept integers from 1 through 2,147,483,647.
- Errors use `{ error: { code } }`. Shared codes are `INVALID_INPUT` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403, including cancellation by a different account), and `NOT_FOUND` (404). Conflict codes (409) are `EVENT_STARTED` for booking, cancellation or seat addition at or after start, `INSUFFICIENT_SEATS` for booking, `BOOKING_CANCELLED` for a repeated cancellation before start, and `SEAT_LIMIT_EXCEEDED` for a seat increase or restoration above the supported bound.

## Frontend

- Customers can register, log in, browse upcoming events, discover and filter events, select tickets, confirm bookings, view history, and cancel eligible bookings.
- Administrators can create, edit, delete, and add seats to events.
- The responsive, accessible interface provides loading, empty, success, and error states; ineligible booking and cancellation controls are disabled.
- All mandatory functionality uses the real backend.
