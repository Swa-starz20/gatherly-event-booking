import { useMemo, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { apiClient, type Session } from "./api.js";
import { Auth } from "./Auth.js";
import { AdminEvents } from "./AdminEvents.js";
import { Bookings } from "./Bookings.js";
import { Discover } from "./Discover.js";

export function App() {
  const [{ session, expired }, setAuth] = useState<{ session: Session | null; expired: boolean }>({
    session: null,
    expired: false,
  });
  const api = useMemo(
    () =>
      apiClient(session?.token, () => {
        setAuth((current) =>
          current.session === session ? { session: null, expired: true } : current,
        );
      }),
    [session],
  );

  const location = useLocation();
  const afterLogin = location.state?.adminRequested === true ? "/admin/events" : "/events";

  function login(next: Session) {
    setAuth({ session: next, expired: false });
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="shell header-inner">
          <Link className="brand" to={session ? "/events" : "/login"}>
            <span aria-hidden="true">✦</span> Gatherly
          </Link>
          <nav aria-label="Main navigation">
            {session ? (
              <>
                <NavLink to="/events">Discover</NavLink>
                <NavLink to="/bookings">My Bookings</NavLink>
                {session.user.role === "ADMIN" && (
                  <NavLink to="/admin/events">Manage Events</NavLink>
                )}
                <button
                  type="button"
                  className="quiet"
                  onClick={() => setAuth({ session: null, expired: false })}
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login">Log in</NavLink>
                <NavLink to="/register">Register</NavLink>
              </>
            )}
          </nav>
        </div>
      </header>
      {expired && (
        <p className="shell notice" role="status">
          Your session ended. Please log in again.
        </p>
      )}
      <Routes>
        <Route
          path="/login"
          element={
            session ? (
              <Navigate replace to={afterLogin} />
            ) : (
              <Auth key="login" register={false} onLogin={login} />
            )
          }
        />
        <Route
          path="/register"
          element={
            session ? (
              <Navigate replace to={afterLogin} />
            ) : (
              <Auth key="register" register onLogin={login} />
            )
          }
        />
        <Route
          path="/events"
          element={session ? <Discover api={api} /> : <Navigate replace to="/login" />}
        />
        <Route
          path="/bookings"
          element={session ? <Bookings api={api} /> : <Navigate replace to="/login" />}
        />
        <Route
          path="/admin/events"
          element={
            session?.user.role === "ADMIN" ? (
              <AdminEvents api={api} />
            ) : session ? (
              <main id="main" tabIndex={-1} className="shell page">
                <h1>Administrator access is required.</h1>
                <p className="muted">This workspace is available to administrators only.</p>
                <Link to="/events">Return to discovery</Link>
              </main>
            ) : (
              <Navigate replace to="/login" state={{ adminRequested: true }} />
            )
          }
        />
        <Route path="*" element={<Navigate replace to={session ? "/events" : "/login"} />} />
      </Routes>
    </>
  );
}
