# Gatherly quality review

The developer reviewed the running release at `b6a254d`, withheld acceptance, and requested improvements. The local clock read 5:41 PM IST at sprint start, after the planned checkpoint. The sprint focused on the main customer path and verified release artifacts before the 6:00 PM deadline. Developer acceptance of this version remains pending.

| ID  | Severity | Observed problem and impact                                                                                                                                                          | Correction and status                                                                                                                                                                                           |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | High     | The live baseline put the first event card at 758 px on desktop and 878 px on mobile. The large introduction and seven search controls pushed all events below the 390 × 844 screen. | Implemented a compact introduction, immediate name search, a native advanced-filter disclosure with an applied count, and shorter artwork panels. Card tops moved to 582 px desktop and 546 px mobile.          |
| Q2  | Medium   | Booking succeeded, but the confirmation did not receive keyboard focus after the form closed.                                                                                        | Implemented focus on quantity when opening tickets and on the confirmation after success. The booking form shows quantity × unit price above the estimated total. Verified using the keyboard and the real API. |

## Before and after

| Screen                  | Before                                                             | After                                                                                                           |
| ----------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Discovery at 1440 × 900 | [Before](quality-review/before/discovery-desktop.png)              | [After](quality-review/after/discovery-desktop.png)                                                             |
| Discovery at 390 × 844  | [Before](quality-review/before/discovery-mobile.png)               | [After](quality-review/after/discovery-mobile.png)                                                              |
| Booking                 | [Before](quality-review/before/booking.png)                        | [Ticket form](quality-review/after/booking.png) · [Confirmation](quality-review/after/booking-confirmation.png) |
| Administrator workspace | [Previous release capture](quality-review/before/admin-events.png) | [Desktop](quality-review/after/admin-events.png) · [Mobile](quality-review/after/admin-mobile.png)              |

The customer run exercised registration, sign-in, combined search, an empty result, reset, keyboard booking, confirmation, history, cancellation restoring 16 seats, logout and customer rejection from administration. The administrator run exercised sign-in, creation, duplicate code feedback, editing, adding seats and confirmed deletion. The administrator design, auth screens and booking history were inspected and kept within the existing visual system.

Neither final browser run recorded an uncaught page error. The customer run had three aborted API requests while navigating or changing queries, with no HTTP failure responses. The administrator run had the expected duplicate-code 409 and no unexpected HTTP failures. An initial baseline request failed during an API watcher restart. The completed baseline retry passed.

RED `aa0763b` → GREEN `a7771e3`. Visual commits `a26a49e` and `a25fc3d`. Screenshot review caught a narrow artwork strip after the first change. The follow-up made it span the card, and the browser confirmed the coverage without changing measured card positions. [Regression and limitations](TEST_REPORT.md). This was a focused browser and keyboard review. Booking-related admin conflicts retain the earlier browser evidence and current API test coverage.

## Developer acceptance checklist

- Start services with `npm run db:up` and `npm run dev` from the root with the configured local environment. Open [localhost:5173](http://localhost:5173).
- Use a fictional customer account and review the first mobile screen, advanced filters and reset, ticket pricing, confirmation focus, and cancellation. Check the first card at desktop size as well.
- Use an administrator provisioned through the [README](../README.md). Review the upcoming events list, create/edit, seat addition and delete confirmation with a fictional unbooked event.
- If satisfied, explicitly accept this version, then complete the [submission checklist](SUBMISSION.md) and refresh the AI evidence.
