import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";

const MIN_DIST = 4;
const MAX_DIST = 70;

const VIEWS = {
  overview: { pos: [0, 19, 27], target: [0, 0, 0] },
  top: { pos: [0, 42, 0.01], target: [0, 0, 0] },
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
  // faces -z (towards the board) by default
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

// Standing avatar (teacher, students). Faces +z by default.
function Avatar({ p, ry = 0, shirt = "#5ce1e6", pants = "#1a2b3d", skin = "#f4c29f", hair = "#1b2432", role = "guest", holding = null, phase = 0 }) {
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

// Seated student, faces -z (towards the board). Place it on a chair's position.
function SeatedStudent({ p, shirt = "#5ce1e6", pants = "#1a2b3d", skin = "#f4c29f", hair = "#1b2432", phase = 0 }) {
  const upperRef = useRef(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phase;
    if (upperRef.current) upperRef.current.rotation.x = 0.08 + Math.sin(t * 1.4) * 0.05; // leaning over the desk, writing
  });
  return (
    <group position={p}>
      {/* thighs + lower legs */}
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
        {/* arms reaching the desk */}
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
  // local frame: monitor at -z, chair at +z. rotate with ry to face a wall.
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

/* ---------- Lighting & Labels ---------- */

function Spot({ from, to, color = "#ffe0b0" }) {
  const target = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    target.position.set(to[0], to[1], to[2]);
    target.updateMatrixWorld();
  }, [target, to]);
  return (
    <>
      <primitive object={target} />
      <spotLight position={from} target={target} angle={0.7} penumbra={0.7} intensity={120} color={color} />
    </>
  );
}

function Label({ t, p }) {
  return (
    <Html position={p} center distanceFactor={22} zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
      <div
        style={{
          background: "rgba(4,18,31,.76)",
          color: "#e8f4ff",
          padding: "4px 11px",
          borderRadius: 999,
          fontSize: 12,
          fontWeight: 600,
          border: "1px solid rgba(255,255,255,.28)",
          whiteSpace: "nowrap",
          pointerEvents: "none",
          userSelect: "none",
          fontFamily: "system-ui, sans-serif",
          boxShadow: "0 4px 12px rgba(0,0,0,0.35)",
        }}
      >
        {t}
      </div>
    </Html>
  );
}

/* ---------- The Classroom ---------- */

// 6 columns (3 pairs) x 5 rows of desks, all facing the board
const DESK_X = [-8, -6, -1, 1, 6, 8];
const DESK_Z = [-5.6, -3.2, -0.8, 1.6, 4.0];
const DESKS = [];
DESK_Z.forEach((z, r) => DESK_X.forEach((x, c) => DESKS.push([x, z, r, c])));

// which desks have a seated student (row-col) and what they wear
const SHIRTS = ["#5ce1e6", "#ff7a6b", "#7aa2ff", "#ffa24a", "#e8f4ff", "#ff9ec7"];
const HAIRS = ["#1b2432", "#2c1e16", "#3a2a1d", "#141b24", "#7a3b1d"];
const SKINS = ["#f4c29f", "#e0ac84", "#c68863", "#8d5a3b", "#f0c9a4"];
const OCCUPIED = new Set(["0-0", "0-2", "0-5", "1-1", "1-3", "1-4", "2-0", "2-2", "2-5", "3-1", "3-3", "3-4", "4-0", "4-2", "4-5"]);

function Room({ showLabels }) {
  return (
    <group>
      {/* floor + door mat */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[32, 24]} />
        <meshStandardMaterial color="#12283f" roughness={0.85} />
      </mesh>
      <Box p={[0, 0.02, 11]} s={[2.8, 0.04, 1.4]} c="#ff7a6b" />

      {/* translucent walls, door gap at the front */}
      <Wall p={[0, 2.3, -12]} s={[32, 4.6, 0.3]} />
      <Wall p={[-16, 2.3, 0]} s={[0.3, 4.6, 24]} />
      <Wall p={[16, 2.3, 0]} s={[0.3, 4.6, 24]} />
      <Wall p={[-8.65, 2.3, 12]} s={[14.7, 4.6, 0.3]} />
      <Wall p={[8.65, 2.3, 12]} s={[14.7, 4.6, 0.3]} />
      <Wall p={[0, 3.6, 12]} s={[2.6, 2.0, 0.3]} />
      <Box p={[-1.3, 1.3, 12]} s={[0.2, 2.6, 0.36]} c="#ffa24a" e="#ffa24a" ei={0.35} />
      <Box p={[1.3, 1.3, 12]} s={[0.2, 2.6, 0.36]} c="#ffa24a" e="#ffa24a" ei={0.35} />

      {/* teaching platform */}
      <Box p={[0, 0.1, -10.2]} s={[30, 0.2, 3.6]} c="#0a2236" />
      <Box p={[0, 0.2, -8.4]} s={[30, 0.04, 0.1]} c="#ffa24a" e="#ffa24a" />

      {/* whiteboard, smart board, clock */}
      <Box p={[-4.5, 2.3, -11.82]} s={[8.4, 2.5, 0.08]} c="#14304b" />
      <Box p={[-4.5, 2.3, -11.76]} s={[8.0, 2.1, 0.05]} c="#f4fbff" e="#bfe3ff" ei={0.15} />
      <Box p={[-4.5, 1.1, -11.6]} s={[7.4, 0.06, 0.2]} c="#9fb8d4" />
      {[-7, -6.6, -6.2].map((x, i) => (
        <Box key={x} p={[x, 1.16, -11.55]} s={[0.14, 0.04, 0.04]} c={["#ff7a6b", "#2b6cff", "#2f9e5f"][i]} />
      ))}
      <Box p={[4.5, 2.4, -11.82]} s={[5.9, 2.9, 0.08]} c="#14304b" />
      <Box p={[4.5, 2.4, -11.76]} s={[5.5, 2.5, 0.05]} c="#0b1b3a" e="#2b6cff" ei={0.9} />
      <WallClock p={[0.6, 3.6, -11.8]} />

      {/* teacher's desk, chair, globe, teacher */}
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

      {/* student desks, chairs and seated students */}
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

      {/* computer corner (left) */}
      {[-6, -3, 0, 3].map((z, i) => (
        <ComputerStation
          key={z}
          p={[-14.2, 0, z]}
          ry={Math.PI / 2}
          student={i === 1 ? { shirt: "#ffa24a", hair: "#1b2432", phase: 1.1 } : i === 3 ? { shirt: "#5ce1e6", hair: "#3a2a1d", skin: "#c68863", phase: 2.2 } : null}
        />
      ))}

      {/* windows along the left wall */}
      {[-8, -3, 2, 7].map((z) => (
        <group key={z}>
          <Box p={[-15.86, 2.5, z]} s={[0.1, 1.8, 2.1]} c="#14304b" />
          <Box p={[-15.8, 2.5, z]} s={[0.08, 1.6, 1.9]} c="#bfe3ff" e="#7aa2ff" ei={0.55} />
          <Box p={[-15.76, 2.5, z]} s={[0.06, 1.6, 0.05]} c="#14304b" />
        </group>
      ))}

      {/* reading corner (right-back) */}
      <Cyl p={[12.4, 0.02, -6.2]} r={2.5} h={0.04} c="#ff7a6b" />
      <Cyl p={[12.4, 0.045, -6.2]} r={1.8} h={0.03} c="#ffa24a" />
      <Beanbag p={[11.6, 0.35, -6.8]} c="#5ce1e6" />
      <Beanbag p={[13.2, 0.35, -5.6]} c="#7aa2ff" />
      <Beanbag p={[12.8, 0.35, -7.1]} c="#e8f4ff" />
      <Bookshelf p={[15.3, 0, -5.5]} />
      <Avatar p={[11.4, 0, -5.2]} ry={-Math.PI / 4} shirt="#ff9ec7" hair="#7a3b1d" holding="book" phase={0.8} />
      <Avatar p={[13.6, 0, -6.4]} ry={Math.PI * 0.7} shirt="#ffa24a" hair="#141b24" skin="#8d5a3b" holding="book" phase={2.0} />

      {/* lockers (right wall) */}
      {Array.from({ length: 9 }).map((_, i) => (
        <Locker key={i} p={[15.4, 0, 2 + i * 1.1]} c={i % 2 ? "#14304b" : "#1d4f7a"} />
      ))}

      {/* bulletin boards inside the front wall */}
      <BulletinBoard p={[-8.5, 2.6, 11.8]} width={5.6} />
      <BulletinBoard p={[8.5, 2.6, 11.8]} width={5.6} />

      {/* plants */}
      {[[-15, -11], [15, -11], [-15, 11], [15, 11], [-11, -7.8], [11, -7.8]].map(([x, z]) => (
        <Plant key={`${x}${z}`} p={[x, 0, z]} />
      ))}

      {/* ceiling panel lights + projector */}
      {[-8, 0, 8].map((x) =>
        [-7, -2, 3, 8].map((z) => (
          <Box key={`${x}${z}`} p={[x, 4.5, z]} s={[2.4, 0.08, 1.0]} c="#ffffff" e="#ffe9c4" ei={0.9} />
        ))
      )}
      <Box p={[4.5, 4.45, -3]} s={[0.06, 0.4, 0.06]} c="#2b3b4e" />
      <Box p={[4.5, 4.15, -3]} s={[0.8, 0.22, 0.5]} c="#e8f4ff" />
      <Cyl p={[4.5, 4.12, -3.28]} r={0.1} h={0.1} c="#0b1b3a" e="#2b6cff" ei={0.9} rotation={[Math.PI / 2, 0, 0]} />

      {showLabels && LABELS.map((l) => <Label key={l.t + l.p.join(",")} {...l} />)}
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

/* ---------- Page ---------- */

const glass = {
  background: "linear-gradient(135deg, rgba(255,255,255,.18), rgba(255,255,255,.05))",
  backdropFilter: "blur(16px) saturate(170%)",
  WebkitBackdropFilter: "blur(16px) saturate(170%)",
  border: "1px solid rgba(255,255,255,.2)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.4), 0 10px 30px rgba(2,8,18,.4)",
  color: "#e8f4ff",
  fontFamily: "system-ui, sans-serif",
};

const btn = (on) => ({
  padding: "9px 15px",
  border: 0,
  borderRadius: 999,
  background: on ? "#ffa24a" : "rgba(255,255,255,.1)",
  color: on ? "#1a1300" : "#e8f4ff",
  font: "600 13px system-ui, sans-serif",
  cursor: "pointer",
  pointerEvents: "auto",
  transition: "background 0.2s ease, transform 0.15s ease",
});

export default function Classroom() {
  const api = useRef(null);
  const [labels, setLabels] = useState(true);
  const [activeView, setActiveView] = useState("overview");

  const handleGo = (view) => {
    setActiveView(view);
    api.current?.go(view);
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "100vh", background: "#04121f", overflow: "hidden", touchAction: "none" }}>
      <Canvas
        shadows
        dpr={[1, 2]}
        style={{ width: "100%", height: "100%", display: "block", cursor: "grab" }}
        camera={{ position: VIEWS.overview.pos, fov: 50, near: 0.1, far: 220 }}
      >
        <color attach="background" args={["#04121f"]} />
        <fog attach="fog" args={["#04121f", 80, 150]} />

        <hemisphereLight args={["#bfe3ff", "#0a1a2a", 0.95]} />
        <directionalLight
          position={[14, 26, 12]}
          intensity={1.3}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-22}
          shadow-camera-right={22}
          shadow-camera-top={18}
          shadow-camera-bottom={-18}
        />
        <Spot from={[-5, 4.3, -6]} to={[-4.5, 1.8, -11.5]} />
        <Spot from={[5, 4.3, -6]} to={[4.5, 1.8, -11.5]} color="#bfe3ff" />

        <Room showLabels={labels} />

        <OrbitControls
          makeDefault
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
      </Canvas>

      <div
        style={{
          ...glass,
          position: "absolute",
          top: 16,
          left: 16,
          padding: "12px 18px",
          borderRadius: 18,
          maxWidth: "calc(100% - 32px)",
          pointerEvents: "none",
          userSelect: "none",
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 18 }}>Classroom</div>
        <div style={{ fontSize: 13, opacity: 0.82, marginTop: 2 }}>Drag to rotate · right-drag to pan · scroll or pinch to zoom</div>
      </div>

      <div
        style={{
          ...glass,
          position: "absolute",
          bottom: 16,
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: 6,
          padding: 8,
          borderRadius: 28,
          maxWidth: "calc(100% - 24px)",
          pointerEvents: "none",
        }}
      >
        <button style={btn(false)} onClick={() => api.current?.zoom(1.35)} aria-label="Zoom out">−</button>
        <button style={btn(false)} onClick={() => api.current?.zoom(0.72)} aria-label="Zoom in">+</button>
        <button style={btn(activeView === "overview")} onClick={() => handleGo("overview")}>Overview</button>
        <button style={btn(activeView === "top")} onClick={() => handleGo("top")}>Top view</button>
        <button style={btn(activeView === "board")} onClick={() => handleGo("board")}>Board</button>
        <button style={btn(activeView === "seat")} onClick={() => handleGo("seat")}>Seat view</button>
        <button style={btn(activeView === "computers")} onClick={() => handleGo("computers")}>Computers</button>
        <button style={btn(activeView === "reading")} onClick={() => handleGo("reading")}>Reading corner</button>
        <button style={btn(labels)} aria-pressed={labels} onClick={() => setLabels((l) => !l)}>Labels</button>
      </div>
    </div>
  );
}