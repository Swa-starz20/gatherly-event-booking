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
- Delete returns `204`. Listing and search return `200 { events }` in start-time then ID order.
- Listing and search require a valid bearer token. Create, update, and delete require the administrator role.
- Search parameters are `name`, `venue`, `category`, `from`, `to`, `minPricePaise`, and `maxPricePaise`. Text filters combine with AND. Name and venue are case-insensitive partial matches. Category is a case-insensitive exact match. Date and price bounds are inclusive.
- Shared error shapes are `{ error: { code } }`: `INVALID_INPUT` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), and `EVENT_CODE_IN_USE` (409).

## Bookings

- `POST /api/events/:id/book` books a positive integer quantity for the authenticated customer. Insufficient seats and started events are rejected without changing inventory.
- A booking stores user, event, quantity, historical total price, timestamp, and confirmed/cancelled status. Booking and inventory decrement are transactional.
- Once booking history exists, event deletion must be rejected when bookings exist and rescheduling must be restricted while confirmed bookings exist. These safeguards are pending the booking feature batch.
- `GET /api/bookings/me` returns only the caller's bookings. `POST /api/bookings/:id/cancel` permits the owner to cancel before event start.
- `POST /api/events/:id/add-seats` is administrator-only. Seat restoration is transactional and a booking can restore seats only once.
- Concurrent bookings cannot oversell; concurrent cancellations cannot restore seats twice.

## Frontend

- Customers can register, log in, browse upcoming events, discover and filter events, select tickets, confirm bookings, view history, and cancel eligible bookings.
- Administrators can create, edit, delete, and add seats to events.
- The responsive, accessible interface provides loading, empty, success, and error states; ineligible booking and cancellation controls are disabled.
- All mandatory functionality uses the real backend.
