import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { spacePath } from "../utils/spaceMaps";
import SpaceComms from "../components/SpaceComms";
import EventHall from "./Event_hall";
import Classroom from "./Classroom";
import OfficeLounge from "./OfficeLounge";
import Forest from "./Forest";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:7000/api";

const MAPS = {
  classroom: Classroom,
  office: OfficeLounge,
  event: EventHall,
  forest: Forest,
};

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

  if (error) return <ErrorView message={error} navigate={navigate} />;
  if (!space) return <p style={{ padding: 24 }}>Loading space…</p>;

  const MapComponent = MAPS[template];
  if (!MapComponent) return <ErrorView message="Unknown map." navigate={navigate} />;

  const leave = () =>
    navigate("/avatar-select", {
      state: { next: spacePath(id, template) },
    });

  return (
    <>
      <MapComponent space={space} />

      {/* live chat + video call, shown over every map */}
      <SpaceComms roomId={id} />

            <button
        type="button"
        onClick={leave}
        style={{
          position: "fixed",
          bottom: 16,
          right: 16,
          zIndex: 50,
          padding: "8px 14px",
          borderRadius: 10,
          border: "1px solid rgba(255,255,255,0.3)",
          background: "rgba(10,20,40,0.7)",
          color: "#fff",
          cursor: "pointer",
        }}
      >
        ← Leave space
      </button>
    </>
  );
}