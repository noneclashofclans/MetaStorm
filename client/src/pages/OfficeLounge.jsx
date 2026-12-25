import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html, Instances, Instance, Stars } from "@react-three/drei";
import { useNavigate } from "react-router-dom";
import { AvatarController } from "../components/AvatarPlayer";
import { spacePath } from "../utils/spaceMaps";
import { useProximityQuiz, QuizMarkers, QuizHud, ResultScreenshot } from "../components/ProximityQuiz";

const MIN_DIST = 4;
const MAX_DIST = 170;

/* ---------- 2000s Y2K design tokens (matching SpaceComms, Forest, Classroom & EventHall) ---------- */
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

const gelBtn = (on, danger = false) => ({
  padding: "6px 12px",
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
  pointerEvents: "auto",
});

const SkyCtx = createContext({ current: 0 });

const VIEWS = {
  overview: { pos: [0, 22, 31], target: [0, 0, 0] },
  top: { pos: [0, 46, 0.01], target: [0, 0, 0] },
  tv: { pos: [-7, 2.6, 3], target: [-7, 1.8, -11] },
  pantry: { pos: [-7, 4.5, 9], target: [-16, 1.2, 5.5] },
  games: { pos: [6.5, 4.2, -1], target: [12.5, 0.8, -8] },
  library: { pos: [8, 3.4, 2.5], target: [16.5, 1.6, 2.5] },
  reception: { pos: [1.5, 3.4, 2], target: [7, 1.2, 9] },
  outside: { pos: [-6, 4, 34], target: [0, 2, 12] },
  forest: { pos: [-30, 7, 10], target: [-62, 4, -22] },
  city: { pos: [-30, 18, 30], target: [0, 16, 90] },
};

const LABELS = [
  { t: "TV Lounge", p: [-7, 2.5, -6.6] },
  { t: "Smart TV", p: [-7, 3.7, -11.5] },
  { t: "Windows", p: [-16.6, 4.0, -5] },
  { t: "Coffee Bar", p: [-16.3, 2.5, 3.5] },
  { t: "Pantry Counter", p: [-16.3, 3.9, 7] },
  { t: "Kitchen Island", p: [-12.8, 1.9, 5.5] },
  { t: "Fridge", p: [-16.2, 2.6, 10.6] },
  { t: "High-top Tables", p: [-2.5, 2.2, 5.5] },
  { t: "Phone Booths", p: [4, 3.2, -10.8] },
  { t: "Ping-Pong Table", p: [12, 1.8, -7.5] },
  { t: "Dartboard", p: [14, 3.0, -11.5] },
  { t: "Library Nook", p: [16.5, 3.3, 2.5] },
  { t: "Reception", p: [7, 2.3, 8.5] },
  { t: "Entrance", p: [0, 4.6, 12.4] },
];

const BOOK_COLORS = ["#ff7a6b", "#ffa24a", "#5ce1e6", "#e8f4ff", "#ff9ec7", "#7aa2ff"];

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROUTE = new THREE.CatmullRomCurve3(
  [[0, 10.4], [0.3, 6.6], [0.6, 1.2], [-4, 0], [-9.4, 1.2]].map(([x, z]) => new THREE.Vector3(x, 0, z))
);

const inOffice = (x, z) => Math.abs(x) < 25 && z > -19 && z < 19;
const inRoadZone = (x, z) => (Math.abs(x) < 9 && z > 10) || (x > 2 && x < 36 && z > 10 && z < 36) || z > 29;
const freeSpot = (x, z) => !inOffice(x, z) && !inRoadZone(x, z);

const CAR_COLORS = ["#ff7a6b", "#ffa24a", "#5ce1e6", "#e8f4ff", "#7aa2ff", "#2f9e5f", "#c0c9d4", "#1a2b3d"];

const FOREST = (() => {
  const rand = mulberry32(7);
  const trees = [], bushes = [], rocks = [];
  let tries = 0;
  while (trees.length < 650 && tries++ < 20000) {
    const near = rand() < 0.55;
    const x = (rand() - 0.5) * (near ? 120 : 230);
    const z = near ? -52 + rand() * 80 : -115 + rand() * 144;
    if (!freeSpot(x, z) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3.2)) continue;
    trees.push({ x, z, s: 0.9 + rand() * 1.2, kind: rand() < 0.65 ? "pine" : "oak", hue: rand() });
  }
  tries = 0;
  while (bushes.length < 170 && tries++ < 6000) {
    const x = (rand() - 0.5) * 120, z = -52 + rand() * 80;
    if (!freeSpot(x, z)) continue;
    bushes.push({ x, z, s: 0.4 + rand() * 0.6, hue: rand() });
  }
  tries = 0;
  while (rocks.length < 45 && tries++ < 4000) {
    const x = (rand() - 0.5) * 140, z = -60 + rand() * 90;
    if (!freeSpot(x, z)) continue;
    rocks.push({ x, z, s: 0.4 + rand() * 1.1, rot: [rand() * 3, rand() * 3, 0], g: 0.38 + rand() * 0.2 });
  }
  return { trees, bushes, rocks };
})();

const LAMPS = (() => {
  const l = [];
  for (let x = -132; x <= 132; x += 22) {
    if (Math.abs(x) < 12) continue;
    l.push([x, 33.75], [x + 11, 46.25]);
  }
  for (let z = 58; z <= 146; z += 22) l.push([6.25, z], [-6.25, z + 11]);
  l.push([-4, 18], [-4, 27], [12, 22.5], [25, 22.5]);
  return l;
})();

const CITY = (() => {
  const rand = mulberry32(31);
  const list = [];
  [[62, 20, 22, 30], [94, 28, 40, 55]].forEach(([z, d, minH, spanH]) => {
    let x = -118;
    while (x < 118) {
      const w = 12 + rand() * 12;
      const cx = x + w / 2;
      x += w + 4 + rand() * 5;
      if (Math.abs(cx) < 9 + w / 2) continue;
      list.push({ x: cx, z: z + (rand() - 0.5) * 4, w, d: d * (0.75 + rand() * 0.4), h: minH + rand() * spanH, v: Math.floor(rand() * 4) });
    }
  });
  list.push({ x: -34, z: 124, w: 22, d: 22, h: 135, v: 2 }, { x: 36, z: 128, w: 24, d: 24, h: 112, v: 0 });
  for (let x = -140; x <= 140; x += 24 + rand() * 6)
    list.push({ x, z: -128 - rand() * 10, w: 14 + rand() * 8, d: 16 + rand() * 6, h: 28 + rand() * 55, v: Math.floor(rand() * 4) });
  for (let z = -100; z <= 24; z += 24 + rand() * 6)
    [-1, 1].forEach((sx) => list.push({ x: sx * (142 + rand() * 8), z, w: 16 + rand() * 6, d: 14 + rand() * 8, h: 28 + rand() * 50, v: Math.floor(rand() * 4) }));
  return list;
})();

const PARKED = (() => {
  const rand = mulberry32(99);
  const out = [];
  for (let i = 0; i < 10; i++)
    [[17.1, Math.PI], [28, 0]].forEach(([z, ry]) => {
      if (rand() < 0.55) out.push({ x: 7.35 + i * 2.7, z, ry, c: CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)] });
    });
  return out;
})();

function Box({ p, s, c, e, ei = 0.8, rotation = [0, 0, 0], ...rest }) {
  return (
    <mesh position={p} rotation={rotation} castShadow receiveShadow {...rest}>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={0.7} emissive={e || "#000000"} emissiveIntensity={e ? ei : 0} />
    </mesh>
  );
}

function Cyl({ p, r, h, c, e, ei = 0.8, rotation = [0, 0, 0] }) {
  return (
    <mesh position={p} rotation={rotation} castShadow receiveShadow>
      <cylinderGeometry args={[r, r, h, 24]} />
      <meshStandardMaterial color={c} roughness={0.7} emissive={e || "#000000"} emissiveIntensity={e ? ei : 0} />
    </mesh>
  );
}

function Wall({ p, s, opacity = 0.26 }) {
  return (
    <mesh position={p}>
      <boxGeometry args={s} />
      <meshStandardMaterial color="#9fb8d4" transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

function GlowMat({ color, base = 1, day = 0.25, ...rest }) {
  const ref = useRef(null);
  const mix = useContext(SkyCtx);
  useFrame(() => {
    if (ref.current) ref.current.emissiveIntensity = base * (day + mix.current * (1 - day));
  });
  return <meshStandardMaterial ref={ref} color={color} emissive={color} emissiveIntensity={0} {...rest} />;
}

function NightLight({ p, color = "#ffb866", power = 12, distance = 12, dayPower = 0 }) {
  const ref = useRef(null);
  const mix = useContext(SkyCtx);
  useFrame(() => {
    if (ref.current) ref.current.intensity = dayPower + mix.current * (power - dayPower);
  });
  return <pointLight ref={ref} position={p} color={color} intensity={0} distance={distance} decay={2} />;
}

function WindowPane({ p, s }) {
  const ref = useRef(null);
  const mix = useContext(SkyCtx);
  const c = useMemo(() => ({ d: new THREE.Color("#bfe3ff"), n: new THREE.Color("#1b2a55"), e: new THREE.Color("#7aa2ff") }), []);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    m.color.lerpColors(c.d, c.n, mix.current);
    m.emissive.copy(c.e);
    m.emissiveIntensity = 0.55 - mix.current * 0.35;
  });
  return (
    <mesh position={p}>
      <boxGeometry args={s} />
      <meshStandardMaterial ref={ref} color="#bfe3ff" emissive="#7aa2ff" emissiveIntensity={0.55} />
    </mesh>
  );
}

function Plant({ p }) {
  return (
    <group position={p}>
      <Cyl p={[0, 0.3, 0]} r={0.38} h={0.6} c="#8a4b2a" />
      <mesh position={[0, 1.2, 0]} castShadow>
        <sphereGeometry args={[0.8, 16, 16]} />
        <meshStandardMaterial color="#2f9e5f" roughness={0.9} />
      </mesh>
      <mesh position={[0.3, 1.8, 0.1]} castShadow>
        <sphereGeometry args={[0.5, 16, 16]} />
        <meshStandardMaterial color="#3fbf74" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Avatar({ p, ry = 0, shirt = "#5ce1e6", pants = "#1a2b3d", skin = "#f4c29f", hair = "#1b2432", role = "guest", holding = null, phase = 0, walk = false, lanyard = false }) {
  const bodyRef = useRef(null);
  const rArm = useRef(null), lArm = useRef(null), rLeg = useRef(null), lLeg = useRef(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phase;
    if (bodyRef.current) {
      bodyRef.current.position.y = walk ? Math.abs(Math.sin(t * 7)) * 0.04 : Math.sin(t * 2.2) * 0.025;
      bodyRef.current.rotation.z = Math.sin(t * 1.3) * 0.025;
      bodyRef.current.rotation.y = role === "player" ? Math.sin(t * 3.5) * 0.12 : 0;
    }
    if (walk) {
      const s = Math.sin(t * 7) * 0.55;
      if (lLeg.current) lLeg.current.rotation.x = s;
      if (rLeg.current) rLeg.current.rotation.x = -s;
      if (lArm.current) lArm.current.rotation.x = -s * 0.8;
      if (rArm.current) rArm.current.rotation.x = holding ? -0.65 : s * 0.8;
      return;
    }
    if (rArm.current) {
      if (role === "player") rArm.current.rotation.x = -0.9 + Math.sin(t * 7) * 0.5;
      else if (role === "barista") rArm.current.rotation.x = -0.45 + Math.sin(t * 2.8) * 0.25;
      else if (holding) rArm.current.rotation.x = -0.65 + Math.sin(t * 1.8) * 0.08;
      else rArm.current.rotation.x = Math.sin(t * 1.6) * 0.08;
    }
    if (lArm.current) lArm.current.rotation.x = -Math.sin(t * 1.6) * 0.08;
  });

  return (
    <group position={p} rotation={[0, ry, 0]}>
      <group ref={lLeg} position={[-0.11, 0.84, 0]}>
        <Cyl p={[0, -0.42, 0]} r={0.075} h={0.84} c={pants} />
        <Box p={[0, -0.79, 0.04]} s={[0.14, 0.1, 0.24]} c="#0a1522" />
      </group>
      <group ref={rLeg} position={[0.11, 0.84, 0]}>
        <Cyl p={[0, -0.42, 0]} r={0.075} h={0.84} c={pants} />
        <Box p={[0, -0.79, 0.04]} s={[0.14, 0.1, 0.24]} c="#0a1522" />
      </group>
      <group ref={bodyRef}>
        <Box p={[0, 1.12, 0]} s={[0.42, 0.58, 0.24]} c={shirt} />
        {lanyard && <Box p={[0, 1.18, 0.125]} s={[0.05, 0.4, 0.01]} c="#ffa24a" e="#ffa24a" ei={0.3} />}
        <Cyl p={[0, 1.45, 0]} r={0.065} h={0.1} c={skin} />
        <mesh position={[0, 1.64, 0]} castShadow>
          <sphereGeometry args={[0.17, 16, 16]} />
          <meshStandardMaterial color={skin} roughness={0.65} />
        </mesh>
        <mesh position={[0, 1.71, -0.02]} castShadow>
          <sphereGeometry args={[0.178, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color={hair} roughness={0.8} />
        </mesh>
        <group ref={lArm} position={[-0.27, 1.34, 0]}>
          <Cyl p={[0, -0.22, 0]} r={0.058} h={0.46} c={shirt} />
          <mesh position={[0, -0.47, 0]}>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshStandardMaterial color={skin} roughness={0.65} />
          </mesh>
        </group>
        <group ref={rArm} position={[0.27, 1.34, 0]}>
          <Cyl p={[0, -0.22, 0]} r={0.058} h={0.46} c={shirt} />
          <mesh position={[0, -0.47, 0]}>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshStandardMaterial color={skin} roughness={0.65} />
          </mesh>
          {holding === "drink" && <Cyl p={[0, -0.5, 0.12]} r={0.045} h={0.14} c="#5ce1e6" e="#5ce1e6" ei={0.6} />}
          {holding === "mug" && <Cyl p={[0, -0.5, 0.12]} r={0.05} h={0.11} c="#ffa24a" e="#ffa24a" ei={0.4} />}
          {holding === "paddle" && (
            <group position={[0, -0.5, 0.1]}>
              <Cyl p={[0, 0, 0.08]} r={0.012} h={0.14} c="#8a4b2a" rotation={[Math.PI / 2, 0, 0]} />
              <Cyl p={[0, 0, 0.22]} r={0.1} h={0.015} c="#ff7a6b" rotation={[Math.PI / 2, 0, 0]} />
            </group>
          )}
        </group>
      </group>
    </group>
  );
}

function SeatedPerson({ p, shirt = "#5ce1e6", pants = "#1a2b3d", skin = "#f4c29f", hair = "#1b2432", holding = null, phase = 0 }) {
  const upperRef = useRef(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phase;
    if (upperRef.current) upperRef.current.rotation.x = 0.05 + Math.sin(t * 1.3) * 0.04;
  });
  return (
    <group position={p}>
      <Box p={[-0.11, 0.6, -0.18]} s={[0.15, 0.14, 0.46]} c={pants} />
      <Box p={[0.11, 0.6, -0.18]} s={[0.15, 0.14, 0.46]} c={pants} />
      <Cyl p={[-0.11, 0.3, -0.4]} r={0.065} h={0.6} c={pants} />
      <Cyl p={[0.11, 0.3, -0.4]} r={0.065} h={0.6} c={pants} />
      <Box p={[-0.11, 0.05, -0.44]} s={[0.14, 0.1, 0.24]} c="#0a1522" />
      <Box p={[0.11, 0.05, -0.44]} s={[0.14, 0.1, 0.24]} c="#0a1522" />
      <group ref={upperRef} position={[0, 0.58, 0.05]}>
        <Box p={[0, 0.42, 0]} s={[0.4, 0.52, 0.22]} c={shirt} />
        <mesh position={[0, 0.92, -0.02]} castShadow>
          <sphereGeometry args={[0.16, 16, 16]} />
          <meshStandardMaterial color={skin} roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.98, -0.04]} castShadow>
          <sphereGeometry args={[0.168, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color={hair} roughness={0.8} />
        </mesh>
        <Box p={[-0.24, 0.45, -0.28]} s={[0.09, 0.09, 0.55]} c={shirt} />
        <Box p={[0.24, 0.45, -0.28]} s={[0.09, 0.09, 0.55]} c={shirt} />
      </group>
      {holding === "laptop" && (
        <group>
          <Box p={[0, 0.74, -0.42]} s={[0.4, 0.02, 0.28]} c="#9fb8d4" />
          <mesh position={[0, 0.86, -0.56]} rotation={[-0.2, 0, 0]}>
            <boxGeometry args={[0.4, 0.24, 0.02]} />
            <GlowMat color="#2b6cff" base={0.9} day={0.5} />
          </mesh>
        </group>
      )}
      {holding === "book" && <Box p={[0, 0.78, -0.42]} s={[0.26, 0.03, 0.2]} c="#ffa24a" rotation={[-0.5, 0, 0]} />}
      {holding === "mug" && <Cyl p={[0.22, 0.78, -0.55]} r={0.05} h={0.11} c="#ffa24a" e="#ffa24a" ei={0.4} />}
    </group>
  );
}

function Walker({ speed = 0.035, offset = 0, ...avatar }) {
  const ref = useRef(null);
  useFrame(({ clock }) => {
    const raw = (clock.getElapsedTime() * speed + offset) % 2;
    const u = raw < 1 ? raw : 2 - raw;
    const dir = raw < 1 ? 1 : -1;
    const pt = ROUTE.getPointAt(u);
    const tan = ROUTE.getTangentAt(u).multiplyScalar(dir);
    if (ref.current) {
      ref.current.position.set(pt.x, 0.02, pt.z);
      ref.current.rotation.y = Math.atan2(tan.x, tan.z);
    }
  });
  return (
    <group ref={ref}>
      <Avatar walk {...avatar} />
    </group>
  );
}

function Sofa({ p, ry = 0, w = 4.2, c = "#1d4f7a", cushion = "#2b6cb0", people = [] }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.18, 0]} s={[w, 0.36, 0.95]} c={c} />
      <Box p={[0, 0.43, -0.06]} s={[w - 0.36, 0.14, 0.8]} c={cushion} />
      <Box p={[0, 0.82, 0.38]} s={[w, 0.76, 0.22]} c={c} />
      <Box p={[-(w / 2 - 0.12), 0.55, 0]} s={[0.24, 0.4, 0.95]} c={c} />
      <Box p={[w / 2 - 0.12, 0.55, 0]} s={[0.24, 0.4, 0.95]} c={c} />
      {people.map(({ x, ...rest }, i) => (
        <SeatedPerson key={i} p={[x, 0, -0.06]} {...rest} />
      ))}
    </group>
  );
}

function CoffeeTable({ p, w = 1.5, d = 0.8 }) {
  return (
    <group position={p}>
      <Box p={[0, 0.4, 0]} s={[w, 0.06, d]} c="#e8f4ff" />
      <Box p={[0, 0.2, 0]} s={[w - 0.3, 0.04, d - 0.3]} c="#14304b" />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => <Box key={`${sx}${sz}`} p={[sx * (w / 2 - 0.08), 0.2, sz * (d / 2 - 0.08)]} s={[0.06, 0.4, 0.06]} c="#ffa24a" />)
      )}
      <Cyl p={[0.2, 0.5, 0]} r={0.12} h={0.14} c="#2f9e5f" />
    </group>
  );
}

function Rug({ p, w, d, c = "#14304b", edge = "#ffa24a" }) {
  return (
    <group position={p}>
      <Box p={[0, 0.01, 0]} s={[w + 0.3, 0.02, d + 0.3]} c={edge} />
      <Box p={[0, 0.025, 0]} s={[w, 0.02, d]} c={c} />
    </group>
  );
}

function Pendant({ p, drop = 1.0, c = "#ffa24a" }) {
  return (
    <group position={p}>
      <Cyl p={[0, drop / 2, 0]} r={0.012} h={drop} c="#2b3b4e" />
      <mesh castShadow>
        <cylinderGeometry args={[0.16, 0.38, 0.26, 20]} />
        <GlowMat color={c} base={1.3} day={0.4} roughness={0.5} />
      </mesh>
    </group>
  );
}

function HighTop({ p }) {
  return (
    <group position={p}>
      <Cyl p={[0, 0.03, 0]} r={0.35} h={0.06} c="#1a2b3d" />
      <Cyl p={[0, 0.55, 0]} r={0.06} h={1.05} c="#1a2b3d" />
      <Cyl p={[0, 1.08, 0]} r={0.6} h={0.05} c="#e8f4ff" />
      <Cyl p={[0.15, 1.2, 0.1]} r={0.045} h={0.2} c="#2f9e5f" />
    </group>
  );
}

function Beanbag({ p, c }) {
  return (
    <mesh position={p} scale={[1, 0.65, 1]} castShadow>
      <sphereGeometry args={[0.55, 16, 16]} />
      <meshStandardMaterial color={c} roughness={0.9} />
    </mesh>
  );
}

function FloorLamp({ p, light = false }) {
  return (
    <group position={p}>
      <Cyl p={[0, 0.03, 0]} r={0.2} h={0.06} c="#1a2b3d" />
      <Cyl p={[0, 0.85, 0]} r={0.02} h={1.7} c="#9fb8d4" />
      <mesh position={[0, 1.75, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.22, 0.3, 24]} />
        <GlowMat color="#ffe9c4" base={1.5} day={0.3} />
      </mesh>
      {light && <NightLight p={[0, 1.7, 0]} power={14} distance={9} />}
    </group>
  );
}

function Bookshelf({ p }) {
  const books = useMemo(() => {
    const list = [];
    [0.6, 1.3, 2.0].forEach((y, row) => {
      for (let k = 0; k < 9; k++) {
        const h = 0.34 + ((k * 7 + row) % 3) * 0.05;
        list.push({ p: [-0.15, y + h / 2 - 0.2, -1.7 + k * 0.42], s: [0.28, h, 0.28], c: new THREE.Color(BOOK_COLORS[(k + row * 2) % BOOK_COLORS.length]) });
      }
    });
    return list;
  }, []);
  return (
    <group position={p}>
      <Box p={[0.1, 1.2, 0]} s={[0.6, 2.4, 4.2]} c="#14304b" />
      {[0.4, 1.1, 1.8].map((y) => (
        <Box key={y} p={[-0.15, y, 0]} s={[0.4, 0.05, 4.0]} c="#1d4f7a" />
      ))}
      <Instances limit={books.length} castShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.7} />
        {books.map((b, i) => <Instance key={i} position={b.p} scale={b.s} color={b.c} />)}
      </Instances>
    </group>
  );
}

function PingPongTable({ p }) {
  const ref = useRef(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (ref.current) {
      ref.current.position.x = Math.sin(t * 1.6) * 1.2;
      ref.current.position.y = 0.95 + Math.abs(Math.sin(t * 3.2)) * 0.35;
    }
  });
  return (
    <group position={p}>
      <Box p={[0, 0.76, 0]} s={[2.74, 0.06, 1.525]} c="#0f4c75" />
      <Box p={[0, 0.795, 0]} s={[2.7, 0.005, 0.02]} c="#e8f4ff" />
      <Box p={[0, 0.9, 0]} s={[0.02, 0.16, 1.6]} c="#e8f4ff" />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => <Box key={`${sx}${sz}`} p={[sx * 1.25, 0.37, sz * 0.65]} s={[0.08, 0.74, 0.08]} c="#1a2b3d" />)
      )}
      <mesh ref={ref} position={[0, 1, 0]}>
        <sphereGeometry args={[0.035, 12, 12]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

function PhoneBooth({ p, person = null }) {
  return (
    <group position={p}>
      <Box p={[0, 0.03, 0]} s={[2, 0.06, 2]} c="#0a2236" />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => (
        <Box key={`${x}${z}`} p={[x, 1.3, z]} s={[0.08, 2.6, 0.08]} c="#ffa24a" e="#ffa24a" ei={0.25} />
      ))}
      <Wall p={[0, 1.3, -1]} s={[2, 2.6, 0.04]} opacity={0.34} />
      <Wall p={[-1, 1.3, 0]} s={[0.04, 2.6, 2]} opacity={0.34} />
      <Wall p={[1, 1.3, 0]} s={[0.04, 2.6, 2]} opacity={0.34} />
      <Box p={[0, 2.63, 0]} s={[2.1, 0.06, 2.1]} c="#14304b" />
      <mesh position={[0, 2.58, 0]}>
        <boxGeometry args={[1.3, 0.03, 1.3]} />
        <GlowMat color="#ffe9c4" base={1.2} day={0.5} />
      </mesh>
      <Box p={[0, 0.9, -0.7]} s={[1.6, 0.05, 0.5]} c="#e8f4ff" />
      <Box p={[0, 0.45, -0.7]} s={[1.5, 0.05, 0.4]} c="#14304b" />
      <mesh position={[0, 1.15, -0.85]}>
        <boxGeometry args={[0.5, 0.32, 0.03]} />
        <GlowMat color="#2b6cff" base={0.9} day={0.5} />
      </mesh>
      <Cyl p={[0, 0.31, 0.15]} r={0.22} h={0.5} c="#ff7a6b" />
      {person && <SeatedPerson p={[0, 0.06, 0.15]} {...person} />}
    </group>
  );
}

function BoltLogo({ p, ry = 0, scale = 0.14 }) {
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    [[2, 10], [-7, -2], [-1, -2], [-2, -10], [7, 2], [1, 2]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    return s;
  }, []);
  return (
    <mesh position={p} rotation={[0, ry, 0]} scale={scale}>
      <extrudeGeometry args={[shape, { depth: 1.2, bevelEnabled: false }]} />
      <GlowMat color="#ffa24a" base={1.4} day={0.6} />
    </mesh>
  );
}

function TVScreen({ p }) {
  const ref = useRef(null);
  const light = useRef(null);
  const mix = useContext(SkyCtx);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const hue = (0.58 + Math.sin(t * 0.25) * 0.12 + Math.sin(t * 0.9) * 0.03 + 1) % 1;
    if (ref.current) {
      ref.current.color.setHSL(hue, 0.7, 0.25);
      ref.current.emissive.setHSL(hue, 0.9, 0.5);
      ref.current.emissiveIntensity = 0.7 + mix.current * 0.6;
    }
    if (light.current) {
      light.current.color.setHSL(hue, 0.8, 0.6);
      light.current.intensity = 6 + mix.current * 26;
    }
  });
  return (
    <group position={p}>
      <mesh>
        <boxGeometry args={[4.4, 2.5, 0.1]} />
        <meshStandardMaterial ref={ref} color="#0b1b3a" emissive="#2b6cff" emissiveIntensity={0.8} />
      </mesh>
      <pointLight ref={light} position={[0, 0, 2.2]} distance={14} decay={2} intensity={6} />
    </group>
  );
}

function Steam({ p }) {
  const refs = useRef([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    refs.current.forEach((m, i) => {
      if (!m) return;
      const k = (t * 0.3 + i / 5) % 1;
      m.position.set(Math.sin(k * 6 + i) * 0.06, k * 0.7, Math.cos(k * 5 + i) * 0.06);
      m.scale.setScalar(0.04 + k * 0.1);
      m.material.opacity = 0.45 * (1 - k);
    });
  });
  return (
    <group position={p}>
      {Array.from({ length: 5 }).map((_, i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)}>
          <sphereGeometry args={[1, 8, 8]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.4} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Spot({ from, to, color = "#ffe0b0", day = 40, night = 150 }) {
  const mix = useContext(SkyCtx);
  const light = useRef(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    target.position.set(to[0], to[1], to[2]);
    target.updateMatrixWorld();
  }, [target, to]);
  useFrame(() => {
    if (light.current) light.current.intensity = day + mix.current * (night - day);
  });
  return (
    <>
      <primitive object={target} />
      <spotLight ref={light} position={from} target={target} angle={0.7} penumbra={0.7} intensity={day} color={color} />
    </>
  );
}

// too far from walkable ground for a student to ever reach the circle
const NO_QUIZ = ["Smart TV", "Pantry Counter", "Dartboard"];

function Label({ t, p, canAdd, onAdd }) {
  return (
    <Html position={p} center distanceFactor={22} zIndexRange={[10, 0]} style={{ pointerEvents: canAdd ? "auto" : "none" }}>
      <div
        style={{
          background: "#ffffe1",
          color: "#000",
          padding: "2px 8px",
          borderRadius: 0,
          fontSize: 11,
          fontWeight: 700,
          border: "1px solid #000",
          whiteSpace: "nowrap",
          userSelect: "none",
          fontFamily: y2k.font,
          boxShadow: "2px 2px 0 rgba(0,0,0,0.45)",
        }}
      >
        {t}
        {canAdd && (
          <button
            type="button"
            title={`Add quiz at ${t}`}
            onClick={(e) => {
              e.stopPropagation();
              onAdd({ t, p });
            }}
            style={{ marginLeft: 4, padding: "0 4px", background: "#4a9fe8", color: "#fff", border: "1px solid #0f4a8a", borderRadius: 3, fontSize: 11, cursor: "pointer" }}
          >
            ➕
          </button>
        )}
      </div>
    </Html>
  );
}

const ASPHALT = "#2b3039", CURB = "#8b97a3", LINE = "#f2e6b8", WHITE = "#e8f4ff";

function Strip({ p, s, c = ASPHALT, y = 0.03, h = 0.06 }) {
  return (
    <mesh position={[p[0], y, p[1]]} receiveShadow>
      <boxGeometry args={[s[0], h, s[1]]} />
      <meshStandardMaterial color={c} roughness={0.95} />
    </mesh>
  );
}

function Ground() {
  return (
    <group>
      <mesh position={[0, -0.2, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[330, 48]} />
        <meshStandardMaterial color="#244d2c" roughness={1} />
      </mesh>
      <mesh position={[0, -0.11, 0]} receiveShadow>
        <boxGeometry args={[70, 0.1, 54]} />
        <meshStandardMaterial color="#3f8a4a" roughness={1} />
      </mesh>
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <boxGeometry args={[42, 0.04, 32]} />
        <meshStandardMaterial color="#7c8896" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Forest() {
  const { trunks, cones, blobs, bushes, rocks } = useMemo(() => {
    const trunks = [], cones = [], blobs = [];
    const g1 = new THREE.Color("#1f6b3f"), g2 = new THREE.Color("#33964c");
    const o1 = new THREE.Color("#3f9a4a"), o2 = new THREE.Color("#7ac24f");
    FOREST.trees.forEach((t) => {
      const s = t.s;
      if (t.kind === "pine") {
        trunks.push({ p: [t.x, 0.7 * s, t.z], s: [0.2 * s, 1.4 * s, 0.2 * s] });
        [[1.2, 1.6, 1.8], [2.2, 1.25, 1.7], [3.1, 0.85, 1.6]].forEach(([base, r, h], k) =>
          cones.push({ p: [t.x, (base + h / 2) * s, t.z], s: [r * s, h * s, r * s], c: new THREE.Color().lerpColors(g1, g2, (t.hue + k * 0.15) % 1) })
        );
      } else {
        trunks.push({ p: [t.x, 1.0 * s, t.z], s: [0.28 * s, 2.0 * s, 0.28 * s] });
        [[0, 2.8, 0, 1.7], [0.9, 2.4, 0.3, 1.3], [-0.8, 2.5, -0.4, 1.2]].forEach(([ox, oy, oz, r], k) =>
          blobs.push({ p: [t.x + ox * s, oy * s, t.z + oz * s], s: r * s, c: new THREE.Color().lerpColors(o1, o2, (t.hue + k * 0.2) % 1) })
        );
      }
    });
    const a = new THREE.Color("#2b7a3e"), b = new THREE.Color("#5fb04c");
    return {
      trunks, cones, blobs,
      bushes: FOREST.bushes.map((r) => ({ ...r, c: new THREE.Color().lerpColors(a, b, r.hue) })),
      rocks: FOREST.rocks.map((r) => ({ ...r, c: new THREE.Color().setScalar(r.g) })),
    };
  }, []);

  return (
    <group>
      <Instances limit={trunks.length}>
        <cylinderGeometry args={[1, 1.3, 1, 7]} />
        <meshStandardMaterial color="#5a3a22" roughness={1} flatShading />
        {trunks.map((it, i) => <Instance key={i} position={it.p} scale={it.s} />)}
      </Instances>
      <Instances limit={cones.length}>
        <coneGeometry args={[1, 1, 7]} />
        <meshStandardMaterial roughness={0.9} flatShading />
        {cones.map((it, i) => <Instance key={i} position={it.p} scale={it.s} color={it.c} />)}
      </Instances>
      <Instances limit={blobs.length}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.9} flatShading />
        {blobs.map((it, i) => <Instance key={i} position={it.p} scale={it.s} color={it.c} />)}
      </Instances>
      <Instances limit={bushes.length}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={1} flatShading />
        {bushes.map((b, i) => <Instance key={i} position={[b.x, b.s * 0.55, b.z]} scale={[b.s * 1.3, b.s * 0.9, b.s * 1.3]} color={b.c} />)}
      </Instances>
      <Instances limit={rocks.length}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={1} flatShading />
        {rocks.map((r, i) => <Instance key={i} position={[r.x, r.s * 0.3, r.z]} scale={[r.s * 1.2, r.s * 0.8, r.s]} rotation={r.rot} color={r.c} />)}
      </Instances>
    </group>
  );
}

function Roads() {
  const marks = useMemo(() => {
    const m = [];
    const add = (x, z, sx, sz, c) => m.push({ p: [x, 0.07, z], s: [sx, 0.012, sz], c: new THREE.Color(c) });
    for (let x = -138; x <= 138; x += 6) if (Math.abs(x) > 8) add(x, 40, 3, 0.2, LINE);
    for (let z = 52; z <= 148; z += 6) add(0, z, 0.2, 3, LINE);
    for (let z = 15; z <= 33; z += 4) add(0, z, 0.18, 2, LINE);
    [[-140, -5.2], [5.2, 140]].forEach(([a, b]) => [35.5, 44.5].forEach((z) => add((a + b) / 2, z, b - a, 0.15, WHITE)));
    [-4.5, 4.5].forEach((x) => add(x, 97.6, 0.15, 104.8, WHITE));
    [-2.9, 2.9].forEach((x) => add(x, 23.5, 0.15, 23, WHITE));
    [-8, 8].forEach((x) => { for (let z = 36; z <= 44; z += 1.2) add(x, z, 3, 0.55, WHITE); });
    for (let x = -4; x <= 4; x += 1.2) add(x, 50, 0.55, 3, WHITE);
    return m;
  }, []);

  return (
    <group>
      <Strip p={[0, 40]} s={[290, 10]} />
      <Strip p={[0, 97.5]} s={[10, 115]} />
      <Strip p={[0, 23.5]} s={[6.4, 23]} />
      {[-72.5, 72.5].map((x) => [33.75, 46.25].map((z) => <Strip key={`${x}${z}`} p={[x, z]} s={[135, 2.5]} c={CURB} y={0.045} h={0.09} />))}
      {[-6.25, 6.25].map((x) => <Strip key={x} p={[x, 101.25]} s={[2.5, 107.5]} c={CURB} y={0.045} h={0.09} />)}
      <Strip p={[-4, 23.5]} s={[1.6, 23]} c={CURB} y={0.045} h={0.09} />
      <Strip p={[4, 14.5]} s={[1.6, 5]} c={CURB} y={0.045} h={0.09} />
      <Instances limit={marks.length}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.8} />
        {marks.map((k, i) => <Instance key={i} position={k.p} scale={k.s} color={k.c} />)}
      </Instances>
    </group>
  );
}

function CarModel({ c = "#ff7a6b" }) {
  return (
    <group>
      <Box p={[0, 0.5, 0]} s={[1.8, 0.55, 4.0]} c={c} />
      <Box p={[0, 1.02, -0.2]} s={[1.5, 0.5, 2.1]} c="#1b2a44" />
      {[[-0.9, 1.3], [0.9, 1.3], [-0.9, -1.3], [0.9, -1.3]].map(([x, z]) => (
        <Cyl key={`${x}${z}`} p={[x, 0.35, z]} r={0.35} h={0.25} c="#0a1522" rotation={[0, 0, Math.PI / 2]} />
      ))}
      {[-0.6, 0.6].map((x) => (
        <mesh key={`h${x}`} position={[x, 0.55, 2.02]}>
          <boxGeometry args={[0.4, 0.18, 0.06]} />
          <GlowMat color="#fff3c4" base={2} day={0.1} />
        </mesh>
      ))}
      {[-0.6, 0.6].map((x) => (
        <mesh key={`t${x}`} position={[x, 0.55, -2.02]}>
          <boxGeometry args={[0.4, 0.16, 0.06]} />
          <GlowMat color="#ff3b2f" base={1.4} day={0.2} />
        </mesh>
      ))}
    </group>
  );
}

function MovingCar({ axis, dir, lane, from, to, speed = 7, offset = 0, c }) {
  const ref = useRef(null);
  useFrame(({ clock }) => {
    const L = to - from;
    const s = (clock.getElapsedTime() * speed + offset) % L;
    const v = dir > 0 ? from + s : to - s;
    if (!ref.current) return;
    ref.current.position.set(axis === "x" ? v : lane, 0.06, axis === "x" ? lane : v);
    ref.current.rotation.y = axis === "x" ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI;
  });
  return (
    <group ref={ref}>
      <CarModel c={c} />
    </group>
  );
}

function Traffic() {
  const cars = [
    { axis: "x", dir: 1, lane: 37.5, from: -140, to: 140, speed: 7, offset: 0, c: CAR_COLORS[0] },
    { axis: "x", dir: 1, lane: 37.5, from: -140, to: 140, speed: 6, offset: 110, c: CAR_COLORS[3] },
    { axis: "x", dir: 1, lane: 37.5, from: -140, to: 140, speed: 8, offset: 200, c: CAR_COLORS[4] },
    { axis: "x", dir: -1, lane: 42.5, from: -140, to: 140, speed: 7, offset: 40, c: CAR_COLORS[1] },
    { axis: "x", dir: -1, lane: 42.5, from: -140, to: 140, speed: 6.5, offset: 150, c: CAR_COLORS[2] },
    { axis: "x", dir: -1, lane: 42.5, from: -140, to: 140, speed: 8, offset: 230, c: CAR_COLORS[6] },
    { axis: "z", dir: 1, lane: 2.5, from: 40, to: 150, speed: 7, offset: 10, c: CAR_COLORS[5] },
    { axis: "z", dir: 1, lane: 2.5, from: 40, to: 150, speed: 6, offset: 70, c: CAR_COLORS[0] },
    { axis: "z", dir: -1, lane: -2.5, from: 40, to: 150, speed: 7, offset: 30, c: CAR_COLORS[7] },
    { axis: "z", dir: -1, lane: -2.5, from: 40, to: 150, speed: 6.5, offset: 90, c: CAR_COLORS[1] },
  ];
  return (
    <group>
      {cars.map((c, i) => <MovingCar key={i} {...c} />)}
    </group>
  );
}

function Parking() {
  const lines = useMemo(() => {
    const out = [];
    for (let i = 0; i <= 10; i++) [17.25, 28].forEach((z) => out.push([6 + i * 2.7, z]));
    return out;
  }, []);
  return (
    <group>
      <Strip p={[18.75, 22.5]} s={[28.5, 18]} />
      <Strip p={[3.8, 24]} s={[2.4, 4]} />
      <Instances limit={lines.length}>
        <boxGeometry args={[0.12, 0.012, 5.2]} />
        <meshStandardMaterial color={WHITE} roughness={0.8} />
        {lines.map(([x, z], i) => <Instance key={i} position={[x, 0.07, z]} />)}
      </Instances>
      {PARKED.map((k, i) => (
        <group key={i} position={[k.x, 0.06, k.z]} rotation={[0, k.ry, 0]} scale={0.92}>
          <CarModel c={k.c} />
        </group>
      ))}
    </group>
  );
}

function PoolMat() {
  const ref = useRef(null);
  const mix = useContext(SkyCtx);
  useFrame(() => {
    if (ref.current) ref.current.opacity = mix.current * 0.28;
  });
  return <meshBasicMaterial ref={ref} color="#ffcf8a" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />;
}

function Streetlamps() {
  return (
    <group>
      <Instances limit={LAMPS.length}>
        <cylinderGeometry args={[0.07, 0.09, 5.6, 8]} />
        <meshStandardMaterial color="#2b3340" roughness={0.6} />
        {LAMPS.map(([x, z], i) => <Instance key={i} position={[x, 2.8, z]} />)}
      </Instances>
      <Instances limit={LAMPS.length}>
        <boxGeometry args={[0.9, 0.18, 0.45]} />
        <GlowMat color="#ffd9a0" base={2} day={0.08} />
        {LAMPS.map(([x, z], i) => <Instance key={i} position={[x, 5.65, z]} />)}
      </Instances>
      <Instances limit={LAMPS.length}>
        <circleGeometry args={[4.2, 24]} />
        <PoolMat />
        {LAMPS.map(([x, z], i) => <Instance key={i} position={[x, 0.1, z]} rotation={[-Math.PI / 2, 0, 0]} />)}
      </Instances>
    </group>
  );
}

function makeFacade(seed, wall, glass) {
  const rand = mulberry32(seed);
  const W = 128, H = 192, cols = 4, rows = 6, cw = W / cols, ch = H / rows;
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    return c;
  };
  const a = mk(), b = mk();
  const A = a.getContext("2d"), B = b.getContext("2d");
  A.fillStyle = wall; A.fillRect(0, 0, W, H);
  B.fillStyle = "#000000"; B.fillRect(0, 0, W, H);
  const warm = ["#ffd9a0", "#ffe9c4", "#ffc37a", "#bfe3ff"];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 5, y = r * ch + 6, w = cw - 10, h = ch - 12;
      A.fillStyle = glass; A.fillRect(x, y, w, h);
      A.fillStyle = "rgba(255,255,255,.18)"; A.fillRect(x, y, w, 3);
      if (rand() < 0.5) { B.fillStyle = warm[Math.floor(rand() * warm.length)]; B.fillRect(x, y, w, h); }
    }
  A.fillStyle = "rgba(0,0,0,.18)";
  for (let r = 0; r < rows; r++) A.fillRect(0, (r + 1) * ch - 3, W, 3);
  return [a, b];
}

const FACADES = [["#9aa8b8", "#4f7599"], ["#b9b2a6", "#41607c"], ["#6f7f93", "#8fb6d6"], ["#c9ced6", "#2f4c6b"]];

function Tower({ b, i, kit }) {
  const mats = useMemo(() => {
    const ryv = Math.max(1, Math.round(b.h / 18));
    const mx = kit.get(b.v, Math.max(1, Math.round(b.d / 10)), ryv);
    const mz = kit.get(b.v, Math.max(1, Math.round(b.w / 10)), ryv);
    return [mx, mx, kit.roof, kit.roof, mz, mz];
  }, [b, kit]);
  const tall = b.h > 60;
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh position={[0, b.h / 2, 0]} material={mats}>
        <boxGeometry args={[b.w, b.h, b.d]} />
      </mesh>
      <mesh position={[b.w * 0.15 * (i % 2 ? 1 : -1), b.h + 1, 0]}>
        <boxGeometry args={[b.w * 0.35, 2, b.d * 0.35]} />
        <meshStandardMaterial color="#2b3340" roughness={0.9} />
      </mesh>
      {tall && (
        <group position={[0, b.h + 2, 0]}>
          <Cyl p={[0, 4, 0]} r={0.15} h={8} c="#9fb8d4" />
          <mesh position={[0, 8.2, 0]}>
            <sphereGeometry args={[0.35, 10, 10]} />
            <GlowMat color="#ff4a3a" base={2} day={0.4} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function City() {
  const mix = useContext(SkyCtx);
  const kit = useMemo(() => {
    const canvases = FACADES.map(([wall, glass], i) => makeFacade(100 + i, wall, glass));
    const cache = new Map();
    const get = (v, rx, ry) => {
      const key = `${v}-${rx}-${ry}`;
      if (!cache.has(key)) {
        const tex = (cv) => {
          const t = new THREE.CanvasTexture(cv);
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(rx, ry);
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 4;
          return t;
        };
        cache.set(key, new THREE.MeshStandardMaterial({ map: tex(canvases[v][0]), emissiveMap: tex(canvases[v][1]), emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0, roughness: 0.45, metalness: 0.2 }));
      }
      return cache.get(key);
    };
    return { cache, get, roof: new THREE.MeshStandardMaterial({ color: "#3a4656", roughness: 0.9 }) };
  }, []);
  useFrame(() => {
    const e = 0.03 + mix.current * 1.15;
    kit.cache.forEach((m) => (m.emissiveIntensity = e));
  });
  return (
    <group>
      {CITY.map((b, i) => <Tower key={i} b={b} i={i} kit={kit} />)}
    </group>
  );
}

function Outside() {
  return (
    <group>
      <Ground />
      <Forest />
      <Roads />
      <Parking />
      <Streetlamps />
      <Traffic />
      <City />
    </group>
  );
}

function DayNight({ night, mix }) {
  const scene = useThree((s) => s.scene);
  const hemi = useRef(null);
  const sun = useRef(null);
  const c = useMemo(
    () => ({
      bgD: new THREE.Color("#8ecbff"), bgN: new THREE.Color("#050b1c"),
      hsD: new THREE.Color("#cfe9ff"), hsN: new THREE.Color("#2a3b78"),
      hgD: new THREE.Color("#4a6a58"), hgN: new THREE.Color("#0a1420"),
      sD: new THREE.Color("#fff1d0"), sN: new THREE.Color("#8fa8ff"),
      pD: new THREE.Vector3(26, 38, 22), pN: new THREE.Vector3(-24, 34, -16),
      tmp: new THREE.Color(),
    }),
    []
  );
  useFrame((_, dt) => {
    mix.current = THREE.MathUtils.damp(mix.current, night ? 1 : 0, 2.5, dt);
    const m = mix.current;
    c.tmp.lerpColors(c.bgD, c.bgN, m);
    if (scene.background && scene.background.isColor) scene.background.copy(c.tmp);
    if (scene.fog) {
      scene.fog.color.copy(c.tmp);
      scene.fog.near = THREE.MathUtils.lerp(120, 60, m);
      scene.fog.far = THREE.MathUtils.lerp(340, 220, m);
    }
    if (hemi.current) {
      hemi.current.intensity = THREE.MathUtils.lerp(0.95, 0.3, m);
      hemi.current.color.lerpColors(c.hsD, c.hsN, m);
      hemi.current.groundColor.lerpColors(c.hgD, c.hgN, m);
    }
    if (sun.current) {
      sun.current.intensity = THREE.MathUtils.lerp(1.5, 0.35, m);
      sun.current.color.lerpColors(c.sD, c.sN, m);
      sun.current.position.lerpVectors(c.pD, c.pN, m);
    }
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={["#cfe9ff", "#4a6a58", 0.95]} />
      <directionalLight
        ref={sun}
        position={[26, 38, 22]}
        intensity={1.5}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-far={120}
      />
    </>
  );
}

function SkyBodies() {
  const mix = useContext(SkyCtx);
  const sun = useRef(null), moon = useRef(null), stars = useRef(null);
  useFrame(() => {
    const m = mix.current;
    if (sun.current) sun.current.scale.setScalar(Math.max(0.001, 1 - m * 1.5));
    if (moon.current) moon.current.scale.setScalar(Math.max(0.001, m * 1.5 - 0.5));
    if (stars.current) stars.current.visible = m > 0.45;
  });
  return (
    <group>
      <group ref={sun} position={[120, 95, 70]}>
        <mesh><sphereGeometry args={[7, 24, 24]} /><meshBasicMaterial color="#fff3b0" fog={false} /></mesh>
        <mesh><sphereGeometry args={[11, 24, 24]} /><meshBasicMaterial color="#ffd84d" transparent opacity={0.25} fog={false} /></mesh>
      </group>
      <group ref={moon} position={[-110, 90, -80]}>
        <mesh><sphereGeometry args={[5, 24, 24]} /><meshBasicMaterial color="#e8efff" fog={false} /></mesh>
        <mesh><sphereGeometry args={[8.5, 24, 24]} /><meshBasicMaterial color="#9fb8ff" transparent opacity={0.2} fog={false} /></mesh>
      </group>
      <group ref={stars} visible={false}>
        <Stars radius={220} depth={60} count={3000} factor={7} saturation={0} fade speed={1} />
      </group>
    </group>
  );
}

function Clouds() {
  const mix = useContext(SkyCtx);
  const g = useRef(null);
  const dayC = useMemo(() => new THREE.Color("#ffffff"), []);
  const nightC = useMemo(() => new THREE.Color("#24305a"), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, transparent: true, opacity: 0.95, flatShading: true }), []);
  const clouds = useMemo(() => {
    const rand = mulberry32(5);
    return Array.from({ length: 8 }, () => ({
      p: [(rand() - 0.5) * 150, 46 + rand() * 14, (rand() - 0.5) * 150],
      puffs: Array.from({ length: 5 }, (_, k) => [k * 3.2 - 6, (rand() - 0.5) * 1.2, (rand() - 0.5) * 2.5, 2.2 + rand() * 1.6]),
    }));
  }, []);
  useFrame((_, dt) => {
    if (g.current) {
      g.current.position.x += dt * 0.9;
      if (g.current.position.x > 70) g.current.position.x = -70;
    }
    mat.color.lerpColors(dayC, nightC, mix.current);
    mat.opacity = 0.95 - 0.3 * mix.current;
  });
  return (
    <group ref={g}>
      {clouds.map((c, i) => (
        <group key={i} position={c.p}>
          {c.puffs.map(([x, y, z, r], k) => (
            <mesh key={k} position={[x, y, z]} scale={[r * 1.5, r * 0.8, r]} material={mat}>
              <icosahedronGeometry args={[1, 1]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

const faceTo = ([fx, , fz], [tx, , tz]) => Math.atan2(tx - fx, tz - fz);

const isBlockedLounge = (x, z) => {
  if (x > -12 && x < -2 && z > -11.8 && z < -4.8) return true;
  if (x < -11.2 && z > 1 && z < 11.4) return true;
  if (Math.hypot(x + 2.5, z - 5.5) < 1.3) return true;
  if (Math.hypot(x - 3.4, z - 3.4) < 1.3) return true;
  if (x > 0.2 && x < 7.8 && z < -9.3) return true;
  if (x > 9.3 && x < 16.5 && z < -4.8) return true;
  if (x > 12.2 && z > -0.2 && z < 5.6) return true;
  if (x > 4.6 && x < 9.4 && z > 7.7 && z < 10.2) return true;
  return false;
};

function Room({ showLabels, isAdmin, onAddSpot }) {
  const chatCenter = [-2.5, 0, 5.5];
  const chatPeople = [
    { a: 0.2, shirt: "#ff7a6b", hair: "#2c1e16", holding: "mug", phase: 0.4 },
    { a: 2.3, shirt: "#7aa2ff", hair: "#141b24", skin: "#c68863", holding: "drink", phase: 1.5 },
    { a: 4.3, shirt: "#ffa24a", hair: "#7a3b1d", skin: "#f0c9a4", phase: 2.6 },
  ].map((c) => {
    const pos = [chatCenter[0] + Math.cos(c.a) * 1.0, 0, chatCenter[2] + Math.sin(c.a) * 1.0];
    return { ...c, pos, ry: faceTo(pos, chatCenter) };
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[34, 24]} />
        <meshStandardMaterial color="#12283f" roughness={0.85} />
      </mesh>
      <Box p={[-13.2, 0.01, 6.5]} s={[7, 0.02, 11]} c="#173a52" />
      <Box p={[12.8, 0.01, -8]} s={[8.4, 0.02, 6]} c="#1c4a3f" />
      <Box p={[0, 0.02, 11]} s={[3, 0.04, 1.4]} c="#ff7a6b" />

      <Wall p={[0, 2.6, -12]} s={[34, 5.2, 0.3]} />
      <Wall p={[-17, 2.6, 0]} s={[0.3, 5.2, 24]} />
      <Wall p={[17, 2.6, 0]} s={[0.3, 5.2, 24]} />
      <Wall p={[-9.3, 2.6, 12]} s={[14.8, 5.2, 0.3]} />
      <Wall p={[9.3, 2.6, 12]} s={[14.8, 5.2, 0.3]} />
      <Wall p={[0, 4.1, 12]} s={[3.2, 2.2, 0.3]} />
      <Box p={[-1.6, 1.5, 12]} s={[0.2, 3, 0.36]} c="#ffa24a" e="#ffa24a" ei={0.35} />
      <Box p={[1.6, 1.5, 12]} s={[0.2, 3, 0.36]} c="#ffa24a" e="#ffa24a" ei={0.35} />

      {[-9.5, -5, -0.5].map((z) => (
        <group key={z}>
          <Box p={[-16.86, 2.7, z]} s={[0.1, 2.2, 3.0]} c="#14304b" />
          <WindowPane p={[-16.8, 2.7, z]} s={[0.08, 2.0, 2.8]} />
          <Box p={[-16.76, 2.7, z]} s={[0.06, 2.0, 0.05]} c="#14304b" />
        </group>
      ))}

      <Rug p={[-7, 0, -8]} w={9} d={6} c="#14304b" edge="#ffa24a" />
      <TVScreen p={[-7, 2.0, -11.8]} />
      <Box p={[-7, 2.0, -11.74]} s={[4.6, 2.7, 0.05]} c="#14304b" />
      <Box p={[-7, 0.3, -11.5]} s={[4.8, 0.6, 0.5]} c="#14304b" />
      <Box p={[-7, 0.62, -11.5]} s={[4.9, 0.04, 0.55]} c="#ffa24a" e="#ffa24a" ei={0.3} />
      <Sofa
        p={[-7, 0, -5.6]}
        w={4.4}
        people={[
          { x: -1.3, shirt: "#ff9ec7", hair: "#7a3b1d", holding: "mug", phase: 0.5 },
          { x: 1.3, shirt: "#5ce1e6", hair: "#1b2432", skin: "#8d5a3b", phase: 1.8 },
        ]}
      />
      <Sofa p={[-10.9, 0, -8.2]} ry={-Math.PI / 2} w={1.3} c="#7a3b2a" cushion="#c0583c" people={[{ x: 0, shirt: "#ffa24a", hair: "#2c1e16", holding: "laptop", phase: 2.3 }]} />
      <Sofa p={[-3.1, 0, -8.2]} ry={Math.PI / 2} w={1.3} c="#7a3b2a" cushion="#c0583c" />
      <CoffeeTable p={[-7, 0, -8.2]} w={1.8} d={0.9} />
      <FloorLamp p={[-11.6, 0, -5.6]} light />
      <Beanbag p={[-3.0, 0.35, -10.4]} c="#5ce1e6" />
      <Beanbag p={[-4.2, 0.35, -10.8]} c="#ff7a6b" />

      <Box p={[-16.3, 0.475, 5.5]} s={[1.0, 0.95, 8]} c="#14304b" />
      <Box p={[-16.25, 0.98, 5.5]} s={[1.1, 0.06, 8.1]} c="#e8f4ff" />
      <Box p={[-16.6, 3.0, 5.5]} s={[0.5, 1.2, 8]} c="#1d4f7a" />
      <Box p={[-16.3, 0.7, 7.5]} s={[0.6, 0.02, 1.0]} c="#9fb8d4" />
      <Cyl p={[-16.4, 1.25, 7.5]} r={0.025} h={0.5} c="#cfd8e3" />
      <Box p={[-16.35, 1.25, 3.5]} s={[0.45, 0.55, 0.5]} c="#101820" />
      <mesh position={[-16.1, 1.35, 3.5]}>
        <boxGeometry args={[0.04, 0.06, 0.3]} />
        <GlowMat color="#5ce1e6" base={1.6} day={0.8} />
      </mesh>
      <Steam p={[-15.9, 1.45, 3.5]} />
      <Box p={[-16.2, 1.12, 5.2]} s={[0.35, 0.2, 0.5]} c="#ffa24a" />
      <Box p={[-16.2, 1.1, 6.2]} s={[0.3, 0.16, 0.3]} c="#e8f4ff" />
      <Box p={[-16.2, 1.0, 10.6]} s={[0.9, 2.0, 0.9]} c="#cfd8e3" />
      <Box p={[-15.72, 1.5, 10.6]} s={[0.04, 0.5, 0.05]} c="#1a2b3d" />
      <Box p={[-12.8, 0.5, 5.5]} s={[1.3, 1.0, 5]} c="#0a2236" />
      <Box p={[-12.8, 1.03, 5.5]} s={[1.5, 0.06, 5.2]} c="#ffa24a" e="#ffa24a" ei={0.3} />
      <Cyl p={[-12.6, 1.14, 4.4]} r={0.2} h={0.16} c="#e8f4ff" />
      {[3.5, 4.5, 5.5, 6.5, 7.5].map((z) => (
        <Cyl key={z} p={[-11.7, 0.38, z]} r={0.22} h={0.76} c="#ff7a6b" />
      ))}
      {[4, 5.5, 7].map((z) => (
        <Pendant key={z} p={[-12.8, 4.0, z]} drop={1.2} />
      ))}
      <NightLight p={[-12.8, 3.2, 5.5]} power={22} distance={12} />
      <Avatar p={[-15.1, 0, 3.5]} ry={-Math.PI / 2} shirt="#101820" role="barista" phase={0.3} />
      <Avatar p={[-14.6, 0, 6.8]} ry={-Math.PI / 2} shirt="#7aa2ff" hair="#3a2a1d" holding="mug" phase={1.7} />
      <Avatar p={[-11.0, 0, 8.6]} ry={Math.PI * 0.75} shirt="#5ce1e6" hair="#141b24" skin="#c68863" holding="drink" phase={2.2} />

      <HighTop p={chatCenter} />
      <HighTop p={[3.4, 0, 3.4]} />
      {chatPeople.map((c, i) => (
        <Avatar key={i} p={c.pos} ry={c.ry} shirt={c.shirt} hair={c.hair} skin={c.skin} holding={c.holding} phase={c.phase} />
      ))}
      <Avatar p={[3.4, 0, 2.4]} ry={Math.PI} shirt="#ffa24a" hair="#1b2432" holding="mug" phase={0.9} />
      <Pendant p={[-2.5, 4.0, 5.5]} drop={1.2} c="#5ce1e6" />
      <Pendant p={[3.4, 4.0, 3.4]} drop={1.2} c="#5ce1e6" />

      <PhoneBooth p={[1.5, 0, -10.6]} />
      <PhoneBooth p={[4.0, 0, -10.6]} person={{ shirt: "#7aa2ff", hair: "#2c1e16", holding: "laptop", phase: 1.1 }} />
      <PhoneBooth p={[6.5, 0, -10.6]} />

      <PingPongTable p={[12, 0, -7.5]} />
      <Avatar p={[9.7, 0, -7.5]} ry={Math.PI / 2} shirt="#ff7a6b" hair="#141b24" holding="paddle" role="player" phase={0} />
      <Avatar p={[14.3, 0, -7.5]} ry={-Math.PI / 2} shirt="#5ce1e6" hair="#7a3b1d" skin="#8d5a3b" holding="paddle" role="player" phase={1.3} />
      <Beanbag p={[15.6, 0.35, -10.6]} c="#ffa24a" />
      <Beanbag p={[14.6, 0.35, -10.9]} c="#7aa2ff" />
      <Cyl p={[14, 2.0, -11.8]} r={0.34} h={0.06} c="#14304b" rotation={[Math.PI / 2, 0, 0]} />
      <Cyl p={[14, 2.0, -11.76]} r={0.22} h={0.06} c="#ff7a6b" e="#ff7a6b" ei={0.4} rotation={[Math.PI / 2, 0, 0]} />
      <Cyl p={[14, 2.0, -11.72]} r={0.08} h={0.06} c="#e8f4ff" e="#e8f4ff" ei={0.4} rotation={[Math.PI / 2, 0, 0]} />
      <NightLight p={[12, 4.2, -7.5]} power={26} distance={13} color="#bfe3ff" />

      <Bookshelf p={[16.5, 0, 2.5]} />
      <Rug p={[13.8, 0, 2.5]} w={3.4} d={4.6} c="#1d4f7a" edge="#5ce1e6" />
      <group position={[14.4, 0, 1.0]} rotation={[0, -Math.PI / 2, 0]}>
        <Sofa w={1.3} c="#2f6b5a" cushion="#3f9a80" people={[{ x: 0, shirt: "#e8f4ff", hair: "#3a2a1d", holding: "book", phase: 0.7 }]} />
      </group>
      <group position={[14.4, 0, 4.0]} rotation={[0, -Math.PI / 2, 0]}>
        <Sofa w={1.3} c="#2f6b5a" cushion="#3f9a80" />
      </group>
      <Cyl p={[14.4, 0.3, 2.5]} r={0.3} h={0.6} c="#ffa24a" />
      <FloorLamp p={[15.4, 0, 5.2]} light />

      <Box p={[7, 0.55, 8.5]} s={[4.2, 1.1, 0.95]} c="#ffa24a" />
      <Box p={[7, 1.12, 8.5]} s={[4.4, 0.05, 1.1]} c="#e8f4ff" />
      <mesh position={[6.2, 1.5, 8.8]}>
        <boxGeometry args={[0.6, 0.4, 0.04]} />
        <GlowMat color="#2b6cff" base={1} day={0.5} />
      </mesh>
      <Avatar p={[7, 0, 9.6]} ry={Math.PI} shirt="#101820" hair="#2c1e16" phase={0.6} lanyard />
      <Pendant p={[7, 4.0, 8.5]} drop={1.2} />
      <NightLight p={[7, 3.4, 8.5]} power={20} distance={11} />
      <Box p={[16.88, 2.6, 8.5]} s={[0.1, 2.8, 4.4]} c="#14304b" />
      <BoltLogo p={[16.72, 2.5, 8.5]} ry={-Math.PI / 2} />

      <Walker speed={0.03} offset={0} shirt="#ff9ec7" hair="#2c1e16" lanyard />
      <Walker speed={0.026} offset={1.1} shirt="#7aa2ff" hair="#7a3b1d" skin="#c68863" holding="mug" phase={2} />

      {[[-16, -11.2], [16, -11.2], [-16, 11.2], [16, 11.2], [-1.2, -11], [9, -11.2], [-2.2, 10.8], [2.2, 10.8], [11.5, 10.8]].map(([x, z]) => (
        <Plant key={`${x}${z}`} p={[x, 0, z]} />
      ))}

      {[-12, -4, 4, 12].map((x) => (
        <mesh key={x} position={[x, 5.1, 0]}>
          <boxGeometry args={[0.25, 0.06, 20]} />
          <GlowMat color="#ffe9c4" base={1.2} day={0.7} />
        </mesh>
      ))}

      {showLabels &&
        LABELS.map((l) => (
          <Label key={l.t + l.p.join(",")} {...l} canAdd={Boolean(isAdmin) && !NO_QUIZ.includes(l.t)} onAdd={onAddSpot} />
        ))}
    </group>
  );
}

function Rig({ apiRef }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  const gl = useThree((s) => s.gl);
  const goal = useRef(null);

  useEffect(() => {
    const dom = gl.domElement;
    const cancel = () => {
      goal.current = null;
    };
    dom.addEventListener("pointerdown", cancel, { passive: true });
    dom.addEventListener("wheel", cancel, { passive: true });
    if (controls) controls.addEventListener("start", cancel);

    apiRef.current = {
      zoom(f) {
        const target = controls ? controls.target : new THREE.Vector3(0, 0, 0);
        const off = camera.position.clone().sub(target);
        off.setLength(THREE.MathUtils.clamp(off.length() * f, MIN_DIST, MAX_DIST));
        goal.current = { pos: target.clone().add(off), target: target.clone() };
      },
      go(name) {
        const v = VIEWS[name];
        if (!v) return;
        goal.current = { pos: new THREE.Vector3(...v.pos), target: new THREE.Vector3(...v.target) };
      },
    };

    return () => {
      dom.removeEventListener("pointerdown", cancel);
      dom.removeEventListener("wheel", cancel);
      if (controls) controls.removeEventListener("start", cancel);
    };
  }, [camera, controls, gl, apiRef]);

  useFrame((_, dt) => {
    const g = goal.current;
    if (!g) return;
    const k = 1 - Math.pow(0.001, Math.min(dt, 0.1));
    camera.position.lerp(g.pos, k);
    if (controls) {
      controls.target.lerp(g.target, k);
      controls.update();
      if (camera.position.distanceTo(g.pos) < 0.04 && controls.target.distanceTo(g.target) < 0.04) goal.current = null;
    } else {
      camera.lookAt(g.target);
      if (camera.position.distanceTo(g.pos) < 0.04) goal.current = null;
    }
  });

  return null;
}

const VIEW_BUTTONS = [
  ["overview", "Overview"],
  ["top", "Top view"],
  ["tv", "TV lounge"],
  ["pantry", "Pantry"],
  ["games", "Game zone"],
  ["library", "Library"],
  ["reception", "Reception"],
  ["outside", "Outside"],
  ["forest", "Forest"],
  ["city", "City"],
];

const EMPTY_RESULTS = { score: 0, total: 0, history: [], ended: false };

function getUserId() {
  try {
    const part = localStorage.getItem("token").split(".")[1];
    const p = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return p.id || p._id || p.userId || p.sub || "guest";
  } catch {
    return "guest";
  }
}

function useQuizResults(spaceKey, zones) {
  const storageKey = `metastorm_quiz_results_${spaceKey}_${getUserId()}_lounge`;
  const [results, setResults] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey)) || EMPTY_RESULTS;
    } catch {
      return EMPTY_RESULTS;
    }
  });
  const [show, setShow] = useState(false);

  // A "round" is every question not closed by an earlier End Quiz / Reset.
  const done = results.done || [];
  const roundZones = zones.filter((q) => !done.includes(q._id));
  const total = results.ended ? results.size || 0 : roundZones.length;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(results));
    } catch {}
  }, [results, storageKey]);

  // A new question placed after the quiz ended starts a fresh round.
  useEffect(() => {
    if (!results.ended) return;
    const seen = results.seen || results.history.map((h) => h.id);
    if (zones.some((q) => !seen.includes(q._id))) {
      setResults({ ...EMPTY_RESULTS, done: seen });
      setShow(false);
    }
  }, [zones, results]);

  const record = (zone, choice, isCorrect) => {
    setResults((prev) => {
      if (prev.ended || prev.history.some((h) => h.id === zone._id)) return prev;
      const right = typeof zone.correct === "number" ? zone.options[zone.correct] : zone.correctAnswer;
      const entry = {
        id: zone._id,
        question: zone.question,
        selected: zone.options[choice],
        correct: isCorrect ? zone.options[choice] : right || "—",
        isCorrect,
      };
      return { ...prev, score: prev.score + (isCorrect ? 1 : 0), total: prev.total + 1, history: [...prev.history, entry] };
    });
  };

  const end = () => {
    setResults((prev) => ({ ...prev, ended: true, seen: zones.map((q) => q._id), size: roundZones.length }));
    setShow(true);
  };

  const reset = () => {
    const ids = zones.map((q) => q._id);
    setResults({ ...EMPTY_RESULTS, ended: true, cleared: true, seen: ids, done: ids, size: 0 });
    setShow(false);
  };

  return { results, show, setShow, roundZones, total, record, end, reset };
}

function AddQuizForm({ spot, add, onClose }) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", "", "", ""]);
  const [correct, setCorrect] = useState(0);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const stop = (e) => e.stopPropagation(); // typing must not move the avatar

  const save = async () => {
    const opts = options.map((o) => o.trim());
    if (!question.trim() || opts.some((o) => !o)) return setMsg("Fill the question and all 4 options.");
    setSaving(true);
    try {
      await add({ question: question.trim(), options: opts, correct, correctAnswer: opts[correct], x: spot.p[0], z: spot.p[2] });
      onClose();
    } catch (e) {
      setMsg(e.message);
      setSaving(false);
    }
  };

  return (
    <div onKeyDown={stop} onKeyUp={stop} style={{ ...panelStyle, position: "absolute", top: 90, left: "50%", transform: "translateX(-50%)", width: 310, padding: 12, zIndex: 40, display: "grid", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong>Add quiz at {spot.t}</strong>
        <button style={gelBtn(false, true)} onClick={onClose}>✕</button>
      </div>
      <input placeholder="Question" value={question} onChange={(e) => setQuestion(e.target.value)} />
      {options.map((o, i) => (
        <label key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input type="radio" checked={correct === i} onChange={() => setCorrect(i)} />
          <input
            style={{ flex: 1 }}
            placeholder={`Option ${i + 1}`}
            value={o}
            onChange={(e) => setOptions(options.map((old, j) => (j === i ? e.target.value : old)))}
          />
        </label>
      ))}
      <div>Select the circle next to the correct option.</div>
      <button style={gelBtn(true)} disabled={saving} onClick={save}>Place quiz here</button>
      {msg && <span>{msg}</span>}
    </div>
  );
}

// Keeps the current question while you stand near it; otherwise picks an unanswered one first,
// so an old question at the same label can't hide a new one.
function useNearQuestion(quiz, zones, results) {
  const [nearId, setNearId] = useState(null);
  useEffect(() => {
    const t = setInterval(() => {
      const p = quiz.playerRef.current;
      const inRange = quiz.walking ? zones.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) <= 3) : [];
      const fresh = inRange.find((q) => !results.history.some((h) => h.id === q._id));
      setNearId((current) => (inRange.some((q) => q._id === current) ? current : fresh?._id ?? null));
    }, 200);
    return () => clearInterval(t);
  }, [quiz, zones, results]);
  return zones.find((q) => q._id === nearId);
}

function QuizPanel({ quiz, state }) {
  const { results, show, setShow, roundZones, total, record, end, reset } = state;
  const pct = total > 0 ? Math.round((results.score / total) * 100) : 0;
  const found = useNearQuestion(quiz, roundZones, results);
  const near = results.ended ? undefined : found;

  return (
    <div style={{ position: "absolute", top: 116, right: 14, zIndex: 35, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, maxWidth: "min(320px, calc(100vw - 28px))" }}>
      <div style={{ ...panelStyle, padding: "6px 10px", display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontWeight: 700, fontSize: 12 }}>Score: {results.score}/{total}</span>
        <button style={gelBtn(show)} onClick={() => setShow((v) => !v)}>
          {show ? "Hide Results" : "Results"}
        </button>
        {!results.ended && (
          <button style={gelBtn(false, true)} onClick={end}>End Quiz</button>
        )}
      </div>

      <QuizHud quiz={{ ...quiz, near }} onAnswer={record} results={results} />

      {show && (
        <div style={{ ...panelStyle, width: 280, maxWidth: "100%", maxHeight: 280, overflowY: "auto", padding: 12, display: "grid", gap: 6, boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong>{results.ended ? "Final Quiz Score" : "Quiz Progress"}</strong>
            <button style={gelBtn(false, true)} onClick={reset}>Reset</button>
          </div>
          <b>{results.score} / {total} ({pct}%)</b>
          <ResultScreenshot results={results} total={total} title="Office Lounge - Quiz Result" />
          {results.history.length === 0 && <div>No questions attempted yet.</div>}
          {results.history.map((h, i) => (
            <div key={h.id} style={{ borderTop: "1px solid rgba(15,74,138,0.2)", paddingTop: 5, fontSize: 11 }}>
              <b>{i + 1}. {h.question} {h.isCorrect ? "✅" : "❌"}</b>
              <div>Your answer: {h.selected}</div>
              {!h.isCorrect && <div>Correct: {h.correct}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function OfficeLounge({ space }) {
  const navigate = useNavigate();
  const api = useRef(null);
  const mix = useRef(0);
  const [night, setNight] = useState(false);
  const [labels, setLabels] = useState(true);
  const [activeView, setActiveView] = useState("overview");
  const [walk, setWalk] = useState(Boolean(space));

  const playerRef = useRef({ x: 0, z: 9 });
  const spaceId = space?._id || space?.id || space?.code;
  const quiz = useProximityQuiz(spaceId, playerRef, walk);
  const quizState = useQuizResults(spaceId || "default", quiz.zones);
  const [addSpot, setAddSpot] = useState(null);

  const exitSpace = () => navigate("/dashboard");

  const handleGo = (view) => {
    setWalk(false);
    setActiveView(view);
    api.current?.go(view);
  };

  const handleZoom = (f) => {
    setWalk(false);
    api.current?.zoom(f);
  };

  const toggleWalk = () => {
    if (walk) {
      setWalk(false);
      setActiveView("overview");
      api.current?.go("overview");
    } else {
      setActiveView("");
      setWalk(true);
    }
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "100vh", background: night ? "#050b1c" : "#8ecbff", overflow: "hidden", touchAction: "none", transition: "background .6s" }}>
      <Canvas
        shadows
        dpr={[1, 2]}
        style={{ width: "100%", height: "100%", display: "block", cursor: walk ? "default" : "grab" }}
        camera={{ position: VIEWS.overview.pos, fov: 50, near: 0.1, far: 600 }}
      >
        <color attach="background" args={["#8ecbff"]} />
        <fog attach="fog" args={["#8ecbff", 120, 340]} />

        <SkyCtx.Provider value={mix}>
          <DayNight night={night} mix={mix} />
          <Spot from={[-7, 4.9, -3.5]} to={[-7, 0.5, -8]} />
          <Spot from={[7, 4.9, 6]} to={[7, 0.5, 8.5]} color="#bfe3ff" day={30} night={120} />
          <Room showLabels={labels} isAdmin={quiz.isAdmin} onAddSpot={setAddSpot} />
          <Outside />
          <Clouds />
          <SkyBodies />
        </SkyCtx.Provider>

        <OrbitControls
          makeDefault
          enabled={!walk}
          enableRotate
          enablePan
          enableZoom
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={0.85}
          panSpeed={0.9}
          zoomSpeed={0.9}
          minDistance={MIN_DIST}
          maxDistance={MAX_DIST}
          maxPolarAngle={Math.PI / 2 - 0.03}
          touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
        />
        <Rig apiRef={api} />
        <QuizMarkers zones={quizState.roundZones} results={quizState.results} />

        <AvatarController
          enabled={walk}
          roomId={space?.id || space?.code}
          spawn={{ x: 0, y: 0, z: 9 }}
          scale={0.5}
          speed={8}
          bounds={{ minX: -16, maxX: 16, minZ: -11, maxZ: 11 }}
          isBlocked={isBlockedLounge}
          onMove={(x, z) => { playerRef.current = { x, z }; }}
        />
      </Canvas>

      <QuizPanel quiz={quiz} state={quizState} />
      {addSpot && <AddQuizForm key={addSpot.t} spot={addSpot} add={quiz.add} onClose={() => setAddSpot(null)} />}


      {/* Top Left Title Window */}
      <div
        style={{
          ...panelStyle,
          position: "absolute",
          top: 14,
          left: 14,
          overflow: "hidden",
          maxWidth: "calc(100% - 260px)",
          pointerEvents: "none",
          userSelect: "none",
        }}
      >
        <div
          style={{
            padding: "5px 12px",
            background: y2k.titlebar,
            borderBottom: `1px solid ${y2k.border}`,
            boxShadow: "inset 0 1px 0 rgba(255,255,255,.8)",
            color: "#fff",
            textShadow: "0 -1px 0 rgba(0,40,90,.7)",
            fontFamily: y2k.display,
            fontWeight: 700,
            fontSize: 14,
          }}
        >
          Office Lounge
        </div>
        <div style={{ padding: "6px 12px", fontSize: 12, color: y2k.inkSoft }}>
          {walk
            ? "W A S D to move · Space to jump · drag to look around"
            : "Drag to rotate · right-drag to pan · scroll or pinch to zoom"}
        </div>
      </div>

      {/* Top Right Controls */}
      <div
        style={{
          position: "absolute",
          top: 14,
          right: 14,
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <div
          role="group"
          aria-label="Time of day"
          style={{ ...panelStyle, display: "flex", gap: 5, padding: 5, borderRadius: 6 }}
        >
          <button style={gelBtn(!night)} aria-pressed={!night} onClick={() => setNight(false)}>☀ Day</button>
          <button style={gelBtn(night)} aria-pressed={night} onClick={() => setNight(true)}>🌙 Night</button>
        </div>

        <div style={{ ...panelStyle, display: "flex", padding: 5, borderRadius: 6 }}>
          <button style={gelBtn(false, true)} onClick={exitSpace}>
            Exit Space
          </button>
        </div>
      </div>

      {/* Bottom Camera & Labels Dock */}
      <div
        style={{
          ...panelStyle,
          position: "absolute",
          bottom: 14,
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: 5,
          padding: 6,
          borderRadius: 8,
          maxWidth: "calc(100% - 24px)",
          pointerEvents: "none",
        }}
      >
        <button style={gelBtn(walk)} aria-pressed={walk} onClick={toggleWalk}>🚶 Walk mode</button>
        <button style={gelBtn(false)} onClick={() => handleZoom(1.35)} aria-label="Zoom out">−</button>
        <button style={gelBtn(false)} onClick={() => handleZoom(0.72)} aria-label="Zoom in">+</button>
        {VIEW_BUTTONS.map(([id, text]) => (
          <button key={id} style={gelBtn(activeView === id)} onClick={() => handleGo(id)}>
            {text}
          </button>
        ))}
        <button style={gelBtn(labels)} aria-pressed={labels} onClick={() => setLabels((l) => !l)}>Labels</button>
      </div>
    </div>
  );
}