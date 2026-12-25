import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
import { useNavigate } from "react-router-dom";
import { AvatarController } from "../components/AvatarPlayer";
import { spacePath } from "../utils/spaceMaps";
import { useProximityQuiz, QuizMarkers, QuizHud, ResultScreenshot } from "../components/ProximityQuiz";

const MIN_DIST = 4;
const MAX_DIST = 110;

/* ---------- 2000s Y2K design tokens (matching SpaceComms & Forest) ---------- */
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

const VIEWS = {
  overview: { pos: [0, 22, 32], target: [0, 0, 0] },
  campus: { pos: [34, 34, 48], target: [0, 0, 4] },
  river: { pos: [26, 9, 28], target: [26, 0, -4] },
  top: { pos: [0, 58, 0.01], target: [0, 0, 0] },
  board: { pos: [0, 2.6, 5], target: [0, 2.2, -12] },
  seat: { pos: [-6, 1.5, 8.5], target: [0, 2.2, -12] },
  computers: { pos: [-6, 4, 2], target: [-14.5, 1, 0] },
  reading: { pos: [7, 4.5, -1], target: [14, 1, -6] },
};

const LABELS = [
  { t: "Whiteboard", p: [-4.5, 4.0, -11.4] },
  { t: "Smart Board", p: [4.5, 4.0, -11.4] },
  { t: "Wall Clock", p: [0.6, 4.4, -11.4] },
  { t: "Teacher's Desk", p: [-2.5, 2.3, -9.6] },
  { t: "Teacher", p: [4, 2.9, -9.6] },
  { t: "Globe", p: [1.4, 2.2, -9.6] },
  { t: "Student Desks", p: [0, 2.2, 0.5] },
  { t: "Computer Corner", p: [-14, 2.6, 0] },
  { t: "Windows", p: [-15.6, 4.0, 7] },
  { t: "Reading Corner", p: [12.4, 2.4, -6.2] },
  { t: "Bookshelf", p: [15.2, 3.0, -5.5] },
  { t: "Lockers", p: [15.2, 2.8, 6.5] },
  { t: "Projector", p: [4.5, 4.4, -3] },
  { t: "Bulletin Boards", p: [-8.5, 3.1, 11.4] },
  { t: "Door", p: [0, 3.9, 12.4] },
  { t: "Science Lab", p: [-28, 8.8, -10] },
  { t: "Library & Cafeteria", p: [-28, 7.6, 16] },
  { t: "Admin Block", p: [0, 9.2, -26] },
  { t: "Riverside", p: [27, 2.5, 0] },
  { t: "Footbridge", p: [27, 2.8, 12] },
  { t: "Basketball Court", p: [43, 2.4, -12] },
];

const NOTE_COLORS = ["#ff7a6b", "#ffa24a", "#5ce1e6", "#e8f4ff", "#ff9ec7", "#7aa2ff"];

/* ---------- Small Building Blocks ---------- */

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

function Chair({ p, ry = 0, seat = "#4b7bd1", back = "#7aa2ff" }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.5, 0]} s={[0.7, 0.1, 0.7]} c={seat} />
      <Box p={[0, 0.95, 0.32]} s={[0.7, 0.8, 0.08]} c={back} />
      <Box p={[0, 0.25, 0]} s={[0.12, 0.5, 0.12]} c="#1a2b3d" />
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

/* ---------- Avatars ---------- */

function Avatar({
  p,
  ry = 0,
  shirt = "#5ce1e6",
  pants = "#1a2b3d",
  skin = "#f4c29f",
  hair = "#1b2432",
  role = "guest",
  holding = null,
  phase = 0,
}) {
  const bodyRef = useRef(null);
  const rightArmRef = useRef(null);
  const leftArmRef = useRef(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phase;
    if (bodyRef.current) {
      bodyRef.current.position.y = Math.sin(t * 2.2) * 0.025;
      bodyRef.current.rotation.z = Math.sin(t * 1.3) * 0.025;
    }
    if (rightArmRef.current) {
      if (role === "teacher") rightArmRef.current.rotation.x = -0.6 + Math.sin(t * 3.2) * 0.35;
      else if (holding) rightArmRef.current.rotation.x = -0.65 + Math.sin(t * 1.8) * 0.08;
      else rightArmRef.current.rotation.x = Math.sin(t * 1.6) * 0.08;
    }
    if (leftArmRef.current) leftArmRef.current.rotation.x = -Math.sin(t * 1.6) * 0.08;
  });

  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Cyl p={[-0.11, 0.42, 0]} r={0.075} h={0.84} c={pants} />
      <Cyl p={[0.11, 0.42, 0]} r={0.075} h={0.84} c={pants} />
      <Box p={[-0.11, 0.05, 0.04]} s={[0.14, 0.1, 0.24]} c="#0a1522" />
      <Box p={[0.11, 0.05, 0.04]} s={[0.14, 0.1, 0.24]} c="#0a1522" />
      <group ref={bodyRef}>
        <Box p={[0, 1.12, 0]} s={[0.42, 0.58, 0.24]} c={shirt} />
        <Cyl p={[0, 1.45, 0]} r={0.065} h={0.1} c={skin} />
        <mesh position={[0, 1.64, 0]} castShadow>
          <sphereGeometry args={[0.17, 16, 16]} />
          <meshStandardMaterial color={skin} roughness={0.65} />
        </mesh>
        <mesh position={[0, 1.71, -0.02]} castShadow>
          <sphereGeometry args={[0.178, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color={hair} roughness={0.8} />
        </mesh>
        <group ref={leftArmRef} position={[-0.27, 1.34, 0]}>
          <Cyl p={[0, -0.22, 0]} r={0.058} h={0.46} c={shirt} />
          <mesh position={[0, -0.47, 0]}>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshStandardMaterial color={skin} roughness={0.65} />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[0.27, 1.34, 0]}>
          <Cyl p={[0, -0.22, 0]} r={0.058} h={0.46} c={shirt} />
          <mesh position={[0, -0.47, 0]}>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshStandardMaterial color={skin} roughness={0.65} />
          </mesh>
          {holding === "book" && <Box p={[0, -0.5, 0.16]} s={[0.2, 0.04, 0.28]} c="#ffa24a" />}
          {role === "teacher" && <Cyl p={[0, -0.6, 0.2]} r={0.012} h={0.7} c="#e8f4ff" rotation={[Math.PI / 2.6, 0, 0]} />}
        </group>
      </group>
    </group>
  );
}

function StrollingStudent({ path, speed = 1.6, shirt = "#5ce1e6", pants = "#1a2b3d", skin = "#f4c29f", hair = "#1b2432", phase = 0 }) {
  const ref = useRef(null);
  const leftLeg = useRef(null);
  const rightLeg = useRef(null);
  const leftArm = useRef(null);
  const rightArm = useRef(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phase;
    const total = path.length;
    const progress = (t * speed * 0.12) % total;
    const idx = Math.floor(progress);
    const frac = progress - idx;
    const a = path[idx];
    const b = path[(idx + 1) % total];

    if (ref.current) {
      ref.current.position.x = THREE.MathUtils.lerp(a[0], b[0], frac);
      ref.current.position.z = THREE.MathUtils.lerp(a[1], b[1], frac);
      ref.current.position.y = Math.abs(Math.sin(t * 7.5)) * 0.04;
      ref.current.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
    }
    const swing = Math.sin(t * 7.5) * 0.45;
    if (leftLeg.current) leftLeg.current.rotation.x = swing;
    if (rightLeg.current) rightLeg.current.rotation.x = -swing;
    if (leftArm.current) leftArm.current.rotation.x = -swing * 0.8;
    if (rightArm.current) rightArm.current.rotation.x = swing * 0.8;
  });

  return (
    <group ref={ref} position={[path[0][0], 0, path[0][1]]}>
      <group ref={leftLeg} position={[-0.11, 0.84, 0]}>
        <Cyl p={[0, -0.42, 0]} r={0.075} h={0.84} c={pants} />
        <Box p={[0, -0.79, 0.04]} s={[0.14, 0.1, 0.24]} c="#0a1522" />
      </group>
      <group ref={rightLeg} position={[0.11, 0.84, 0]}>
        <Cyl p={[0, -0.42, 0]} r={0.075} h={0.84} c={pants} />
        <Box p={[0, -0.79, 0.04]} s={[0.14, 0.1, 0.24]} c="#0a1522" />
      </group>
      <Box p={[0, 1.12, 0]} s={[0.42, 0.58, 0.24]} c={shirt} />
      <Cyl p={[0, 1.45, 0]} r={0.065} h={0.1} c={skin} />
      <mesh position={[0, 1.64, 0]} castShadow>
        <sphereGeometry args={[0.17, 16, 16]} />
        <meshStandardMaterial color={skin} roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.71, -0.02]} castShadow>
        <sphereGeometry args={[0.178, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshStandardMaterial color={hair} roughness={0.8} />
      </mesh>
      <group ref={leftArm} position={[-0.27, 1.34, 0]}>
        <Cyl p={[0, -0.22, 0]} r={0.058} h={0.46} c={shirt} />
      </group>
      <group ref={rightArm} position={[0.27, 1.34, 0]}>
        <Cyl p={[0, -0.22, 0]} r={0.058} h={0.46} c={shirt} />
      </group>
    </group>
  );
}

function SeatedStudent({ p, shirt = "#5ce1e6", pants = "#1a2b3d", skin = "#f4c29f", hair = "#1b2432", phase = 0 }) {
  const upperRef = useRef(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phase;
    if (upperRef.current) upperRef.current.rotation.x = 0.08 + Math.sin(t * 1.4) * 0.05;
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
        <Box p={[-0.24, 0.45, -0.3]} s={[0.09, 0.09, 0.6]} c={shirt} />
        <Box p={[0.24, 0.45, -0.3]} s={[0.09, 0.09, 0.6]} c={shirt} />
      </group>
    </group>
  );
}

/* ---------- Classroom pieces ---------- */

function Desk({ p, note = "#ffa24a" }) {
  return (
    <group position={p}>
      <Box p={[0, 0.74, 0]} s={[1.5, 0.06, 0.9]} c="#e8f4ff" />
      <Box p={[-0.68, 0.37, 0]} s={[0.06, 0.74, 0.8]} c="#1a2b3d" />
      <Box p={[0.68, 0.37, 0]} s={[0.06, 0.74, 0.8]} c="#1a2b3d" />
      <Box p={[0, 0.58, 0.05]} s={[1.3, 0.05, 0.7]} c="#14304b" />
      <Box p={[-0.2, 0.79, 0.05]} s={[0.45, 0.03, 0.32]} c={note} />
    </group>
  );
}

function ComputerStation({ p, ry = 0, student = null }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.74, 0]} s={[1.8, 0.06, 0.9]} c="#e8f4ff" />
      <Box p={[-0.84, 0.37, 0]} s={[0.06, 0.74, 0.8]} c="#1a2b3d" />
      <Box p={[0.84, 0.37, 0]} s={[0.06, 0.74, 0.8]} c="#1a2b3d" />
      <Box p={[0, 0.9, -0.22]} s={[0.06, 0.2, 0.06]} c="#1a2b3d" />
      <Box p={[0, 1.15, -0.22]} s={[0.66, 0.4, 0.04]} c="#0b1b3a" e="#2b6cff" ei={0.7} />
      <Box p={[0, 0.78, 0.14]} s={[0.5, 0.02, 0.18]} c="#1a2b3d" />
      <Chair p={[0, 0, 0.95]} seat="#ff7a6b" back="#ffa24a" />
      {student && <SeatedStudent p={[0, 0, 0.95]} {...student} />}
    </group>
  );
}

function Locker({ p, c }) {
  return (
    <group position={p}>
      <Box p={[0, 1.05, 0]} s={[0.7, 2.1, 0.95]} c={c} />
      <Box p={[-0.36, 1.2, 0]} s={[0.03, 0.2, 0.06]} c="#ffa24a" e="#ffa24a" ei={0.4} />
      <Box p={[-0.36, 1.7, 0]} s={[0.03, 0.02, 0.5]} c="#0a2236" />
    </group>
  );
}

function Bookshelf({ p }) {
  const books = [];
  [0.6, 1.3, 2.0].forEach((y, row) => {
    for (let k = 0; k < 9; k++) {
      books.push([y, -1.7 + k * 0.42, NOTE_COLORS[(k + row * 2) % NOTE_COLORS.length], 0.34 + ((k * 7 + row) % 3) * 0.05]);
    }
  });
  return (
    <group position={p}>
      <Box p={[0.1, 1.2, 0]} s={[0.6, 2.4, 4.2]} c="#14304b" />
      {[0.4, 1.1, 1.8].map((y) => (
        <Box key={y} p={[-0.15, y, 0]} s={[0.4, 0.05, 4.0]} c="#1d4f7a" />
      ))}
      {books.map(([y, z, col, h], i) => (
        <Box key={i} p={[-0.15, y + h / 2 - 0.2, z]} s={[0.28, h, 0.28]} c={col} />
      ))}
    </group>
  );
}

function BulletinBoard({ p, width = 5 }) {
  const notes = Math.floor(width / 0.7);
  return (
    <group position={p}>
      <Box p={[0, 0, 0]} s={[width + 0.2, 1.9, 0.06]} c="#14304b" />
      <Box p={[0, 0, 0.03]} s={[width, 1.7, 0.03]} c="#9a6a3d" />
      {Array.from({ length: notes }).map((_, i) => (
        <Box
          key={i}
          p={[-width / 2 + 0.5 + i * 0.7, i % 2 ? 0.35 : -0.25, 0.07]}
          s={[0.5, 0.42, 0.02]}
          c={NOTE_COLORS[i % NOTE_COLORS.length]}
          rotation={[0, 0, ((i % 3) - 1) * 0.06]}
        />
      ))}
    </group>
  );
}

function WallClock({ p }) {
  return (
    <group position={p}>
      <Cyl p={[0, 0, 0]} r={0.38} h={0.06} c="#e8f4ff" rotation={[Math.PI / 2, 0, 0]} />
      <Cyl p={[0, 0, -0.02]} r={0.42} h={0.04} c="#ffa24a" e="#ffa24a" ei={0.3} rotation={[Math.PI / 2, 0, 0]} />
      <Box p={[0, 0.12, 0.05]} s={[0.025, 0.24, 0.01]} c="#0a1522" />
      <Box p={[0.08, 0, 0.05]} s={[0.16, 0.025, 0.01]} c="#0a1522" />
    </group>
  );
}

function Globe({ p }) {
  return (
    <group position={p}>
      <Cyl p={[0, 0.03, 0]} r={0.22} h={0.06} c="#1a2b3d" />
      <Cyl p={[0, 0.5, 0]} r={0.03} h={0.9} c="#9fb8d4" />
      <mesh position={[0, 1.0, 0]} castShadow rotation={[0, 0, 0.4]}>
        <sphereGeometry args={[0.34, 20, 20]} />
        <meshStandardMaterial color="#2b6cff" emissive="#12b8c4" emissiveIntensity={0.25} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.0, 0]} rotation={[Math.PI / 2.4, 0, 0.4]}>
        <torusGeometry args={[0.4, 0.015, 8, 32]} />
        <meshStandardMaterial color="#ffa24a" emissive="#ffa24a" emissiveIntensity={0.4} />
      </mesh>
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

/* ---------- Outdoor Campus Elements ---------- */

function Tree({ p, scale = 1, variant = 0 }) {
  const foliageColors = [
    ["#1e7c4d", "#2da464", "#45c47d"],
    ["#256e5c", "#34947a", "#52b89b"],
    ["#2a8543", "#3da858", "#65c97a"],
  ];
  const [c1, c2, c3] = foliageColors[variant % foliageColors.length];
  const swayRef = useRef(null);

  useFrame(({ clock }) => {
    if (swayRef.current) {
      swayRef.current.rotation.z = Math.sin(clock.getElapsedTime() * 1.1 + p[0]) * 0.025;
    }
  });

  return (
    <group position={p} scale={[scale, scale, scale]}>
      <Cyl p={[0, 1.2, 0]} r={0.26} h={2.4} c="#6b4226" />
      <group ref={swayRef}>
        <mesh position={[0, 3.0, 0]} castShadow>
          <sphereGeometry args={[1.45, 16, 16]} />
          <meshStandardMaterial color={c1} roughness={0.85} />
        </mesh>
        <mesh position={[-0.85, 2.6, 0.5]} castShadow>
          <sphereGeometry args={[1.05, 14, 14]} />
          <meshStandardMaterial color={c2} roughness={0.85} />
        </mesh>
        <mesh position={[0.8, 2.8, -0.4]} castShadow>
          <sphereGeometry args={[1.1, 14, 14]} />
          <meshStandardMaterial color={c2} roughness={0.85} />
        </mesh>
        <mesh position={[0.1, 3.9, 0.1]} castShadow>
          <sphereGeometry args={[0.95, 14, 14]} />
          <meshStandardMaterial color={c3} roughness={0.85} />
        </mesh>
      </group>
    </group>
  );
}

function BushCluster({ p, flower = "#ff7a6b", isNight }) {
  return (
    <group position={p}>
      <mesh position={[0, 0.42, 0]} castShadow>
        <sphereGeometry args={[0.55, 12, 12]} />
        <meshStandardMaterial color="#248552" roughness={0.9} />
      </mesh>
      <mesh position={[0.52, 0.35, 0.2]} castShadow>
        <sphereGeometry args={[0.42, 12, 12]} />
        <meshStandardMaterial color="#32a367" roughness={0.9} />
      </mesh>
      <mesh position={[-0.45, 0.32, -0.15]} castShadow>
        <sphereGeometry args={[0.38, 12, 12]} />
        <meshStandardMaterial color="#2b945d" roughness={0.9} />
      </mesh>
      {[
        [0.15, 0.85, 0.25],
        [-0.25, 0.72, 0.3],
        [0.55, 0.68, 0.35],
        [0.05, 0.8, -0.3],
      ].map(([fx, fy, fz], i) => (
        <mesh key={i} position={[fx, fy, fz]}>
          <sphereGeometry args={[0.09, 8, 8]} />
          <meshStandardMaterial color={flower} emissive={flower} emissiveIntensity={isNight ? 0.55 : 0.15} />
        </mesh>
      ))}
    </group>
  );
}

function StreetLamp({ p, isNight }) {
  return (
    <group position={p}>
      <Cyl p={[0, 0.12, 0]} r={0.22} h={0.24} c="#1a2b3d" />
      <Cyl p={[0, 2.2, 0]} r={0.07} h={4.2} c="#283d54" />
      <mesh position={[0, 4.45, 0]}>
        <sphereGeometry args={[0.26, 16, 16]} />
        <meshStandardMaterial
          color={isNight ? "#fff3d1" : "#cfdbe8"}
          emissive={isNight ? "#ffa24a" : "#000000"}
          emissiveIntensity={isNight ? 2.0 : 0}
        />
      </mesh>
      {isNight && <pointLight position={[0, 4.3, 0]} distance={16} intensity={24} color="#ffd699" />}
    </group>
  );
}

function ParkBench({ p, ry = 0 }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, 0.48, 0]} s={[2.1, 0.08, 0.65]} c="#b97a45" />
      <Box p={[0, 0.86, -0.28]} s={[2.1, 0.45, 0.08]} c="#a36836" />
      <Box p={[-0.85, 0.24, 0]} s={[0.1, 0.48, 0.55]} c="#1a2b3d" />
      <Box p={[0.85, 0.24, 0]} s={[0.1, 0.48, 0.55]} c="#1a2b3d" />
    </group>
  );
}

function CampusBuilding({ p, s, wall = "#183654", trim = "#ffa24a", roof = "#0f243a", rows = 2, cols = 4, ry = 0, isNight }) {
  const [w, h, d] = s;
  const winItems = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = -w / 2 + (w / (cols + 1)) * (c + 1);
      const wy = (h / (rows + 1)) * (r + 1);
      winItems.push([wx, wy, `${r}-${c}`]);
    }
  }

  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c={wall} />
      <Box p={[0, 0.25, 0]} s={[w + 0.3, 0.5, d + 0.3]} c="#0d2033" />
      <Box p={[0, h + 0.22, 0]} s={[w + 0.5, 0.44, d + 0.5]} c={roof} />
      <Box p={[0, h + 0.02, 0]} s={[w + 0.54, 0.1, d + 0.54]} c={trim} e={trim} ei={isNight ? 0.5 : 0.15} />
      {winItems.map(([wx, wy, key]) => (
        <React.Fragment key={key}>
          <Box
            p={[wx, wy, d / 2 + 0.03]}
            s={[1.15, 1.25, 0.06]}
            c={isNight ? "#fff0c2" : "#9bd0f5"}
            e={isNight ? "#ffbe55" : "#4da6ff"}
            ei={isNight ? 0.95 : 0.25}
          />
          <Box
            p={[wx, wy, -d / 2 - 0.03]}
            s={[1.15, 1.25, 0.06]}
            c={isNight ? "#fff0c2" : "#9bd0f5"}
            e={isNight ? "#ffbe55" : "#4da6ff"}
            ei={isNight ? 0.85 : 0.2}
          />
        </React.Fragment>
      ))}
      <Box p={[0, 1.2, d / 2 + 0.05]} s={[1.7, 2.4, 0.08]} c="#0b1b2e" />
      <Box p={[0, 2.55, d / 2 + 0.35]} s={[2.5, 0.18, 0.7]} c={trim} e={trim} ei={isNight ? 0.5 : 0.15} />
    </group>
  );
}

function RiverAndBridge({ isNight }) {
  const ripplesRef = useRef([]);
  const duckRef = useRef(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    ripplesRef.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.position.z = ((t * 2.2 + i * 11) % 88) - 44;
    });
    if (duckRef.current) {
      duckRef.current.position.z = Math.sin(t * 0.35) * 8 - 4;
      duckRef.current.position.x = 27 + Math.cos(t * 0.7) * 0.6;
      duckRef.current.rotation.y = Math.cos(t * 0.35) >= 0 ? 0 : Math.PI;
    }
  });

  return (
    <group>
      <mesh position={[27, -0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[7.4, 96]} />
        <meshStandardMaterial color="#0b3a59" roughness={0.3} />
      </mesh>
      <mesh position={[27, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.8, 96]} />
        <meshStandardMaterial
          color={isNight ? "#126d9c" : "#22b2eb"}
          emissive="#12b8c4"
          emissiveIntensity={isNight ? 0.32 : 0.12}
          roughness={0.22}
          metalness={0.15}
        />
      </mesh>

      {[-38, -32, -25, -18, -10, -2, 6, 18, 25, 33, 40].map((z, i) => (
        <React.Fragment key={z}>
          <mesh position={[23.3, 0.18, z]} scale={[1.2, 0.6, 0.9]} castShadow>
            <sphereGeometry args={[0.45 + (i % 3) * 0.12, 10, 10]} />
            <meshStandardMaterial color="#586e82" roughness={0.9} />
          </mesh>
          <mesh position={[30.7, 0.18, z + 2]} scale={[1.1, 0.65, 1.0]} castShadow>
            <sphereGeometry args={[0.42 + ((i + 1) % 3) * 0.12, 10, 10]} />
            <meshStandardMaterial color="#4a6073" roughness={0.9} />
          </mesh>
        </React.Fragment>
      ))}

      {Array.from({ length: 8 }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => (ripplesRef.current[i] = el)}
          position={[25.6 + (i % 3) * 1.3, 0.05, -40 + i * 11]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[0.22, 3.2]} />
          <meshBasicMaterial color="#9beeff" transparent opacity={isNight ? 0.45 : 0.6} />
        </mesh>
      ))}

      <group ref={duckRef} position={[27, 0.08, -4]}>
        <mesh position={[0, 0.16, 0]} scale={[0.85, 0.7, 1.25]}>
          <sphereGeometry args={[0.28, 12, 12]} />
          <meshStandardMaterial color="#fff8e7" />
        </mesh>
        <mesh position={[0, 0.36, 0.22]}>
          <sphereGeometry args={[0.16, 12, 12]} />
          <meshStandardMaterial color="#fff8e7" />
        </mesh>
        <Box p={[0, 0.34, 0.38]} s={[0.12, 0.06, 0.16]} c="#ffa24a" />
      </group>

      <group position={[27, 0, 12]}>
        {Array.from({ length: 13 }).map((_, i) => {
          const t = i / 12 - 0.5;
          const x = t * 8.6;
          const y = 0.25 + Math.cos(t * Math.PI) * 0.65;
          return <Box key={i} p={[x, y, 0]} s={[0.58, 0.14, 3.2]} c="#b8743b" />;
        })}
        {[-4.0, -1.4, 1.4, 4.0].map((px) => {
          const y = 0.25 + Math.cos((px / 8.6) * Math.PI) * 0.65;
          return (
            <React.Fragment key={px}>
              <Box p={[px, y + 0.55, 1.45]} s={[0.14, 1.1, 0.14]} c="#7c471e" />
              <Box p={[px, y + 0.55, -1.45]} s={[0.14, 1.1, 0.14]} c="#7c471e" />
            </React.Fragment>
          );
        })}
        <Box p={[0, 1.32, 1.45]} s={[8.4, 0.1, 0.12]} c="#d48d4e" />
        <Box p={[0, 1.32, -1.45]} s={[8.4, 0.1, 0.12]} c="#d48d4e" />
      </group>
    </group>
  );
}

function BasketballCourt({ p }) {
  return (
    <group position={p}>
      <Box p={[0, 0.03, 0]} s={[13, 0.06, 20]} c="#27507a" />
      <Box p={[0, 0.065, 0]} s={[12.2, 0.01, 0.14]} c="#e8f4ff" />
      <Box p={[0, 0.065, 9.4]} s={[12.2, 0.01, 0.14]} c="#e8f4ff" />
      <Box p={[0, 0.065, -9.4]} s={[12.2, 0.01, 0.14]} c="#e8f4ff" />
      <Box p={[-6.05, 0.065, 0]} s={[0.14, 0.01, 18.8]} c="#e8f4ff" />
      <Box p={[6.05, 0.065, 0]} s={[0.14, 0.01, 18.8]} c="#e8f4ff" />
      {[-9.2, 9.2].map((hz, i) => {
        const dir = i === 0 ? 1 : -1;
        return (
          <group key={hz} position={[0, 0, hz]}>
            <Cyl p={[0, 1.9, -0.3 * dir]} r={0.12} h={3.8} c="#1a2b3d" />
            <Box p={[0, 3.3, 0.1 * dir]} s={[1.8, 1.1, 0.1]} c="#e8f4ff" />
            <mesh position={[0, 3.0, 0.55 * dir]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.32, 0.03, 8, 24]} />
              <meshStandardMaterial color="#ff6a3d" emissive="#ff6a3d" emissiveIntensity={0.4} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function SkyAtmosphere({ isNight }) {
  const cloudsRef = useRef(null);
  const birdsRef = useRef(null);

  const stars = useMemo(() => {
    const items = [];
    for (let i = 0; i < 90; i++) {
      const angle = (i * 137.5 * Math.PI) / 180;
      const dist = 35 + (i % 7) * 12;
      items.push([Math.cos(angle) * dist, 26 + (i % 5) * 6, Math.sin(angle) * dist, 0.12 + (i % 3) * 0.06]);
    }
    return items;
  }, []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (cloudsRef.current) {
      cloudsRef.current.position.x = Math.sin(t * 0.08) * 10;
    }
    if (birdsRef.current) {
      const angle = t * 0.25;
      birdsRef.current.position.x = Math.cos(angle) * 24 + 8;
      birdsRef.current.position.z = Math.sin(angle) * 20;
      birdsRef.current.rotation.y = -angle;
    }
  });

  const clouds = [
    [-26, 22, -24, 1.2],
    [14, 25, -30, 1.5],
    [36, 21, 12, 1.1],
    [-34, 24, 22, 1.3],
  ];

  return (
    <>
      {isNight ? (
        <mesh position={[-36, 36, -42]}>
          <sphereGeometry args={[3.2, 24, 24]} />
          <meshStandardMaterial color="#fff8e0" emissive="#d8e8ff" emissiveIntensity={1.2} />
        </mesh>
      ) : (
        <mesh position={[32, 42, 24]}>
          <sphereGeometry args={[4.2, 24, 24]} />
          <meshStandardMaterial color="#fff3b0" emissive="#ffbe42" emissiveIntensity={1.5} />
        </mesh>
      )}

      {isNight &&
        stars.map(([sx, sy, sz, sr], i) => (
          <mesh key={i} position={[sx, sy, sz]}>
            <sphereGeometry args={[sr, 6, 6]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        ))}

      <group ref={cloudsRef}>
        {clouds.map(([cx, cy, cz, sc], i) => (
          <group key={i} position={[cx, cy, cz]} scale={[sc, sc * 0.65, sc]}>
            <mesh position={[0, 0, 0]}>
              <sphereGeometry args={[2.6, 14, 14]} />
              <meshStandardMaterial
                color={isNight ? "#4b6587" : "#ffffff"}
                transparent
                opacity={isNight ? 0.35 : 0.85}
                roughness={1}
              />
            </mesh>
            <mesh position={[2.2, -0.3, 0.4]}>
              <sphereGeometry args={[2.0, 14, 14]} />
              <meshStandardMaterial
                color={isNight ? "#4b6587" : "#ffffff"}
                transparent
                opacity={isNight ? 0.35 : 0.85}
                roughness={1}
              />
            </mesh>
            <mesh position={[-2.1, -0.4, -0.3]}>
              <sphereGeometry args={[1.9, 14, 14]} />
              <meshStandardMaterial
                color={isNight ? "#4b6587" : "#ffffff"}
                transparent
                opacity={isNight ? 0.35 : 0.85}
                roughness={1}
              />
            </mesh>
          </group>
        ))}
      </group>

      <group ref={birdsRef} position={[12, 13, 0]}>
        {[
          [0, 0, 0],
          [-1.2, 0.4, -1.1],
          [1.3, -0.2, -1.0],
          [-2.2, 0.6, -2.1],
        ].map(([bx, by, bz], i) => (
          <group key={i} position={[bx, by, bz]}>
            <Box p={[-0.22, 0, 0]} s={[0.42, 0.04, 0.16]} c={isNight ? "#e8f4ff" : "#1e324a"} rotation={[0, 0, 0.25]} />
            <Box p={[0.22, 0, 0]} s={[0.42, 0.04, 0.16]} c={isNight ? "#e8f4ff" : "#1e324a"} rotation={[0, 0, -0.25]} />
          </group>
        ))}
      </group>
    </>
  );
}

function CampusGrounds({ isNight }) {
  const treeCoords = [
    [-20, -24, 1.15, 0],
    [-12, -32, 1.3, 1],
    [13, -32, 1.2, 2],
    [20, -20, 1.1, 0],
    [20, -8, 1.25, 1],
    [20, 4, 1.15, 2],
    [20, 22, 1.3, 0],
    [12, 26, 1.1, 1],
    [-10, 24, 1.25, 2],
    [-20, 26, 1.15, 0],
    [-38, -22, 1.35, 1],
    [-38, 4, 1.2, 2],
    [-38, 28, 1.3, 0],
    [33, -24, 1.2, 1],
    [33, 22, 1.35, 2],
    [48, 16, 1.25, 0],
  ];

  return (
    <group>
      <mesh position={[4, -0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[124, 96]} />
        <meshStandardMaterial color={isNight ? "#13382e" : "#2f7d57"} roughness={0.92} />
      </mesh>

      <Box p={[0, 0.005, 16.5]} s={[4.2, 0.02, 9]} c={isNight ? "#334b63" : "#7c8d9e"} />
      <Box p={[-6, 0.005, 19.5]} s={[46, 0.02, 3.2]} c={isNight ? "#334b63" : "#7c8d9e"} />
      <Box p={[18, 0.005, 12]} s={[11, 0.02, 3.0]} c={isNight ? "#334b63" : "#7c8d9e"} />
      <Box p={[36, 0.005, 12]} s={[11, 0.02, 3.0]} c={isNight ? "#334b63" : "#7c8d9e"} />
      <Box p={[-19.5, 0.005, 2]} s={[3.0, 0.02, 38]} c={isNight ? "#334b63" : "#7c8d9e"} />

      <CampusBuilding p={[-28, 0, -10]} s={[11, 6.8, 13]} wall={isNight ? "#1a3b5c" : "#3b6998"} trim="#5ce1e6" rows={2} cols={3} ry={Math.PI / 2} isNight={isNight} />
      <CampusBuilding p={[-28, 0, 16]} s={[11, 5.6, 12]} wall={isNight ? "#1e3d59" : "#44739e"} trim="#ff7a6b" rows={2} cols={3} ry={Math.PI / 2} isNight={isNight} />
      <CampusBuilding p={[0, 0, -26]} s={[18, 7.2, 9]} wall={isNight ? "#16324f" : "#35608a"} trim="#ffa24a" rows={2} cols={4} isNight={isNight} />

      <RiverAndBridge isNight={isNight} />
      <BasketballCourt p={[43, 0, -12]} />

      {treeCoords.map(([x, z, sc, v], i) => (
        <Tree key={i} p={[x, 0, z]} scale={sc} variant={v} />
      ))}

      {[
        [-4.5, 13.4, "#ff7a6b"],
        [4.5, 13.4, "#ffa24a"],
        [-17.2, -13.2, "#5ce1e6"],
        [17.2, -13.2, "#ff9ec7"],
        [22.2, 8.8, "#ffa24a"],
        [22.2, 15.2, "#5ce1e6"],
        [32.2, 15.2, "#ff7a6b"],
      ].map(([bx, bz, col], i) => (
        <BushCluster key={i} p={[bx, 0, bz]} flower={col} isNight={isNight} />
      ))}

      <ParkBench p={[-6.5, 0, 17.2]} ry={0} />
      <ParkBench p={[6.5, 0, 17.2]} ry={0} />
      <ParkBench p={[21.5, 0, 2]} ry={Math.PI / 2} />
      <ParkBench p={[21.5, 0, -6]} ry={Math.PI / 2} />

      {[
        [-3.2, 14.5],
        [3.2, 14.5],
        [-17.5, 17.5],
        [16.5, 17.5],
        [22.2, 9.8],
        [31.8, 9.8],
      ].map(([lx, lz], i) => (
        <StreetLamp key={i} p={[lx, 0, lz]} isNight={isNight} />
      ))}

      <StrollingStudent
        path={[
          [-16, 19.5],
          [16, 19.5],
          [16, 12],
          [36, 12],
          [36, 4],
          [36, 12],
          [16, 12],
          [16, 19.5],
        ]}
        shirt="#ffa24a"
        hair="#2c1e16"
        speed={1.5}
        phase={0}
      />
      <StrollingStudent
        path={[
          [-19.5, -14],
          [-19.5, 18],
          [-4, 18],
          [-19.5, 18],
        ]}
        shirt="#ff7a6b"
        skin="#c68863"
        hair="#141b24"
        speed={1.35}
        phase={2.4}
      />
      <StrollingStudent
        path={[
          [39, -4],
          [46, -4],
          [46, -18],
          [39, -18],
        ]}
        shirt="#5ce1e6"
        skin="#8d5a3b"
        hair="#1b2432"
        speed={1.8}
        phase={1.1}
      />

      <Avatar p={[21.4, 0, -2.5]} ry={Math.PI / 2} shirt="#7aa2ff" hair="#7a3b1d" phase={0.4} />
      <Avatar p={[22.4, 0, -2.1]} ry={-Math.PI / 2.2} shirt="#ff9ec7" skin="#e0ac84" holding="book" phase={1.7} />

      <SkyAtmosphere isNight={isNight} />
    </group>
  );
}

/* ---------- Lighting & Labels ---------- */

function Spot({ from, to, color = "#ffe0b0", intensity = 120 }) {
  const target = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    target.position.set(to[0], to[1], to[2]);
    target.updateMatrixWorld();
  }, [target, to]);
  return (
    <>
      <primitive object={target} />
      <spotLight position={from} target={target} angle={0.7} penumbra={0.7} intensity={intensity} color={color} />
    </>
  );
}

// too far from walkable ground for a student to ever reach the circle
const NO_QUIZ = ["Science Lab", "Library & Cafeteria", "Admin Block", "Riverside"];

function Label({ t, p, canAdd, onAdd }) {
  return (
    <Html position={p} center distanceFactor={24} zIndexRange={[10, 0]} style={{ pointerEvents: canAdd ? "auto" : "none" }}>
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

/* ---------- The Classroom ---------- */

const DESK_X = [-8, -6, -1, 1, 6, 8];
const DESK_Z = [-5.6, -3.2, -0.8, 1.6, 4.0];
const DESKS = [];
DESK_Z.forEach((z, r) => DESK_X.forEach((x, c) => DESKS.push([x, z, r, c])));

const SHIRTS = ["#5ce1e6", "#ff7a6b", "#7aa2ff", "#ffa24a", "#e8f4ff", "#ff9ec7"];
const HAIRS = ["#1b2432", "#2c1e16", "#3a2a1d", "#141b24", "#7a3b1d"];
const SKINS = ["#f4c29f", "#e0ac84", "#c68863", "#8d5a3b", "#f0c9a4"];
const OCCUPIED = new Set(["0-0", "0-2", "0-5", "1-1", "1-3", "1-4", "2-0", "2-2", "2-5", "3-1", "3-3", "3-4", "4-0", "4-2", "4-5"]);

function Room({ showLabels, isNight, isAdmin, onAddSpot }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[32, 24]} />
        <meshStandardMaterial color={isNight ? "#12283f" : "#244363"} roughness={0.85} />
      </mesh>
      <Box p={[0, 0.02, 11]} s={[2.8, 0.04, 1.4]} c="#ff7a6b" />

      <Wall p={[0, 2.3, -12]} s={[32, 4.6, 0.3]} />
      <Wall p={[-16, 2.3, 0]} s={[0.3, 4.6, 24]} />
      <Wall p={[16, 2.3, 0]} s={[0.3, 4.6, 24]} />
      <Wall p={[-8.65, 2.3, 12]} s={[14.7, 4.6, 0.3]} />
      <Wall p={[8.65, 2.3, 12]} s={[14.7, 4.6, 0.3]} />
      <Wall p={[0, 3.6, 12]} s={[2.6, 2.0, 0.3]} />
      <Box p={[-1.3, 1.3, 12]} s={[0.2, 2.6, 0.36]} c="#ffa24a" e="#ffa24a" ei={isNight ? 0.45 : 0.15} />
      <Box p={[1.3, 1.3, 12]} s={[0.2, 2.6, 0.36]} c="#ffa24a" e="#ffa24a" ei={isNight ? 0.45 : 0.15} />

      <Box p={[0, 0.1, -10.2]} s={[30, 0.2, 3.6]} c="#0a2236" />
      <Box p={[0, 0.2, -8.4]} s={[30, 0.04, 0.1]} c="#ffa24a" e="#ffa24a" ei={isNight ? 0.8 : 0.25} />

      <Box p={[-4.5, 2.3, -11.82]} s={[8.4, 2.5, 0.08]} c="#14304b" />
      <Box p={[-4.5, 2.3, -11.76]} s={[8.0, 2.1, 0.05]} c="#f4fbff" e="#bfe3ff" ei={isNight ? 0.2 : 0.05} />
      <Box p={[-4.5, 1.1, -11.6]} s={[7.4, 0.06, 0.2]} c="#9fb8d4" />
      {[-7, -6.6, -6.2].map((x, i) => (
        <Box key={x} p={[x, 1.16, -11.55]} s={[0.14, 0.04, 0.04]} c={["#ff7a6b", "#2b6cff", "#2f9e5f"][i]} />
      ))}
      <Box p={[4.5, 2.4, -11.82]} s={[5.9, 2.9, 0.08]} c="#14304b" />
      <Box p={[4.5, 2.4, -11.76]} s={[5.5, 2.5, 0.05]} c="#0b1b3a" e="#2b6cff" ei={isNight ? 0.95 : 0.65} />
      <WallClock p={[0.6, 3.6, -11.8]} />

      <group position={[-2.5, 0.2, -9.6]}>
        <Box p={[0, 0.74, 0]} s={[2.4, 0.07, 1.0]} c="#ffa24a" />
        <Box p={[-1.1, 0.37, 0]} s={[0.08, 0.74, 0.9]} c="#14304b" />
        <Box p={[1.1, 0.37, 0]} s={[0.08, 0.74, 0.9]} c="#14304b" />
        <Box p={[0, 0.5, -0.3]} s={[2.1, 0.5, 0.05]} c="#14304b" />
        <Box p={[-0.5, 1.0, -0.2]} s={[0.6, 0.4, 0.04]} c="#0b1b3a" e="#2b6cff" ei={0.6} />
        <Box p={[-0.5, 0.86, -0.2]} s={[0.06, 0.2, 0.06]} c="#1a2b3d" />
        <Box p={[0.6, 0.82, 0]} s={[0.4, 0.09, 0.3]} c="#5ce1e6" />
        <Box p={[0.6, 0.9, 0]} s={[0.36, 0.07, 0.26]} c="#ff7a6b" />
      </group>
      <Chair p={[-2.5, 0.2, -10.7]} ry={Math.PI} seat="#ff7a6b" back="#ffa24a" />
      <Globe p={[1.4, 0.2, -9.9]} />
      <Avatar p={[4.0, 0.2, -9.6]} ry={0} shirt="#7aa2ff" hair="#2c1e16" role="teacher" phase={0.2} />

      {DESKS.map(([x, z, r, c], i) => (
        <group key={i}>
          <Desk p={[x, 0, z]} note={NOTE_COLORS[(r + c) % NOTE_COLORS.length]} />
          <Chair p={[x, 0, z + 0.95]} seat={(r + c) % 2 ? "#4b7bd1" : "#2f9fb0"} back={(r + c) % 2 ? "#7aa2ff" : "#5ce1e6"} />
          {OCCUPIED.has(`${r}-${c}`) && (
            <SeatedStudent
              p={[x, 0, z + 0.95]}
              shirt={SHIRTS[(r * 3 + c) % SHIRTS.length]}
              hair={HAIRS[(r + c * 2) % HAIRS.length]}
              skin={SKINS[(r * 2 + c) % SKINS.length]}
              phase={i * 0.7}
            />
          )}
        </group>
      ))}

      {[-6, -3, 0, 3].map((z, i) => (
        <ComputerStation
          key={z}
          p={[-14.2, 0, z]}
          ry={Math.PI / 2}
          student={
            i === 1
              ? { shirt: "#ffa24a", hair: "#1b2432", phase: 1.1 }
              : i === 3
                ? { shirt: "#5ce1e6", hair: "#3a2a1d", skin: "#c68863", phase: 2.2 }
                : null
          }
        />
      ))}

      {[-8, -3, 2, 7].map((z) => (
        <group key={z}>
          <Box p={[-15.86, 2.5, z]} s={[0.1, 1.8, 2.1]} c="#14304b" />
          <Box
            p={[-15.8, 2.5, z]}
            s={[0.08, 1.6, 1.9]}
            c={isNight ? "#4b7bd1" : "#d9f2ff"}
            e={isNight ? "#2b6cff" : "#a8dcff"}
            ei={isNight ? 0.35 : 0.75}
          />
          <Box p={[-15.76, 2.5, z]} s={[0.06, 1.6, 0.05]} c="#14304b" />
        </group>
      ))}

      <Cyl p={[12.4, 0.02, -6.2]} r={2.5} h={0.04} c="#ff7a6b" />
      <Cyl p={[12.4, 0.045, -6.2]} r={1.8} h={0.03} c="#ffa24a" />
      <Beanbag p={[11.6, 0.35, -6.8]} c="#5ce1e6" />
      <Beanbag p={[13.2, 0.35, -5.6]} c="#7aa2ff" />
      <Beanbag p={[12.8, 0.35, -7.1]} c="#e8f4ff" />
      <Bookshelf p={[15.3, 0, -5.5]} />
      <Avatar p={[11.4, 0, -5.2]} ry={-Math.PI / 4} shirt="#ff9ec7" hair="#7a3b1d" holding="book" phase={0.8} />
      <Avatar p={[13.6, 0, -6.4]} ry={Math.PI * 0.7} shirt="#ffa24a" hair="#141b24" skin="#8d5a3b" holding="book" phase={2.0} />

      {Array.from({ length: 9 }).map((_, i) => (
        <Locker key={i} p={[15.4, 0, 2 + i * 1.1]} c={i % 2 ? "#14304b" : "#1d4f7a"} />
      ))}

      <BulletinBoard p={[-8.5, 2.6, 11.8]} width={5.6} />
      <BulletinBoard p={[8.5, 2.6, 11.8]} width={5.6} />

      {[[-15, -11], [15, -11], [-15, 11], [15, 11], [-11, -7.8], [11, -7.8]].map(([x, z]) => (
        <Plant key={`${x}${z}`} p={[x, 0, z]} />
      ))}

      {[-8, 0, 8].map((x) =>
        [-7, -2, 3, 8].map((z) => (
          <Box
            key={`${x}${z}`}
            p={[x, 4.5, z]}
            s={[2.4, 0.08, 1.0]}
            c="#ffffff"
            e="#ffe9c4"
            ei={isNight ? 1.1 : 0.3}
          />
        ))
      )}
      <Box p={[4.5, 4.45, -3]} s={[0.06, 0.4, 0.06]} c="#2b3b4e" />
      <Box p={[4.5, 4.15, -3]} s={[0.8, 0.22, 0.5]} c="#e8f4ff" />
      <Cyl p={[4.5, 4.12, -3.28]} r={0.1} h={0.1} c="#0b1b3a" e="#2b6cff" ei={0.9} rotation={[Math.PI / 2, 0, 0]} />

      {showLabels &&
        LABELS.map((l) => (
          <Label key={l.t + l.p.join(",")} {...l} canAdd={Boolean(isAdmin) && !NO_QUIZ.includes(l.t)} onAdd={onAddSpot} />
        ))}
    </group>
  );
}

/* ---------- Camera rig ---------- */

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

/* ---------- Walk-mode collisions ---------- */

const inRect = (x, z, x1, x2, z1, z2) => x >= x1 && x <= x2 && z >= z1 && z <= z2;

const isBlockedClassroom = (x, z) => {
  const door = Math.abs(x) < 1.3;
  if (inRect(x, z, -16.2, 16.2, 11.85, 12.15) && !door) return true; // front wall
  if (inRect(x, z, -16.2, 16.2, -12.15, -11.85)) return true;        // back wall
  if (inRect(x, z, -16.15, -15.85, -12.2, 12.2)) return true;        // left wall
  if (inRect(x, z, 15.85, 16.15, -12.2, 12.2)) return true;          // right wall
  if (x > 23.6 && x < 30.4 && Math.abs(z - 12) > 1.6) return true;   // river (footbridge is the crossing)
  if (inRect(x, z, -34.5, -21.5, -15.5, -4.5)) return true;          // science lab
  if (inRect(x, z, -34, -22, 10.5, 21.5)) return true;               // library
  if (inRect(x, z, -9, 9, -30.5, -21.5)) return true;                // admin block
  return false;
};

/* ---------- Page ---------- */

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
  const storageKey = `metastorm_quiz_results_${spaceKey}_${getUserId()}_classroom`;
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
          <ResultScreenshot results={results} total={total} title="Classroom & Campus - Quiz Result" />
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

export default function Classroom({ space }) {
  const navigate = useNavigate();
  const api = useRef(null);
  const [labels, setLabels] = useState(true);
  const [activeView, setActiveView] = useState("overview");
  const [isNight, setIsNight] = useState(false);
  const [walk, setWalk] = useState(Boolean(space)); // walk mode is on when opened inside a space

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

  const skyColor = isNight ? "#04121f" : "#6bb8f2";

  return (
    <div style={{ position: "relative", width: "100%", height: "100vh", background: skyColor, overflow: "hidden", touchAction: "none", transition: "background 0.6s ease" }}>
      <Canvas
        shadows
        dpr={[1, 2]}
        style={{ width: "100%", height: "100%", display: "block", cursor: walk ? "default" : "grab" }}
        camera={{ position: VIEWS.overview.pos, fov: 50, near: 0.1, far: 260 }}
      >
        <color attach="background" args={[skyColor]} />
        <fog attach="fog" args={[skyColor, 95, 195]} />

        <hemisphereLight
          args={isNight ? ["#9ec7ff", "#0a1a2a", 0.85] : ["#ffffff", "#4d8a6e", 1.35]}
        />
        <directionalLight
          position={isNight ? [-22, 28, -24] : [22, 36, 18]}
          intensity={isNight ? 0.95 : 2.1}
          color={isNight ? "#b8d4ff" : "#fff6df"}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-45}
          shadow-camera-right={55}
          shadow-camera-top={38}
          shadow-camera-bottom={-38}
        />
        <Spot from={[-5, 4.3, -6]} to={[-4.5, 1.8, -11.5]} intensity={isNight ? 130 : 40} />
        <Spot from={[5, 4.3, -6]} to={[4.5, 1.8, -11.5]} color="#bfe3ff" intensity={isNight ? 130 : 40} />

        <CampusGrounds isNight={isNight} />
        <Room showLabels={labels} isNight={isNight} isAdmin={quiz.isAdmin} onAddSpot={setAddSpot} />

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
          speed={10}
          bounds={{ minX: -56, maxX: 64, minZ: -46, maxZ: 46 }}
          isBlocked={isBlockedClassroom}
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
          🏫 Classroom &amp; Campus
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
          <button style={gelBtn(!isNight)} aria-pressed={!isNight} onClick={() => setIsNight(false)}>
            ☀ Day
          </button>
          <button style={gelBtn(isNight)} aria-pressed={isNight} onClick={() => setIsNight(true)}>
            🌙 Night
          </button>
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
        <button style={gelBtn(activeView === "overview")} onClick={() => handleGo("overview")}>Overview</button>
        <button style={gelBtn(activeView === "campus")} onClick={() => handleGo("campus")}>Campus</button>
        <button style={gelBtn(activeView === "river")} onClick={() => handleGo("river")}>River</button>
        <button style={gelBtn(activeView === "top")} onClick={() => handleGo("top")}>Top view</button>
        <button style={gelBtn(activeView === "board")} onClick={() => handleGo("board")}>Board</button>
        <button style={gelBtn(activeView === "seat")} onClick={() => handleGo("seat")}>Seat view</button>
        <button style={gelBtn(activeView === "computers")} onClick={() => handleGo("computers")}>Computers</button>
        <button style={gelBtn(activeView === "reading")} onClick={() => handleGo("reading")}>Reading corner</button>
        <button style={gelBtn(labels)} aria-pressed={labels} onClick={() => setLabels((l) => !l)}>Labels</button>
      </div>
    </div>
  );
}