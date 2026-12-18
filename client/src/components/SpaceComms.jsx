import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { useLocation, useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:7000/api";
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API.replace(/\/api\/?$/, "");

let ICE = [{ urls: "stun:stun.l.google.com:19302" }];
try {
  if (import.meta.env.VITE_ICE_SERVERS) ICE = JSON.parse(import.meta.env.VITE_ICE_SERVERS);
} catch {
}

/* ---------- connection, chat and call logic ---------- */

function useSpaceComms(roomId, name) {
  const apiRef = useRef({});
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState([]);
  const [inCall, setInCall] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remotes, setRemotes] = useState({}); // peerId -> { name, stream }
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [note, setNote] = useState("");

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      auth: { token: localStorage.getItem("token") },
    });
    const peers = {}; // peerId -> { pc, pending: [] }
    let local = null;
    let active = false;

    const closePeer = (id) => {
      peers[id]?.pc.close();
      delete peers[id];
      setRemotes((r) => {
        const next = { ...r };
        delete next[id];
        return next;
      });
    };

    const makePeer = (id, initiator) => {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const peer = { pc, pending: [] };
      peers[id] = peer;

      if (local) {
        local.getTracks().forEach((t) => pc.addTrack(t, local));
      } else {
        // no mic or camera: still receive everyone else
        pc.addTransceiver("audio", { direction: "recvonly" });
        pc.addTransceiver("video", { direction: "recvonly" });
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) socket.emit("rtc-signal", { to: id, data: { candidate: e.candidate } });
      };
      pc.ontrack = (e) => {
        const stream = e.streams[0] || new MediaStream([e.track]);
        setRemotes((r) => ({ ...r, [id]: { name: r[id]?.name || "Guest", stream } }));
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed" || pc.connectionState === "closed") closePeer(id);
      };

      if (initiator) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() =>
            socket.emit("rtc-signal", { to: id, data: { description: pc.localDescription } })
          )
          .catch(() => {});
      }
      return peer;
    };

    const stopLocal = () => {
      local?.getTracks().forEach((t) => t.stop());
      local = null;
      setLocalStream(null);
    };

    const leaveCall = () => {
      if (active) socket.emit("call-leave");
      active = false;
      Object.keys(peers).forEach(closePeer);
      stopLocal();
      setInCall(false);
      setRemotes({});
    };

    const joinCall = async () => {
      if (active) return;
      setNote("");
      let stream = null;

      if (!navigator.mediaDevices?.getUserMedia) {
        setNote("Camera and mic need a secure (https) page. You can still watch and listen.");
      } else {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: { width: { ideal: 640 }, height: { ideal: 360 } },
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            setNote("Camera unavailable. Joined with audio only.");
          } catch {
            setNote("No mic or camera access. You can watch and listen only.");
          }
        }
      }

      local = stream;
      setLocalStream(stream);
      setMicOn(Boolean(stream?.getAudioTracks().length));
      setCamOn(Boolean(stream?.getVideoTracks().length));
      active = true;
      setInCall(true);
      socket.emit("call-join");
    };

    const toggle = (kind, setter) => {
      const tracks = kind === "audio" ? local?.getAudioTracks() : local?.getVideoTracks();
      if (!tracks?.length) return;
      const next = !tracks[0].enabled;
      tracks.forEach((t) => (t.enabled = next));
      setter(next);
    };

    /* ----- socket events ----- */
    socket.on("connect", () => socket.emit("comm-join", { roomId, name }));
    socket.on("connect_error", () => setError("Can't reach the chat server."));
    socket.on("comm-error", (msg) => setError(msg));
    socket.on("comm-ready", ({ id, history }) => {
      setMe(id);
      setError("");
      setMessages(history || []);
    });
    socket.on("chat-message", (m) => setMessages((prev) => [...prev.slice(-99), m]));

    socket.on("call-full", (max) => {
      setNote(`The call is full (max ${max}).`);
      leaveCall();
    });
    // I just joined: offer to everyone already in the call
    socket.on("call-peers", (list) => {
      list.forEach((p) => {
        setRemotes((r) => ({ ...r, [p.id]: { name: p.name, stream: r[p.id]?.stream || null } }));
        makePeer(p.id, true);
      });
    });
    // someone joined after me: they will send me an offer
    socket.on("call-peer-joined", ({ id, name: peerName }) => {
      setRemotes((r) => ({ ...r, [id]: { name: peerName, stream: r[id]?.stream || null } }));
    });
    socket.on("call-peer-left", closePeer);

    socket.on("rtc-signal", async ({ from, data }) => {
      if (!active) return;
      const peer = peers[from] || makePeer(from, false);
      const { pc } = peer;
      try {
        if (data.description) {
          await pc.setRemoteDescription(data.description);
          for (const c of peer.pending.splice(0)) await pc.addIceCandidate(c);
          if (data.description.type === "offer") {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket.emit("rtc-signal", { to: from, data: { description: pc.localDescription } });
          }
        } else if (data.candidate) {
          if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
          else peer.pending.push(data.candidate);
        }
      } catch {
        /* a bad signal should not break the call */
      }
    });

    apiRef.current = {
      send: (text) => socket.emit("chat-send", { text }),
      joinCall,
      leaveCall,
      toggleMic: () => toggle("audio", setMicOn),
      toggleCam: () => toggle("video", setCamOn),
    };

    return () => {
      leaveCall();
      socket.emit("comm-leave");
      socket.disconnect();
      apiRef.current = {};
    };
  }, [roomId, name]);

  return {
    me, error, messages, inCall, localStream, remotes, micOn, camOn, note,
    send: (t) => apiRef.current.send?.(t),
    joinCall: () => apiRef.current.joinCall?.(),
    leaveCall: () => apiRef.current.leaveCall?.(),
    toggleMic: () => apiRef.current.toggleMic?.(),
    toggleCam: () => apiRef.current.toggleCam?.(),
  };
}

/* ---------- UI (2000s Y2K gel theme) ---------- */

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
  boxShadow: "3px 4px 8px rgba(0,0,0,.45), inset 0 1px 0 #fff",
  color: y2k.ink,
  fontFamily: y2k.font,
  fontSize: 13,
};

const gelBtn = (on, danger, disabled = false) => ({
  padding: "5px 12px",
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
  cursor: disabled ? "not-allowed" : "pointer",
  opacity: disabled ? 0.55 : 1,
  filter: disabled ? "grayscale(.6)" : undefined,
});

function Tile({ stream, name, muted = false, mirror = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream || null;
  }, [stream]);

  const hasVideo = Boolean(stream?.getVideoTracks().some((t) => t.enabled));

  return (
    <div
      style={{
        position: "relative",
        width: 176,
        height: 100,
        borderRadius: 6,
        overflow: "hidden",
        background: "#10243e",
        border: `1px solid ${y2k.border}`,
        boxShadow: "2px 3px 6px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.4)",
      }}
    >
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={muted}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: mirror ? "scaleX(-1)" : undefined,
          visibility: hasVideo ? "visible" : "hidden",
        }}
      />
      {!hasVideo && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            fontFamily: y2k.display,
            fontSize: 30,
            fontWeight: 700,
            color: "#8ccbff",
            background: "linear-gradient(#1c4a7d, #10243e)",
          }}
        >
          {(name || "?").charAt(0).toUpperCase()}
        </div>
      )}
      <span
        style={{
          position: "absolute",
          left: 5,
          bottom: 5,
          padding: "1px 7px",
          borderRadius: 3,
          background: "rgba(0,0,0,.7)",
          border: "1px solid rgba(255,255,255,.35)",
          color: "#fff",
          fontFamily: y2k.font,
          fontSize: 11,
          fontWeight: 700,
        }}
      >
        {name}
      </span>
    </div>
  );
}
export default function SpaceComms({ roomId }) {
  const navigate = useNavigate();
  const location = useLocation();
  const name = localStorage.getItem("displayName") || "Guest";
  const c = useSpaceComms(roomId, name);

  const [open, setOpen] = useState(true);
  const [text, setText] = useState("");
  const [seen, setSeen] = useState(0);
  const inputRef = useRef(null);
  const endRef = useRef(null);

  const changeAvatar = () =>
    navigate("/avatar-select", {
      state: { next: location.pathname + location.search },
    });

  // while the panel is open, everything counts as read
  useEffect(() => {
    if (open) setSeen(c.messages.length);
    endRef.current?.scrollIntoView({ block: "end" });
  }, [open, c.messages]);

  // Enter jumps into the chat box, Escape returns to the game
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (e.key === "Enter" && !typing) {
        e.preventDefault();
        setOpen(true);
        setTimeout(() => inputRef.current?.focus(), 0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const unread = open ? 0 : Math.max(0, c.messages.length - seen);

  const submit = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    c.send(t);
    setText("");
  };

  const remoteList = Object.entries(c.remotes);

  return (
    <>
      {/* ---- video call toolbar ---- */}
      <div
        style={{
          position: "fixed",
          top: 72,
          right: 14,
          zIndex: 60,
          display: "flex",
          flexDirection: "column",
          gap: 8,
          alignItems: "flex-end",
        }}
      >
        <div
          style={{
            ...panelStyle,
            display: "flex",
            gap: 6,
            padding: 5,
            borderRadius: 6,
          }}
        >
          <button style={gelBtn(false, false)} onClick={changeAvatar}>
            Change avatar
          </button>

          {!c.inCall ? (
            <button
              style={gelBtn(true, false, !c.me)}
              onClick={c.joinCall}
              disabled={!c.me}
            >
              📹 Join call
            </button>
          ) : (
            <>
              <button
                style={gelBtn(c.micOn, false)}
                onClick={c.toggleMic}
                aria-pressed={c.micOn}
              >
                {c.micOn ? "🎤 Mic on" : "🔇 Mic off"}
              </button>
              <button
                style={gelBtn(c.camOn, false)}
                onClick={c.toggleCam}
                aria-pressed={c.camOn}
              >
                {c.camOn ? "📷 Cam on" : "🚫 Cam off"}
              </button>
              <button style={gelBtn(false, true)} onClick={c.leaveCall}>
                Leave call
              </button>
            </>
          )}
        </div>

        {/* Classic yellow tooltip note */}
        {c.note && (
          <div
            style={{
              padding: "5px 10px",
              border: "1px solid #000",
              borderRadius: 0,
              background: "#ffffe1",
              color: "#000",
              fontFamily: y2k.font,
              fontSize: 12,
              boxShadow: "2px 2px 0 rgba(0,0,0,.45)",
              maxWidth: 240,
            }}
          >
            {c.note}
          </div>
        )}

        {c.inCall && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              maxHeight: "60vh",
              overflowY: "auto",
            }}
          >
            <Tile stream={c.localStream} name={`${name} (you)`} muted mirror />
            {remoteList.map(([id, r]) => (
              <Tile key={id} stream={r.stream} name={r.name} />
            ))}
          </div>
        )}
      </div>

      {/* ---- chat window ---- */}
      <div
        style={{
          ...panelStyle,
          position: "fixed",
          left: 14,
          bottom: 14,
          zIndex: 60,
          width: 300,
          overflow: "hidden",
        }}
      >
        {/* Window title bar */}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          style={{
            width: "100%",
            padding: "7px 12px",
            border: 0,
            borderBottom: open ? `1px solid ${y2k.border}` : 0,
            background: y2k.titlebar,
            color: "#fff",
            textShadow: "0 -1px 0 rgba(0,40,90,.7)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,.8)",
            font: `700 13px ${y2k.display}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            cursor: "pointer",
          }}
        >
          <span>💬 Chat</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {unread > 0 && (
              <span
                style={{
                  background: y2k.redGel,
                  border: "1px solid #fff",
                  borderRadius: 999,
                  padding: "0 7px",
                  fontSize: 11,
                  fontWeight: 700,
                  boxShadow: "0 1px 2px rgba(0,0,0,.4)",
                }}
              >
                {unread}
              </span>
            )}
            <span
              style={{
                display: "inline-grid",
                placeItems: "center",
                width: 20,
                height: 18,
                fontSize: 11,
                border: `1px solid ${y2k.border}`,
                borderRadius: 3,
                background: y2k.blueGel,
                boxShadow: "inset 0 1px 0 rgba(255,255,255,.8)",
              }}
            >
              {open ? "▾" : "▴"}
            </span>
          </span>
        </button>

        {open && (
          <>
            {/* Message log: classic white inset box */}
            <div
              style={{
                height: 220,
                overflowY: "auto",
                margin: 8,
                padding: "6px 8px",
                background: "#fff",
                border: "1px solid #7f9db9",
                borderRadius: 3,
                boxShadow: "inset 1px 1px 2px rgba(0,0,0,.25)",
                color: "#000",
                fontSize: 12,
                lineHeight: 1.45,
              }}
            >
              {c.error && (
                <p
                  style={{
                    margin: 0,
                    padding: "6px 8px",
                    borderRadius: 3,
                    background: "#ffe3e0",
                    border: "1px solid #c42a14",
                    color: "#8a1a0a",
                    fontWeight: 700,
                  }}
                >
                  {c.error}
                </p>
              )}
              {!c.error && c.messages.length === 0 && (
                <p style={{ margin: 0, color: y2k.inkSoft }}>
                  No messages yet. Press Enter to chat.
                </p>
              )}
              {c.messages.map((m) => (
                <div
                  key={m.id}
                  style={{
                    padding: "4px 0",
                    borderBottom: "1px dotted #c7d9ee",
                    wordBreak: "break-word",
                  }}
                >
                  <b style={{ color: m.from.id === c.me ? "#b85500" : "#0f4a8a" }}>
                    {m.from.id === c.me ? "You" : m.from.name}
                  </b>
                  <span style={{ color: "#6c829c", fontSize: 11, marginLeft: 6 }}>
                    {new Date(m.ts).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <div style={{ color: "#10243e" }}>{m.text}</div>
                </div>
              ))}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={submit}
              style={{ display: "flex", gap: 6, padding: "0 8px 8px" }}
            >
              <input
                ref={inputRef}
                value={text}
                maxLength={500}
                placeholder="Message… (Esc to go back)"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
                disabled={!c.me}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: "6px 8px",
                  borderRadius: 3,
                  border: "1px solid #7f9db9",
                  background: "#fff",
                  color: "#000",
                  boxShadow: "inset 1px 1px 2px rgba(0,0,0,.25)",
                  font: `12px ${y2k.font}`,
                }}
              />
              <button
                type="submit"
                style={gelBtn(true, false, !c.me || !text.trim())}
                disabled={!c.me || !text.trim()}
              >
                Send
              </button>
            </form>
          </>
        )}
      </div>
    </>
  );
}
