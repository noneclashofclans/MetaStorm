import * as THREE from 'three'


const TAU = Math.PI * 2

/* name, gender, skin, hair, hairstyle, top, bottom, eyes, extra, accent, skirt */
const A = (name, g, skin, hair, style, top, bottom, eyes, extra, acc, skirt = false) =>
  ({ name, g, skin, hair, style, top, bottom, eyes, extra, acc, skirt })

export const AVATARS = [
  // ---- male (0-14) ----
  A('Aarav', 'm', '#e0a878', '#1b1523', 'short', '#3b82f6', '#2a2438', '#3a2a20', 'none', '#ff9f43'),
  A('Kabir', 'm', '#c68a5c', '#1b1523', 'spiky', '#ff9f43', '#34405e', '#3a2a20', 'none', '#ffffff'),
  A('Rohan', 'm', '#f5c9a0', '#3b2417', 'side', '#1fd1c3', '#2a2438', '#2b6cff', 'glasses', '#111111'),
  A('Arjun', 'm', '#9a6440', '#1b1523', 'buzz', '#e0457b', '#2a2438', '#3a2a20', 'none', '#ffffff'),
  A('Vivaan', 'm', '#e0a878', '#6b3f26', 'curly', '#8f7bff', '#34405e', '#3a2a20', 'beard', '#6b3f26'),
  A('Ishaan', 'm', '#ffe0c8', '#d9a441', 'short', '#4a5a8a', '#2a2438', '#35a0e0', 'cap', '#ff5a5a'),
  A('Dev', 'm', '#6e4430', '#1b1523', 'mohawk', '#ffd84d', '#2a2438', '#3a2a20', 'none', '#ffffff'),
  A('Neel', 'm', '#c68a5c', '#3b2417', 'side', '#2fb58a', '#34405e', '#3a2a20', 'glasses', '#222233'),
  A('Yash', 'm', '#f5c9a0', '#1b1523', 'spiky', '#5b6dff', '#2a2438', '#3a2a20', 'band', '#ff9f43'),
  A('Karan', 'm', '#9a6440', '#6b3f26', 'short', '#c4c4cf', '#2a2438', '#3a2a20', 'beard', '#6b3f26'),
  A('Sameer', 'm', '#e0a878', '#1b1523', 'curly', '#ff7aa8', '#34405e', '#3a2a20', 'beanie', '#3b82f6'),
  A('Raj', 'm', '#c68a5c', '#a8672d', 'side', '#12a3a3', '#2a2438', '#3a2a20', 'none', '#ffffff'),
  A('Ayaan', 'm', '#ffe0c8', '#3b2417', 'buzz', '#ff9f43', '#34405e', '#35a0e0', 'cap', '#1fd1c3'),
  A('Veer', 'm', '#6e4430', '#1b1523', 'curly', '#4ade80', '#2a2438', '#3a2a20', 'glasses', '#111111'),
  A('Omar', 'm', '#9a6440', '#1b1523', 'short', '#7c3aed', '#2a2438', '#3a2a20', 'beard', '#1b1523'),
  // ---- female (15-29) ----
  A('Mira', 'f', '#e0a878', '#1b1523', 'bob', '#6b3f3a', '#2a2438', '#35e0e0', 'clip', '#ff9f43'),
  A('Anaya', 'f', '#f5c9a0', '#3b2417', 'long', '#ff7aa8', '#34405e', '#3a2a20', 'none', '#ffffff', true),
  A('Diya', 'f', '#c68a5c', '#1b1523', 'pony', '#8f7bff', '#2a2438', '#3a2a20', 'band', '#ffd84d'),
  A('Saanvi', 'f', '#e0a878', '#1b1523', 'buns', '#1fd1c3', '#34405e', '#3a2a20', 'none', '#ffffff', true),
  A('Riya', 'f', '#ffe0c8', '#e0457b', 'pixie', '#ffd84d', '#2a2438', '#35a0e0', 'clip', '#ffffff'),
  A('Kiara', 'f', '#9a6440', '#1b1523', 'braid', '#ff9f43', '#34405e', '#3a2a20', 'none', '#ffffff'),
  A('Tara', 'f', '#f5c9a0', '#a8672d', 'long', '#4a6cff', '#2a2438', '#35e0a0', 'glasses', '#222233', true),
  A('Isha', 'f', '#c68a5c', '#1b1523', 'bob', '#e0457b', '#34405e', '#3a2a20', 'band', '#ffffff'),
  A('Meera', 'f', '#6e4430', '#1b1523', 'buns', '#c4a2ff', '#2a2438', '#3a2a20', 'none', '#ffffff', true),
  A('Priya', 'f', '#e0a878', '#3b2417', 'pony', '#2fb58a', '#34405e', '#3a2a20', 'clip', '#ff5a5a'),
  A('Naina', 'f', '#ffe0c8', '#d9a441', 'long', '#7c3aed', '#2a2438', '#35a0e0', 'none', '#ffffff', true),
  A('Zoya', 'f', '#9a6440', '#1b1523', 'pixie', '#ff9f43', '#34405e', '#3a2a20', 'glasses', '#222233'),
  A('Aditi', 'f', '#f5c9a0', '#6b3f26', 'braid', '#12a3a3', '#2a2438', '#3a2a20', 'band', '#ff7aa8'),
  A('Sara', 'f', '#c68a5c', '#c4c4cf', 'bob', '#5b6dff', '#34405e', '#3a2a20', 'beanie', '#ff7aa8'),
  A('Leela', 'f', '#e0a878', '#4a6cff', 'buns', '#ff7aa8', '#2a2438', '#3a2a20', 'clip', '#ffd84d', true),
]

/* ---------------- model building ---------------- */

const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true })
const part = (geo, color, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat(color))
  m.position.set(x, y, z)
  m.castShadow = true
  return m
}
const pivot = (x, y, z) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  return g
}
export const disposeObj = (o) =>
  o.traverse((n) => {
    if (n.geometry) n.geometry.dispose()
    if (n.material) {
      if (n.material.map) n.material.map.dispose()
      n.material.dispose()
    }
  })

function addHair(head, def) {
  const c = def.hair
  const cap = (r = 1.03, phi = 0.62) =>
    head.add(part(new THREE.SphereGeometry(r, 16, 12, 0, TAU, 0, Math.PI * phi), c, 0, 0.05, -0.02))
  const box = (w, h, d, x, y, z, rz = 0) => {
    const m = part(new THREE.BoxGeometry(w, h, d), c, x, y, z)
    m.rotation.z = rz
    head.add(m)
  }
  const ball = (r, x, y, z) => head.add(part(new THREE.SphereGeometry(r, 10, 8), c, x, y, z))
  const fringe = () => box(1.7, 0.35, 0.5, 0, 0.58, 0.6)

  switch (def.style) {
    case 'bob':
      cap(); fringe()
      box(0.32, 1.3, 1.1, -0.92, -0.15, -0.05); box(0.32, 1.3, 1.1, 0.92, -0.15, -0.05); box(1.8, 1.2, 0.3, 0, -0.1, -0.85)
      break
    case 'long':
      cap(); fringe()
      box(0.32, 2.1, 1.1, -0.92, -0.7, -0.05); box(0.32, 2.1, 1.1, 0.92, -0.7, -0.05); box(1.8, 2.1, 0.3, 0, -0.7, -0.85)
      break
    case 'pony':
      cap(); fringe()
      box(0.3, 0.9, 1, -0.92, 0, -0.05); box(0.3, 0.9, 1, 0.92, 0, -0.05); box(1.7, 0.9, 0.3, 0, 0.1, -0.85)
      box(0.45, 1.5, 0.45, 0, -0.4, -1.25); ball(0.2, 0, 0.35, -1.1)
      break
    case 'buns':
      cap(); fringe()
      box(0.28, 0.8, 1, -0.93, 0.05, -0.05); box(0.28, 0.8, 1, 0.93, 0.05, -0.05)
      ball(0.4, -0.8, 0.85, -0.1); ball(0.4, 0.8, 0.85, -0.1)
      break
    case 'pixie':
      cap(1.03, 0.6); box(1.3, 0.25, 0.5, 0.25, 0.55, 0.62, -0.2)
      box(0.25, 0.7, 0.9, -0.95, -0.05, 0); box(0.25, 0.7, 0.9, 0.95, -0.05, 0)
      break
    case 'braid':
      cap(); fringe()
      box(0.3, 1, 1, -0.92, -0.05, -0.05); box(0.3, 1, 1, 0.92, -0.05, -0.05); box(1.7, 0.8, 0.3, 0, 0.1, -0.85)
      ball(0.28, 0, -0.35, -1); ball(0.26, 0, -0.75, -1.02); ball(0.24, 0, -1.1, -1)
      break
    case 'short':
      cap(1.03, 0.58); box(1.6, 0.22, 0.4, 0, 0.62, 0.62)
      break
    case 'spiky':
      cap(1.02, 0.55)
      ;[-0.7, -0.35, 0, 0.35, 0.7].forEach((x) => {
        const cone = part(new THREE.ConeGeometry(0.28, 0.7, 5), c, x, 0.98 - Math.abs(x) * 0.25, 0.05)
        cone.rotation.z = -x * 0.6
        head.add(cone)
      })
      break
    case 'side':
      cap(1.03, 0.6); box(1.3, 0.3, 0.5, 0.25, 0.6, 0.62, -0.22); box(0.3, 0.5, 0.9, -0.95, 0, 0); box(0.3, 0.5, 0.9, 0.95, 0, 0)
      break
    case 'buzz':
      cap(0.99, 0.5)
      break
    case 'curly':
      cap(1, 0.5)
      for (let i = 0; i < 6; i++) ball(0.4, Math.cos((i / 6) * TAU) * 0.65, 0.8, Math.sin((i / 6) * TAU) * 0.55 - 0.05)
      ball(0.45, 0, 1, 0)
      break
    case 'mohawk':
      cap(0.99, 0.5); box(0.32, 0.55, 1.5, 0, 1, -0.05)
      break
    default:
      cap()
  }
}

function addExtra(head, def) {
  const a = def.acc
  switch (def.extra) {
    case 'glasses':
      ;[-0.33, 0.33].forEach((x) => head.add(part(new THREE.TorusGeometry(0.2, 0.035, 6, 14), a, x, -0.08, 0.9)))
      head.add(part(new THREE.BoxGeometry(0.2, 0.04, 0.04), a, 0, -0.08, 0.92))
      break
    case 'cap':
      head.add(part(new THREE.SphereGeometry(1.08, 16, 10, 0, TAU, 0, Math.PI * 0.5), a, 0, 0.12, 0))
      head.add(part(new THREE.BoxGeometry(1.3, 0.08, 0.75), a, 0, 0.18, 0.95))
      break
    case 'beanie':
      head.add(part(new THREE.SphereGeometry(1.09, 16, 10, 0, TAU, 0, Math.PI * 0.55), a, 0, 0.1, 0))
      head.add(part(new THREE.SphereGeometry(0.22, 8, 6), a, 0, 1.22, 0))
      break
    case 'band': {
      const t = part(new THREE.TorusGeometry(0.98, 0.07, 6, 20), a, 0, 0.38, 0)
      t.rotation.x = Math.PI / 2
      head.add(t)
      break
    }
    case 'clip':
      head.add(part(new THREE.SphereGeometry(0.16, 8, 6), a, 0.78, 0.5, 0.45))
      break
    case 'beard':
      head.add(part(new THREE.BoxGeometry(1, 0.32, 0.45), def.hair, 0, -0.68, 0.62))
      break
    default:
  }
}

/* Builds one avatar model from a definition. Its front faces local +z. */
export function buildModel(def) {
  const group = new THREE.Group()
  const body = new THREE.Group() // bobs while walking
  group.add(body)

  const head = pivot(0, 2.55, 0)
  head.add(part(new THREE.SphereGeometry(0.95, 16, 12), def.skin))
  addHair(head, def)
  ;[-0.33, 0.33].forEach((x) => {
    const eye = part(new THREE.SphereGeometry(0.13, 8, 6), def.eyes, x, -0.08, 0.86)
    eye.scale.z = 0.5
    const cheek = part(new THREE.SphereGeometry(0.11, 8, 6), '#ff9fb0', x * 1.5, -0.35, 0.8)
    cheek.scale.z = 0.4
    head.add(eye, cheek)
  })
  addExtra(head, def)
  body.add(head)

  const w = def.g === 'm' ? 1.2 : 1
  body.add(part(new THREE.BoxGeometry(w, 1.1, 0.7), def.top, 0, 1.35, 0))
  const armL = pivot(-(w / 2 + 0.19), 1.8, 0)
  const armR = pivot(w / 2 + 0.19, 1.8, 0)
  ;[armL, armR].forEach((a) => {
    a.add(part(new THREE.BoxGeometry(0.3, 0.85, 0.32), def.top, 0, -0.4, 0))
    a.add(part(new THREE.SphereGeometry(0.17, 8, 6), def.skin, 0, -0.9, 0))
    body.add(a)
  })
  const legColor = def.skirt ? def.skin : def.bottom
  const legL = pivot(-0.27, 0.85, 0)
  const legR = pivot(0.27, 0.85, 0)
  ;[legL, legR].forEach((l) => {
    l.add(part(new THREE.BoxGeometry(0.4, 0.7, 0.42), legColor, 0, -0.35, 0))
    l.add(part(new THREE.BoxGeometry(0.45, 0.2, 0.6), '#f2efff', 0, -0.78, 0.07)) // shoes
    body.add(l)
  })
  if (def.skirt) body.add(part(new THREE.CylinderGeometry(0.5, 0.85, 0.55, 8), def.bottom, 0, 0.98, 0))

  return { group, limbs: { body, armL, armR, legL, legR } }
}

/* Swings the arms and legs and bobs the body. `st` is a { phase: 0 } object you keep per avatar. */
export function animateLimbs(limbs, st, dt, moving) {
  if (moving) st.phase += dt * 11
  const k = moving ? 1 : 0
  const s = Math.sin(st.phase) * 0.75 * k
  const e = Math.min(1, dt * 14)
  const { legL, legR, armL, armR, body } = limbs
  legL.rotation.x += (s - legL.rotation.x) * e
  legR.rotation.x += (-s - legR.rotation.x) * e
  armL.rotation.x += (-s * 0.8 - armL.rotation.x) * e
  armR.rotation.x += (s * 0.8 - armR.rotation.x) * e
  body.position.y += (Math.abs(Math.sin(st.phase)) * 0.14 * k - body.position.y) * e
}

function nameTag(name) {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 80
  const g = c.getContext('2d')
  g.font = '700 34px Figtree, system-ui, sans-serif'
  const w = g.measureText(name).width + 84
  const x = (320 - w) / 2
  g.fillStyle = 'rgba(4,18,31,.78)'
  g.beginPath()
  if (g.roundRect) g.roundRect(x, 10, w, 60, 30)
  else g.rect(x, 10, w, 60)
  g.fill()
  g.fillStyle = '#ffa24a' // badge dot
  g.beginPath()
  g.arc(x + 34, 40, 14, 0, TAU)
  g.fill()
  g.fillStyle = '#04121f'
  g.fillRect(x + 28, 38, 12, 6)
  g.fillStyle = '#5ce1e6'
  g.textBaseline = 'middle'
  g.fillText(name, x + 56, 42)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }))
  s.scale.set(4, 1, 1)
  s.position.y = 4.9
  s.renderOrder = 10
  return { sprite: s, tex }
}

/* The player: a group you move around. Call root.userData.setPreset(i) to swap the look,
   and root.userData.dispose() when you remove it from the scene. */
export function createAvatar({ name = 'Player', preset = 0 } = {}) {
  const root = new THREE.Group()
  const st = { phase: 0 }
  let model = null
  let limbs = null

  const setPreset = (i) => {
    if (model) { root.remove(model); disposeObj(model) }
    const b = buildModel(AVATARS[i] || AVATARS[0])
    model = b.group
    limbs = b.limbs
    root.add(model)
  }
  const { sprite, tex } = nameTag(name)
  root.add(sprite)
  root.userData.tex = tex
  root.userData.setPreset = setPreset
  root.userData.animate = (dt, moving) => animateLimbs(limbs, st, dt, moving)
  root.userData.dispose = () => {
    if (model) disposeObj(model)
    sprite.material.dispose()
    tex.dispose()
  }
  setPreset(preset)
  return root
}

/* ---------------- keyboard controller ---------------- */

const KEYS = {
  KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b',
  KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r',
}

/* Moves the avatar with W A S D / arrow keys, relative to where the camera looks.
   blocked(x, z) -> true if that spot is not walkable.
   heightAt(x, z) -> ground height (optional). */
export function createController({ avatar, camera, blocked = () => false, heightAt = () => 0, speed = 9 }) {
  const keys = new Set()
  const down = (e) => {
    const k = KEYS[e.code]
    // ignore typing in fields, and shortcuts like Ctrl+S / Cmd+A
    if (!k || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable="true"],[role="dialog"]')) return
    keys.add(k)
    e.preventDefault()
  }
  const up = (e) => KEYS[e.code] && keys.delete(KEYS[e.code])
  const clear = () => keys.clear()
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', clear)

  const f = new THREE.Vector3()
  const dir = new THREE.Vector3()

  return {
    update(dt) {
      const fwd = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0)
      const rt = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0)
      const moving = fwd !== 0 || rt !== 0
      if (moving) {
        camera.getWorldDirection(f)
        f.y = 0
        f.normalize()
        dir.set(-f.z * rt + f.x * fwd, 0, f.x * rt + f.z * fwd).normalize()
        const p = avatar.position
        const nx = p.x + dir.x * speed * dt
        const nz = p.z + dir.z * speed * dt
        if (!blocked(nx, p.z)) p.x = nx
        if (!blocked(p.x, nz)) p.z = nz
        const diff = ((((Math.atan2(dir.x, dir.z) - avatar.rotation.y + Math.PI) % TAU) + TAU) % TAU) - Math.PI
        avatar.rotation.y += diff * Math.min(1, dt * 14)
      }
      avatar.position.y = heightAt(avatar.position.x, avatar.position.z)
      avatar.userData.animate(dt, moving)
      return moving
    },
    dispose() {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    },
  }
}

/* ---------------- thumbnails ---------------- */

let thumbCache = null

/* Renders all 30 avatars once into small PNGs (one temporary WebGL canvas).
   Returns an array of data URLs, or null if WebGL isn't available. */
export function renderThumbnails(size = 240) {
  if (thumbCache) return thumbCache
  let r
  try {
    r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  } catch {
    return null
  }
  r.setPixelRatio(1)
  r.setSize(size, size)
  r.setClearColor(0x000000, 0)
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a8fb5', 1.6))
  const sun = new THREE.DirectionalLight('#ffffff', 1.6)
  sun.position.set(3, 6, 8)
  scene.add(sun)
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50)
  cam.position.set(0, 2.2, 9.5)
  cam.lookAt(0, 1.9, 0)
  thumbCache = AVATARS.map((def) => {
    const { group } = buildModel(def)
    group.rotation.y = 0.45
    scene.add(group)
    r.render(scene, cam)
    const url = r.domElement.toDataURL('image/png')
    scene.remove(group)
    disposeObj(group)
    return url
  })
  r.dispose()
  r.forceContextLoss()
  return thumbCache
}