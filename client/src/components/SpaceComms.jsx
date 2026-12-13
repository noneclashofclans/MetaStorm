import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:7000/api";
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API.replace(/\/api\/?$/, "");

let ICE = [{ urls: "stun:stun.l.google.com:19302" }];
try {
  if (import.meta.env.VITE_ICE_SERVERS) ICE = JSON.parse(import.meta.env.VITE_ICE_SERVERS);
} catch {
  /* keep default */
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

/* ---------- UI ---------- */

const glass = {
  background: "linear-gradient(135deg, rgba(255,255,255,.18), rgba(255,255,255,.05))",
  backdropFilter: "blur(16px) saturate(170%)",
  WebkitBackdropFilter: "blur(16px) saturate(170%)",
  border: "1px solid rgba(255,255,255,.2)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.4), 0 10px 30px rgba(2,8,18,.4)",
  color: "#e8f4ff",
  fontFamily: "system-ui, sans-serif",
};

const pill = (on, danger) => ({
  padding: "7px 12px",
  border: 0,
  borderRadius: 999,
  background: danger ? "#e5484d" : on ? "#ffa24a" : "rgba(255,255,255,.14)",
  color: on && !danger ? "#1a1300" : "#fff",
  font: "600 12px system-ui, sans-serif",
  cursor: "pointer",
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
        borderRadius: 12,
        overflow: "hidden",
        background: "#0b1b2e",
        border: "1px solid rgba(255,255,255,.2)",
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
            fontSize: 30,
            fontWeight: 700,
            color: "#9fb8d4",
          }}
        >
          {(name || "?").charAt(0).toUpperCase()}
        </div>
      )}
     <span
        style={{
          position: "absolute",
          left: 6,
          bottom: 5,
          padding: "2px 8px",
          borderRadius: 999,
          background: "rgba(4,18,31,.75)",
          color: "#e8f4ff",
          fontSize: 11,
          fontWeight: 600,
        }}
      >
        {name}
      </span>
    </div>
  );
}

export default function SpaceComms({ roomId }) {
  const name = localStorage.getItem("displayName") || "Guest";
  const c = useSpaceComms(roomId, name);

  const [open, setOpen] = useState(true);
  const [text, setText] = useState("");
  const [seen, setSeen] = useState(0);
  const inputRef = useRef(null);
  const endRef = useRef(null);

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
      {/* ---- video call ---- */}
      <div
        style={{
          position: "fixed",
          top: 80,
          right: 16,
          zIndex: 60,
          display: "flex",
          flexDirection: "column",
          gap: 8,
          alignItems: "flex-end",
        }}
      >
        <div style={{ ...glass, display: "flex", gap: 6, padding: 6, borderRadius: 999 }}>
          {!c.inCall ? (
            <button style={pill(true)} onClick={c.joinCall} disabled={!c.me}>
              📹 Join call
            </button>
          ) : (
            <>
              <button style={pill(c.micOn)} onClick={c.toggleMic} aria-pressed={c.micOn}>
                {c.micOn ? "🎤 Mic on" : "🔇 Mic off"}
              </button>
              <button style={pill(c.camOn)} onClick={c.toggleCam} aria-pressed={c.camOn}>
                {c.camOn ? "📷 Cam on" : "🚫 Cam off"}
              </button>
              <button style={pill(true, true)} onClick={c.leaveCall}>
                Leave call
              </button>
            </>
          )}
        </div>

        {c.note && (
          <div style={{ ...glass, padding: "6px 12px", borderRadius: 12, fontSize: 12, maxWidth: 240 }}>
            {c.note}
          </div>
        )}

        {c.inCall && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: "60vh", overflowY: "auto" }}>
            <Tile stream={c.localStream} name={`${name} (you)`} muted mirror />
            {remoteList.map(([id, r]) => (
              <Tile key={id} stream={r.stream} name={r.name} />
            ))}
          </div>
        )}
      </div>

      {/* ---- chat ---- */}
      <div
        style={{
          ...glass,
          position: "fixed",
          left: 16,
          bottom: 16,
          zIndex: 60,
          width: 300,
          borderRadius: 16,
          overflow: "hidden",
        }}
      >
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          style={{
            width: "100%",
            padding: "10px 14px",
            border: 0,
            background: "transparent",
            color: "inherit",
            font: "700 14px system-ui, sans-serif",
            display: "flex",
            justifyContent: "space-between",
            cursor: "pointer",
          }}
        >
          <span>💬 Chat</span>
          <span>
            {unread > 0 && (
              <span
                style={{
                  background: "#e5484d",
                  borderRadius: 999,
                  padding: "1px 8px",
                  marginRight: 8,
                  fontSize: 12,
                }}
              >
                {unread}
              </span>
            )}
            {open ? "▾" : "▴"}
          </span>
        </button>

        {open && (
          <>
            <div style={{ height: 220, overflowY: "auto", padding: "4px 12px", fontSize: 13 }}>
              {c.error && <p style={{ color: "#ff9b9b" }}>{c.error}</p>}
              {!c.error && c.messages.length === 0 && (
                <p style={{ opacity: 0.7 }}>No messages yet. Press Enter to chat.</p>
              )}
              {c.messages.map((m) => (
                <div key={m.id} style={{ margin: "6px 0", wordBreak: "break-word" }}>
                  <b style={{ color: m.from.id === c.me ? "#ffa24a" : "#5ce1e6" }}>
                    {m.from.id === c.me ? "You" : m.from.name}
                  </b>
                  <span style={{ opacity: 0.55, fontSize: 11, marginLeft: 6 }}>
                    {new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <div>{m.text}</div>
                </div>
              ))}
              <div ref={endRef} />
            </div>

            <form onSubmit={submit} style={{ display: "flex", gap: 6, padding: 8 }}>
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
                  padding: "8px 10px",
                  borderRadius: 10,
                  border: "1px solid rgba(255,255,255,.25)",
                  background: "rgba(4,18,31,.55)",
                  color: "#fff",
                  font: "13px system-ui, sans-serif",
                }}
              />
              <button type="submit" style={pill(true)} disabled={!c.me || !text.trim()}>
                Send
              </button>
            </form>
          </>
        )}
      </div>
    </>
  );
}