import * as THREE from "three";
import { AVATARS, buildModel, animateLimbs, disposeObj } from "./Avatar";
import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { io } from "socket.io-client";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:7000/api";
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API.replace(/\/api\/?$/, "");

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TYPING = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function getLocalIdentity() {
  const avatarIndex = Number(localStorage.getItem("avatarIndex")) || 0;
  const def = AVATARS[avatarIndex] || AVATARS[0];
  const name = localStorage.getItem("displayName")?.trim() || def.name;
  return { avatarIndex, name, def };
}

function makeTag(text, THREE_) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(10,20,40,0.65)";
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = "#ffffff";
  g.font = "bold 28px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(text || "Guest").slice(0, 20), 128, 33);
  const tex = new THREE_.CanvasTexture(c);
  if (THREE_.SRGBColorSpace) tex.colorSpace = THREE_.SRGBColorSpace;
  const mat = new THREE_.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  return new THREE_.Sprite(mat);
}

export function createAvatarPlayer({
  scene,
  camera,
  domElement,
  avatarIndex = 0,
  name = "",
  spawn = { x: 0, y: 0, z: 0 },
  groundY: groundYOption,
  scale = 1,
  speed = 5,
  jumpSpeed = 9,
  gravity = 26,
  cameraDistance = 9,
  cameraPitch = 0.4,
  bounds = null,
  isBlocked = null,
  facingOffset = 0,
  onMove = null,
}) {
  const def = AVATARS[avatarIndex] || AVATARS[0];
  const { group, limbs } = buildModel(def);
  group.scale.setScalar(scale);

  const holder = new THREE.Group();
  holder.add(group);
  holder.position.set(spawn.x, spawn.y, spawn.z);
  scene.add(holder);

  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  let height = box.max.y - box.min.y;
  if (!Number.isFinite(height) || height <= 0) height = 3.5 * scale;

  const tag = makeTag(name || def.name, THREE);
  const tagW = height * 0.9;
  tag.scale.set(tagW, tagW / 4, 1);
  tag.position.y = height + tagW / 8 + 0.1 * scale;
  holder.add(tag);

  const groundY = groundYOption ?? spawn.y;
  const st = { phase: 0 };
  const keys = new Set();
  let heading = Math.PI;
  let targetHeading = heading;
  let yaw = 0;
  let pitch = cameraPitch;
  let vy = 0;
  let grounded = true;
  let emitTimer = 0;
  let wasMoving = false;

  const GAME_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "Space"];
  const onKeyDown = (e) => {
    const t = e.target;
    if (t && (TYPING.has(t.tagName) || t.isContentEditable)) return;
    if (GAME_KEYS.includes(e.code)) {
      e.preventDefault();
      keys.add(e.code);
    }
  };
  const onKeyUp = (e) => keys.delete(e.code);
  const onBlur = () => keys.clear();

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const onDown = (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; };
  const onMovePointer = (e) => {
    if (!dragging) return;
    yaw -= (e.clientX - lastX) * 0.005;
    pitch = clamp(pitch + (e.clientY - lastY) * 0.004, 0.1, 1.2);
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onUp = () => { dragging = false; };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("pointermove", onMovePointer);
  window.addEventListener("pointerup", onUp);
  domElement?.addEventListener("pointerdown", onDown);

  const target = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const placeCamera = (k) => {
    const p = holder.position;
    target.set(p.x, p.y + height * 0.75, p.z);
    const dist = cameraDistance * scale;
    desired.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      target.y + Math.sin(pitch) * dist,
      target.z + Math.cos(yaw) * Math.cos(pitch) * dist
    );
    camera.position.lerp(desired, k);
    camera.lookAt(target);
  };
  placeCamera(1);

  const update = (rawDt) => {
    const dt = Math.min(rawDt || 0, 0.05);
    const p = holder.position;

    const fwd = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0);
    const side = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
    const moving = fwd !== 0 || side !== 0;

    if (moving) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      let dx = fx * fwd + rx * side;
      let dz = fz * fwd + rz * side;
      const len = Math.hypot(dx, dz);
      dx /= len;
      dz /= len;

      const step = speed * scale * dt;
      let nx = p.x + dx * step;
      let nz = p.z + dz * step;
      if (bounds) {
        nx = clamp(nx, bounds.minX, bounds.maxX);
        nz = clamp(nz, bounds.minZ, bounds.maxZ);
      }
      if (!isBlocked || !isBlocked(nx, nz)) {
        p.x = nx;
        p.z = nz;
      } else if (!isBlocked(nx, p.z)) {
        p.x = nx;
      } else if (!isBlocked(p.x, nz)) {
        p.z = nz;
      }
      targetHeading = Math.atan2(dx, dz);
    }

    let diff = targetHeading - heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    heading += diff * Math.min(1, 12 * dt);
    group.rotation.y = heading + facingOffset;

    if (grounded && keys.has("Space")) {
      vy = jumpSpeed * scale;
      grounded = false;
    }
    if (!grounded) {
      vy -= gravity * scale * dt;
      p.y += vy * dt;
      if (p.y <= groundY) {
        p.y = groundY;
        vy = 0;
        grounded = true;
      }
    }

    const active = moving || !grounded;
    animateLimbs(limbs, st, dt, moving && grounded);
    placeCamera(1 - Math.exp(-10 * dt));

    if (onMove) {
      emitTimer += dt;
      if ((active && emitTimer >= 0.05) || (!active && wasMoving)) {
        emitTimer = 0;
        onMove({
          pos: { x: p.x, y: p.y, z: p.z },
          heading: group.rotation.y,
          moving: moving && grounded,
        });
      }
    }
    wasMoving = active;
  };

  const dispose = () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("pointermove", onMovePointer);
    window.removeEventListener("pointerup", onUp);
    domElement?.removeEventListener("pointerdown", onDown);
    scene.remove(holder);
    holder.remove(tag);
    tag.material.map?.dispose();
    tag.material.dispose();
    disposeObj(group);
  };

  return { update, dispose, holder };
}

/* ---------- Remote Player Mesh ---------- */

function RemoteAvatar({ player, scale = 0.5 }) {
  const { scene } = useThree();
  const entityRef = useRef(null);
  const latestRef = useRef(player);
  latestRef.current = player;

  useEffect(() => {
    const def = AVATARS[player.avatarIndex] || AVATARS[0];
    const { group, limbs } = buildModel(def);
    group.scale.setScalar(scale);

    const holder = new THREE.Group();
    holder.add(group);
    holder.position.set(player.pos?.x ?? 0, player.pos?.y ?? 0, player.pos?.z ?? 9);
    group.rotation.y = player.heading ?? Math.PI;
    scene.add(holder);

    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    let height = box.max.y - box.min.y;
    if (!Number.isFinite(height) || height <= 0) height = 3.5 * scale;

    const tag = makeTag(player.name || def.name, THREE);
    const tagW = height * 0.9;
    tag.scale.set(tagW, tagW / 4, 1);
    tag.position.y = height + tagW / 8 + 0.1 * scale;
    holder.add(tag);

    entityRef.current = { holder, group, limbs, st: { phase: 0 } };

    return () => {
      scene.remove(holder);
      holder.remove(tag);
      tag.material.map?.dispose();
      tag.material.dispose();
      disposeObj(group);
      entityRef.current = null;
    };
  }, [scene, player.id, player.avatarIndex, player.name, scale]);

  useFrame((_, rawDt) => {
    const ent = entityRef.current;
    const p = latestRef.current;
    if (!ent || !p?.pos) return;

    const dt = Math.min(rawDt || 0, 0.05);
    const k = 1 - Math.exp(-14 * dt);

    ent.holder.position.x = THREE.MathUtils.lerp(ent.holder.position.x, p.pos.x, k);
    ent.holder.position.y = THREE.MathUtils.lerp(ent.holder.position.y, p.pos.y, k);
    ent.holder.position.z = THREE.MathUtils.lerp(ent.holder.position.z, p.pos.z, k);

    const targetRot = p.heading ?? Math.PI;
    const diff = Math.atan2(Math.sin(targetRot - ent.group.rotation.y), Math.cos(targetRot - ent.group.rotation.y));
    ent.group.rotation.y += diff * k;

    animateLimbs(ent.limbs, ent.st, dt, Boolean(p.moving));
  });

  return null;
}

/* ---------- Multiplayer Controller ---------- */

export function AvatarController({ enabled = true, roomId, ...options }) {
  const { scene, camera, gl } = useThree();
  const playerRef = useRef(null);
  const socketRef = useRef(null);
  const optsRef = useRef(options);
  optsRef.current = options;

  const spawnRef = useRef(null);
  if (!spawnRef.current) {
    const base = options.spawn || { x: 0, y: 0, z: 9 };
    const spread = options.spawnSpread ?? 3;
    const jitter = () => (Math.random() - 0.5) * spread;
    spawnRef.current = { x: base.x + jitter(), y: base.y, z: base.z + jitter() };
  }

  const posRef = useRef(null);
  const headingRef = useRef(Math.PI);

  const [remotePlayers, setRemotePlayers] = useState({});

  // Connect to the Socket.IO game room whenever inside a space
  useEffect(() => {
    if (!roomId) return;

    const token = localStorage.getItem("token");
    const socket = io(SOCKET_URL, {
      withCredentials: true,
      auth: { token },
    });
    socketRef.current = socket;

    const { avatarIndex, name } = getLocalIdentity();

    socket.on("connect", () => {
      socket.emit("join-space", {
        roomId,
        name,
        avatarIndex,
        pos: posRef.current || spawnRef.current,
        heading: headingRef.current,
      });
    });

    socket.on("connect_error", (err) => {
      console.warn("Game socket can't connect to", SOCKET_URL, "-", err.message);
    });

    socket.on("space-full", ({ message }) => {
      console.warn(message);
      alert(message);
    });

    socket.on("space-players", (allPlayers) => {
      const others = {};
      Object.entries(allPlayers || {}).forEach(([id, data]) => {
        if (id !== socket.id) others[id] = data;
      });
      setRemotePlayers(others);
    });

    socket.on("player-joined", (data) => {
      if (data.id === socket.id) return;
      setRemotePlayers((prev) => ({ ...prev, [data.id]: data }));
    });

    socket.on("player-moved", ({ id, pos, heading, moving }) => {
      setRemotePlayers((prev) => {
        if (!prev[id]) return prev;
        return {
          ...prev,
          [id]: { ...prev[id], pos, heading, moving },
        };
      });
    });

    socket.on("player-left", (id) => {
      setRemotePlayers((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    });

    return () => {
      socket.emit("leave-space");
      socket.disconnect();
      socketRef.current = null;
      setRemotePlayers({});
    };
  }, [roomId]);

  // Local player controller (walk mode)
  useEffect(() => {
    if (!enabled) return;

    const { avatarIndex, name } = getLocalIdentity();
    const start = posRef.current || spawnRef.current;

    const player = createAvatarPlayer({
      scene,
      camera,
      domElement: gl.domElement,
      avatarIndex,
      name,
      ...optsRef.current,
      spawn: start,
      groundY: spawnRef.current.y,
      onMove: (payload) => {
        posRef.current = payload.pos;
        headingRef.current = payload.heading;
        socketRef.current?.emit("player-move", { roomId, ...payload });
        optsRef.current.onMove?.(payload.pos.x, payload.pos.z); // for proximity quiz
      },
    });
    playerRef.current = player;
    // report the starting spot, before the first step
    optsRef.current.onMove?.(start.x, start.z);

    return () => {
      player.dispose();
      playerRef.current = null;
    };
  }, [enabled, scene, camera, gl, roomId]);

  useFrame((_, dt) => playerRef.current?.update(dt));

  return (
    <>
      {Object.values(remotePlayers).map((p) => (
        <RemoteAvatar key={p.id} player={p} scale={optsRef.current.scale ?? 0.5} />
      ))}
    </>
  );
}