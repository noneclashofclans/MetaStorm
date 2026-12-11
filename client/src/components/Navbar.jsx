import { useEffect, useState } from "react";
import "./Navbar.css";

const defaultLinks = [
  { href: "#spaces", label: "Spaces" },
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
];

export default function Navbar({
  links = defaultLinks,
  ctaHref = "#join",
  ctaLabel = "Enter MetaStorm",
  logoHref = "#top",
}) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const mq = window.matchMedia("(min-width: 751px)");
    const onChange = (e) => e.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onChange);
    return () => {
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onChange);
    };
  }, []);

  const close = () => setOpen(false);

  return (
    <header
      className={
        "ms-nav glass" + (scrolled ? " scrolled" : "") + (open ? " open" : "")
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
          <a key={l.href} className="ms-navlink" href={l.href} onClick={close}>
            {l.label}
          </a>
        ))}
        <a className="ms-btn small" href={ctaHref} onClick={close}>
          {ctaLabel}
        </a>
      </nav>
    </header>
  );
}