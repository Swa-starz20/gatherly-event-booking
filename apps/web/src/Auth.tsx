import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { apiClient, errorMessage, type Session } from "./api.js";

const request = apiClient();

export function Auth({
  register,
  onLogin,
}: {
  register: boolean;
  onLogin: (session: Session) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const navigate = useNavigate();
  const location = useLocation();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("name") ?? "").trim();
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    if (register && (!name || name.length > 100))
      return setError("Enter a name of up to 100 characters.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      return setError("Enter a valid email address.");
    if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
      return setError("Use at least eight characters and at most 72 bytes for your password.");
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (register) {
        await request("/auth/register", { body: { name, email, password } });
        navigate("/login", { replace: true, state: { registered: true } });
      } else {
        onLogin(await request<Session>("/auth/login", { body: { email, password } }));
        navigate("/events", { replace: true });
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <main id="main" className="shell auth-layout">
      <section className="auth-intro">
        <p className="eyebrow">Make plans worth keeping</p>
        <p className="auth-tagline">
          Gather experiences,
          <br />
          not just tickets.
        </p>
        <p>Find something to look forward to.</p>
      </section>
      <section className="panel auth-panel">
        <h1>{register ? "Create account" : "Log in"}</h1>
        {!register && location.state?.registered && (
          <p role="status" className="notice">
            Account created. Log in to get started.
          </p>
        )}
        <form onSubmit={submit} noValidate className="stack">
          {register && (
            <label>
              Name
              <input name="name" autoComplete="name" required maxLength={100} />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              required
              minLength={8}
            />
          </label>
          {error && (
            <p role="alert" className="notice error">
              {error}
            </p>
          )}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? "Please wait…" : register ? "Create account" : "Log in"}
          </button>
        </form>
        <p className="auth-switch">
          {register ? (
            <>
              Already registered? <Link to="/login">Log in</Link>
            </>
          ) : (
            <>
              New to Gatherly? <Link to="/register">Create an account</Link>
            </>
          )}
        </p>
      </section>
    </main>
  );
}
