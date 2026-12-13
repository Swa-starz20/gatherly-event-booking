import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, errorMessage, type Booking, type CustomerApi, type Event } from "./api.js";
import { maxQuantity, money, useClock, useCustomerQuery, when } from "./customer.js";

const filters = [
  ["name", "Event name", "search", 160],
  ["venue", "Venue", "text", 160],
  ["category", "Category", "text", 80],
  ["from", "From date", "date"],
  ["to", "To date", "date"],
  ["minPricePaise", "Minimum price (₹)", "text"],
  ["maxPricePaise", "Maximum price (₹)", "text"],
] as const;

function parsePrice(value: string) {
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new Error("Enter a price in rupees with up to two decimal places.");
  const amount = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (amount > maxQuantity) throw new Error("Enter a price of ₹2,14,74,836.47 or less.");
  return amount;
}

function localDay(value: string, end: boolean) {
  const day = new Date(`${value}T00:00:00`);
  if (!Number.isFinite(day.getTime())) throw new Error("Enter a valid date.");
  if (end) day.setHours(23, 59, 59, 999);
  return day.toISOString();
}

function eventPath(form: HTMLFormElement) {
  const fields = new FormData(form);
  const params = new URLSearchParams();
  for (const [key] of filters) {
    const value = String(fields.get(key) ?? "").trim();
    if (!value) continue;
    if (key === "from" || key === "to") params.set(key, localDay(value, key === "to"));
    else if (key.endsWith("PricePaise")) params.set(key, String(parsePrice(value)));
    else params.set(key, value);
  }
  const from = params.get("from");
  const to = params.get("to");
  if (from && to && from > to) throw new Error("Choose an end date on or after the start date.");
  const min = params.get("minPricePaise");
  const max = params.get("maxPricePaise");
  if (min !== null && max !== null && Number(min) > Number(max)) {
    throw new Error("Minimum price must be less than or equal to maximum price.");
  }
  return params.size ? `/events/search?${params}` : "/events";
}

function EventCard({
  event,
  api,
  now,
  selected,
  select,
  refresh,
  confirm,
  reportError,
}: {
  event: Event;
  api: CustomerApi;
  now: number;
  selected: boolean;
  select: () => void;
  refresh: () => void;
  confirm: (booking: Booking) => void;
  reportError: (message: string) => void;
}) {
  const [quantity, setQuantity] = useState("1");

  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const quantityInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selected) quantityInput.current?.focus();
  }, [selected]);
  const started = Date.parse(event.startsAt) <= now;
  const soldOut = event.availableSeats === 0;
  const tickets = Number(quantity);
  const valid =
    /^\d+$/.test(quantity) &&
    Number.isInteger(tickets) &&
    tickets >= 1 &&
    tickets <= event.availableSeats;

  async function book(action: FormEvent<HTMLFormElement>) {
    action.preventDefault();
    if (pending.current || !valid || Date.parse(event.startsAt) <= Date.now()) return;
    pending.current = true;
    setBusy(true);
    reportError("");
    try {
      const result = await api<{ booking: Booking }>(
        `/events/${encodeURIComponent(event.id)}/book`,
        { body: { tickets } },
      );
      confirm(result.booking);
      setQuantity("1");
      refresh();
    } catch (failure) {
      reportError(errorMessage(failure));
      if (failure instanceof ApiError && [404, 409].includes(failure.status)) refresh();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <article className="event-card panel">
      <div className="event-art" data-tone={event.category.charCodeAt(0) % 3} aria-hidden="true">
        <span />
      </div>
      <div className="event-content">
        <div className="event-meta">
          <span className="badge">{event.category}</span>
          <time dateTime={event.startsAt}>{when(event.startsAt)}</time>
        </div>
        <h3>{event.name}</h3>
        <p className="muted">{event.venue}</p>
        <div className="event-price">
          <strong>{money(event.pricePaise)}</strong>
          <span>{soldOut ? "Sold out" : `${event.availableSeats} seats available`}</span>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={started || soldOut || busy}
          aria-expanded={selected}
          aria-controls={selected ? `tickets-${event.id}` : undefined}
          aria-label={
            started
              ? "Event started"
              : soldOut
                ? "Sold out"
                : `${selected ? "Hide ticket selection" : "Select tickets"} for ${event.name}`
          }
          onClick={select}
        >
          {started
            ? "Event started"
            : soldOut
              ? "Sold out"
              : selected
                ? "Hide ticket selection"
                : "Select tickets"}
          {!selected && !soldOut && !started ? <span aria-hidden="true"> ↗</span> : null}
        </button>
        {selected && (
          <form id={`tickets-${event.id}`} className="ticket-form stack" onSubmit={book} noValidate>
            <label>
              Ticket quantity
              <input
                type="number"
                ref={quantityInput}
                min={1}
                max={event.availableSeats}
                step={1}
                value={quantity}
                disabled={busy || started || soldOut}
                aria-invalid={!valid}
                onChange={(change) => setQuantity(change.currentTarget.value)}
              />
            </label>
            {!valid && !soldOut && (
              <p className="muted">Choose from 1 to {event.availableSeats} tickets.</p>
            )}
            <p className="total-line">
              <span>{valid ? `${tickets} × ${money(event.pricePaise)}` : "Ticket total"}</span>
            </p>
            <p className="total-line">
              <span>Estimated total</span>
              <strong>{valid ? money(BigInt(event.pricePaise) * BigInt(tickets)) : "—"}</strong>
            </p>
            <button
              type="submit"
              className="primary"
              disabled={!valid || started || soldOut || busy}
            >
              {busy ? "Booking…" : "Confirm booking"}
            </button>
          </form>
        )}
      </div>
    </article>
  );
}

export function Discover({ api }: { api: CustomerApi }) {
  const [path, setPath] = useState("/events");
  const [filterError, setFilterError] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [selected, setSelected] = useState<string>();
  const [confirmation, setConfirmation] = useState<Booking>();
  const confirmationRegion = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirmation) confirmationRegion.current?.focus();
  }, [confirmation]);
  const { data, loading, error, refresh } = useCustomerQuery<{ events: Event[] }>(api, path);
  const now = useClock();
  const events = data?.events;
  const active = new URLSearchParams(path.split("?")[1]);
  const activeAdvanced = active.size - Number(active.has("name"));

  function apply(action: FormEvent<HTMLFormElement>) {
    action.preventDefault();
    try {
      setPath(eventPath(action.currentTarget));
      setFilterError("");
      setSelected(undefined);
    } catch (failure) {
      setFilterError(failure instanceof Error ? failure.message : "Check your filters.");
    }
  }

  return (
    <main id="main" tabIndex={-1} className="shell page">
      <section className="discovery-hero">
        <div>
          <p className="eyebrow">Upcoming experiences</p>
          <h1>Discover events</h1>
          <p>Find events by name, venue or category.</p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span>✦</span>
        </div>
      </section>
      <section className="panel filter-panel" aria-label="Event filters">
        <form
          onSubmit={apply}
          onReset={() => {
            setPath("/events");
            setFilterError("");
            setSelected(undefined);
          }}
        >
          <div className="search-row">
            <label>
              Event name
              <input name="name" type="search" maxLength={160} placeholder="Search by event name" />
            </label>
            <button className="primary" type="submit">
              Apply filters
            </button>
            <button className="quiet" type="reset">
              Clear filters
            </button>
          </div>
          <details className="advanced-filters">
            <summary>
              {activeAdvanced > 0 ? `More filters (${activeAdvanced})` : "More filters"}
            </summary>
            <div className="filter-grid">
              {filters.slice(1).map(([key, label, type, limit]) => (
                <label key={key}>
                  {label}
                  <input
                    name={key}
                    type={type}
                    maxLength={limit}
                    inputMode={key.endsWith("PricePaise") ? "decimal" : undefined}
                  />
                </label>
              ))}
            </div>
          </details>
          {filterError && (
            <p role="alert" className="notice error">
              {filterError}
            </p>
          )}
        </form>
      </section>
      {bookingError && (
        <p role="alert" className="notice error">
          {bookingError}
        </p>
      )}
      {confirmation && (
        <div
          className="notice success booking-confirmation"
          role="status"
          ref={confirmationRegion}
          tabIndex={-1}
        >
          <strong>Booking confirmed</strong>
          <p>
            {confirmation.tickets} tickets · {money(confirmation.totalPricePaise)} · Reference{" "}
            {confirmation.id}
          </p>
          <Link to="/bookings">View My Bookings</Link>
        </div>
      )}
      <section className="results" aria-labelledby="event-list">
        <div className="section-heading">
          <h2 id="event-list">{path === "/events" ? "Upcoming events" : "Search results"}</h2>
          {events && (
            <span className="muted">
              {events.length} {events.length === 1 ? "event" : "events"}
            </span>
          )}
        </div>
        {loading && (
          <p role="status" className="notice">
            Loading events…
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
        {!loading && !error && events?.length === 0 && (
          <div className="empty panel">
            <h3>{path === "/events" ? "No upcoming events" : "No matching events"}</h3>
            <p>Try a different date or clear your filters.</p>
          </div>
        )}
        <div className="event-grid">
          {events?.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              api={api}
              now={now}
              refresh={refresh}
              selected={selected === event.id}
              select={() => setSelected(selected === event.id ? undefined : event.id)}
              reportError={setBookingError}
              confirm={(booking) => {
                setConfirmation(booking);
                setSelected(undefined);
              }}
            />
          ))}
        </div>
      </section>
    </main>
  );
}
