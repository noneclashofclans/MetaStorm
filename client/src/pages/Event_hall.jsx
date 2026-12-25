import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html, Instances, Instance, Stars } from "@react-three/drei";
import { useNavigate } from "react-router-dom";
import { AvatarController } from "../components/AvatarPlayer";
import { useProximityQuiz, QuizMarkers, QuizHud, ResultScreenshot } from "../components/ProximityQuiz";

const MIN_DIST = 5;
const MAX_DIST = 170;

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
  overview: { pos: [0, 24, 34], target: [0, 0, 0] },
  top: { pos: [0, 52, 0.01], target: [0, 0, 0] },
  stage: { pos: [0, 3.8, 4], target: [0, 2.8, -13] },
  seat: { pos: [-5, 1.6, 5.5], target: [0, 2.8, -13] },
  catering: { pos: [-11, 5.5, 4], target: [-17.5, 1.5, 5.5] },
  washrooms: { pos: [11, 6.5, 4], target: [17.5, 1.5, 6] },
  outside: { pos: [-8, 5, 44], target: [0, 2, 18] },
  forest: { pos: [-36, 8, 14], target: [-66, 4, -22] },
  city: { pos: [-30, 18, 36], target: [0, 16, 96] },
};

const LABELS = [
  { t: "Stage", p: [0, 1.6, -11.4], quiz: true },
  { t: "LED Screen", p: [0, 7.2, -15.4] },
  { t: "Podium", p: [-4.2, 2.6, -12.3] },
  { t: "Speakers", p: [8.8, 4.4, -13.2] },
  { t: "Audience Seating", p: [0, 2.0, -2.5], quiz: true },
  { t: "Networking Tables", p: [-13.5, 2.0, -4.5], quiz: true },
  { t: "Networking Tables", p: [13.5, 2.0, -4.5], quiz: true },
  { t: "Catering & Buffet", p: [-17.8, 3.2, 4.5] },
  { t: "Bar Lounge", p: [-11.5, 2.8, 13.8], quiz: true },
  { t: "Registration", p: [6.8, 2.6, 14.0], quiz: true },
  { t: "Entrance", p: [0, 5.2, 16.5] },
  { t: "Men's Washroom", p: [15.5, 3.3, 12.2] },
  { t: "Women's Washroom", p: [15.5, 3.3, 4.2] },
  { t: "Light Truss", p: [0, 8.2, -10.5] },
  { t: "Banners", p: [-10.2, 8.0, -15.4] },
];

const BLOSSOM_PALETTE = ["#ff7a6b", "#ffa24a", "#5ce1e6", "#e8f4ff", "#ff9ec7"];

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROUTE_A = new THREE.CatmullRomCurve3([[0, 14.5], [0, 10], [-3, 6.8], [-9, 6]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
const ROUTE_B = new THREE.CatmullRomCurve3([[0, 14.5], [0, 10], [4, 7], [10, 6.5]].map(([x, z]) => new THREE.Vector3(x, 0, z)));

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

const inOffice = (x, z) => Math.abs(x) < 30 && z > -24 && z < 24;
const inRoadZone = (x, z) => (Math.abs(x) < 9 && z > 14) || (x > 2 && x < 36 && z > 14 && z < 40) || z > 33;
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

function Chair({ p, ry = 0, seat = "#4b7bd1", back = "#7aa2ff" }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.5, 0]} s={[0.7, 0.1, 0.7]} c={seat} />
      <Box p={[0, 0.95, 0.32]} s={[0.7, 0.8, 0.08]} c={back} />
      <Box p={[0, 0.25, 0]} s={[0.12, 0.5, 0.12]} c="#1a2b3d" />
    </group>
  );
}

function FlowerBouquet({ p = [0, 0.84, 0], scale = 1 }) {
  const blossoms = [
    [0, 0.39, 0, "#ff7a6b"], [0.11, 0.33, 0.06, "#ffa24a"], [-0.1, 0.34, 0.07, "#e8f4ff"],
    [0.05, 0.32, -0.11, "#5ce1e6"], [-0.08, 0.32, -0.09, "#ff9ec7"],
  ];
  return (
    <group position={p} scale={scale}>
      <Cyl p={[0, 0.12, 0]} r={0.11} h={0.24} c="#14304b" e="#5ce1e6" ei={0.2} />
      <Cyl p={[0, 0.25, 0]} r={0.125} h={0.03} c="#ffa24a" e="#ffa24a" ei={0.35} />
      <mesh position={[0, 0.29, 0]} castShadow>
        <sphereGeometry args={[0.17, 12, 12]} />
        <meshStandardMaterial color="#2f9e5f" roughness={0.85} />
      </mesh>
      {blossoms.map(([bx, by, bz, col], idx) => (
        <mesh key={idx} position={[bx, by, bz]}>
          <dodecahedronGeometry args={[0.065, 0]} />
          <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.25} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function FlowerPlanter({ p, width = 4.6 }) {
  const count = Math.max(2, Math.floor(width / 0.48));
  return (
    <group position={p}>
      <Box p={[0, 0.18, 0]} s={[width, 0.36, 0.48]} c="#0a2236" />
      <Box p={[0, 0.37, 0]} s={[width + 0.06, 0.04, 0.54]} c="#ffa24a" e="#ffa24a" ei={0.3} />
      {Array.from({ length: count }).map((_, i) => {
        const x = -width / 2 + 0.3 + i * ((width - 0.6) / (count - 1));
        const c1 = BLOSSOM_PALETTE[i % BLOSSOM_PALETTE.length];
        const c2 = BLOSSOM_PALETTE[(i + 2) % BLOSSOM_PALETTE.length];
        return (
          <group key={i} position={[x, 0.42, 0]}>
            <mesh position={[0, 0.04, 0]} castShadow>
              <sphereGeometry args={[0.24, 10, 10]} />
              <meshStandardMaterial color="#2f9e5f" roughness={0.85} />
            </mesh>
            <mesh position={[0.05, 0.21, 0.06]}>
              <dodecahedronGeometry args={[0.09, 0]} />
              <meshStandardMaterial color={c1} emissive={c1} emissiveIntensity={0.28} roughness={0.45} />
            </mesh>
            <mesh position={[-0.08, 0.18, -0.07]}>
              <dodecahedronGeometry args={[0.08, 0]} />
              <meshStandardMaterial color={c2} emissive={c2} emissiveIntensity={0.25} roughness={0.45} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function AisleFlowerStand({ p }) {
  return (
    <group position={p}>
      <Box p={[0, 0.08, 0]} s={[0.68, 0.16, 0.68]} c="#14304b" />
      <Cyl p={[0, 0.65, 0]} r={0.2} h={1.0} c="#e8f4ff" />
      <mesh position={[0, 1.18, 0]} castShadow>
        <boxGeometry args={[0.62, 0.12, 0.62]} />
        <GlowMat color="#ffa24a" base={0.9} day={0.35} />
      </mesh>
      <FlowerBouquet p={[0, 1.24, 0]} scale={1.75} />
    </group>
  );
}

function FairyLights({ strands }) {
  const bulbs = useMemo(() => {
    const out = [];
    strands.forEach(({ start, end, sag = 0.85, n = 11 }) => {
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        out.push([
          THREE.MathUtils.lerp(start[0], end[0], t),
          THREE.MathUtils.lerp(start[1], end[1], t) - Math.sin(t * Math.PI) * sag,
          THREE.MathUtils.lerp(start[2], end[2], t),
        ]);
      }
    });
    return out;
  }, [strands]);
  return (
    <Instances limit={bulbs.length}>
      <sphereGeometry args={[0.075, 8, 8]} />
      <GlowMat color="#ffe9c4" base={2} day={0.35} />
      {bulbs.map((b, i) => <Instance key={i} position={b} />)}
    </Instances>
  );
}

function WallSconce({ p, ry = 0 }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0, 0]} s={[0.24, 0.55, 0.12]} c="#14304b" />
      <mesh position={[0, 0.08, 0.1]}>
        <cylinderGeometry args={[0.08, 0.08, 0.34, 16]} />
        <GlowMat color="#ffe9c4" base={1.6} day={0.3} />
      </mesh>
    </group>
  );
}

function RoundTable({ p }) {
  return (
    <group position={p}>
      <Cyl p={[0, 0.04, 0]} r={0.48} h={0.08} c="#1a2b3d" />
      <Cyl p={[0, 0.4, 0]} r={0.08} h={0.8} c="#1a2b3d" />
      <Cyl p={[0, 0.8, 0]} r={1.0} h={0.07} c="#e8f4ff" />
      <FlowerBouquet p={[0, 0.84, 0]} scale={0.95} />
      {Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return <Cyl key={i} p={[Math.cos(a) * 1.55, 0.23, Math.sin(a) * 1.55]} r={0.22} h={0.46} c={i % 2 ? "#5ce1e6" : "#ffa24a"} />;
      })}
    </group>
  );
}

function BistroTable({ p }) {
  return (
    <group position={p}>
      <Cyl p={[0, 0.03, 0]} r={0.35} h={0.06} c="#1a2b3d" />
      <Cyl p={[0, 0.55, 0]} r={0.06} h={1.05} c="#1a2b3d" />
      <Cyl p={[0, 1.08, 0]} r={0.55} h={0.05} c="#e8f4ff" />
      <FlowerBouquet p={[0, 1.11, 0]} scale={0.72} />
    </group>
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
      if (role === "speaker") rArm.current.rotation.x = -0.6 + Math.sin(t * 3.2) * 0.35;
      else if (role === "bartender" || role === "staff") rArm.current.rotation.x = -0.45 + Math.sin(t * 2.8) * 0.25;
      else if (holding) rArm.current.rotation.x = -0.65 + Math.sin(t * 1.8) * 0.08;
      else rArm.current.rotation.x = Math.sin(t * 1.6) * 0.08;
    }
    if (lArm.current) lArm.current.rotation.x = -Math.sin(t * 1.6) * 0.08;
  });

  const apron = role === "bartender" ? "#ffa24a" : role === "staff" ? "#5ce1e6" : null;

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
        {apron && <Box p={[0, 0.96, 0.13]} s={[0.36, 0.68, 0.03]} c={apron} e={apron} ei={0.15} />}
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
          {holding === "plate" && <Cyl p={[0, -0.49, 0.18]} r={0.16} h={0.03} c="#e8f4ff" />}
        </group>
      </group>
    </group>
  );
}

function SeatedPerson({ p, shirt = "#5ce1e6", pants = "#1a2b3d", skin = "#f4c29f", hair = "#1b2432", phase = 0 }) {
  const upper = useRef(null);
  useFrame(({ clock }) => {
    if (upper.current) upper.current.rotation.x = 0.05 + Math.sin(clock.getElapsedTime() * 1.3 + phase) * 0.04;
  });
  return (
    <group position={p}>
      <Box p={[-0.11, 0.6, -0.18]} s={[0.15, 0.14, 0.46]} c={pants} />
      <Box p={[0.11, 0.6, -0.18]} s={[0.15, 0.14, 0.46]} c={pants} />
      <Cyl p={[-0.11, 0.3, -0.4]} r={0.065} h={0.6} c={pants} />
      <Cyl p={[0.11, 0.3, -0.4]} r={0.065} h={0.6} c={pants} />
      <Box p={[-0.11, 0.05, -0.44]} s={[0.14, 0.1, 0.24]} c="#0a1522" />
      <Box p={[0.11, 0.05, -0.44]} s={[0.14, 0.1, 0.24]} c="#0a1522" />
      <group ref={upper} position={[0, 0.58, 0.05]}>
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
    </group>
  );
}

function Walker({ route, speed = 0.03, offset = 0, ...avatar }) {
  const ref = useRef(null);
  useFrame(({ clock }) => {
    const raw = (clock.getElapsedTime() * speed + offset) % 2;
    const u = raw < 1 ? raw : 2 - raw;
    const dir = raw < 1 ? 1 : -1;
    const pt = route.getPointAt(u);
    const tan = route.getTangentAt(u).multiplyScalar(dir);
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

const SEATS = [];
for (let r = 0; r < 10; r++) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) SEATS.push([side * (1.7 + i * 1.15), 0, -7.2 + r * 1.2, r]);
  }
}

const AUDIENCE = (() => {
  const rand = mulberry32(55);
  const shirts = ["#ff7a6b", "#ffa24a", "#5ce1e6", "#e8f4ff", "#7aa2ff", "#ff9ec7", "#2f9e5f"];
  const hairs = ["#1b2432", "#2c1e16", "#7a3b1d", "#141b24", "#3a2a1d"];
  const skins = ["#f4c29f", "#c68863", "#8d5a3b", "#f0c9a4"];
  const pick = (a) => a[Math.floor(rand() * a.length)];
  return SEATS.filter(() => rand() < 0.3).map(([x, , z]) => ({ x, z, shirt: pick(shirts), hair: pick(hairs), skin: pick(skins), phase: rand() * 6 }));
})();

function Seats() {
  const items = useMemo(
    () => SEATS.map(([x, , z, r]) => ({ x, z, seat: new THREE.Color(r % 2 ? "#4b7bd1" : "#2f9fb0"), back: new THREE.Color(r % 2 ? "#7aa2ff" : "#5ce1e6") })),
    []
  );
  const leg = useMemo(() => new THREE.Color("#1a2b3d"), []);
  return (
    <group>
      <Instances limit={items.length} castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.1, 0.7]} />
        <meshStandardMaterial roughness={0.7} />
        {items.map((s, i) => <Instance key={i} position={[s.x, 0.5, s.z]} color={s.seat} />)}
      </Instances>
      <Instances limit={items.length} castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.8, 0.08]} />
        <meshStandardMaterial roughness={0.7} />
        {items.map((s, i) => <Instance key={i} position={[s.x, 0.95, s.z + 0.32]} color={s.back} />)}
      </Instances>
      <Instances limit={items.length} castShadow>
        <boxGeometry args={[0.12, 0.5, 0.12]} />
        <meshStandardMaterial roughness={0.7} />
        {items.map((s, i) => <Instance key={i} position={[s.x, 0.25, s.z]} color={leg} />)}
      </Instances>
    </group>
  );
}

function LEDScreen({ p }) {
  const ref = useRef(null);
  const light = useRef(null);
  const mix = useContext(SkyCtx);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const hue = (0.6 + Math.sin(t * 0.3) * 0.1 + Math.sin(t * 1.1) * 0.03 + 1) % 1;
    if (ref.current) {
      ref.current.color.setHSL(hue, 0.7, 0.22);
      ref.current.emissive.setHSL(hue, 0.9, 0.5);
      ref.current.emissiveIntensity = 0.8 + mix.current * 0.5;
    }
    if (light.current) {
      light.current.color.setHSL(hue, 0.8, 0.6);
      light.current.intensity = 10 + mix.current * 60;
    }
  });
  return (
    <group position={p}>
      <mesh>
        <boxGeometry args={[12.5, 5.4, 0.2]} />
        <meshStandardMaterial ref={ref} color="#0b1b3a" emissive="#2b6cff" emissiveIntensity={0.9} />
      </mesh>
      <pointLight ref={light} position={[0, -0.5, 3]} distance={24} decay={2} intensity={10} />
    </group>
  );
}

function BuffetTable({ p, ry = 0 }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.45, 0]} s={[4.6, 0.9, 1.1]} c="#0a2236" />
      <Box p={[0, 0.45, 0.56]} s={[4.4, 0.55, 0.03]} c="#14304b" e="#ffa24a" ei={0.2} />
      <Box p={[0, 0.93, 0]} s={[4.8, 0.07, 1.25]} c="#e8f4ff" e="#ffa24a" ei={0.12} />
      <mesh position={[0, 1.35, 0.25]} rotation={[0.22, 0, 0]}>
        <boxGeometry args={[4.5, 0.45, 0.03]} />
        <meshStandardMaterial color="#bfe3ff" transparent opacity={0.32} depthWrite={false} />
      </mesh>
      <Box p={[-2.1, 1.15, 0.35]} s={[0.05, 0.45, 0.05]} c="#9fb8d4" />
      <Box p={[2.1, 1.15, 0.35]} s={[0.05, 0.45, 0.05]} c="#9fb8d4" />
      {[-1.3, 0, 1.3].map((x, idx) => (
        <group key={x} position={[x, 0.97, -0.05]}>
          <Box p={[0, 0.08, 0]} s={[0.85, 0.14, 0.55]} c="#9fb8d4" />
          <Box p={[0, 0.2, 0]} s={[0.78, 0.12, 0.48]} c="#e8f4ff" e={idx === 1 ? "#ff7a6b" : "#ffa24a"} ei={0.35} />
          <Box p={[0, 0.28, 0]} s={[0.2, 0.04, 0.06]} c="#1a2b3d" />
          <Steam p={[0, 0.36, 0]} />
        </group>
      ))}
      <Cyl p={[-2.05, 1.05, 0.2]} r={0.2} h={0.16} c="#e8f4ff" />
      <Box p={[2.05, 1.03, 0.2]} s={[0.28, 0.12, 0.22]} c="#ffa24a" />
    </group>
  );
}

function CateringSection() {
  const staff = [[-20.1, 1.5, "#182230", 0.3], [-20.1, 3.0, "#2c1e16", 1.8], [-20.1, 6.4, "#141b24", 3.1], [-20.1, 8.0, "#3a2a1d", 1.2]];
  return (
    <group>
      <Box p={[-17.8, 0.01, 4.5]} s={[7.4, 0.02, 11.5]} c="#163554" />
      <Box p={[-14.1, 0.02, 4.5]} s={[0.08, 0.03, 11.5]} c="#ffa24a" e="#ffa24a" ei={0.35} />
      <BuffetTable p={[-18.8, 0, 2.2]} ry={Math.PI / 2} />
      <BuffetTable p={[-18.8, 0, 7.2]} ry={Math.PI / 2} />
      <Box p={[-15.2, 0.45, 1.2]} s={[1.2, 0.9, 3.0]} c="#0a2236" />
      <Box p={[-15.2, 0.93, 1.2]} s={[1.35, 0.07, 3.15]} c="#5ce1e6" e="#5ce1e6" ei={0.25} />
      <Cyl p={[-15.2, 1.25, 0.4]} r={0.22} h={0.55} c="#ffa24a" e="#ffa24a" ei={0.45} />
      <Cyl p={[-15.2, 1.25, 1.15]} r={0.22} h={0.55} c="#5ce1e6" e="#5ce1e6" ei={0.45} />
      <Cyl p={[-15.2, 1.25, 1.9]} r={0.22} h={0.55} c="#ff7a6b" e="#ff7a6b" ei={0.45} />
      <BistroTable p={[-15.2, 0, 5.2]} />
      <BistroTable p={[-15.2, 0, 8.2]} />
      {staff.map(([x, z, hair, ph]) => (
        <Avatar key={z} p={[x, 0, z]} ry={Math.PI / 2} shirt="#101820" hair={hair} role="staff" phase={ph} />
      ))}
      <Avatar p={[-16.3, 0, 1.2]} ry={Math.PI / 2} shirt="#101820" hair="#1b2432" role="staff" phase={2.4} />
      <NightLight p={[-17, 4.2, 4.5]} power={26} distance={14} />
    </group>
  );
}

function WashroomSuite({ p, labelColor, side = "mens" }) {
  return (
    <group position={p}>
      <Box p={[0, 0.015, 0]} s={[7.0, 0.03, 6.4]} c="#0d2136" />
      <Box p={[-3.5, 1.5, 0]} s={[0.16, 3.0, 0.16]} c={labelColor} e={labelColor} ei={0.7} />
      <Box p={[-3.5, 1.5, 1.5]} s={[0.16, 3.0, 0.16]} c={labelColor} e={labelColor} ei={0.7} />
      <mesh position={[-3.5, 3.05, 0.75]}>
        <boxGeometry args={[0.2, 0.25, 1.7]} />
        <GlowMat color={labelColor} base={1.1} day={0.6} />
      </mesh>
      <Box p={[-0.2, 0.45, -2.55]} s={[4.4, 0.9, 0.85]} c="#14304b" />
      <Box p={[-0.2, 0.92, -2.55]} s={[4.5, 0.06, 0.95]} c="#e8f4ff" />
      {[-1.5, -0.2, 1.1].map((sx) => (
        <group key={sx} position={[sx, 0.96, -2.5]}>
          <Cyl p={[0, 0.03, 0.05]} r={0.26} h={0.06} c="#9fb8d4" />
          <Cyl p={[0, 0.12, -0.22]} r={0.025} h={0.22} c="#e8f4ff" />
        </group>
      ))}
      <Box p={[-0.2, 1.85, -2.95]} s={[4.2, 1.2, 0.06]} c="#bfe3ff" e={labelColor} ei={0.25} />
      {[-1.7, 0.2, 2.1].map((sz, idx) => (
        <group key={sz} position={[2.2, 0, sz]}>
          <Wall p={[0, 1.15, -0.9]} s={[2.2, 2.3, 0.08]} opacity={0.55} />
          <Wall p={[0, 1.15, 0.9]} s={[2.2, 2.3, 0.08]} opacity={0.55} />
          <Box p={[-1.08, 1.15, 0.05]} s={[0.07, 2.15, 1.55]} c={idx === 1 ? "#1d4f7a" : "#14304b"} />
          <Box p={[-1.13, 1.15, -0.58]} s={[0.03, 0.12, 0.08]} c={idx === 1 ? "#ff7a6b" : "#5ce1e6"} e={idx === 1 ? "#ff7a6b" : "#5ce1e6"} ei={0.8} />
          <Box p={[0.75, 0.45, 0]} s={[0.45, 0.9, 0.45]} c="#e8f4ff" />
          <Cyl p={[0.35, 0.25, 0]} r={0.22} h={0.5} c="#e8f4ff" />
        </group>
      ))}
      <Cyl p={[-3.55, 2.55, 0.75]} r={0.24} h={0.08} c={labelColor} e={labelColor} ei={0.7} rotation={[0, 0, Math.PI / 2]} />
      {side === "womens" && <Box p={[-3.55, 2.15, 0.75]} s={[0.08, 0.35, 0.36]} c={labelColor} e={labelColor} ei={0.7} />}
    </group>
  );
}

function WashroomSection() {
  return (
    <group>
      <Wall p={[14.2, 2.0, 8.2]} s={[0.25, 4.0, 14.2]} opacity={0.34} />
      <Wall p={[18.0, 2.0, 8.2]} s={[7.6, 4.0, 0.25]} opacity={0.45} />
      <Wall p={[18.0, 2.0, 1.1]} s={[7.6, 4.0, 0.25]} opacity={0.34} />
      <WashroomSuite p={[18.0, 0, 4.6]} labelColor="#ff7a6b" side="womens" />
      <WashroomSuite p={[18.0, 0, 11.8]} labelColor="#5ce1e6" side="mens" />
      <NightLight p={[17, 3.6, 8.2]} power={22} distance={13} color="#e8f4ff" />
    </group>
  );
}

function Label({ t, p, canAdd, onAdd }) {
  return (
    <Html
      position={p}
      center
      distanceFactor={22}
      zIndexRange={[10, 0]}
      style={{ pointerEvents: canAdd ? "auto" : "none" }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          background: "#ffffe1",
          color: "#000",
          padding: canAdd ? "2px 4px 2px 8px" : "2px 8px",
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
        <span>{t}</span>
        {canAdd && (
          <button
            type="button"
            title={`Add quiz at ${t}`}
            onClick={(e) => {
              e.stopPropagation();
              onAdd({ t, p });
            }}
            style={{
              background: "#4a9fe8",
              color: "#fff",
              border: "1px solid #0f4a8a",
              borderRadius: 3,
              padding: "0 4px",
              fontSize: 11,
              fontWeight: 700,
              lineHeight: "14px",
              cursor: "pointer",
            }}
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
        <boxGeometry args={[80, 0.1, 64]} />
        <meshStandardMaterial color="#3f8a4a" roughness={1} />
      </mesh>
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <boxGeometry args={[54, 0.04, 42]} />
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
      <group position={[0, 0, 4]}>
        <Roads />
        <Parking />
        <Streetlamps />
        <Traffic />
        <City />
      </group>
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
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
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

const FAIRY = [
  { start: [-15, 7.7, -10.5], end: [-5, 7.7, -3.5] }, { start: [-5, 7.7, -3.5], end: [5, 7.7, -10.5] }, { start: [5, 7.7, -10.5], end: [15, 7.7, -3.5] },
  { start: [-15, 7.7, 3.5], end: [-5, 7.7, 10.5] }, { start: [-5, 7.7, 10.5], end: [5, 7.7, 3.5] }, { start: [5, 7.7, 3.5], end: [15, 7.7, 10.5] },
];

function Hall({ showLabels, isAdmin, onAddSpot }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[44, 32]} />
        <meshStandardMaterial color="#12283f" roughness={0.85} />
      </mesh>
      <Box p={[0, 0.01, 2.5]} s={[2.6, 0.02, 23]} c="#1d4f7a" />
      <Box p={[0, 0.02, 14.8]} s={[4.6, 0.04, 1.8]} c="#ff7a6b" />

      <Wall p={[0, 4.2, -16]} s={[44, 8.4, 0.3]} />
      <Wall p={[-22, 4.2, 0]} s={[0.3, 8.4, 32]} />
      <Wall p={[22, 4.2, 0]} s={[0.3, 8.4, 32]} />
      <Wall p={[-12.25, 4.2, 16]} s={[19.5, 8.4, 0.3]} />
      <Wall p={[12.25, 4.2, 16]} s={[19.5, 8.4, 0.3]} />
      <Wall p={[0, 6.45, 16]} s={[5, 3.9, 0.3]} />
      <Box p={[-2.5, 2.25, 16]} s={[0.3, 4.5, 0.4]} c="#ffa24a" e="#ffa24a" ei={0.35} />
      <Box p={[2.5, 2.25, 16]} s={[0.3, 4.5, 0.4]} c="#ffa24a" e="#ffa24a" ei={0.35} />

      <Box p={[0, 0.45, -13.0]} s={[16, 0.9, 5.5]} c="#0a2236" />
      <Box p={[0, 0.93, -10.25]} s={[16, 0.06, 0.12]} c="#ffa24a" e="#ffa24a" />
      <Box p={[0, 0.22, -9.75]} s={[4.5, 0.44, 1.0]} c="#0f2d48" />
      <FlowerPlanter p={[-5.2, 0, -9.9]} width={5.2} />
      <FlowerPlanter p={[5.2, 0, -9.9]} width={5.2} />
      <NightLight p={[0, 6.4, -8]} power={34} distance={20} />

      <LEDScreen p={[0, 4.2, -15.6]} />
      <Box p={[0, 4.2, -15.52]} s={[12.9, 5.8, 0.1]} c="#14304b" />

      <Box p={[-4.2, 1.5, -12.3]} s={[1.1, 1.2, 0.85]} c="#ffa24a" />
      <Cyl p={[-4.2, 2.4, -12.3]} r={0.03} h={0.8} c="#cccccc" />

      <Box p={[0, 1.45, -12.0]} s={[5.4, 0.1, 1.1]} c="#e8f4ff" />
      <Box p={[-2.4, 1.15, -12.0]} s={[0.1, 0.5, 0.9]} c="#1a2b3d" />
      <Box p={[2.4, 1.15, -12.0]} s={[0.1, 0.5, 0.9]} c="#1a2b3d" />
      {[-1.9, -0.65, 0.65, 1.9].map((x) => (
        <Chair key={x} p={[x, 0.9, -13.3]} ry={Math.PI} seat="#ff7a6b" back="#ffa24a" />
      ))}

      {[-1, 1].map((s) => (
        <group key={s}>
          <Box p={[s * 8.8, 1.9, -13.2]} s={[1.2, 2.0, 1.1]} c="#101820" />
          <Box p={[s * 8.8, 3.3, -13.2]} s={[1.1, 0.9, 1.0]} c="#101820" />
          <Cyl p={[s * 8.8, 1.2, -12.62]} r={0.3} h={0.05} c="#2b3b4e" />
        </group>
      ))}

      <Avatar p={[-4.2, 0.9, -12.85]} ry={0} shirt="#7aa2ff" role="speaker" phase={0.2} />

      <Seats />
      {AUDIENCE.map((a, i) => (
        <SeatedPerson key={i} p={[a.x, -0.07, a.z + 0.12]} shirt={a.shirt} hair={a.hair} skin={a.skin} phase={a.phase} />
      ))}

      {[-13.5, 13.5].map((x) => [-8.5, -4.0, 0.5].map((z) => <RoundTable key={`${x}${z}`} p={[x, 0, z]} />))}

      <Avatar p={[-11.8, 0, -4.0]} ry={-Math.PI / 2} shirt="#ffa24a" holding="drink" phase={0.5} />
      <Avatar p={[11.8, 0, -4.2]} ry={Math.PI / 2} shirt="#5ce1e6" holding="drink" phase={1.9} />
      <Avatar p={[12.2, 0, -3.2]} ry={Math.PI * 0.75} shirt="#ff7a6b" phase={2.4} />

      <Box p={[-11.5, 0.55, 13.8]} s={[6.2, 1.1, 1.1]} c="#0a2236" />
      <Box p={[-11.5, 1.13, 13.8]} s={[6.4, 0.06, 1.3]} c="#ffa24a" e="#ffa24a" ei={0.4} />
      <Box p={[-11.5, 1.65, 15.6]} s={[6.2, 3.3, 0.3]} c="#14304b" e="#2b6cff" ei={0.18} />
      {Array.from({ length: 10 }).map((_, i) => {
        const col = ["#5ce1e6", "#ffa24a", "#ff7a6b", "#7aa2ff"][i % 4];
        return <Cyl key={i} p={[-14.2 + i * 0.6, 2.15, 15.35]} r={0.08} h={0.46} c={col} e={col} ei={0.35} />;
      })}
      {[-13.8, -12.6, -11.4, -10.2, -9.0].map((x) => (
        <Cyl key={x} p={[x, 0.38, 12.6]} r={0.22} h={0.76} c="#ff7a6b" />
      ))}
      <NightLight p={[-11.5, 3.6, 13]} power={24} distance={13} />

      <Avatar p={[-12.8, 0, 14.7]} ry={Math.PI} shirt="#101820" role="bartender" phase={0.1} />
      <Avatar p={[-10.2, 0, 14.7]} ry={Math.PI} shirt="#101820" role="bartender" phase={1.6} />
      <Avatar p={[-13.2, 0, 11.7]} ry={0} shirt="#5ce1e6" holding="drink" phase={0.9} />
      <Avatar p={[-11.4, 0, 11.6]} ry={0.25} shirt="#ff7a6b" holding="drink" phase={2.1} />
      <Avatar p={[-9.5, 0, 11.8]} ry={-0.3} shirt="#7aa2ff" holding="drink" phase={1.3} />

      <CateringSection />
      <WashroomSection />

      <Box p={[5.6, 0.55, 14.0]} s={[2.6, 1.1, 0.95]} c="#ffa24a" />
      <Box p={[8.8, 0.55, 14.0]} s={[2.6, 1.1, 0.95]} c="#ffa24a" />
      <Box p={[3.8, 1.15, 14.6]} s={[0.85, 2.3, 0.05]} c="#5ce1e6" e="#5ce1e6" ei={0.25} />
      <Box p={[10.6, 1.15, 14.6]} s={[0.85, 2.3, 0.05]} c="#7aa2ff" e="#7aa2ff" ei={0.25} />
      <Avatar p={[5.6, 0, 14.8]} ry={Math.PI} shirt="#101820" role="staff" phase={0.6} lanyard />
      <Avatar p={[5.6, 0, 12.9]} ry={0} shirt="#ffa24a" phase={2.5} />
      <NightLight p={[7, 3.8, 13]} power={20} distance={11} />

      <Walker route={ROUTE_A} speed={0.03} offset={0} shirt="#ff9ec7" hair="#2c1e16" holding="drink" lanyard />
      <Walker route={ROUTE_A} speed={0.024} offset={1.2} shirt="#7aa2ff" hair="#7a3b1d" skin="#c68863" phase={2} lanyard />
      <Walker route={ROUTE_B} speed={0.028} offset={0.5} shirt="#e8f4ff" hair="#141b24" skin="#8d5a3b" lanyard />

      {[[-20.8, -14.8], [20.8, -14.8], [-20.8, 14.8], [12.8, 14.8], [-10.5, -10.5], [10.5, -10.5], [-19.5, -10.5], [19.5, -10.5]].map(([x, z]) => (
        <Plant key={`${x}${z}`} p={[x, 0, z]} />
      ))}

      {[[-3.2, 14.6], [3.2, 14.6], [-2.0, 8.5], [2.0, 8.5], [-2.0, -8.5], [2.0, -8.5]].map(([x, z]) => (
        <AisleFlowerStand key={`ped-${x}-${z}`} p={[x, 0, z]} />
      ))}

      {[-12, -4, 4, 12].map((z) => (
        <React.Fragment key={`sconce-${z}`}>
          <WallSconce p={[-21.8, 3.6, z]} ry={Math.PI / 2} />
          <WallSconce p={[21.8, 3.6, z]} ry={-Math.PI / 2} />
        </React.Fragment>
      ))}

      {[-10.5, -3.5, 3.5, 10.5].map((z) => <Box key={z} p={[0, 7.8, z]} s={[41, 0.22, 0.22]} c="#2b3b4e" />)}
      {[-15, -5, 5, 15].map((x) => <Box key={x} p={[x, 7.8, 0]} s={[0.22, 0.22, 29]} c="#2b3b4e" />)}
      <FairyLights strands={FAIRY} />
      {[-11, -5.5, 0, 5.5, 11].map((x) => (
        <mesh key={x} position={[x, 7.5, -10.5]}>
          <cylinderGeometry args={[0.28, 0.28, 0.42, 20]} />
          <GlowMat color="#ffe9c4" base={1.6} day={0.5} />
        </mesh>
      ))}
      <Box p={[-10.2, 5.8, -15.45]} s={[2.2, 4.4, 0.05]} c="#ffa24a" e="#ffa24a" ei={0.3} />
      <Box p={[10.2, 5.8, -15.45]} s={[2.2, 4.4, 0.05]} c="#12b8c4" e="#12b8c4" ei={0.3} />

      {showLabels &&
        LABELS.map((l) => (
          <Label
            key={l.t + l.p.join(",")}
            {...l}
            canAdd={Boolean(isAdmin && l.quiz)}
            onAdd={onAddSpot}
          />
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

const inRect = (x, z, x1, x2, z1, z2) => x >= x1 && x <= x2 && z >= z1 && z <= z2;

const isBlockedEventHall = (x, z) => {
  const door = Math.abs(x) < 2.2;
  if (inRect(x, z, -22.2, 22.2, 15.85, 16.15) && !door) return true;
  if (inRect(x, z, -22.2, 22.2, -16.15, -15.85)) return true;
  if (inRect(x, z, -22.15, -21.85, -16.2, 16.2)) return true;
  if (inRect(x, z, 21.85, 22.15, -16.2, 16.2)) return true;
  if (inRect(x, z, -8.2, 8.2, -15.9, -10.1)) return true;
  if (inRect(x, z, -21.5, -14.0, -1.5, 10.5)) return true;
  if (inRect(x, z, 14.0, 21.9, 1.0, 15.5)) return true;
  return false;
};

const VIEW_BUTTONS = [
  ["overview", "Overview"],
  ["top", "Top view"],
  ["stage", "Stage"],
  ["seat", "Seat view"],
  ["catering", "Catering"],
  ["washrooms", "Washrooms"],
  ["outside", "Outside"],
  ["forest", "Forest"],
  ["city", "City"],
];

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

export default function EventHall({ space }) {
  const navigate = useNavigate();
  const api = useRef(null);
  const mix = useRef(0);
  const [night, setNight] = useState(false);
  const [labels, setLabels] = useState(true);
  const [activeView, setActiveView] = useState("overview");
  const [walk, setWalk] = useState(Boolean(space));

  const spaceKey = space?._id || space?.id || space?.code || "default";
  const userId = (() => {
  try {
    const part = localStorage.getItem("token").split(".")[1];
    const p = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return p.id || p._id || p.userId || p.sub || "guest";
  } catch {
    return "guest";
  }
})();
const storageKey = `metastorm_quiz_results_${spaceKey}_${userId}`;

  const playerRef = useRef({ x: 0, z: 12 });
  const quiz = useProximityQuiz(space?._id || space?.id || space?.code, playerRef, walk);

  const emptyForm = { question: "", options: ["", "", "", ""], correct: 0, correctText: "" };
  const [addSpot, setAddSpot] = useState(null);
  const [spotForm, setSpotForm] = useState(emptyForm);
  const [spotMsg, setSpotMsg] = useState("");

  const [results, setResults] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : { score: 0, total: 0, history: [], ended: false };
    } catch {
      return { score: 0, total: 0, history: [], ended: false };
    }
  });
  const [showResults, setShowResults] = useState(false);

  // A "round" is every question not closed by an earlier End Quiz / Reset.
  const zones = quiz.zones || [];
  const doneIds = results.done || [];
  const roundZones = zones.filter((q) => !doneIds.includes(q._id));
  const totalTeacherQuestions = results.ended ? results.size || 0 : roundZones.length;

  const found = useNearQuestion(quiz, roundZones, results);

  // A new question placed after the quiz ended starts a fresh round.
  useEffect(() => {
    if (!results.ended) return;
    const seen = results.seen || results.history.map((h) => h.id);
    if ((quiz.zones || []).some((q) => !seen.includes(q._id))) {
      setResults({ score: 0, total: 0, history: [], ended: false, done: seen });
      setShowResults(false);
    }
  }, [quiz.zones, results]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(results));
    } catch {}
  }, [results, storageKey]);

  const recordAnswer = (zone, selectedIdx, serverCorrect) => {
    if (results.ended) return;
    const qId = zone._id || zone.id || zone.question;
    if (results.history.some((h) => h.id === qId)) return;

    const correctIdx = typeof zone.correct === "number"
      ? zone.correct
      : zone.options?.findIndex(
          (o) => o.trim().toLowerCase() === String(zone.correctAnswer || "").trim().toLowerCase()
        );

    const isCorrect = typeof serverCorrect === "boolean" ? serverCorrect : selectedIdx === correctIdx;
    setResults((prev) => ({
      ...prev,
      score: prev.score + (isCorrect ? 1 : 0),
      total: prev.total + 1,
      history: [
        ...prev.history,
        {
          id: qId,
          question: zone.question,
          selected: zone.options?.[selectedIdx] ?? String(selectedIdx + 1),
          correct: correctIdx >= 0 ? zone.options?.[correctIdx] : (isCorrect ? zone.options?.[selectedIdx] : "—"),
          isCorrect,
        },
      ],
    }));
  };

  const handleEndQuiz = () => {
    setResults((prev) => ({
      ...prev,
      ended: true,
      seen: zones.map((q) => q._id),
      size: roundZones.length,
    }));
    setShowResults(true);
  };

  const resetResults = () => {
    // stays ended, so circles stay hidden and nothing can be retried
    const ids = zones.map((q) => q._id);
    setResults({ score: 0, total: 0, history: [], ended: true, cleared: true, seen: ids, done: ids, size: 0 });
    setShowResults(false);
  };

  const saveSpotQuiz = async () => {
    if (!addSpot) return;
    const trimmedOptions = spotForm.options.map((o) => o.trim());
    if (!spotForm.question.trim() || trimmedOptions.some((o) => !o)) {
      return setSpotMsg("Fill the question and all 4 options.");
    }

    let resolvedCorrect = spotForm.correct;
    const rawCorrect = spotForm.correctText.trim();
    if (rawCorrect) {
      const num = Number(rawCorrect);
      if (Number.isInteger(num) && num >= 1 && num <= 4) {
        resolvedCorrect = num - 1;
      } else {
        const matchIdx = trimmedOptions.findIndex(
          (o) => o.toLowerCase() === rawCorrect.toLowerCase()
        );
        if (matchIdx === -1) {
          return setSpotMsg("Correct option must match one of the 4 options or be 1–4.");
        }
        resolvedCorrect = matchIdx;
      }
    }

    try {
      await quiz.add({
        question: spotForm.question.trim(),
        options: trimmedOptions,
        correct: resolvedCorrect,
        correctAnswer: trimmedOptions[resolvedCorrect],
        x: addSpot.p[0],
        z: addSpot.p[2],
      });
      setSpotForm(emptyForm);
      setSpotMsg("Quiz placed ✔");
      setTimeout(() => {
        setAddSpot(null);
        setSpotMsg("");
      }, 600);
    } catch (e) {
      setSpotMsg(e.message);
    }
  };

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

  const denominator = totalTeacherQuestions > 0 ? totalTeacherQuestions : results.total;
  const pct = denominator > 0 ? Math.round((results.score / denominator) * 100) : 0;

  return (
    <div style={{ position: "relative", width: "100%", height: "100vh", background: night ? "#050b1c" : "#8ecbff", overflow: "hidden", touchAction: "none", transition: "background .6s" }}>
      <Canvas shadows dpr={[1, 2]} style={{ width: "100%", height: "100%", display: "block", cursor: walk ? "default" : "grab" }} camera={{ position: VIEWS.overview.pos, fov: 50, near: 0.1, far: 600 }}>
        <color attach="background" args={["#8ecbff"]} />
        <fog attach="fog" args={["#8ecbff", 120, 340]} />

        <SkyCtx.Provider value={mix}>
          <DayNight night={night} mix={mix} />
          <Spot from={[-7, 7.6, -6]} to={[-2.5, 1, -13]} day={50} night={180} />
          <Spot from={[7, 7.6, -6]} to={[2.5, 1, -13]} color="#bfe3ff" day={50} night={180} />
          <Hall
            showLabels={labels}
            isAdmin={quiz.isAdmin}
            onAddSpot={(spot) => {
              setSpotMsg("");
              setSpotForm(emptyForm);
              setAddSpot(spot);
            }}
          />
          <Outside />
          <Clouds />
          <SkyBodies />
        </SkyCtx.Provider>

        <OrbitControls
          makeDefault enabled={!walk} enableRotate enablePan enableZoom enableDamping
          dampingFactor={0.08} rotateSpeed={0.85} panSpeed={0.9} zoomSpeed={0.9}
          minDistance={MIN_DIST} maxDistance={MAX_DIST} maxPolarAngle={Math.PI / 2 - 0.03}
          touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
        />
        <Rig apiRef={api} />
        <QuizMarkers zones={roundZones} results={results} />

        <AvatarController
          enabled={walk}
          roomId={space?.id || space?.code}
          spawn={{ x: 0, y: 0, z: 12 }}
          scale={0.5}
          speed={10}
          bounds={{ minX: -120, maxX: 120, minZ: -110, maxZ: 140 }}
          isBlocked={isBlockedEventHall}
          onMove={(x, z) => { playerRef.current = { x, z }; }}
        />
      </Canvas>

      <div style={{ position: "absolute", top: 116, right: 14, zIndex: 35, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, maxWidth: "min(320px, calc(100vw - 28px))", boxSizing: "border-box", pointerEvents: "auto" }}>
        <div style={{ ...panelStyle, padding: "6px 10px", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", justifyContent: "flex-end", boxSizing: "border-box" }}>
          <span style={{ fontWeight: 700, fontSize: 12 }}>
            Score: {results.score}/{denominator}
          </span>
          <button style={gelBtn(showResults)} onClick={() => setShowResults((s) => !s)}>
            {showResults ? "Hide Results" : "Results"}
          </button>
          {!results.ended && (
            <button style={gelBtn(false, true)} onClick={handleEndQuiz}>
              End Quiz
            </button>
          )}
        </div>

        {/* always mounted so the admin can add questions after ending */}
        <QuizHud
          quiz={{
            ...quiz,
            near: results.ended ? undefined : found,
          }}
          onAnswer={recordAnswer}
          results={results}
        />

        {showResults && (
          <div style={{ ...panelStyle, width: 280, maxWidth: "100%", maxHeight: 280, overflowY: "auto", padding: 12, display: "grid", gap: 6, boxSizing: "border-box" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>{results.ended ? "Final Quiz Score" : "Quiz Progress"}</strong>
              <button style={gelBtn(false, true)} onClick={resetResults}>Reset</button>
            </div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              {results.score} / {denominator} ({pct}%)
            </div>
            <ResultScreenshot results={results} total={denominator} />
            <div style={{ fontSize: 11, color: y2k.inkSoft }}>
              Attempted: {results.total} of {denominator} questions set by teacher
            </div>
            {results.history.length === 0 ? (
              <div style={{ fontSize: 12, color: y2k.inkSoft }}>
                No questions attempted yet.
              </div>
            ) : (
              results.history.map((h, i) => (
                <div key={h.id} style={{ borderTop: "1px solid rgba(15,74,138,0.2)", paddingTop: 5, fontSize: 11 }}>
                  <div style={{ fontWeight: 700 }}>
                    {i + 1}. {h.question} {h.isCorrect ? "✅" : "❌"}
                  </div>
                  <div>Your answer: {h.selected}</div>
                  {!h.isCorrect && <div>Correct: {h.correct}</div>}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {addSpot && (
        <div
          onKeyDown={(e) => e.stopPropagation()}
          onKeyUp={(e) => e.stopPropagation()}
          style={{ ...panelStyle, position: "absolute", top: 90, left: "50%", transform: "translateX(-50%)", width: 310, padding: 12, zIndex: 40, display: "grid", gap: 6, pointerEvents: "auto" }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong>Add quiz at {addSpot.t}</strong>
            <button style={gelBtn(false, true)} onClick={() => setAddSpot(null)}>✕</button>
          </div>
          <input
            placeholder="Question"
            value={spotForm.question}
            onChange={(e) => setSpotForm({ ...spotForm, question: e.target.value })}
          />
          {spotForm.options.map((o, i) => (
            <label key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                type="radio"
                checked={spotForm.correct === i}
                onChange={() => setSpotForm({ ...spotForm, correct: i, correctText: o })}
              />
              <input
                style={{ flex: 1 }}
                placeholder={`Option ${i + 1}`}
                value={o}
                onChange={(e) => {
                  const nextOptions = spotForm.options.map((old, j) => (j === i ? e.target.value : old));
                  setSpotForm({
                    ...spotForm,
                    options: nextOptions,
                    correctText: spotForm.correct === i ? e.target.value : spotForm.correctText,
                  });
                }}
              />
            </label>
          ))}
          <input
            placeholder="Correct option (exact text or 1-4)"
            value={spotForm.correctText}
            onChange={(e) => setSpotForm({ ...spotForm, correctText: e.target.value })}
          />
          <button style={gelBtn(true)} onClick={saveSpotQuiz}>Place quiz here</button>
          {spotMsg && <span>{spotMsg}</span>}
        </div>
      )}

      <div style={{ ...panelStyle, position: "absolute", top: 14, left: 14, overflow: "hidden", maxWidth: "calc(100% - 260px)", pointerEvents: "none", userSelect: "none" }}>
        <div style={{ padding: "5px 12px", background: y2k.titlebar, borderBottom: `1px solid ${y2k.border}`, boxShadow: "inset 0 1px 0 rgba(255,255,255,.8)", color: "#fff", textShadow: "0 -1px 0 rgba(0,40,90,.7)", fontFamily: y2k.display, fontWeight: 700, fontSize: 14 }}>
          Grand Event &amp; Conference Hall
        </div>
        <div style={{ padding: "6px 12px", fontSize: 12, color: y2k.inkSoft }}>
          {walk
            ? "W A S D to move · Space to jump · drag to look around"
            : "Drag to rotate · right-drag to pan · scroll or pinch to zoom"}
        </div>
      </div>

      <div style={{ position: "absolute", top: 14, right: 14, display: "flex", alignItems: "center", gap: 6 }}>
        <div role="group" aria-label="Time of day" style={{ ...panelStyle, display: "flex", gap: 5, padding: 5, borderRadius: 6 }}>
          <button style={gelBtn(!night)} aria-pressed={!night} onClick={() => setNight(false)}>☀ Day</button>
          <button style={gelBtn(night)} aria-pressed={night} onClick={() => setNight(true)}>🌙 Night</button>
        </div>
        <div style={{ ...panelStyle, display: "flex", padding: 5, borderRadius: 6 }}>
          <button style={gelBtn(false, true)} onClick={exitSpace}>Exit Space</button>
        </div>
      </div>

      <div style={{ ...panelStyle, position: "absolute", bottom: 14, left: "50%", transform: "translateX(-50%)", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 5, padding: 6, borderRadius: 8, maxWidth: "calc(100% - 24px)", pointerEvents: "none" }}>
        <button style={gelBtn(walk)} aria-pressed={walk} onClick={toggleWalk}>🚶 Walk mode</button>
        <button style={gelBtn(false)} onClick={() => handleZoom(1.35)} aria-label="Zoom out">−</button>
        <button style={gelBtn(false)} onClick={() => handleZoom(0.72)} aria-label="Zoom in">+</button>
        {VIEW_BUTTONS.map(([id, text]) => (
          <button key={id} style={gelBtn(activeView === id)} onClick={() => handleGo(id)}>{text}</button>
        ))}
        <button style={gelBtn(labels)} aria-pressed={labels} onClick={() => setLabels((l) => !l)}>Labels</button>
      </div>
    </div>
  );
}