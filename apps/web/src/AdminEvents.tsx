import { useRef, useState, type FormEvent } from "react";
import { ApiError, errorMessage, type CustomerApi, type Event } from "./api.js";
import { maxQuantity, money, useClock, useCustomerQuery, when } from "./customer.js";

type EventPayload = Omit<Event, "id" | "createdAt" | "updatedAt">;
type EditorMode = { kind: "create" } | { kind: "edit"; event: Event };
type Operation = { kind: "seats" | "delete"; id: string };
const localTime = new Intl.DateTimeFormat(undefined, { timeZoneName: "short" });

function focusOnOpen(control: HTMLElement | null) {
  control?.focus();
}

function localInput(instant: string) {
  const date = new Date(instant);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function localInstant(value: string) {
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime()) || localInput(instant.toISOString()) !== value)
    throw new Error("Enter a valid local event time.");
  return instant;
}

function formPayload(form: HTMLFormElement, previous?: Event): EventPayload {
  const fields = new FormData(form);
  const required = (key: string, label: string, limit: number) => {
    const value = String(fields.get(key) ?? "").trim();
    if (!value || value.length > limit) throw new Error(`Enter a valid ${label}.`);
    return value;
  };
  const eventCode = required("eventCode", "event code of up to 40 characters", 40).toUpperCase();
  const name = required("name", "event name of up to 160 characters", 160);
  const venue = required("venue", "venue of up to 160 characters", 160);
  const category = required("category", "category of up to 80 characters", 80);
  const timeInput = String(fields.get("startsAt") ?? "");
  const startsAt =
    previous && timeInput === localInput(previous.startsAt)
      ? new Date(previous.startsAt)
      : timeInput
        ? localInstant(timeInput)
        : new Date(NaN);
  if (Number.isNaN(startsAt.getTime()) || startsAt <= new Date())
    throw new Error("Choose a valid date and time in the future.");
  const priceInput = String(fields.get("price") ?? "");
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(priceInput);
  if (!match) throw new Error("Enter a ticket price in rupees with up to two decimal places.");
  const pricePaise = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (pricePaise > maxQuantity) throw new Error("Enter a ticket price of ₹2,14,74,836.47 or less.");
  const availableInput = String(previous?.availableSeats ?? fields.get("availableSeats") ?? "");
  const availableSeats = Number(availableInput);
  if (
    !/^\d+$/.test(availableInput) ||
    !Number.isSafeInteger(availableSeats) ||
    availableSeats > maxQuantity
  ) {
    throw new Error("Enter a whole number from 0 to 2,147,483,647.");
  }
  return {
    eventCode,
    name,
    venue,
    category,
    startsAt: startsAt.toISOString(),
    pricePaise,
    availableSeats: previous?.availableSeats ?? availableSeats,
  };
}

function Editor({
  mode,
  api,
  close,
  refresh,
  success,
}: {
  mode: EditorMode;
  api: CustomerApi;
  close: () => void;
  refresh: () => void;
  success: (message: string) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const original = mode.kind === "edit" ? mode.event : undefined;

  async function submit(action: FormEvent<HTMLFormElement>) {
    action.preventDefault();
    if (pending.current) return;
    let payload: EventPayload;
    try {
      payload = formPayload(action.currentTarget, original);
    } catch (failure) {
      setError(errorMessage(failure));
      if (failure instanceof Error && !(failure instanceof ApiError)) setError(failure.message);
      return;
    }
    const { availableSeats, ...editable } = payload;
    const body = original ? editable : { ...editable, availableSeats };
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (mode.kind === "create") await api("/events", { body });
      else await api(`/events/${encodeURIComponent(mode.event.id)}`, { body, method: "PUT" });
      close();
      refresh();
      success(mode.kind === "create" ? "Event created." : "Event updated.");
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="panel admin-editor" aria-labelledby="editor-heading">
      <div className="section-heading">
        <h2 id="editor-heading">{original ? "Edit event" : "Create event"}</h2>
        <button type="button" className="quiet" onClick={close}>
          Close
        </button>
      </div>
      <form className="stack" onSubmit={submit} noValidate>
        <div className="admin-form-grid">
          <label>
            Event code
            <input
              name="eventCode"
              ref={focusOnOpen}
              required
              maxLength={40}
              defaultValue={original?.eventCode ?? ""}
            />
          </label>
          <label>
            Event name
            <input name="name" required maxLength={160} defaultValue={original?.name ?? ""} />
          </label>
          <label>
            Venue
            <input name="venue" required maxLength={160} defaultValue={original?.venue ?? ""} />
          </label>
          <label>
            Category
            <input
              name="category"
              required
              maxLength={80}
              defaultValue={original?.category ?? ""}
            />
          </label>
          <label>
            Date and time
            <input
              name="startsAt"
              type="datetime-local"
              required
              defaultValue={original ? localInput(original.startsAt) : ""}
              aria-describedby="timezone-hint"
            />
          </label>
          <label>
            Ticket price (₹)
            <input
              name="price"
              inputMode="decimal"
              required
              placeholder="e.g. 450.00"
              defaultValue={
                original
                  ? `${Math.floor(original.pricePaise / 100)}.${String(original.pricePaise % 100).padStart(2, "0")}`
                  : ""
              }
            />
          </label>
          {original ? (
            <label>
              Available seats
              <input value={original.availableSeats} readOnly aria-describedby="inventory-hint" />
            </label>
          ) : (
            <label>
              Available seats
              <input
                name="availableSeats"
                type="number"
                min={0}
                max={maxQuantity}
                step={1}
                required
              />
            </label>
          )}
        </div>
        <p id="timezone-hint" className="muted">
          Event times use your local timezone: {localTime.format(new Date())}.
        </p>
        {original && (
          <p id="inventory-hint" className="muted">
            Use Add seats to change event inventory.
          </p>
        )}
        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? "Saving…" : original ? "Save changes" : "Save event"}
          </button>
          <button type="button" className="quiet" disabled={busy} onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}

function SeatForm({
  event,
  api,
  close,
  refresh,
  success,
}: {
  event: Event;
  api: CustomerApi;
  close: () => void;
  refresh: () => void;
  success: (message: string) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function submit(action: FormEvent<HTMLFormElement>) {
    action.preventDefault();
    if (pending.current) return;
    const value = String(new FormData(action.currentTarget).get("seats") ?? "");
    const seats = Number(value);
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(seats) || seats > maxQuantity) {
      setError("Enter a positive whole number of seats up to 2,147,483,647.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await api(`/events/${encodeURIComponent(event.id)}/add-seats`, { body: { seats } });
      close();
      refresh();
      success("Seats added.");
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.code === "SEAT_LIMIT_EXCEEDED"
          ? "The requested seats exceed the event capacity limit."
          : errorMessage(failure),
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <form className="seat-form panel" onSubmit={submit} noValidate>
      <p>
        <strong>{event.availableSeats}</strong> seats currently available
      </p>
      <label>
        Seats to add
        <input
          name="seats"
          ref={focusOnOpen}
          type="number"
          min={1}
          max={maxQuantity}
          step={1}
          required
        />
      </label>
      {error && (
        <p role="alert" className="notice error">
          {error}
        </p>
      )}
      <div className="actions">
        <button className="primary" type="submit" disabled={busy}>
          {busy ? "Adding…" : "Add seats"}
        </button>
        <button className="quiet" type="button" disabled={busy} onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function AdminEvents({ api }: { api: CustomerApi }) {
  const { data, loading, error, refresh } = useCustomerQuery<{ events: Event[] }>(api, "/events");
  const [editor, setEditor] = useState<EditorMode>();
  const [operation, setOperation] = useState<Operation>();
  const [message, setMessage] = useState("");
  const [deleteError, setErrorMessage] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deletionPending = useRef(false);
  const now = useClock();

  async function remove(event: Event) {
    if (deletionPending.current) return;
    deletionPending.current = true;
    setDeleting(true);
    setErrorMessage("");
    setMessage("");
    try {
      await api(`/events/${encodeURIComponent(event.id)}`, { method: "DELETE" });
      setOperation(undefined);
      refresh();
      setMessage("Event deleted.");
    } catch (failure) {
      setErrorMessage(errorMessage(failure));
    } finally {
      deletionPending.current = false;
      setDeleting(false);
    }
  }

  return (
    <main id="main" tabIndex={-1} className="shell page admin-page">
      <header className="admin-heading">
        <div>
          <p className="eyebrow">Gatherly workspace</p>
          <h1>Manage events</h1>
          <p className="muted">Create events and keep their details and availability up to date.</p>
        </div>
        <button
          type="button"
          className="primary"
          onClick={() => {
            setMessage("");
            setErrorMessage("");
            setEditor({ kind: "create" });
            setOperation(undefined);
          }}
        >
          Create event <span aria-hidden="true">＋</span>
        </button>
      </header>
      {message && (
        <p className="notice success" role="status">
          {message}
        </p>
      )}

      {editor && (
        <Editor
          key={editor.kind === "edit" ? `edit-${editor.event.id}` : "create"}
          mode={editor}
          api={api}
          close={() => setEditor(undefined)}
          refresh={refresh}
          success={setMessage}
        />
      )}
      {loading && (
        <p className="notice" role="status">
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
      {!loading && !error && data?.events.length === 0 && (
        <div className="panel empty">
          <h2>No upcoming events</h2>
          <p>Past events are not listed here.</p>
          <button type="button" className="secondary" onClick={() => setEditor({ kind: "create" })}>
            Create an event
          </button>
        </div>
      )}
      {!!data?.events.length && (
        <section className="panel admin-list" aria-label="Upcoming events">
          <p className="muted admin-list-note">Showing upcoming events only.</p>
          <div className="admin-event-list">
            {data.events.map((event) => {
              const started = Date.parse(event.startsAt) <= now;
              return (
                <article className="admin-event" key={event.id}>
                  <div className="admin-event-info">
                    <div className="event-meta">
                      <span className="badge">{event.category}</span>
                      <code>{event.eventCode}</code>
                    </div>
                    <h2>{event.name}</h2>
                    <p className="muted">
                      {event.venue} · <time dateTime={event.startsAt}>{when(event.startsAt)}</time>
                    </p>
                  </div>
                  <dl className="admin-event-facts">
                    <div>
                      <dt>Price</dt>
                      <dd>{money(event.pricePaise)}</dd>
                    </div>
                    <div>
                      <dt>Available</dt>
                      <dd>{event.availableSeats}</dd>
                    </div>
                  </dl>
                  <div className="admin-actions">
                    <button
                      type="button"
                      className="secondary"
                      aria-label={`Edit ${event.name}`}
                      onClick={() => {
                        setMessage("");
                        setErrorMessage("");
                        setEditor({ kind: "edit", event });
                        setOperation(undefined);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      aria-label={`Add seats to ${event.name}`}
                      disabled={
                        started || (operation?.kind === "seats" && operation.id === event.id)
                      }
                      onClick={() => {
                        setMessage("");
                        setErrorMessage("");
                        setOperation({ kind: "seats", id: event.id });
                        setEditor(undefined);
                      }}
                    >
                      Add seats
                    </button>
                    <button
                      type="button"
                      className="quiet"
                      aria-label={`Delete ${event.name}`}
                      onClick={() => {
                        setMessage("");
                        setErrorMessage("");
                        setOperation({ kind: "delete", id: event.id });
                        setEditor(undefined);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                  {operation?.kind === "seats" && operation.id === event.id && (
                    <SeatForm
                      key={event.availableSeats}
                      event={event}
                      api={api}
                      close={() => setOperation(undefined)}
                      refresh={refresh}
                      success={(value) => {
                        setOperation(undefined);
                        setMessage(value);
                      }}
                    />
                  )}
                  {operation?.kind === "delete" && operation.id === event.id && (
                    <div className="admin-confirm">
                      <section
                        className="panel confirm-card"
                        role="dialog"
                        aria-labelledby="delete-heading"
                        aria-describedby="delete-copy"
                      >
                        <p className="eyebrow">Delete event</p>
                        <h2 id="delete-heading">Remove {event.name}?</h2>
                        <p id="delete-copy">
                          This event cannot be restored. Events with booking history stay in your
                          records.
                        </p>
                        {deleteError && (
                          <p className="notice error" role="alert">
                            {deleteError}
                          </p>
                        )}
                        <div className="actions">
                          <button
                            type="button"
                            className="danger"
                            disabled={deleting}
                            onClick={() => void remove(event)}
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            className="quiet"
                            disabled={deleting}
                            ref={focusOnOpen}
                            onClick={() => setOperation(undefined)}
                          >
                            Keep event
                          </button>
                        </div>
                      </section>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
