import { useEffect, useRef } from "react";
import "./Planets.css";

const planets = [
  { id: "p1", k: 0.06 },
  { id: "p2", k: 0.1 },
  { id: "p3", k: 0.04 },
  { id: "p4", k: 0.14 },
  { id: "p5", k: 0.08 },
];

export default function Planets() {
  const ref = useRef(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        ref.current?.style.setProperty("--sy", window.scrollY);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="ms-planets" ref={ref} aria-hidden="true">
      <span className="stars" />
      {planets.map((p) => (
        <div key={p.id} className={"pl " + p.id} style={{ "--k": p.k }}>
          <span className="planet" />
        </div>
      ))}
    </div>
  );
}