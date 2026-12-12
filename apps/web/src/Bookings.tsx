import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ApiError,
  errorMessage,
  type Booking,
  type CustomerApi,
  type HistoryBooking,
} from "./api.js";
import { money, useClock, useCustomerQuery, when } from "./customer.js";

function BookingCard({
  booking,
  api,
  now,
  onCancelled,
  refresh,
}: {
  booking: HistoryBooking;
  api: CustomerApi;
  now: number;
  onCancelled: () => void;
  refresh: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [updated, setUpdated] = useState<Booking>();
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const record = updated ?? booking;
  const cancelled = record.status === "CANCELLED";
  const started = Date.parse(booking.event.startsAt) <= now;
  const eligible = !cancelled && !started && !blocked;

  async function cancel() {
    if (!eligible || pending.current || Date.parse(booking.event.startsAt) <= Date.now()) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ booking: Booking }>(
        `/bookings/${encodeURIComponent(booking.id)}/cancel`,
        { method: "POST" },
      );
      setUpdated(result.booking);
      setConfirming(false);
      onCancelled();
    } catch (failure) {
      setError(errorMessage(failure));
      if (failure instanceof ApiError && failure.status === 409) {
        setConfirming(false);
        if (["EVENT_STARTED", "BOOKING_CANCELLED"].includes(failure.code)) setBlocked(true);
        refresh();
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <article className="panel booking-card">
      <div className="booking-top">
        <div>
          <p className="eyebrow">{booking.event.category}</p>
          <h2>{booking.event.name}</h2>
          <p className="muted">
            {booking.event.venue} ·{" "}
            <time dateTime={booking.event.startsAt}>{when(booking.event.startsAt)}</time>
          </p>
        </div>
        <span className={cancelled ? "badge cancelled" : "badge confirmed"}>
          {cancelled ? "Cancelled" : "Confirmed"}
        </span>
      </div>
      <dl className="booking-details">
        <div>
          <dt>Reference</dt>
          <dd className="reference">{booking.id}</dd>
        </div>
        <div>
          <dt>Booked on</dt>
          <dd>
            <time dateTime={booking.bookedAt}>{when(booking.bookedAt)}</time>
          </dd>
        </div>
        <div>
          <dt>Tickets</dt>
          <dd>{booking.tickets}</dd>
        </div>
        <div>
          <dt>Price per ticket</dt>
          <dd>{money(booking.unitPricePaise)}</dd>
        </div>
        <div>
          <dt>Historical total</dt>
          <dd>{money(booking.totalPricePaise)}</dd>
        </div>
        {record.cancelledAt && (
          <div>
            <dt>Cancelled on</dt>
            <dd>
              <time dateTime={record.cancelledAt}>{when(record.cancelledAt)}</time>
            </dd>
          </div>
        )}
      </dl>
      <button
        type="button"
        className="secondary"
        disabled={!eligible || busy}
        onClick={() => setConfirming(true)}
        aria-label={`Cancel booking ${booking.id}`}
        aria-expanded={confirming && eligible}
      >
        {cancelled
          ? "Already cancelled"
          : started
            ? "Event started"
            : blocked
              ? "Cancellation unavailable"
              : "Cancel booking"}
      </button>
      {confirming && eligible && (
        <div className="notice" role="group" aria-label="Cancellation confirmation">
          <p>
            Cancel this booking and release {booking.tickets}{" "}
            {booking.tickets === 1 ? "seat" : "seats"}?
          </p>
          <div className="actions">
            <button type="button" className="danger" disabled={busy} onClick={cancel}>
              {busy ? "Cancelling…" : "Confirm cancellation"}
            </button>
            <button
              type="button"
              className="quiet"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Keep booking
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}

export function Bookings({ api }: { api: CustomerApi }) {
  const [success, setSuccess] = useState(false);
  const { data, loading, error, refresh } = useCustomerQuery<{ bookings: HistoryBooking[] }>(
    api,
    "/bookings/me",
  );
  const now = useClock();
  return (
    <main id="main" tabIndex={-1} className="shell page">
      <div className="page-heading">
        <h1>My Bookings</h1>
        <p className="muted">View your tickets and manage upcoming bookings.</p>
      </div>
      {success && (
        <p role="status" className="notice success">
          Booking cancelled.
        </p>
      )}
      {loading && (
        <p role="status" className="notice">
          Loading bookings…
        </p>
      )}
      {error && (
        <div className="notice error">
          <p role="alert">{error}</p>
          <button type="button" className="secondary" onClick={refresh}>
            Try again
          </button>
        </div>
      )}
      {!loading && !error && data?.bookings.length === 0 && (
        <div className="panel empty">
          <h2>No bookings yet</h2>
          <p>Find an event you’d like to attend.</p>
          <Link to="/events">Discover events</Link>
        </div>
      )}
      <div className="booking-list">
        {data?.bookings.map((booking) => (
          <BookingCard
            key={booking.id}
            booking={booking}
            api={api}
            now={now}
            refresh={refresh}
            onCancelled={() => {
              setSuccess(true);
              refresh();
            }}
          />
        ))}
      </div>
    </main>
  );
}
