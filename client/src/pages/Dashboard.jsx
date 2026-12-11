import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import Planets from "../components/Planets";
import "../index.css";
import "./Dashboard.css";

const USER = "user"; // to be changed later
const NAV = [
  { href: "#about", label: "About" },
  { href: "#support", label: "Customer Support" },
];

const TEMPLATES = [
  { id: "lounge", name: "Lounge", icon: "🛋️", from: "#7aa2ff", to: "#ff7a6b" },
  { id: "classroom", name: "Classroom", icon: "🎓", from: "#5ce1e6", to: "#2b6cff" },
  { id: "office", name: "Office", icon: "🏢", from: "#ffa24a", to: "#ff6a3d" },
  { id: "event", name: "Event hall", icon: "🎤", from: "#ff7a6b", to: "#12b8c4" },
];

const SEED = [
  { id: 1, name: "My First Room", template: "lounge", code: "STORM1", owner: true, online: 0, visited: 2 },
  { id: 2, name: "Open Study Hall", template: "classroom", code: "LEARN7", owner: false, online: 4, visited: 1 },
];

const makeCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const tplOf = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

function Modal({ title, onClose, children }) {
  return (
    <div className="dash-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dash-modal glass" role="dialog" aria-modal="true" aria-label={title}>
        <div className="dash-modal-head">
          <h2>{title}</h2>
          <button className="dash-icon" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function CreateForm({ onCreate }) {
  const [name, setName] = useState("");
  const [tpl, setTpl] = useState("lounge");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onCreate({ name: name.trim() || "Untitled Space", template: tpl });
      }}
    >
      <label className="dash-label" htmlFor="sp-name">Space name</label>
      <input
        id="sp-name"
        className="dash-input"
        autoFocus
        value={name}
        maxLength={40}
        placeholder="e.g. Friday Hangout"
        onChange={(e) => setName(e.target.value)}
      />
      <span className="dash-label">Template</span>
      <div className="dash-tpls" role="radiogroup" aria-label="Template">
        {TEMPLATES.map((t) => (
          <button
            type="button"
            key={t.id}
            role="radio"
            aria-checked={tpl === t.id}
            className={"dash-tpl" + (tpl === t.id ? " on" : "")}
            onClick={() => setTpl(t.id)}
          >
            <span aria-hidden="true">{t.icon}</span>
            {t.name}
          </button>
        ))}
      </div>
      <button className="ms-btn dash-wide" type="submit">Create space</button>
    </form>
  );
}

function CodeForm({ onJoin }) {
  const [code, setCode] = useState("");
  const ok = code.trim().length >= 4;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onJoin(code.trim().toUpperCase());
      }}
    >
      <label className="dash-label" htmlFor="sp-code">Space code</label>
      <input
        id="sp-code"
        className="dash-input"
        autoFocus
        value={code}
        maxLength={8}
        placeholder="e.g. LEARN7"
        onChange={(e) => setCode(e.target.value)}
      />
      <button className="ms-btn dash-wide" type="submit" disabled={!ok}>Enter space</button>
    </form>
  );
}

function SpaceCard({ s, onEnter }) {
  const t = tplOf(s.template);
  return (
    <article className="dash-card glass">
      <div className="dash-thumb" style={{ "--a": t.from, "--b": t.to }}>
        <span aria-hidden="true">{t.icon}</span>
        <em>{s.online} online</em>
      </div>
      <div className="dash-card-body">
        <h3>{s.name}</h3>
        <p>{t.name} · {s.owner ? "Created by you" : "Joined"} · Code {s.code}</p>
        <button className="ms-btn ghost glass dash-sm" onClick={() => onEnter(s)}>Enter</button>
      </div>
    </article>
  );
}

function Empty({ searching }) {
  return (
    <div className="dash-empty">
      <div className="dash-empty-char" aria-hidden="true">
        <div className="mc" style={{ "--skin": "#e0ac84", "--hair": "#3b2a1e", "--shirt": "#7aa2ff", "--pants": "#3b4a9e" }}>
          <div className="mc-head"><i /><i /><b /></div>
          <div className="mc-mid">
            <span className="mc-arm l" />
            <span className="mc-torso" />
            <span className="mc-arm r" />
          </div>
          <div className="mc-legs"><span className="mc-leg" /><span className="mc-leg" /></div>
        </div>
        <b className="dash-x">✕</b>
      </div>
      <p>
        {searching ? "No spaces match your search." : "You haven’t visited any Spaces."}
        <br />
        {searching ? "Try a different name." : "Create or enter a Space."}
      </p>
    </div>
  );
}

function UserMenu({ name }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="dash-user" ref={ref}>
      <button
        className="ms-navlink dash-user-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {name} ▾
      </button>
      {open && (
        <div className="dash-user-menu glass" role="menu">
          <button role="menuitem">Profile</button>
          <button role="menuitem">My avatar</button>
          <Link role="menuitem" to="/" onClick={() => localStorage.removeItem("token")}>
            Sign out
          </Link>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [slide, setSlide] = useState(0);
  const [tab, setTab] = useState("recent");
  const [query, setQuery] = useState("");
  const [spaces, setSpaces] = useState(SEED);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && setModal(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const visible = spaces
    .filter((s) => (tab === "recent" || s.owner) && s.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.visited - a.visited);

  const enter = (s) => {
    setSpaces((all) => all.map((x) => (x.id === s.id ? { ...x, visited: Date.now() } : x)));
    setToast(`Entering ${s.name}…`);
  };
  const create = ({ name, template }) => {
    const s = { id: Date.now(), name, template, code: makeCode(), owner: true, online: 1, visited: Date.now() };
    setSpaces((all) => [s, ...all]);
    setModal(null);
    setTab("mine");
    setToast(`${name} created. Code: ${s.code}`);
  };
  const join = (code) => {
    const s = { id: Date.now(), name: `Space ${code}`, template: "lounge", code, owner: false, online: 2, visited: Date.now() };
    setSpaces((all) => [s, ...all]);
    setModal(null);
    setTab("recent");
    setToast(`Joined space ${code}`);
  };

  return (
    <div className="ms">
      <Planets />
      <Navbar links={NAV} logoHref="/" right={<UserMenu name={USER} />} />

      <main className="dash-main">
        

        <div className="dash-toolbar">
          <div className="dash-tabs glass" role="tablist">
            <button role="tab" aria-selected={tab === "recent"} className={tab === "recent" ? "on" : ""} onClick={() => setTab("recent")}>Recent</button>
            <button role="tab" aria-selected={tab === "mine"} className={tab === "mine" ? "on" : ""} onClick={() => setTab("mine")}>My Spaces</button>
          </div>
          <div className="dash-actions">
            <input
              className="dash-input search"
              type="search"
              placeholder="Search spaces"
              aria-label="Search spaces"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button className="ms-btn ghost glass dash-sm" onClick={() => setModal("code")}>Enter with code</button>
            <button className="ms-btn dash-sm" onClick={() => setModal("create")}>+ Create space</button>
          </div>
        </div>

        {visible.length ? (
          <div className="dash-grid">
            {visible.map((sp) => <SpaceCard key={sp.id} s={sp} onEnter={enter} />)}
          </div>
        ) : (
          <Empty searching={!!query} />
        )}
      </main>

      <button className="dash-help glass" aria-label="Help">?</button>
      {toast && <div className="dash-toast glass" role="status">{toast}</div>}

      {modal === "create" && (
        <Modal title="Create a space" onClose={() => setModal(null)}>
          <CreateForm onCreate={create} />
        </Modal>
      )}
      {modal === "code" && (
        <Modal title="Enter with code" onClose={() => setModal(null)}>
          <CodeForm onJoin={join} />
        </Modal>
      )}
    </div>
  );
}