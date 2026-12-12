import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Navbar.css";

const defaultLinks = [
  { href: "#spaces", label: "Spaces" },
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
];

export default function Navbar({
  links = defaultLinks,
  ctaHref = "/signin",
  ctaLabel = "Enter MetaStorm",
  logoHref = "#top",
}) {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [user, setUser] = useState(null);

  const profileBtnRef = useRef(null);
  const profilePanelRef = useRef(null);

  useEffect(() => {
    const syncUser = () => {
      try {
        const token = localStorage.getItem("token");
        const storedUser = localStorage.getItem("user");
        if (token && storedUser) {
          const parsedUser = JSON.parse(storedUser);
          setUser({
            ...parsedUser
          });
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      }
    };
    syncUser();
    window.addEventListener("storage", syncUser);
    return () => window.removeEventListener("storage", syncUser);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        setProfileOpen(false);
      }
    };
    const onClickOutside = (e) => {
      const clickedBtn = profileBtnRef.current?.contains(e.target);
      const clickedPanel = profilePanelRef.current?.contains(e.target);
      if (!clickedBtn && !clickedPanel) setProfileOpen(false);
    };
    const mq = window.matchMedia("(min-width: 751px)");
    const onChange = (e) => e.matches && setOpen(false);

    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClickOutside);
    mq.addEventListener("change", onChange);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClickOutside);
      mq.removeEventListener("change", onChange);
    };
  }, []);

  useEffect(() => {
    if (!profileOpen) {
      setConfirmLogout(false);
    }
  }, [profileOpen]);

  const close = () => {
    setOpen(false);
    setProfileOpen(false);
  };

  const toggleProfile = () => {
    setOpen(false); 
    setProfileOpen((p) => !p);
  };

  const handleLogout = () => {
    ["token", "user", "password", "avatarIndex", "displayName"].forEach((k) =>
      localStorage.removeItem(k)
    );
    setUser(null);
    close();
    navigate("/signin");
  };

  const displayName = user?.username || user?.email?.split("@")[0] || "Player";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <>
      <header
        className={
          "ms-nav glass" +
          (scrolled ? " scrolled" : "") +
          (open ? " open" : "")
        }
        style={{ position: "fixed", top: 14, left: 0, right: 0, zIndex: 100 }}
      >
        <a className="ms-logo" href={logoHref} onClick={close}>
          <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M13 2 4 14h6l-1 8 9-12h-6z" fill="#ffa24a" />
          </svg>
          MetaStorm
        </a>

        <button
          type="button"
          className="ms-burger"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="ms-menu"
          onClick={() => setOpen((o) => !o)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav id="ms-menu" className="ms-menu" aria-label="Main">
          {links.map((l) => (
            <a
              key={l.href}
              className="ms-navlink"
              href={l.href}
              onClick={close}
            >
              {l.label}
            </a>
          ))}

          {user ? (
            <>
              <Link className="ms-navlink" to="/dashboard" onClick={close}>
                Dashboard
              </Link>

              <button
                ref={profileBtnRef}
                type="button"
                className={"ms-user-icon" + (profileOpen ? " active" : "")}
                aria-label="Account details"
                aria-expanded={profileOpen}
                aria-controls="ms-profile-panel"
                onClick={toggleProfile}
                title={displayName}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
                </svg>
              </button>
            </>
          ) : (
            <a className="ms-btn small" href={ctaHref} onClick={close}>
              {ctaLabel}
            </a>
          )}
        </nav>
      </header>

      {/* Rendered outside <header> so it floats under the navbar's right edge */}
      {user && profileOpen && (
        <aside
          id="ms-profile-panel"
          ref={profilePanelRef}
          className="ms-profile-sidepanel glass"
          role="dialog"
          aria-label="Account details"
        >
          <div className="ms-profile-head">
            <span className="ms-profile-avatar" aria-hidden="true">
              {initial}
            </span>
            <div className="ms-profile-who">
              <p className="ms-profile-name">{displayName}</p>
              <span className="ms-profile-badge">{user.type || "Member"}</span>
            </div>
            <button
              type="button"
              className="ms-profile-close"
              aria-label="Close account details"
              onClick={() => setProfileOpen(false)}
            >
              ✕
            </button>
          </div>

          <dl className="ms-profile-info">
            <div className="ms-profile-row">
              <dt>Username</dt>
              <dd>{user.username || displayName}</dd>
            </div>
            <div className="ms-profile-row">
              <dt>Email</dt>
              <dd>{user.email || "Guest session"}</dd>
            </div>
          </dl>

          {confirmLogout ? (
            <div
              className="ms-profile-confirm"
              role="alertdialog"
              aria-label="Confirm log out"
            >
              <p>Log out of MetaStorm?</p>
              <div className="ms-profile-actions">
                <button
                  type="button"
                  className="ms-btn ghost glass small"
                  onClick={() => setConfirmLogout(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ms-btn small"
                  onClick={handleLogout}
                >
                  Log out
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="ms-btn small ms-profile-logout"
              onClick={() => setConfirmLogout(true)}
            >
              Log out
            </button>
          )}
        </aside>
      )}
    </>
  );
}