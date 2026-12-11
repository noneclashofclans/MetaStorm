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

function PasswordField({ id, label, error, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <div className="ms-field">
      <label htmlFor={id}>{label}</label>
      <div className="ms-pass">
        <input
          id={id}
          name={id}
          type={show ? "text" : "password"}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-pressed={show}
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? "Hide" : "Show"}
        </button>
      </div>
      {error && <p id={`${id}-err`} className="ms-field-err">{error}</p>}
    </div>
  );
}

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    const next = {};
    const name = form.username.trim();
    if (name.length < 3) next.username = "Use at least 3 characters.";
    else if (!/^[\w.-]+$/.test(name))
      next.username = "Use only letters, numbers, dots, dashes and underscores.";
    if (!emailOk(form.email)) next.email = "Enter a valid email address.";
    if (form.password.length < 8) next.password = "Use at least 8 characters.";
    if (form.confirm !== form.password) next.confirm = "Passwords don't match.";
    setErrors(next);
    setServerError("");
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      let res;
      try {
        res = await fetch(`${API}/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: name,
            email: form.email.trim(),
            password: form.password,
          }),
        });
      } catch {
        throw new Error("Can't reach the server. Check your connection and try again.");
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Could not create your account. Try again.");

      if (data.token) {
        localStorage.setItem("token", data.token);
        navigate("/dashboard");
      } else {
        navigate("/signin");
      }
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
        ctaHref="/singin"
        ctaLabel="Log in"
      />

      <main className="ms-auth" id="top">
        <section className="ms-auth-copy">
          <h1>Build a world your friends can walk into.</h1>
        </section>

        <section className="ms-auth-card glass">
          <h2>Create your account</h2>
          <p className="ms-auth-sub">Free to start. No download needed.</p>

          <form className="ms-auth-form" onSubmit={onSubmit} noValidate>
            {serverError && <p className="ms-auth-error" role="alert">{serverError}</p>}

            <Field
              id="username"
              label="Username"
              autoComplete="username"
              placeholder="Shown above your avatar"
              value={form.username}
              onChange={set("username")}
              error={errors.username}
            />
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
            <PasswordField
              id="password"
              label="Password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={form.password}
              onChange={set("password")}
              error={errors.password}
            />
            <PasswordField
              id="confirm"
              label="Confirm password"
              autoComplete="new-password"
              placeholder="Type it again"
              value={form.confirm}
              onChange={set("confirm")}
              error={errors.confirm}
            />

            <button className="ms-btn" type="submit" disabled={loading}>
              {loading ? "Creating account…" : "Create account"}
            </button>
          </form>

          <p className="ms-auth-switch">
            Already have an account? <Link to="/signin">Log in</Link>
          </p>
        </section>
      </main>
    </div>
  );
}