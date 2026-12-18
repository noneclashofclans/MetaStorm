import React from "react";
import { useNavigate } from "react-router-dom";

/* ---------- 2000s Y2K design tokens (matching OfficeLounge & SpaceComms) ---------- */
const y2k = {
  font: "Tahoma, Verdana, Geneva, sans-serif",
  display: '"Trebuchet MS", Tahoma, Verdana, sans-serif',
  border: "#0f4a8a",
  ink: "#10243e",
  inkSoft: "#3d5e86",
  panel: "linear-gradient(#f7fbff, #d6e6f7)",
  titlebar: "linear-gradient(#8ccbff 0%, #4a9fe8 48%, #2a7bd0 50%, #1c64b3 100%)",
  blueGel: "linear-gradient(#8ccbff 0%, #4a9fe8 48%, #2a7bd0 50%, #4a9fe8 100%)",
  orangeGel: "linear-gradient(#ffe3a6 0%, #ffbd4a 48%, #ff9a1f 50%, #ffc15e 100%)",
  redGel: "linear-gradient(#ff9a8a 0%, #e5432c 48%, #c42a14 50%, #e85a44 100%)",
};

const panelStyle = {
  background: y2k.panel,
  border: `1px solid ${y2k.border}`,
  borderRadius: 8,
  boxShadow: "3px 4px 8px rgba(0,0,0,.4), inset 0 1px 0 #fff",
  color: y2k.ink,
  fontFamily: y2k.font,
  fontSize: 13,
  overflow: "hidden",
};

const gelBtn = (on, danger = false) => ({
  padding: "6px 14px",
  border: `1px solid ${danger ? "#a82a14" : on ? "#a85500" : y2k.border}`,
  borderRadius: 6,
  background: danger ? y2k.redGel : on ? y2k.orangeGel : y2k.blueGel,
  color: on && !danger ? "#3a1d00" : "#fff",
  textShadow:
    on && !danger
      ? "0 1px 0 rgba(255,255,255,.65)"
      : danger
      ? "0 -1px 0 rgba(90,0,0,.7)"
      : "0 -1px 0 rgba(0,40,90,.7)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.85), 0 1px 2px rgba(0,0,0,.4)",
  font: `700 12px ${y2k.font}`,
  cursor: "pointer",
});

const insetBox = {
  background: "#fff",
  border: "1px solid #7f9db9",
  borderRadius: 3,
  boxShadow: "inset 1px 1px 2px rgba(0,0,0,.22)",
  padding: "10px 12px",
  color: y2k.ink,
};

function Window({ title, children, style }) {
  return (
    <section style={{ ...panelStyle, ...style }}>
      <div
        style={{
          padding: "6px 12px",
          background: y2k.titlebar,
          borderBottom: `1px solid ${y2k.border}`,
          boxShadow: "inset 0 1px 0 rgba(255,255,255,.8)",
          color: "#fff",
          textShadow: "0 -1px 0 rgba(0,40,90,.7)",
          fontFamily: y2k.display,
          fontWeight: 700,
          fontSize: 13,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span>{title}</span>
      </div>
      <div style={{ padding: 12 }}>{children}</div>
    </section>
  );
}

const SPACES = [
  {
    name: "Office Lounge",
    tag: "Hangout & Cowork",
    desc: "TV lounge, coffee bar, ping-pong table, phone booths, library nook, and a surrounding day/night city.",
  },
  {
    name: "Classroom",
    tag: "Study & Lectures",
    desc: "Structured seating and presentation space designed for group study sessions, demos, and walkthroughs.",
  },
  {
    name: "Event Hall",
    tag: "Meetups & Stage",
    desc: "Large gathering hall with catering areas, floral accents, and open floor space for community events.",
  },
  {
    name: "Forest",
    tag: "Explore & Chill",
    desc: "Open outdoor environment for relaxed hangouts, walking around with friends, and casual chats.",
  },
];

const FEATURES = [
  "Real-time 3D multiplayer movement with custom avatars (up to 10 players per space).",
  "Built-in room chat with message history and Enter-to-type shortcuts.",
  "WebRTC audio & video calls directly inside your space (up to 6 peers per call).",
  "Shareable 6-character invite codes so friends can join your room in seconds.",
  "Day/night sky cycles, camera presets, and smooth WASD + Space walk mode.",
];

const STACK = [
  ["Frontend", "React, Vite, React Three Fiber, Drei, Three.js"],
  ["Backend", "Node.js, Express, Socket.IO, JWT Auth"],
  ["Database", "MongoDB & Mongoose"],
  ["Realtime Media", "WebRTC (STUN/ICE) peer-to-peer calls"],
];

export default function About() {
  const navigate = useNavigate();

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at 20% 0%, #bfe3ff 0%, #5ea8ef 45%, #2468b8 100%)",
        fontFamily: y2k.font,
        color: y2k.ink,
        padding: "24px 16px 40px",
        boxSizing: "border-box",
      }}
    >
      <div style={{ maxWidth: 920, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
        {/* Header / Hero Window */}
        <Window title="⚡ About MetaStorm">
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div style={{ flex: "1 1 360px" }}>
              <h1
                style={{
                  margin: "0 0 6px",
                  fontFamily: y2k.display,
                  fontSize: 28,
                  color: "#0f4a8a",
                  letterSpacing: "-0.3px",
                }}
              >
                MetaStorm
              </h1>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: y2k.ink }}>
                A browser-based 3D multiplayer hangout where you can create or join virtual rooms,
                walk around as a custom avatar, chat in real time, and hop on video calls—no downloads required.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button style={gelBtn(true)} onClick={() => navigate("/dashboard")}>
                Go to Dashboard
              </button>
              <button style={gelBtn(false)} onClick={() => navigate("/")}>
                Home
              </button>
            </div>
          </div>

          <div
            style={{
              marginTop: 12,
              padding: "6px 10px",
              background: "#ffffe1",
              border: "1px solid #000",
              fontSize: 12,
              boxShadow: "2px 2px 0 rgba(0,0,0,.35)",
            }}
          >
            <strong>Tip:</strong> Once inside a space, use <strong>W A S D</strong> to walk,{" "}
            <strong>Space</strong> to jump, drag to look around, and press <strong>Enter</strong> to chat.
          </div>
        </Window>

        {/* 3D Spaces Grid */}
        <Window title="🗺️ Virtual Spaces">
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 10,
            }}
          >
            {SPACES.map((s) => (
              <div key={s.name} style={insetBox}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                  <strong style={{ fontSize: 13.5, color: "#0f4a8a" }}>{s.name}</strong>
                </div>
                <span
                  style={{
                    display: "inline-block",
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: "1px 6px",
                    marginBottom: 6,
                    background: "#ffffe1",
                    border: "1px solid #8a7a00",
                    color: "#3a2e00",
                  }}
                >
                  {s.tag}
                </span>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: y2k.inkSoft }}>
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </Window>

        {/* Features + Tech Stack */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 16,
          }}
        >
          <Window title="✨ Key Features">
            <div style={insetBox}>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.65 }}>
                {FEATURES.map((f) => (
                  <li key={f} style={{ marginBottom: 4 }}>
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          </Window>

          <Window title="🛠️ Built With">
            <div style={insetBox}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <tbody>
                  {STACK.map(([label, value], i) => (
                    <tr
                      key={label}
                      style={{
                        borderBottom: i < STACK.length - 1 ? "1px dotted #c7d9ee" : "none",
                      }}
                    >
                      <td style={{ padding: "7px 8px 7px 0", fontWeight: 700, color: "#0f4a8a", whiteSpace: "nowrap" }}>
                        {label}
                      </td>
                      <td style={{ padding: "7px 0", color: y2k.inkSoft }}>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Window>
        </div>

        {/* Footer */}
        <div
          style={{
            textAlign: "center",
            fontSize: 11.5,
            color: "#e8f4ff",
            textShadow: "0 1px 2px rgba(0,0,0,.5)",
            paddingTop: 4,
          }}
        >
          MetaStorm · Built by Rishit Mohanty · Interactive 3D Spaces in Your Browser
        </div>
      </div>
    </div>
  );
}
