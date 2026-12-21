import { useState } from "react";
import "./PlayerList.css";

export default function PlayerList({ players = [], max = 10 }) {
  const [open, setOpen] = useState(true);

  const myName = localStorage.getItem("displayName");
  const names = players.map((p) => p.name).sort((a, b) => String(a).localeCompare(String(b)));

  return (
    <aside className="plist" aria-label="Players online">
      <button
        type="button"
        className="plist-head"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="plist-dot" aria-hidden="true" />
        <span>Online</span>
        <strong>{players.length}/{max}</strong>
        <span className="plist-arrow" aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>

      {open && (
        <ul className="plist-body">
          {names.length === 0 && <li className="plist-empty">Nobody here yet.</li>}
          {names.map((n, i) => (
            <li key={`${n}-${i}`} className="plist-row">
              <span className="plist-name">{n}</span>
              {n === myName && <em>(you)</em>}
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}