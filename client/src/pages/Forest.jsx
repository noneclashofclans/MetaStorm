import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html, Instances, Instance, Stars } from "@react-three/drei";
import { useNavigate } from "react-router-dom";
import { AvatarController } from "../components/AvatarPlayer";
import { spacePath } from "../utils/spaceMaps";
import { useProximityQuiz, QuizMarkers, QuizHud, ResultScreenshot } from "../components/ProximityQuiz";

const MIN_DIST = 4;
const MAX_DIST = 120;

const SkyCtx = createContext({ current: 0 });

/* ---------- 2000s Y2K design tokens (matching SpaceComms & Dashboard) ---------- */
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

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const heightAt = (x, z) => {
  const r = Math.hypot(x, z);
  const flat = THREE.MathUtils.smoothstep(r, 15, 32);
  const hills =
    Math.sin(x * 0.12) * Math.cos(z * 0.1) * 1.4 + Math.sin(x * 0.05 + z * 0.06) * 1.8 + Math.sin(x * 0.23 - z * 0.19) * 0.35;
  const rim = THREE.MathUtils.smoothstep(r, 30, 56) * 9;
  return flat * (hills + 1.2) + rim;
};

const PATH = new THREE.CatmullRomCurve3(
  [[4, 38], [2, 28], [-3, 20], [-4, 13], [1, 7.5], [6, 2], [9, -3.5], [11.2, -7.6]].map(([x, z]) => new THREE.Vector3(x, 0, z))
);
const PATH_PTS = Array.from({ length: 121 }, (_, i) => PATH.getPointAt(i / 120));
const nearPath = (x, z, d) => PATH_PTS.some((p) => Math.hypot(p.x - x, p.z - z) < d);

const CAMP = [0, 0];
const POND = [-14, -6];
const CABIN = [14, -10];
const DEER = [-20, 16];
const dist = (x, z, c) => Math.hypot(x - c[0], z - c[1]);
const blocked = (x, z, pad = 0, camp = true) =>
  (camp && dist(x, z, CAMP) < 11 + pad) ||
  dist(x, z, POND) < 8.5 + pad ||
  dist(x, z, CABIN) < 7.5 + pad ||
  dist(x, z, DEER) < 3.5 + pad ||
  nearPath(x, z, 3 + pad);

const BLOSSOMS = ["#ff7a6b", "#ffa24a", "#e8f4ff", "#ff9ec7", "#ffd84d", "#7aa2ff"];

const FOREST = (() => {
  const rand = mulberry32(11);
  const trees = [], rocks = [], bushes = [], flowers = [], shrooms = [];
  let tries = 0;
  while (trees.length < 150 && tries++ < 5000) {
    const a = rand() * Math.PI * 2;
    const r = 8 + Math.sqrt(rand()) * 44;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (blocked(x, z, 1.5) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.4)) continue;
    trees.push({ x, z, y: heightAt(x, z), s: 0.8 + rand() * 0.9, kind: rand() < 0.62 ? "pine" : "oak", hue: rand() });
  }
  tries = 0;
  while (rocks.length < 34 && tries++ < 2000) {
    const a = rand() * Math.PI * 2, r = 10 + rand() * 42;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (blocked(x, z, 0.5)) continue;
    rocks.push({ x, z, y: heightAt(x, z), s: 0.35 + rand() * 1.0, rot: [rand() * 3, rand() * 3, 0], g: 0.38 + rand() * 0.2 });
  }
  tries = 0;
  while (bushes.length < 55 && tries++ < 3000) {
    const a = rand() * Math.PI * 2, r = 9 + rand() * 40;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (blocked(x, z, 0.5)) continue;
    bushes.push({ x, z, y: heightAt(x, z), s: 0.4 + rand() * 0.5, hue: rand() });
  }
  tries = 0;
  while (flowers.length < 170 && tries++ < 4000) {
    const a = rand() * Math.PI * 2, r = 6 + rand() * 12;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (blocked(x, z, 0, false) || Math.hypot(x, z) < 5 || nearPath(x, z, 1.8)) continue;
    flowers.push({ x, z, y: heightAt(x, z) + 0.18, c: BLOSSOMS[Math.floor(rand() * BLOSSOMS.length)] });
  }
  [[-18, -4], [18, 8], [-8, -16], [10, 16], [-24, 8]].forEach(([cx, cz]) => {
    for (let k = 0; k < 4; k++) {
      const x = cx + (rand() - 0.5) * 1.6, z = cz + (rand() - 0.5) * 1.6;
      shrooms.push({ x, z, y: heightAt(x, z), s: 0.7 + rand() * 0.6 });
    }
  });
  return { trees, rocks, bushes, flowers, shrooms };
})();

function Box({ p, s, c, e, ei = 0.8, rotation = [0, 0, 0], ...rest }) {
  return (
    <mesh position={p} rotation={rotation} castShadow receiveShadow {...rest}>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={0.8} emissive={e || "#000000"} emissiveIntensity={e ? ei : 0} />
    </mesh>
  );
}

function Cyl({ p, r, h, c, e, ei = 0.8, rotation = [0, 0, 0] }) {
  return (
    <mesh position={p} rotation={rotation} castShadow receiveShadow>
      <cylinderGeometry args={[r, r, h, 16]} />
      <meshStandardMaterial color={c} roughness={0.8} emissive={e || "#000000"} emissiveIntensity={e ? ei : 0} />
    </mesh>
  );
}

function GlowMat({ color, base = 1, ...rest }) {
  const ref = useRef(null);
  const mix = useContext(SkyCtx);
  useFrame(() => {
    if (ref.current) ref.current.emissiveIntensity = base * (0.06 + mix.current * 0.94);
  });
  return <meshStandardMaterial ref={ref} color={color} emissive={color} emissiveIntensity={0} {...rest} />;
}

function NightLight({ p, color = "#ffb866", power = 12, distance = 12 }) {
  const ref = useRef(null);
  const mix = useContext(SkyCtx);
  useFrame(() => {
    if (ref.current) ref.current.intensity = mix.current * power;
  });
  return <pointLight ref={ref} position={p} color={color} intensity={0} distance={distance} decay={2} />;
}

function Avatar({ p, ry = 0, shirt = "#5ce1e6", pants = "#1a2b3d", skin = "#f4c29f", hair = "#1b2432", holding = null, walk = false, backpack = false, phase = 0 }) {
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
      if (rArm.current) rArm.current.rotation.x = s * 0.8;
    } else {
      if (rArm.current) rArm.current.rotation.x = holding ? -0.65 + Math.sin(t * 1.8) * 0.08 : Math.sin(t * 1.6) * 0.08;
      if (lArm.current) lArm.current.rotation.x = -Math.sin(t * 1.6) * 0.08;
    }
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
        {backpack && <Box p={[0, 1.15, -0.22]} s={[0.34, 0.5, 0.2]} c="#ffa24a" />}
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
          {holding === "mug" && <Cyl p={[0, -0.5, 0.12]} r={0.05} h={0.11} c="#ffa24a" e="#ffa24a" ei={0.4} />}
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
      {holding === "stick" && (
        <group>
          <Cyl p={[0.24, 0.98, -0.95]} r={0.01} h={1.3} c="#6b4423" rotation={[Math.PI / 2.2, 0, 0]} />
          <mesh position={[0.24, 0.76, -1.55]}>
            <sphereGeometry args={[0.05, 10, 10]} />
            <meshStandardMaterial color="#fff3d6" emissive="#ffa24a" emissiveIntensity={0.5} />
          </mesh>
        </group>
      )}
      {holding === "mug" && <Cyl p={[0.22, 0.78, -0.55]} r={0.05} h={0.11} c="#ffa24a" e="#ffa24a" ei={0.4} />}
    </group>
  );
}

function Hiker() {
  const ref = useRef(null);
  useFrame(({ clock }) => {
    const raw = (clock.getElapsedTime() * 0.03) % 2;
    const u = raw < 1 ? raw : 2 - raw;
    const dir = raw < 1 ? 1 : -1;
    const pt = PATH.getPointAt(u);
    const tan = PATH.getTangentAt(u).multiplyScalar(dir);
    if (ref.current) {
      ref.current.position.set(pt.x, heightAt(pt.x, pt.z) + 0.04, pt.z);
      ref.current.rotation.y = Math.atan2(tan.x, tan.z);
    }
  });
  return (
    <group ref={ref}>
      <Avatar walk backpack shirt="#ff7a6b" hair="#7a3b1d" />
    </group>
  );
}

function Terrain() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(120, 120, 120, 120);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const dark = new THREE.Color("#2d6a3a"), light = new THREE.Color("#58a24c"), rock = new THREE.Color("#6d7a72");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const h = heightAt(x, -y);
      pos.setZ(i, h);
      const n = (Math.sin(x * 1.7) * Math.cos(y * 1.3) + 1) / 2;
      c.copy(dark).lerp(light, n * 0.6 + THREE.MathUtils.clamp(h / 5, 0, 0.4));
      if (h > 6) c.lerp(rock, THREE.MathUtils.clamp((h - 6) / 6, 0, 1));
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <meshStandardMaterial vertexColors flatShading roughness={1} />
      </mesh>
      <mesh position={[0, -4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[400, 32]} />
        <meshStandardMaterial color="#244d2c" roughness={1} />
      </mesh>
    </group>
  );
}

function Foliage() {
  const { trunks, cones, blobs } = useMemo(() => {
    const trunks = [], cones = [], blobs = [];
    const g1 = new THREE.Color("#1f6b3f"), g2 = new THREE.Color("#33964c");
    const o1 = new THREE.Color("#3f9a4a"), o2 = new THREE.Color("#7ac24f");
    FOREST.trees.forEach((t) => {
      const s = t.s;
      if (t.kind === "pine") {
        trunks.push({ p: [t.x, t.y + 0.7 * s, t.z], s: [0.2 * s, 1.4 * s, 0.2 * s] });
        [[1.2, 1.6, 1.8], [2.2, 1.25, 1.7], [3.1, 0.85, 1.6]].forEach(([base, r, h], k) =>
          cones.push({ p: [t.x, t.y + (base + h / 2) * s, t.z], s: [r * s, h * s, r * s], c: new THREE.Color().lerpColors(g1, g2, (t.hue + k * 0.15) % 1) })
        );
      } else {
        trunks.push({ p: [t.x, t.y + 1.0 * s, t.z], s: [0.28 * s, 2.0 * s, 0.28 * s] });
        [[0, 2.8, 0, 1.7], [0.9, 2.4, 0.3, 1.3], [-0.8, 2.5, -0.4, 1.2]].forEach(([ox, oy, oz, r], k) =>
          blobs.push({ p: [t.x + ox * s, t.y + oy * s, t.z + oz * s], s: r * s, c: new THREE.Color().lerpColors(o1, o2, (t.hue + k * 0.2) % 1) })
        );
      }
    });
    return { trunks, cones, blobs };
  }, []);

  return (
    <group>
      <Instances limit={trunks.length} castShadow receiveShadow>
        <cylinderGeometry args={[1, 1.3, 1, 7]} />
        <meshStandardMaterial color="#5a3a22" roughness={1} flatShading />
        {trunks.map((it, i) => <Instance key={i} position={it.p} scale={it.s} />)}
      </Instances>
      <Instances limit={cones.length} castShadow receiveShadow>
        <coneGeometry args={[1, 1, 7]} />
        <meshStandardMaterial roughness={0.9} flatShading />
        {cones.map((it, i) => <Instance key={i} position={it.p} scale={it.s} color={it.c} />)}
      </Instances>
      <Instances limit={blobs.length} castShadow receiveShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.9} flatShading />
        {blobs.map((it, i) => <Instance key={i} position={it.p} scale={it.s} color={it.c} />)}
      </Instances>
    </group>
  );
}

function Scatter() {
  const rocks = useMemo(() => FOREST.rocks.map((r) => ({ ...r, c: new THREE.Color().setScalar(r.g) })), []);
  const bushes = useMemo(() => {
    const a = new THREE.Color("#2b7a3e"), b = new THREE.Color("#5fb04c");
    return FOREST.bushes.map((r) => ({ ...r, c: new THREE.Color().lerpColors(a, b, r.hue) }));
  }, []);
  const flowers = useMemo(() => FOREST.flowers.map((f) => ({ ...f, c: new THREE.Color(f.c) })), []);
  return (
    <group>
      <Instances limit={rocks.length} castShadow receiveShadow>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={1} flatShading />
        {rocks.map((r, i) => <Instance key={i} position={[r.x, r.y + r.s * 0.3, r.z]} scale={[r.s * 1.2, r.s * 0.8, r.s]} rotation={r.rot} color={r.c} />)}
      </Instances>
      <Instances limit={bushes.length} castShadow receiveShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={1} flatShading />
        {bushes.map((b, i) => <Instance key={i} position={[b.x, b.y + b.s * 0.55, b.z]} scale={[b.s * 1.3, b.s * 0.9, b.s * 1.3]} color={b.c} />)}
      </Instances>
      <Instances limit={flowers.length}>
        <sphereGeometry args={[0.09, 6, 6]} />
        <meshStandardMaterial roughness={0.6} />
        {flowers.map((f, i) => <Instance key={i} position={[f.x, f.y, f.z]} color={f.c} />)}
      </Instances>
      <Instances limit={FOREST.shrooms.length}>
        <cylinderGeometry args={[0.05, 0.07, 0.3, 8]} />
        <meshStandardMaterial color="#e8f4ff" roughness={0.8} />
        {FOREST.shrooms.map((m, i) => <Instance key={i} position={[m.x, m.y + 0.15 * m.s, m.z]} scale={m.s} />)}
      </Instances>
      <Instances limit={FOREST.shrooms.length}>
        <sphereGeometry args={[0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#ff5a4a" roughness={0.7} />
        {FOREST.shrooms.map((m, i) => <Instance key={i} position={[m.x, m.y + 0.3 * m.s, m.z]} scale={m.s} />)}
      </Instances>
    </group>
  );
}

function Trail() {
  const slabs = useMemo(
    () =>
      Array.from({ length: 100 }, (_, i) => {
        const u = i / 99;
        const pt = PATH.getPointAt(u), tan = PATH.getTangentAt(u);
        return { p: [pt.x, heightAt(pt.x, pt.z) + 0.03, pt.z], ry: Math.atan2(tan.x, tan.z), c: new THREE.Color().setHSL(0.09, 0.35, 0.34 + (i % 5) * 0.012) };
      }),
    []
  );
  return (
    <Instances limit={slabs.length} receiveShadow>
      <boxGeometry args={[2.4, 0.06, 1.0]} />
      <meshStandardMaterial roughness={1} />
      {slabs.map((s, i) => <Instance key={i} position={s.p} rotation={[0, s.ry, 0]} color={s.c} />)}
    </Instances>
  );
}

function LanternPost({ u, side = 1.7 }) {
  const { pos } = useMemo(() => {
    const pt = PATH.getPointAt(u), tan = PATH.getTangentAt(u);
    const x = pt.x + tan.z * side, z = pt.z - tan.x * side;
    return { pos: [x, heightAt(x, z), z] };
  }, [u, side]);
  return (
    <group position={pos}>
      <Cyl p={[0, 1.1, 0]} r={0.06} h={2.2} c="#3a2a1d" />
      <mesh position={[0, 2.35, 0]} castShadow>
        <boxGeometry args={[0.32, 0.42, 0.32]} />
        <GlowMat color="#ffd9a0" base={1.8} />
      </mesh>
      <Box p={[0, 2.62, 0]} s={[0.42, 0.08, 0.42]} c="#3a2a1d" />
      <NightLight p={[0, 2.3, 0]} power={9} distance={10} />
    </group>
  );
}

function Campfire() {
  const mix = useContext(SkyCtx);
  const light = useRef(null);
  const flames = useRef([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const f = 0.85 + 0.15 * Math.sin(t * 13) + 0.1 * Math.sin(t * 23 + 1);
    if (light.current) light.current.intensity = (10 + mix.current * 70) * f;
    flames.current.forEach((m, i) => m && m.scale.set(1, 0.9 + 0.25 * Math.sin(t * 9 + i * 2), 1));
  });
  return (
    <group>
      {Array.from({ length: 9 }).map((_, i) => {
        const a = (i / 9) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.95, 0.12, Math.sin(a) * 0.95]} scale={[0.26, 0.2, 0.22]} castShadow>
            <dodecahedronGeometry args={[1, 0]} />
            <meshStandardMaterial color="#6d7a72" roughness={1} flatShading />
          </mesh>
        );
      })}
      <Cyl p={[0, 0.16, 0]} r={0.6} h={0.03} c="#ff5a1f" e="#ff5a1f" ei={0.8} />
      {[0, 1.05, 2.1].map((a) => (
        <Cyl key={a} p={[Math.cos(a) * 0.25, 0.22, Math.sin(a) * 0.25]} r={0.09} h={1.2} c="#4a2e18" rotation={[Math.PI / 2 - 0.25, a, 0]} />
      ))}
      {[
        [0.38, 1.0, "#ff7a2f", 0.55],
        [0.26, 0.7, "#ffd84d", 1.2],
        [0.2, 0.5, "#ff5a1f", 0.8],
      ].map(([r, h, c, ox], i) => (
        <mesh key={i} ref={(el) => (flames.current[i] = el)} position={[(i - 1) * 0.16, 0.2 + h / 2, (1 - i) * 0.08]}>
          <coneGeometry args={[r, h, 8]} />
          <meshStandardMaterial color={c} emissive={c} emissiveIntensity={ox + 0.6} transparent opacity={0.92} />
        </mesh>
      ))}
      <pointLight ref={light} position={[0, 1.1, 0]} color="#ff9a4a" distance={24} decay={2} />
    </group>
  );
}

function CampSeat({ a, r = 3.0, person }) {
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  return (
    <group position={[x, 0, z]} rotation={[0, Math.atan2(x, z), 0]}>
      <Cyl p={[0, 0.28, 0]} r={0.28} h={1.6} c="#6b4423" rotation={[0, 0, Math.PI / 2]} />
      {person && <SeatedPerson p={[0, 0.06, 0]} {...person} />}
    </group>
  );
}

function Tent({ p, ry = 0, c = "#ffa24a" }) {
  const body = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-1.3, 0); s.lineTo(1.3, 0); s.lineTo(0, 1.7); s.closePath();
    return s;
  }, []);
  const door = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.6, 0); s.lineTo(0.6, 0); s.lineTo(0, 1.2); s.closePath();
    return s;
  }, []);
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <mesh position={[0, 0, -1.2]} castShadow receiveShadow>
        <extrudeGeometry args={[body, { depth: 2.4, bevelEnabled: false }]} />
        <meshStandardMaterial color={c} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.02, 1.215]}>
        <shapeGeometry args={[door]} />
        <GlowMat color="#ffd9a0" base={1.1} side={THREE.DoubleSide} />
      </mesh>
      <NightLight p={[0, 0.7, 1.4]} power={4} distance={6} color="#ffd9a0" />
    </group>
  );
}

function PicnicTable({ p, ry = 0 }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.78, 0]} s={[2.2, 0.08, 0.9]} c="#8a5a32" />
      <Box p={[0, 0.45, 0.75]} s={[2.2, 0.08, 0.35]} c="#8a5a32" />
      <Box p={[0, 0.45, -0.75]} s={[2.2, 0.08, 0.35]} c="#8a5a32" />
      {[-0.9, 0.9].map((x) => (
        <group key={x}>
          <Box p={[x, 0.4, 0.4]} s={[0.1, 0.85, 0.08]} c="#5a3a22" rotation={[0.35, 0, 0]} />
          <Box p={[x, 0.4, -0.4]} s={[0.1, 0.85, 0.08]} c="#5a3a22" rotation={[-0.35, 0, 0]} />
        </group>
      ))}
      <mesh position={[0.5, 1.0, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.22, 12]} />
        <GlowMat color="#ffd9a0" base={1.4} />
      </mesh>
      <Cyl p={[-0.5, 0.84, 0.1]} r={0.2} h={0.03} c="#e8f4ff" />
    </group>
  );
}

function Smoke({ p }) {
  const refs = useRef([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    refs.current.forEach((m, i) => {
      if (!m) return;
      const k = (t * 0.18 + i / 6) % 1;
      m.position.set(Math.sin(k * 5 + i) * 0.3 + k * 1.2, k * 3.2, Math.cos(k * 4 + i) * 0.2);
      m.scale.setScalar(0.25 + k * 0.7);
      m.material.opacity = 0.5 * (1 - k);
    });
  });
  return (
    <group position={p}>
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)}>
          <sphereGeometry args={[1, 10, 10]} />
          <meshStandardMaterial color="#cfd8e3" transparent opacity={0.4} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Cabin({ p, ry }) {
  const gable = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-2.9, 3); s.lineTo(2.9, 3); s.lineTo(0, 5.05); s.closePath();
    return s;
  }, []);
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 1.5, 0]} s={[7, 3, 5.4]} c="#7a4b2a" />
      {[0.5, 1.1, 1.7, 2.3].map((y) => (
        <Box key={y} p={[0, y, 0]} s={[7.12, 0.07, 5.52]} c="#5a361d" />
      ))}
      <Box p={[0, 4.05, 1.49]} s={[8.2, 0.25, 3.6]} c="#3a2a1d" rotation={[0.6, 0, 0]} />
      <Box p={[0, 4.05, -1.49]} s={[8.2, 0.25, 3.6]} c="#3a2a1d" rotation={[-0.6, 0, 0]} />
      {[-3.5, 3.5].map((x) => (
        <mesh key={x} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <extrudeGeometry args={[gable, { depth: 0.12, bevelEnabled: false }]} />
          <meshStandardMaterial color="#7a4b2a" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <Box p={[0, 1.1, 2.72]} s={[1.1, 2.2, 0.08]} c="#2b1d12" />
      {[-2.2, 2.2].map((x) => (
        <group key={x} position={[x, 1.7, 2.72]}>
          <Box p={[0, 0, 0]} s={[1.3, 1.2, 0.06]} c="#3a2a1d" />
          <mesh position={[0, 0, 0.04]}>
            <boxGeometry args={[1.1, 1.0, 0.04]} />
            <GlowMat color="#ffd9a0" base={1.3} />
          </mesh>
        </group>
      ))}
      <mesh position={[3.53, 1.7, 0]}>
        <boxGeometry args={[0.05, 1.0, 1.1]} />
        <GlowMat color="#ffd9a0" base={1.3} />
      </mesh>
      <Box p={[0, 0.12, 3.5]} s={[5, 0.24, 1.6]} c="#8a5a32" />
      {[-2.3, 2.3].map((x) => (
        <Cyl key={x} p={[x, 1.3, 4.1]} r={0.09} h={2.4} c="#5a3a22" />
      ))}
      <Box p={[0, 2.55, 3.6]} s={[5.4, 0.12, 1.9]} c="#3a2a1d" />
      <Box p={[-1.4, 0.55, 3.9]} s={[1.5, 0.08, 0.4]} c="#6b4423" />
      <Box p={[-1.9, 0.3, 3.9]} s={[0.08, 0.3, 0.35]} c="#6b4423" />
      <Box p={[-0.9, 0.3, 3.9]} s={[0.08, 0.3, 0.35]} c="#6b4423" />
      <Box p={[2.6, 4.3, -0.8]} s={[0.8, 3.4, 0.8]} c="#6d7a72" />
      <Smoke p={[2.6, 6.1, -0.8]} />
      <NightLight p={[0, 1.8, 3.6]} power={28} distance={13} />
    </group>
  );
}

function Duck({ r = 2.6, speed = 0.3, phase = 0 }) {
  const ref = useRef(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() * speed + phase;
    if (ref.current) {
      ref.current.position.set(Math.cos(t) * r, 0.1 + Math.sin(t * 9) * 0.015, Math.sin(t) * r);
      ref.current.rotation.y = -t;
    }
  });
  return (
    <group ref={ref}>
      <mesh scale={[0.28, 0.2, 0.4]} castShadow>
        <sphereGeometry args={[1, 12, 12]} />
        <meshStandardMaterial color="#f4f1e6" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.22, 0.3]} castShadow>
        <sphereGeometry args={[0.13, 12, 12]} />
        <meshStandardMaterial color="#2f9e5f" roughness={0.8} />
      </mesh>
      <Box p={[0, 0.2, 0.44]} s={[0.08, 0.03, 0.12]} c="#ffa24a" />
    </group>
  );
}

function Pond() {
  const rip = useRef([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    rip.current.forEach((m, i) => {
      if (!m) return;
      const k = (t * 0.25 + i / 3) % 1;
      m.scale.setScalar(0.3 + k * 1.1);
      m.material.opacity = 0.5 * (1 - k);
    });
  });
  const rocks = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2).filter((a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 0.4);
  return (
    <group position={[POND[0], 0, POND[1]]}>
      <Cyl p={[0, 0.02, 0]} r={5.8} h={0.04} c="#4a3a2a" />
      <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[5, 48]} />
        <meshStandardMaterial color="#1d6fa5" emissive="#0a3a5c" emissiveIntensity={0.35} roughness={0.15} metalness={0.2} transparent opacity={0.9} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(el) => (rip.current[i] = el)} position={[1.2, 0.09, 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.9, 1, 32]} />
          <meshBasicMaterial color="#e8f4ff" transparent opacity={0.4} />
        </mesh>
      ))}
      {rocks.map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 5.4, 0.2, Math.sin(a) * 5.4]} scale={[0.5 + (i % 3) * 0.12, 0.35, 0.45]} rotation={[0, a, 0]} castShadow>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#7d8a82" roughness={1} flatShading />
        </mesh>
      ))}
      {[[-1.5, 1.8], [-0.4, -2.4], [1.9, -1.6], [-2.8, -0.6], [0.8, 2.5], [-3.2, 1.4]].map(([x, z], i) => (
        <group key={i} position={[x, 0.09, z]}>
          <Cyl p={[0, 0, 0]} r={0.38} h={0.02} c="#2f9e5f" />
          {i % 3 === 0 && <mesh position={[0, 0.08, 0]}><sphereGeometry args={[0.1, 8, 8]} /><meshStandardMaterial color="#ff9ec7" emissive="#ff9ec7" emissiveIntensity={0.3} /></mesh>}
        </group>
      ))}
      {Array.from({ length: 18 }).map((_, i) => {
        const a = Math.PI * 0.65 + (i / 18) * Math.PI * 0.7;
        return <Cyl key={i} p={[Math.cos(a) * (5.1 + (i % 3) * 0.2), 0.6, Math.sin(a) * (5.1 + (i % 3) * 0.2)]} r={0.03} h={1.2 + (i % 4) * 0.15} c="#6b8a3a" />;
      })}
      {Array.from({ length: 8 }).map((_, i) => (
        <Box key={i} p={[2.6 + i * 0.4, 0.24, 0]} s={[0.34, 0.08, 1.4]} c="#8a5a32" />
      ))}
      {[[2.5, 0.65], [2.5, -0.65], [5.1, 0.65], [5.1, -0.65]].map(([x, z]) => (
        <Cyl key={`${x}${z}`} p={[x, 0.15, z]} r={0.07} h={0.6} c="#5a3a22" />
      ))}
      <Duck r={2.6} speed={0.28} phase={0} />
      <Duck r={3.4} speed={-0.22} phase={2} />
    </group>
  );
}

function Deer({ p, ry = 0.6 }) {
  const head = useRef(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (head.current) head.current.rotation.x = Math.max(0, Math.sin(t * 0.5)) * 0.9;
  });
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 1.0, 0]} s={[0.5, 0.55, 1.3]} c="#a8693a" />
      {[[-0.17, 0.5], [0.17, 0.5], [-0.17, -0.5], [0.17, -0.5]].map(([x, z]) => (
        <Box key={`${x}${z}`} p={[x, 0.4, z]} s={[0.09, 0.8, 0.09]} c="#8a5530" />
      ))}
      <Box p={[0, 0.98, -0.68]} s={[0.12, 0.18, 0.1]} c="#f4f1e6" />
      <group position={[0, 1.3, 0.62]}>
        <Box p={[0, 0.25, 0.08]} s={[0.2, 0.6, 0.2]} c="#a8693a" rotation={[-0.35, 0, 0]} />
        <group ref={head} position={[0, 0.55, 0.2]}>
          <Box p={[0, 0.05, 0.15]} s={[0.22, 0.24, 0.42]} c="#a8693a" />
          <Box p={[0, 0.05, 0.38]} s={[0.1, 0.1, 0.06]} c="#2b1d12" />
          {[-0.1, 0.1].map((x) => (
            <group key={x}>
              <Cyl p={[x, 0.3, 0.05]} r={0.015} h={0.4} c="#d9c9a8" rotation={[0, 0, x * 1.6]} />
              <Box p={[x * 1.5, 0.12, 0]} s={[0.05, 0.12, 0.1]} c="#a8693a" />
            </group>
          ))}
        </group>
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
      hgD: new THREE.Color("#4a7a3a"), hgN: new THREE.Color("#0a1420"),
      sD: new THREE.Color("#fff1d0"), sN: new THREE.Color("#8fa8ff"),
      pD: new THREE.Vector3(40, 55, 25), pN: new THREE.Vector3(-35, 48, -25),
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
      scene.fog.near = THREE.MathUtils.lerp(70, 25, m);
      scene.fog.far = THREE.MathUtils.lerp(190, 110, m);
    }
    if (hemi.current) {
      hemi.current.intensity = THREE.MathUtils.lerp(1.05, 0.32, m);
      hemi.current.color.lerpColors(c.hsD, c.hsN, m);
      hemi.current.groundColor.lerpColors(c.hgD, c.hgN, m);
    }
    if (sun.current) {
      sun.current.intensity = THREE.MathUtils.lerp(1.7, 0.45, m);
      sun.current.color.lerpColors(c.sD, c.sN, m);
      sun.current.position.lerpVectors(c.pD, c.pN, m);
    }
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={["#cfe9ff", "#4a7a3a", 1.05]} />
      <directionalLight
        ref={sun}
        position={[40, 55, 25]}
        intensity={1.7}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={55}
        shadow-camera-bottom={-55}
        shadow-camera-far={220}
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
      <group ref={sun} position={[120, 105, 75]}>
        <mesh><sphereGeometry args={[7, 24, 24]} /><meshBasicMaterial color="#fff3b0" fog={false} /></mesh>
        <mesh><sphereGeometry args={[11, 24, 24]} /><meshBasicMaterial color="#ffd84d" transparent opacity={0.25} fog={false} /></mesh>
      </group>
      <group ref={moon} position={[-110, 95, -75]}>
        <mesh><sphereGeometry args={[5, 24, 24]} /><meshBasicMaterial color="#e8efff" fog={false} /></mesh>
        <mesh><sphereGeometry args={[8.5, 24, 24]} /><meshBasicMaterial color="#9fb8ff" transparent opacity={0.2} fog={false} /></mesh>
      </group>
      <group ref={stars} visible={false}>
        <Stars radius={200} depth={60} count={3000} factor={7} saturation={0} fade speed={1} />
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
    return Array.from({ length: 9 }, () => ({
      p: [(rand() - 0.5) * 150, 48 + rand() * 14, (rand() - 0.5) * 150],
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

function Fireflies() {
  const mix = useContext(SkyCtx);
  const ref = useRef(null);
  const N = 70;
  const { base, ph, pos } = useMemo(() => {
    const rand = mulberry32(21);
    const base = new Float32Array(N * 3), ph = new Float32Array(N), pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = rand() * Math.PI * 2, r = 4 + rand() * 26;
      base.set([Math.cos(a) * r, 0.6 + rand() * 2.6, Math.sin(a) * r], i * 3);
      ph[i] = rand() * 10;
    }
    return { base, ph, pos };
  }, []);
  useFrame(({ clock }) => {
    const pts = ref.current;
    if (!pts) return;
    const t = clock.getElapsedTime();
    pts.visible = mix.current > 0.05;
    const a = pts.geometry.attributes.position;
    for (let i = 0; i < N; i++) {
      a.setXYZ(
        i,
        base[i * 3] + Math.sin(t * 0.6 + ph[i]) * 1.2,
        base[i * 3 + 1] + Math.sin(t * 0.9 + ph[i] * 2) * 0.5,
        base[i * 3 + 2] + Math.cos(t * 0.5 + ph[i]) * 1.2
      );
    }
    a.needsUpdate = true;
    pts.material.opacity = mix.current * (0.65 + 0.35 * Math.sin(t * 3));
  });
  return (
    <points ref={ref} frustumCulled={false} visible={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#d9ff7a" size={0.4} sizeAttenuation transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

const at = (x, dy, z) => [x, heightAt(x, z) + dy, z];

const VIEWS = {
  overview: { pos: [0, 34, 52], target: [0, 0, 0] },
  top: { pos: [0, 100, 0.01], target: [0, 0, 0] },
  camp: { pos: [8, 3.6, 10], target: [0, 0.8, 0] },
  pond: { pos: [-4, 3.8, 3], target: [-14, 0.3, -6] },
  cabin: { pos: [6, 4.5, 6], target: [14, 2.2, -10] },
  trail: { pos: [6, 2.4, 46], target: [0, 1.5, 20] },
  forest: { pos: [-26, 2.6, 22], target: [-30, 4, -4] },
};

const LABELS = [
  { t: "Campfire", p: at(0, 2.6, 0) },
  { t: "Log Seats", p: at(-3.2, 1.9, 0) },
  { t: "Tents", p: at(-8.2, 3.2, 4.3) },
  { t: "Picnic Table", p: at(7, 2.2, 7) },
  { t: "Log Cabin", p: at(14, 7.4, -10) },
  { t: "Pond", p: at(-14, 1.7, -6) },
  { t: "Dock", p: at(-10, 1.6, -6) },
  { t: "Trail", p: at(3, 2.2, 27) },
  { t: "Deer", p: at(-20, 2.8, 16) },
  { t: "Wildflowers", p: at(4, 1.4, -9) },
  { t: "Lantern", p: at(-6, 3.0, 16) },
];

/* Classic yellow tooltip-style in-world labels */
// too far from walkable ground for a student to ever reach the circle
const NO_QUIZ = ["Log Cabin", "Pond"];

function Label({ t, p, canAdd, onAdd }) {
  return (
    <Html position={p} center distanceFactor={26} zIndexRange={[10, 0]} style={{ pointerEvents: canAdd ? "auto" : "none" }}>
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
      if (camera.position.distanceTo(g.pos) < 0.05 && controls.target.distanceTo(g.target) < 0.05) goal.current = null;
    } else {
      camera.lookAt(g.target);
      if (camera.position.distanceTo(g.pos) < 0.05) goal.current = null;
    }
  });

  return null;
}

const isBlockedForest = (x, z) => {
  if (dist(x, z, CAMP) < 1.5) return true;
  if (dist(x, z, POND) < 5.6) return true;
  if (dist(x, z, CABIN) < 4.5) return true;
  if (dist(x, z, [-7.5, 6.5]) < 1.8) return true;
  if (dist(x, z, [-9.2, 2.2]) < 1.8) return true;
  return false;
};

function World({ showLabels, isAdmin, onAddSpot }) {
  const seatPeople = [
    { a: 0.5, person: { shirt: "#ff7a6b", hair: "#2c1e16", holding: "stick", phase: 0.4 } },
    { a: 1.65, person: { shirt: "#7aa2ff", hair: "#141b24", skin: "#c68863", holding: "mug", phase: 1.5 } },
    { a: 2.8, person: null },
    { a: 3.95, person: { shirt: "#5ce1e6", hair: "#7a3b1d", skin: "#f0c9a4", phase: 2.6 } },
    { a: 5.1, person: null },
  ];
  return (
    <group>
      <Terrain />
      <Foliage />
      <Scatter />
      <Trail />
      <Pond />

      <Campfire />
      {seatPeople.map((s) => (
        <CampSeat key={s.a} a={s.a} person={s.person} />
      ))}
      <Tent p={[-7.5, 0, 6.5]} ry={0.4} c="#ffa24a" />
      <Tent p={[-9.2, 0, 2.2]} ry={0.9} c="#2f9fb0" />
      <PicnicTable p={[7, 0, 7]} ry={0.5} />
      <Avatar p={[-5.4, 0, 4.4]} ry={Math.PI * 0.9} shirt="#ffa24a" hair="#3a2a1d" holding="mug" phase={0.7} />
      <Avatar p={[5.4, 0, 8.4]} ry={Math.PI * 1.4} shirt="#ff9ec7" hair="#1b2432" skin="#8d5a3b" phase={1.9} />

      <Cabin p={[CABIN[0], 0, CABIN[1]]} ry={-0.95} />
      <Deer p={[DEER[0], heightAt(DEER[0], DEER[1]), DEER[1]]} />
      <Hiker />

      {[0.3, 0.52, 0.72, 0.9].map((u, i) => (
        <LanternPost key={u} u={u} side={i % 2 ? -1.7 : 1.7} />
      ))}
      <group position={at(-6, 0, 16)}>
        <Cyl p={[0, 1.1, 0]} r={0.06} h={2.2} c="#3a2a1d" />
        <mesh position={[0, 2.35, 0]} castShadow>
          <boxGeometry args={[0.32, 0.42, 0.32]} />
          <GlowMat color="#ffd9a0" base={1.8} />
        </mesh>
        <NightLight p={[0, 2.3, 0]} power={9} distance={10} />
      </group>

      <Clouds />
      <SkyBodies />
      <Fireflies />

      {showLabels &&
        LABELS.map((l) => (
          <Label key={l.t} {...l} canAdd={Boolean(isAdmin) && !NO_QUIZ.includes(l.t)} onAdd={onAddSpot} />
        ))}
    </group>
  );
}

const VIEW_BUTTONS = [
  ["overview", "Overview"],
  ["top", "Top view"],
  ["camp", "Camp"],
  ["pond", "Pond"],
  ["cabin", "Cabin"],
  ["trail", "Trail"],
  ["forest", "Deep forest"],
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
  const storageKey = `metastorm_quiz_results_${spaceKey}_${getUserId()}_forest`;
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
          <ResultScreenshot results={results} total={total} title="Forest Camp - Quiz Result" />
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

export default function Forest({ space }) {
  const navigate = useNavigate();
  const api = useRef(null);
  const mix = useRef(0);
  const [night, setNight] = useState(false);
  const [labels, setLabels] = useState(true);
  const [activeView, setActiveView] = useState("overview");
  const [walk, setWalk] = useState(Boolean(space));

  const playerRef = useRef({ x: 0, z: 6 });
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
        <fog attach="fog" args={["#8ecbff", 70, 190]} />

        <SkyCtx.Provider value={mix}>
          <DayNight night={night} mix={mix} />
          <World showLabels={labels} isAdmin={quiz.isAdmin} onAddSpot={setAddSpot} />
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
        {/* lift each circle to the terrain height */}
        {quizState.roundZones.map((q) => (
          <group key={q._id} position={[0, heightAt(q.x, q.z), 0]}>
            <QuizMarkers zones={[q]} results={quizState.results} />
          </group>
        ))}

        <AvatarController
          enabled={walk}
          roomId={space?.id || space?.code}
          spawn={{ x: 0, y: 0, z: 6 }}
          scale={0.5}
          speed={10}
          bounds={{ minX: -54, maxX: 54, minZ: -54, maxZ: 54 }}
          isBlocked={isBlockedForest}
          onMove={(x, z) => { playerRef.current = { x, z }; }}
          getHeight={heightAt}
          groundHeight={heightAt}
        />
      </Canvas>

      <QuizPanel quiz={quiz} state={quizState} />
      {addSpot && <AddQuizForm key={addSpot.t} spot={addSpot} add={quiz.add} onClose={() => setAddSpot(null)} />}

      {/* Top-left title window */}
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
          🌲 Forest Camp
        </div>
        <div style={{ padding: "6px 12px", fontSize: 12, color: y2k.inkSoft }}>
          {walk
            ? "W A S D to move · Space to jump · drag to look around"
            : "Drag to rotate · right-drag to pan · scroll or pinch to zoom"}
        </div>
      </div>

      {/* Top-right Day / Night / Exit Space toolbar */}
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
          <button style={gelBtn(!night)} aria-pressed={!night} onClick={() => setNight(false)}>
            ☀ Day
          </button>
          <button style={gelBtn(night)} aria-pressed={night} onClick={() => setNight(true)}>
            🌙 Night
          </button>
        </div>

        <div style={{ ...panelStyle, display: "flex", padding: 5, borderRadius: 6 }}>
          <button style={gelBtn(false, true)} onClick={exitSpace}>
            Exit Space
          </button>
        </div>
      </div>

      {/* Bottom control dock */}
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
        <button style={gelBtn(walk)} aria-pressed={walk} onClick={toggleWalk}>
          🚶 Walk mode
        </button>
        <button style={gelBtn(false)} onClick={() => handleZoom(1.35)} aria-label="Zoom out">
          −
        </button>
        <button style={gelBtn(false)} onClick={() => handleZoom(0.72)} aria-label="Zoom in">
          +
        </button>
        {VIEW_BUTTONS.map(([id, text]) => (
          <button key={id} style={gelBtn(activeView === id)} onClick={() => handleGo(id)}>
            {text}
          </button>
        ))}
        <button style={gelBtn(labels)} aria-pressed={labels} onClick={() => setLabels((l) => !l)}>
          Labels
        </button>
      </div>
    </div>
  );
}