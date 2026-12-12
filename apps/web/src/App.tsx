import { useState } from "react";
import { Link, Navigate, NavLink, Route, Routes } from "react-router-dom";
import type { Session } from "./api.js";
import { Auth } from "./Auth.js";

export function App() {
  const [session, setSession] = useState<Session | null>(null);

  function login(next: Session) {
    setSession(next);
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
                {session.user.role === "ADMIN" && <span className="badge">Administrator</span>}
                <button type="button" className="quiet" onClick={() => setSession(null)}>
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
      <Routes>
        <Route
          path="/login"
          element={
            session ? (
              <Navigate replace to="/events" />
            ) : (
              <Auth key="login" register={false} onLogin={login} />
            )
          }
        />
        <Route
          path="/register"
          element={
            session ? (
              <Navigate replace to="/events" />
            ) : (
              <Auth key="register" register onLogin={login} />
            )
          }
        />
        <Route
          path="/events"
          element={
            session ? (
              <main id="main" className="shell">
                <h1>Discover events</h1>
              </main>
            ) : (
              <Navigate replace to="/login" />
            )
          }
        />
        <Route
          path="/bookings"
          element={
            session ? (
              <main id="main" className="shell">
                <h1>My Bookings</h1>
              </main>
            ) : (
              <Navigate replace to="/login" />
            )
          }
        />
        <Route path="*" element={<Navigate replace to={session ? "/events" : "/login"} />} />
      </Routes>
    </>
  );
}
