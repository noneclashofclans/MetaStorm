import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import Navbar from "../components/Navbar";
import { AVATARS, renderThumbnails } from "../components/Avatar";
import { spacePath } from "../utils/spaceMaps";
import "../index.css";
import "./Dashboard.css";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:7000/api";
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://127.0.0.1:7000";

const NAV = [
  { href: "#about", label: "About" },
  { href: "#support", label: "Customer Support" },
];

const TEMPLATES = [
  {
    id: "classroom",
    name: "Classroom",
    icon: "🎓",
    from: "#5ce1e6",
    to: "#2b6cff",
    desc: "Rows of desks, a board, computers and a reading corner.",
  },
  {
    id: "office",
    name: "Office",
    icon: "🏢",
    from: "#ffa24a",
    to: "#ff6a3d",
    desc: "TV lounge, pantry, phone booths and a game zone.",
  },
  {
    id: "event",
    name: "Event hall",
    icon: "🎤",
    from: "#ff7a6b",
    to: "#12b8c4",
    desc: "A stage, big screen, seating and networking tables.",
  },
  {
    id: "forest",
    name: "Forest",
    icon: "🌲",
    from: "#6fdc8c",
    to: "#1f8a4c",
    desc: "Tall pines, a campfire clearing, a stream and winding trails.",
  },
];

const tplOf = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

const toTimestamp = (val) => {
  if (!val) return 0;
  if (typeof val === "number") return val;
  const parsed = Date.parse(val);
  return Number.isNaN(parsed) ? 0 : parsed;
};

const hasAvatar = () => localStorage.getItem("avatarIndex") !== null;

/* avatar thumbnails are drawn once and reused */
let thumbCache = null;
function useThumbs() {
  const [thumbs, setThumbs] = useState(thumbCache);
  useEffect(() => {
    if (thumbCache) return;
    const id = requestAnimationFrame(() => {
      thumbCache = renderThumbnails();
      setThumbs(thumbCache);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return thumbs;
}

function usePresence(ids) {
  const [counts, setCounts] = useState(null);
  const socketRef = useRef(null);
  const idsRef = useRef([]);
  idsRef.current = ids;
  const key = ids.join(",");

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      auth: { token: localStorage.getItem("token") },
    });
    socketRef.current = socket;

    const subscribe = () =>
      socket.emit("presence-subscribe", { spaceIds: idsRef.current });

    socket.on("connect", subscribe); // also re-runs after a reconnect
    socket.on("presence-counts", ({ counts }) => setCounts(counts || {}));
    socket.on("presence-update", ({ spaceId, count }) =>
      setCounts((c) => ({ ...(c || {}), [spaceId]: count })),
    );

    return () => {
      socket.off("connect", subscribe);
      socket.disconnect();
    };
  }, []);

  // the list of spaces changed (loaded, created, joined, deleted): re-subscribe
  useEffect(() => {
    const s = socketRef.current;
    if (s?.connected) s.emit("presence-subscribe", { spaceIds: idsRef.current });
  }, [key]);

  return counts;
}

/* ---------- API helper: adds the login token and turns errors into Error(message) ---------- */
async function api(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localStorage.getItem("token")}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(
      new Error("Can't reach the server. Check your connection and try again."),
      { status: 0 },
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(
      new Error(data.message || "Something went wrong. Please try again."),
      { status: res.status },
    );
  }
  return data;
}

/* ---------- small pieces ---------- */

function Modal({ title, onClose, children }) {
  return (
    <div
      className="dash-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="dash-modal glass"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="dash-modal-head">
          <h2>{title}</h2>
          <button
            type="button"
            className="dash-icon"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* Create flow: 1) name  ->  2) map  ->  3) avatar  ->  create and enter */
function CreateFlow({ onCreate, onClose }) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [tpl, setTpl] = useState(null);
  const [avatar, setAvatar] = useState(() => {
    const saved = Number(localStorage.getItem("avatarIndex"));
    return Number.isInteger(saved) && AVATARS[saved] ? saved : 0;
  });
  const [displayName, setDisplayName] = useState(
    () => localStorage.getItem("displayName") || "",
  );
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const thumbs = useThumbs();

  const cleanName = name.trim();
  const titles = {
    1: "Name your space",
    2: "Choose a map",
    3: "Choose your avatar",
  };

  const goNext = (e) => {
    e.preventDefault();
    if (cleanName) setStep(2);
  };

  const submit = async () => {
    if (!tpl || busy) return;
    setBusy(true);
    setError("");
    try {
      await onCreate({
        name: cleanName,
        template: tpl,
        avatarIndex: avatar,
        displayName: displayName.trim() || AVATARS[avatar]?.name || "Player",
      });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const stepClass = (n) => (step === n ? "on" : step > n ? "done" : "");
  const avatarList = AVATARS.map((a, i) => ({ ...a, i })).filter(
    (a) => filter === "all" || a.g === filter,
  );

  return (
    <Modal title={titles[step]} onClose={onClose}>
      <ol className="dash-steps" aria-label="Progress">
        <li
          className={stepClass(1)}
          aria-current={step === 1 ? "step" : undefined}
        >
          <span>1</span> Name
        </li>
        <li
          className={stepClass(2)}
          aria-current={step === 2 ? "step" : undefined}
        >
          <span>2</span> Map
        </li>
        <li
          className={stepClass(3)}
          aria-current={step === 3 ? "step" : undefined}
        >
          <span>3</span> Avatar
        </li>
      </ol>

      {step === 1 && (
        <form onSubmit={goNext}>
          <label className="dash-label" htmlFor="sp-name">
            Space name
          </label>
          <input
            id="sp-name"
            className="dash-input"
            autoFocus
            value={name}
            maxLength={40}
            placeholder="e.g. Friday Hangout"
            onChange={(e) => setName(e.target.value)}
          />
          <p className="dash-hint">
            This is what you and your members will see on the dashboard.
          </p>
          <button
            className="ms-btn dash-wide"
            type="submit"
            disabled={!cleanName}
          >
            Next: choose a map
          </button>
        </form>
      )}

      {step === 2 && (
        <div>
          <p className="dash-hint dash-hint-top">
            Pick the room for <strong>{cleanName}</strong>.
          </p>
          <div
            className="dash-tplgrid"
            role="radiogroup"
            aria-label="Map template"
          >
            {TEMPLATES.map((t) => (
              <button
                type="button"
                key={t.id}
                role="radio"
                aria-checked={tpl === t.id}
                className={"dash-tplcard" + (tpl === t.id ? " on" : "")}
                onClick={() => setTpl(t.id)}
              >
                <span
                  className="dash-tplthumb"
                  style={{ "--a": t.from, "--b": t.to }}
                  aria-hidden="true"
                >
                  {t.icon}
                </span>
                <span className="dash-tpltext">
                  <b>{t.name}</b>
                  <small>{t.desc}</small>
                </span>
              </button>
            ))}
          </div>

          <div className="dash-modal-actions">
            <button
              type="button"
              className="ms-btn ghost glass dash-sm"
              onClick={() => setStep(1)}
            >
              Back
            </button>
            <button
              type="button"
              className="ms-btn dash-sm"
              onClick={() => setStep(3)}
              disabled={!tpl}
            >
              Next: choose avatar
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div>
          <div className="dash-tabs glass" role="tablist">
            {[
              ["all", "All"],
              ["m", "Male"],
              ["f", "Female"],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={filter === k}
                className={filter === k ? "on" : ""}
                onClick={() => setFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="dash-avgrid" role="radiogroup" aria-label="Avatar">
            {avatarList.map((a) => (
              <button
                type="button"
                key={a.i}
                role="radio"
                aria-checked={avatar === a.i}
                className={"dash-avcard" + (avatar === a.i ? " on" : "")}
                onClick={() => setAvatar(a.i)}
              >
                {thumbs ? (
                  <img src={thumbs[a.i]} alt="" width="64" height="64" />
                ) : (
                  <span className="dash-avph" />
                )}
                <b>{a.name}</b>
              </button>
            ))}
          </div>

          <label className="dash-label" htmlFor="sp-display">
            Display name
          </label>
          <input
            id="sp-display"
            className="dash-input"
            value={displayName}
            maxLength={20}
            placeholder={AVATARS[avatar]?.name}
            onChange={(e) => setDisplayName(e.target.value)}
          />

          {error && (
            <p className="dash-error" role="alert">
              {error}
            </p>
          )}

          <div className="dash-modal-actions">
            <button
              type="button"
              className="ms-btn ghost glass dash-sm"
              onClick={() => setStep(2)}
              disabled={busy}
            >
              Back
            </button>
            <button
              type="button"
              className="ms-btn dash-sm"
              onClick={submit}
              disabled={busy}
            >
              {busy ? "Creating…" : "Create & enter"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function CodeForm({ onJoin }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ok = code.trim().length === 6;

  const submit = async (e) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    setError("");
    try {
      await onJoin(code.trim().toUpperCase());
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <label className="dash-label" htmlFor="sp-code">
        Space code
      </label>
      <input
        id="sp-code"
        className="dash-input"
        autoFocus
        value={code}
        maxLength={6}
        placeholder="e.g. K7M2QX"
        onChange={(e) => setCode(e.target.value)}
      />
      {error && (
        <p className="dash-error" role="alert">
          {error}
        </p>
      )}
      <button className="ms-btn dash-wide" type="submit" disabled={!ok || busy}>
        {busy ? "Joining…" : "Enter space"}
      </button>
    </form>
  );
}

function DeleteConfirm({ space, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const confirm = async () => {
    setBusy(true);
    setError("");
    try {
      await onConfirm(space);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Delete this space?" onClose={onClose}>
      <p className="dash-warn">
        <strong>{space.name}</strong> will be removed for{" "}
        {space.members > 1 ? `all ${space.members} members` : "you"}. This can’t
        be undone.
      </p>
      {error && (
        <p className="dash-error" role="alert">
          {error}
        </p>
      )}
      <div className="dash-modal-actions">
        <button
          type="button"
          className="ms-btn ghost glass dash-sm"
          onClick={onClose}
          disabled={busy}
        >
          Cancel
        </button>
        <button
          type="button"
          className="ms-btn dash-sm dash-delete"
          onClick={confirm}
          disabled={busy}
        >
          {busy ? "Deleting…" : "Delete space"}
        </button>
      </div>
    </Modal>
  );
}

function SpaceCard({ s, online, onEnter, onDelete, onCopy }) {
  const t = tplOf(s.template);
  const spaceId = s.id || s._id;

  let creatorUsername = "Ghost user";
  try {
    const fullUser = JSON.parse(localStorage.getItem("user"));
    if (fullUser?.username) creatorUsername = fullUser.username;
  } catch {
  }

  return (
    <article className="dash-card glass">
      <div className="dash-thumb" style={{ "--a": t.from, "--b": t.to }}>
        <span aria-hidden="true">{t.icon}</span>
        <span className="dash-tpl-badge">{t.name}</span>
        <em>
          <i className={online > 0 ? "dash-dot on" : "dash-dot"} aria-hidden="true" />
          {online == null ? "…" : online} online
        </em>
      </div>

      <div className="dash-card-body">
        <div className="dash-card-head">
          <h3 title={s.name}>{s.name}</h3>
          <p className="dash-card-author">
            {s.owner ? (
              <>
                Created by <b>{creatorUsername}</b>
              </>
            ) : (
              "Joined space"
            )}
          </p>
        </div>

        <div className="dash-code-row">
          <div className="dash-code-group">
            <span className="dash-code-label">CODE</span>
            <strong className="dash-code-val">{s.code}</strong>
          </div>
          <button
            type="button"
            className="dash-copy"
            onClick={() => onCopy(s.code)}
            aria-label={`Copy code ${s.code}`}
          >
            Copy
          </button>
        </div>

        <div className="dash-card-actions">
          <button
            type="button"
            className="ms-btn ghost glass dash-sm dash-enter"
            onClick={() => onEnter({ ...s, id: spaceId })}
          >
            Enter
          </button>
          {s.owner && (
            <button
              type="button"
              className="ms-btn ghost glass dash-sm dash-danger"
              onClick={() => onDelete({ ...s, id: spaceId })}
              aria-label={`Delete ${s.name}`}
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </article>
  );
}


function Empty({ searching, tab }) {
  return (
    <div className="dash-empty">
      <div className="dash-empty-char" aria-hidden="true">
        <div
          className="mc"
          style={{
            "--skin": "#e0ac84",
            "--hair": "#3b2a1e",
            "--shirt": "#7aa2ff",
            "--pants": "#3b4a9e",
          }}
        >
          <div className="mc-head">
            <i />
            <i />
            <b />
          </div>
          <div className="mc-mid">
            <span className="mc-arm l" />
            <span className="mc-torso" />
            <span className="mc-arm r" />
          </div>
          <div className="mc-legs">
            <span className="mc-leg" />
            <span className="mc-leg" />
          </div>
        </div>
        <b className="dash-x">✕</b>
      </div>
      <p>
        {searching
          ? "No spaces match your search."
          : tab === "mine"
            ? "You haven’t created any Spaces."
            : "You haven’t visited any Spaces."}
        <br />
        {searching ? "Try a different name." : "Create or enter a Space."}
      </p>
    </div>
  );
}

/* ---------- page ---------- */

export default function Dashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("recent");
  const [query, setQuery] = useState("");
  const [spaces, setSpaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [modal, setModal] = useState(null); // null | { type: "create" | "code" | "delete" | "help", space? }
  const [toast, setToast] = useState("");

  // live online counts, keyed by space id
  const liveCounts = usePresence(spaces.map((s) => s.id || s._id));

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setToast(`Copied code ${code}`);
    } catch {
      setToast(`Code: ${code}`);
    }
  };

  const signOut = useCallback(() => {
    ["token", "user", "password", "avatarIndex", "displayName"].forEach((k) =>
      localStorage.removeItem(k),
    );
    navigate("/signin", { replace: true });
  }, [navigate]);

  // true when the problem was an expired / missing login
  const authFailed = useCallback(
    (err) => {
      if (err.status !== 401) return false;
      signOut();
      return true;
    },
    [signOut],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await api("/spaces");
      setSpaces(Array.isArray(data.spaces) ? data.spaces : []);
    } catch (err) {
      if (!authFailed(err)) setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [authFailed]);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      navigate("/signin", { replace: true });
      return;
    }
    load();
  }, [load, navigate]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && setModal(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const visible = spaces
    .filter(
      (s) =>
        (tab === "recent" || s.owner) &&
        s.name.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => toTimestamp(b.visited) - toTimestamp(a.visited));

  const enter = async (s) => {
    // no avatar picked yet: choose one first, then come back into this space
    if (!hasAvatar()) {
      navigate("/avatar-select", {
        state: { next: spacePath(s.id, s.template) },
      });
      return;
    }

    setToast(`Entering ${s.name}…`);
    try {
      const { space } = await api(`/spaces/${s.id}/enter`, { method: "POST" });
      if (space) {
        setSpaces((all) =>
          all.map((x) =>
            (x.id || x._id) === (space.id || space._id) ? space : x,
          ),
        );
      }
      // e.g. an event hall space opens at /space/<id>/event_hall
      navigate(spacePath(s.id, space?.template || s.template));
    } catch (err) {
      if (!authFailed(err)) setToast(err.message);
    }
  };

  const create = async ({ name, template, avatarIndex, displayName }) => {
    try {
      const { space } = await api("/spaces", {
        method: "POST",
        body: { name, template },
      });
      localStorage.setItem("avatarIndex", String(avatarIndex));
      localStorage.setItem("displayName", displayName);
      setSpaces((all) => [space, ...all]);
      setModal(null);
      setTab("mine");
      navigate(spacePath(space.id, space.template));
    } catch (err) {
      if (authFailed(err)) return;
      throw err;
    }
  };

  const join = async (code) => {
    try {
      const { space } = await api("/spaces/join", {
        method: "POST",
        body: { code },
      });
      const spaceId = space.id || space._id;
      setSpaces((all) => [
        space,
        ...all.filter((x) => (x.id || x._id) !== spaceId),
      ]);
      setModal(null);
      setTab("recent");
      setToast(`Joined ${space.name}`);
    } catch (err) {
      if (authFailed(err)) return;
      throw err;
    }
  };

  const remove = async (space) => {
    try {
      await api(`/spaces/${space.id}`, { method: "DELETE" });
      setSpaces((all) => all.filter((x) => (x.id || x._id) !== space.id));
      setModal(null);
      setToast(`${space.name} was deleted`);
    } catch (err) {
      if (authFailed(err)) return;
      throw err;
    }
  };

  const close = () => setModal(null);

  return (
    <div className="ms">
      <Navbar links={NAV} logoHref="/" />

      <main className="dash-main">
        <div className="dash-toolbar">
          <div className="dash-tabs glass" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "recent"}
              className={tab === "recent" ? "on" : ""}
              onClick={() => setTab("recent")}
            >
              Recent
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "mine"}
              className={tab === "mine" ? "on" : ""}
              onClick={() => setTab("mine")}
            >
              My Spaces
            </button>
          </div>

          {/* Question Maker button */}

          <div className="question-button">
            <button type="button" onClick={() => navigate('/questions')}>
                Make questions
            </button>
          </div>

          {/* Attempt quiz button */}
          <div className="quiz-button">
            <button type="button" onClick={() => navigate('/attempt-quiz')}>
                Attempt Quiz
            </button>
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
            <button
              type="button"
              className="ms-btn ghost glass dash-sm"
              onClick={() => setModal({ type: "code" })}
            >
              Enter with code
            </button>
            <button
              type="button"
              className="ms-btn dash-sm"
              onClick={() => setModal({ type: "create" })}
            >
              + Create space
            </button>
          </div>
        </div>

        {loading ? (
          <p className="dash-loading" role="status">
            Loading your spaces…
          </p>
        ) : loadError ? (
          <div className="dash-error-box" role="alert">
            <p>{loadError}</p>
            <button
              type="button"
              className="ms-btn ghost glass dash-sm"
              onClick={load}
            >
              Try again
            </button>
          </div>
        ) : visible.length ? (
          <div className="dash-grid">
            {visible.map((sp) => (
              <SpaceCard
                key={sp.id || sp._id}
                s={sp}
                online={liveCounts ? (liveCounts[sp.id || sp._id] ?? 0) : null}
                onEnter={enter}
                onDelete={(space) => setModal({ type: "delete", space })}
                onCopy={copyCode}
              />
            ))}
          </div>
        ) : (
          <Empty searching={!!query.trim()} tab={tab} />
        )}
      </main>

      <button
        type="button"
        className="dash-help glass"
        aria-label="Help"
        onClick={() => setModal({ type: "help" })}
      >
        ?
      </button>
      {toast && (
        <div className="dash-toast glass" role="status">
          {toast}
        </div>
      )}

      {modal?.type === "create" && (
        <CreateFlow onCreate={create} onClose={close} />
      )}
      {modal?.type === "code" && (
        <Modal title="Enter with code" onClose={close}>
          <CodeForm onJoin={join} />
        </Modal>
      )}
      {modal?.type === "delete" && (
        <DeleteConfirm space={modal.space} onConfirm={remove} onClose={close} />
      )}
      {modal?.type === "help" && (
        <Modal title="Using MetaStorm Spaces" onClose={close}>
          <p className="dash-hint">
            Click <strong>+ Create space</strong> to set up a new virtual room
            and share its 6-character code with others, or click{" "}
            <strong>Enter with code</strong> to join an existing space.
          </p>
          <div className="dash-modal-actions">
            <button type="button" className="ms-btn dash-sm" onClick={close}>
              Got it
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}