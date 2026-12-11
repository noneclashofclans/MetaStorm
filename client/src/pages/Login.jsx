import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import Planets from "../components/Planets";
import "../index.css";
import "./Auth.css";

const API = import.meta.env.VITE_API_URL ?? "/api";
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

function Field({ id, label, error, ...props }) {
  return (
    <div className="ms-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        {...props}
      />
      {error && <p id={`${id}-err`} className="ms-field-err">{error}</p>}
    </div>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    const next = {};
    if (!emailOk(form.email)) next.email = "Enter a valid email address.";
    if (!form.password) next.password = "Enter your password.";
    setErrors(next);
    setServerError("");
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      let res;
      try {
        res = await fetch(`${API}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: form.email.trim(), password: form.password }),
        });
      } catch {
        throw new Error("Can't reach the server. Check your connection and try again.");
      }

      const data = await res.json();

      if (!res.ok) throw new Error(data.message || "Incorrect email or password.");
      if (!data.token) throw new Error("Login worked, but the server didn't send a token.");

      localStorage.setItem("token", data.token);
      navigate("/dashboard");
    } catch (err) {
      setServerError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ms">
      <Planets />
      <Navbar
        links={[{ href: "/", label: "Home" }]}
        logoHref="/"
        ctaHref="/signup"
        ctaLabel="Create account"
      />

      <main className="ms-auth" id="top">
        <section className="ms-auth-copy">
          <h1>Your world is right where you left it.</h1>
        </section>

        <section className="ms-auth-card glass">
          <h2>Welcome back</h2>
          <p className="ms-auth-sub">Log in with your email and password.</p>

          <form className="ms-auth-form" onSubmit={onSubmit} noValidate>
            {serverError && <p className="ms-auth-error" role="alert">{serverError}</p>}

            <Field
              id="email"
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={set("email")}
              error={errors.email}
            />

            <div className="ms-field">
              <label htmlFor="password">Password</label>
              <div className="ms-pass">
                <input
                  id="password"
                  name="password"
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Your password"
                  value={form.password}
                  onChange={set("password")}
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password ? "password-err" : undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  aria-pressed={showPass}
                  aria-label={showPass ? "Hide password" : "Show password"}
                >
                  {showPass ? "Hide" : "Show"}
                </button>
              </div>
              {errors.password && (
                <p id="password-err" className="ms-field-err">{errors.password}</p>
              )}
            </div>

            <button className="ms-btn" type="submit" disabled={loading}>
              {loading ? "Logging in…" : "Log in"}
            </button>
          </form>

          <p className="ms-auth-switch">
            New to MetaStorm? <Link to="/signup">Create an account</Link>
          </p>
        </section>
      </main>
    </div>
  );
}