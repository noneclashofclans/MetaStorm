import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import { spacePath } from "../utils/spaceMaps";
import SpaceComms from "../components/SpaceComms";
import PlayerList from "../components/PlayerList";
import EventHall from "./Event_hall";
import Classroom from "./Classroom";
import OfficeLounge from "./OfficeLounge";
import Forest from "./Forest";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:7000/api";
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://127.0.0.1:7000";

const MAPS = {
  classroom: Classroom,
  office: OfficeLounge,
  event: EventHall,
  forest: Forest,
};

const MAX_PLAYERS = 10;

async function enterSpace(id, navigate) {
  const token = localStorage.getItem("token");
  if (!token) {
    navigate("/signin", { replace: true });
    return null;
  }
  const res = await fetch(`${API}/spaces/${id}/enter`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    navigate("/signin", { replace: true });
    return null;
  }
  if (!res.ok) throw new Error(data.message || "Could not open this space.");
  return data.space;
}

function ErrorView({ message, navigate }) {
  return (
    <div style={{ padding: 24 }}>
      <p>{message}</p>
      <button onClick={() => navigate("/dashboard")}>Back to dashboard</button>
    </div>
  );
}

/* /space/:id  ->  /space/:id/<map> */
export function SpaceRedirect() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");

  useEffect(() => {
    enterSpace(id, navigate)
      .then((space) => {
        if (space) navigate(spacePath(id, space.template), { replace: true });
      })
      .catch((err) => setError(err.message));
  }, [id, navigate]);

  if (error) return <ErrorView message={error} navigate={navigate} />;
  return <p style={{ padding: 24 }}>Opening space…</p>;
}

/* /space/:id/classroom | office | event_hall | forest */
export function SpaceRoom({ template }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [space, setSpace] = useState(null);
  const [error, setError] = useState("");
  const [roster, setRoster] = useState({ players: [1], max: MAX_PLAYERS });

  useEffect(() => {
    setSpace(null);
    const here = spacePath(id, template);

    if (localStorage.getItem("avatarIndex") === null) {
      navigate("/avatar-select", { replace: true, state: { next: here } });
      return;
    }

    enterSpace(id, navigate)
      .then((s) => {
        if (!s) return;
        if (s.template !== template) {
          navigate(spacePath(id, s.template), { replace: true });
          return;
        }
        setSpace(s);
      })
      .catch((err) => setError(err.message));
  }, [id, template, navigate]);

  useEffect(() => {
    if (!space) return;

    const socket = io(SOCKET_URL, { auth: { token: localStorage.getItem("token") } });

    const subscribe = () => socket.emit("roster-subscribe", { roomId: id });
    socket.on("connect", subscribe); // also re-runs after a reconnect
    socket.on("roster", (r) => setRoster({ players: r.players || [], max: r.max || MAX_PLAYERS }));

    return () => {
      socket.off("connect", subscribe);
      socket.disconnect();
    };
  }, [space, id]);

  if (error) return <ErrorView message={error} navigate={navigate} />;
  if (!space) return <p style={{ padding: 24 }}>Loading space…</p>;

  const MapComponent = MAPS[template];
  if (!MapComponent) return <ErrorView message="Unknown map." navigate={navigate} />;

  return (
    <>
      <MapComponent space={space} />
      <PlayerList players={roster.players} max={roster.max} />
      <SpaceComms roomId={id} />
    </>
  );
}