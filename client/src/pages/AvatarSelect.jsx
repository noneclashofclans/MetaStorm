import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import Navbar from "../components/Navbar";
import { AVATARS, buildModel, animateLimbs, disposeObj, renderThumbnails } from "../components/Avatar";
import "../index.css";
import "./AvatarSelect.css";

import { useLocation, useNavigate } from "react-router-dom";

const TABS = [
  ["all", "All"],
  ["m", "Male"],
  ["f", "Female"],
];

/* soft radial blob that grounds the avatar on the stage */
function makeShadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, "rgba(0,0,0,.55)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function Preview({ index, walking }) {
  const mount = useRef(null);
  const live = useRef({ index, walking });

  useEffect(() => {
    live.current = { index, walking };
  }, [index, walking]);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight("#ffffff", "#5a6fa0", 1.4));
    const key = new THREE.DirectionalLight("#fff1d0", 2.2);
    key.position.set(3, 6, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight("#7fb2ff", 1.3);
    rim.position.set(-5, 4, -5);
    scene.add(rim);

    const stage = new THREE.Group();
    scene.add(stage);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.3, 0.12, 64),
      new THREE.MeshStandardMaterial({ color: "#12283f", roughness: 0.9 })
    );
    disc.position.y = -0.06;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.045, 8, 96),
      new THREE.MeshBasicMaterial({ color: "#ffa24a" })
    );
    ring.rotation.x = Math.PI / 2;

    const shadowTex = makeShadowTexture();
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.9),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.006;
    scene.add(disc, ring, shadow);

    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
    cam.position.set(0, 2.6, 11.5);
    cam.lookAt(0, 1.85, 0);

    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    // drag to spin
    let dragging = false;
    let lastX = 0;
    const dom = renderer.domElement;
    const down = (e) => { dragging = true; lastX = e.clientX; dom.setPointerCapture?.(e.pointerId); };
    const move = (e) => { if (dragging) { stage.rotation.y += (e.clientX - lastX) * 0.012; lastX = e.clientX; } };
    const up = () => { dragging = false; };
    dom.addEventListener("pointerdown", down);
    dom.addEventListener("pointermove", move);
    dom.addEventListener("pointerup", up);
    dom.addEventListener("pointercancel", up);

    let model = null;
    let limbs = null;
    let shown = -1;
    const st = { phase: 0 };
    let raf = 0;
    let last = performance.now();

    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const { index: want, walking: w } = live.current;
      if (want !== shown) {
        if (model) { stage.remove(model); disposeObj(model); }
        const b = buildModel(AVATARS[want] || AVATARS[0]);
        model = b.group;
        limbs = b.limbs;
        stage.add(model);
        shown = want;
      }
      if (!dragging) stage.rotation.y += dt * 0.5;
      if (limbs) animateLimbs(limbs, st, dt, w);
      renderer.render(scene, cam);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener("pointerdown", down);
      dom.removeEventListener("pointermove", move);
      dom.removeEventListener("pointerup", up);
      dom.removeEventListener("pointercancel", up);
      if (model) disposeObj(model);
      disc.geometry.dispose(); disc.material.dispose();
      ring.geometry.dispose(); ring.material.dispose();
      shadow.geometry.dispose(); shadow.material.dispose(); shadowTex.dispose();
      renderer.dispose();
      dom.remove();
    };
  }, []);

  return (
    <div
      ref={mount}
      className="sel-canvas"
      role="img"
      aria-label={`3D preview of ${AVATARS[index]?.name}. Drag to rotate.`}
    />
  );
}

/* ---------- page ---------- */

export default function AvatarSelect({ allowed = null, taken = [], onSave }) {
  const navigate = useNavigate();
  const location = useLocation();
  const next = location.state?.next;
  const usable = (i) => (!allowed || allowed.includes(i)) && !taken.includes(i);

  const [index, setIndex] = useState(() => {
    const saved = Number(localStorage.getItem("avatarIndex"));
    if (Number.isInteger(saved) && AVATARS[saved] && usable(saved)) return saved;
    const first = AVATARS.findIndex((_, i) => usable(i));
    return first === -1 ? 0 : first;
  });
  const [name, setName] = useState(() => localStorage.getItem("displayName") || "");
  const [filter, setFilter] = useState("all");
  const [walking, setWalking] = useState(false);
  const [thumbs, setThumbs] = useState(null);

  // draw the 30 thumbnails once, after the first paint
  useEffect(() => {
    const id = requestAnimationFrame(() => setThumbs(renderThumbnails()));
    return () => cancelAnimationFrame(id);
  }, []);

  const list = AVATARS.map((a, i) => ({ ...a, i })).filter(
    (a) => (filter === "all" || a.g === filter) && (!allowed || allowed.includes(a.i))
  );
  const current = AVATARS[index];

  const save = () => {
    const display = name.trim() || current.name;
    localStorage.setItem("avatarIndex", String(index));
    localStorage.setItem("displayName", display);
    if (onSave) onSave({ index, name: display });
    else navigate(next || "/dashboard");
  };

  return (
    <div className="ms">
      <Navbar links={[]} logoHref="/" ctaHref="/dashboard" ctaLabel="Dashboard" />

      <main className="sel-main">
        <header className="sel-head">
          <h1>Pick your avatar</h1>
          <p>This is how everyone sees you inside a space. You can change it any time.</p>
        </header>

        <div className="sel-layout">
          <section className="sel-preview glass" aria-label="Your avatar">
            <Preview index={index} walking={walking} />
            <div className="sel-info">
              <h2>{current.name}</h2>
              <span>{current.g === "m" ? "Male" : "Female"}</span>
            </div>

            <label className="sel-label" htmlFor="sel-name">Display name</label>
            <input
              id="sel-name"
              className="sel-input"
              value={name}
              maxLength={20}
              placeholder={current.name}
              onChange={(e) => setName(e.target.value)}
            />

            <div className="sel-row">
              <button type="button" className="ms-btn ghost glass sel-sm" aria-pressed={walking} onClick={() => setWalking((w) => !w)}>
                {walking ? "Stop walking" : "Preview walking"}
              </button>
            </div>
            <button type="button" className="ms-btn sel-go" onClick={save}>
              Continue as {name.trim() || current.name}
            </button>
          </section>

          <section className="sel-picker glass" aria-label="All avatars">
            <div className="sel-tabs" role="tablist">
              {TABS.map(([k, label]) => (
                <button key={k} role="tab" aria-selected={filter === k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>
                  {label}
                </button>
              ))}
            </div>

            <div className="sel-grid">
              {list.map((a) => {
                const ok = usable(a.i);
                return (
                  <button
                    key={a.i}
                    type="button"
                    className={"sel-card" + (index === a.i ? " on" : "")}
                    disabled={!ok}
                    aria-pressed={index === a.i}
                    onClick={() => setIndex(a.i)}
                  >
                    {thumbs ? <img src={thumbs[a.i]} alt="" width="96" height="96" /> : <span className="sel-ph" />}
                    <b>{a.name}</b>
                    <small>{ok ? (a.g === "m" ? "Male" : "Female") : "Taken"}</small>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}