import * as THREE from "three";
const TAU = Math.PI * 2;

const SKIN = {
  porcelain: "#f6dcc6",
  fair: "#ecc19b",
  tan: "#d39a6c",
  olive: "#bf8a5a",
  brown: "#99623a",
  deep: "#6b4226",
  ebony: "#4a2e1c",
};

const HAIR = {
  black: "#1b1613",
  darkBrown: "#38231a",
  brown: "#5b3a24",
  auburn: "#7d3a1e",
  ginger: "#b5562a",
  blonde: "#d8b56b",
  ash: "#8d8d92",
  platinum: "#e8dfc8",
  blue: "#3b5bcf",
  pink: "#d4579a",
};

// top types:    tee | long | hoodie | jacket | tank
// bottom types: pants | shorts | skirt
const P = (name, g, skin, hair, hairKey, top, bottom, shoe, extra = {}) => ({
  name,
  g,
  skin: SKIN[skin],
  hair,
  hairColor: HAIR[hairKey],
  top: { type: top[0], color: top[1] },
  bottom: { type: bottom[0], color: bottom[1] },
  shoe,
  ...extra,
});

export const AVATARS = [
  /* ---- male ---- */
  P("Arjun", "m", "olive", "short", "black", ["tee", "#2f5d8a"], ["pants", "#2b3445"], "#f2f2f2"),
  P("Kabir", "m", "brown", "quiff", "black", ["jacket", "#4d5a3a"], ["pants", "#3a3a3a"], "#1f1f1f", { glasses: true }),
  P("Noah", "m", "porcelain", "short", "blonde", ["hoodie", "#8a2f3a"], ["pants", "#364a6b"], "#eeeeee", { eye: "#4a78a8" }),
  P("Liam", "m", "fair", "curly", "auburn", ["tee", "#d2a23a"], ["shorts", "#3d5a80"], "#f2f2f2"),
  P("Omar", "m", "tan", "buzz", "black", ["long", "#e8e4da"], ["pants", "#2a2a2a"], "#2b2118", { facial: "beard" }),
  P("Ethan", "m", "fair", "short", "brown", ["jacket", "#1f3a5f"], ["pants", "#4a6fa5"], "#f2f2f2", { glasses: true }),
  P("Mateo", "m", "olive", "quiff", "darkBrown", ["tee", "#d9d9d9"], ["pants", "#6b5a45"], "#3a2a1c"),
  P("Ravi", "m", "brown", "short", "black", ["hoodie", "#2c6e49"], ["pants", "#202a38"], "#f2f2f2", { facial: "beard" }),
  P("Jin", "m", "fair", "quiff", "black", ["long", "#2b2b3a"], ["pants", "#3b3b4f"], "#f2f2f2", { glasses: true }),
  P("Marcus", "m", "deep", "buzz", "black", ["jacket", "#b5312b"], ["pants", "#262626"], "#eeeeee"),
  P("Leo", "m", "porcelain", "curly", "ginger", ["tee", "#3a8f8f"], ["shorts", "#8a6f4d"], "#f2f2f2", { eye: "#5a8a5a" }),
  P("Caleb", "m", "tan", "short", "ash", ["tee", "#6b4a8a"], ["pants", "#3d3d3d"], "#1f1f1f", { facial: "beard" }),
  P("Dev", "m", "brown", "afro", "black", ["tank", "#ff7a3d"], ["shorts", "#1f3a5f"], "#f2f2f2"),
  P("Ivan", "m", "porcelain", "bald", "darkBrown", ["hoodie", "#3b3b3b"], ["pants", "#2d3d54"], "#d9d9d9", { facial: "beard" }),
  P("Theo", "m", "ebony", "short", "black", ["long", "#c0883e"], ["pants", "#202020"], "#f2f2f2"),

  /* ---- female ---- */
  P("Aanya", "f", "olive", "long", "black", ["tee", "#b8407a"], ["pants", "#3b5b8c"], "#f2f2f2"),
  P("Maya", "f", "fair", "ponytail", "brown", ["tank", "#2e7d6f"], ["pants", "#2b2b3a"], "#f2f2f2"),
  P("Sofia", "f", "tan", "bob", "black", ["hoodie", "#d98fae"], ["pants", "#3a5a8a"], "#eeeeee"),
  P("Zara", "f", "deep", "afro", "black", ["tee", "#e0b030"], ["skirt", "#e0b030"], "#2b2118"),
  P("Emma", "f", "porcelain", "long", "blonde", ["tee", "#e8e8ef"], ["skirt", "#486a9a"], "#f2f2f2", { eye: "#4a78a8" }),
  P("Priya", "f", "brown", "bun", "black", ["long", "#3f6b4f"], ["pants", "#2a2a2a"], "#1f1f1f"),
  P("Lila", "f", "fair", "bob", "pink", ["tank", "#222222"], ["skirt", "#7a3a7a"], "#1f1f1f"),
  P("Chloe", "f", "porcelain", "ponytail", "ginger", ["jacket", "#d9d2c0"], ["pants", "#3b3b3b"], "#f2f2f2", { glasses: true, eye: "#5a8a5a" }),
  P("Nia", "f", "ebony", "curly", "black", ["tee", "#e05a3a"], ["shorts", "#2b4a7a"], "#f2f2f2"),
  P("Hana", "f", "fair", "long", "black", ["tee", "#cc3b4a"], ["skirt", "#cc3b4a"], "#1f1f1f"),
  P("Isla", "f", "porcelain", "bun", "auburn", ["hoodie", "#5c7a9a"], ["pants", "#2f3f5f"], "#eeeeee", { eye: "#4a78a8" }),
  P("Ruby", "f", "tan", "long", "auburn", ["tank", "#f2f2f2"], ["skirt", "#2e2e2e"], "#7a2f2f"),
  P("Mei", "f", "fair", "bob", "black", ["jacket", "#3a3a55"], ["skirt", "#a33c4f"], "#1f1f1f"),
  P("Elena", "f", "olive", "ponytail", "darkBrown", ["tee", "#3f7f9f"], ["shorts", "#e8e0d0"], "#f2f2f2"),
  P("Anika", "f", "brown", "long", "blue", ["tee", "#222222"], ["pants", "#5a7aa8"], "#f2f2f2"),
];

/* ------------------------------------------------------------------ */
/* Proportions                                                         */
/* ------------------------------------------------------------------ */

// profile = [radius, y] pairs (y relative to the hip joint), turned on a lathe
const DIM = {
  m: {
    hipY: 1.735, thigh: 0.84, shin: 0.82, upperArm: 0.58, foreArm: 0.5,
    armX: 0.46, armR: 0.072, foreR: 0.06, legX: 0.14, thighR: 0.11, shinR: 0.085,
    depth: 0.58, jaw: 0.215, pelvis: [0.3, 0.17, 0.2],
    profile: [[0, -0.14], [0.29, -0.12], [0.315, 0], [0.29, 0.28], [0.3, 0.52], [0.37, 0.8], [0.42, 0.95], [0.38, 1.04], [0.2, 1.1], [0.1, 1.14], [0, 1.15]],
  },
  f: {
    hipY: 1.655, thigh: 0.8, shin: 0.78, upperArm: 0.54, foreArm: 0.47,
    armX: 0.39, armR: 0.058, foreR: 0.05, legX: 0.125, thighR: 0.1, shinR: 0.074,
    depth: 0.64, jaw: 0.19, pelvis: [0.325, 0.18, 0.21],
    profile: [[0, -0.14], [0.28, -0.12], [0.325, 0], [0.26, 0.27], [0.24, 0.5], [0.29, 0.78], [0.345, 0.93], [0.33, 1.03], [0.19, 1.09], [0.1, 1.13], [0, 1.14]],
  },
};

// head ellipsoid radii
const HA = 0.24, HB = 0.286, HC = 0.26;
const zAt = (x, y) => HC * Math.sqrt(Math.max(0.02, 1 - (x / HA) ** 2 - (y / HB) ** 2));

/* ------------------------------------------------------------------ */
/* Builder                                                             */
/* ------------------------------------------------------------------ */

export function buildModel(a) {
  const female = a.g === "f";
  const D = female ? DIM.f : DIM.m;

  /* ---- helpers ---- */
  const mats = new Map();
  const mat = (color, rough = 0.8, double = false) => {
    const c = new THREE.Color(color);
    const key = `${c.getHexString()}|${rough}|${double}`;
    if (!mats.has(key)) {
      mats.set(
        key,
        new THREE.MeshStandardMaterial({
          color: c,
          roughness: rough,
          side: double ? THREE.DoubleSide : THREE.FrontSide,
        })
      );
    }
    return mats.get(key);
  };
  const shade = (c, f) => "#" + new THREE.Color(c).multiplyScalar(f).getHexString();
  const mix = (c1, c2, t) => "#" + new THREE.Color(c1).lerp(new THREE.Color(c2), t).getHexString();

  const add = (parent, geo, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const ball = (r, sx = 1, sy = 1, sz = 1, w = 24, h = 18) => {
    const g = new THREE.SphereGeometry(r, w, h);
    g.scale(sx, sy, sz);
    return g;
  };
  const capsule = (r, total) => new THREE.CapsuleGeometry(r, Math.max(0.001, total - 2 * r), 6, 18);

  const skin = mat(a.skin, 0.6);
  const lipColor = mix(a.skin, "#9c3f47", 0.42);
  const topColor = a.top.color;
  const botColor = a.bottom.color;
  const topMat = mat(topColor, 0.85);
  const botMat = mat(botColor, 0.85);

  /* ---- skeleton groups ---- */
  const group = new THREE.Group();
  const body = new THREE.Group(); // bobs while walking
  group.add(body);

  const torso = new THREE.Group(); // pivots at the hips
  torso.position.y = D.hipY;
  body.add(torso);

  /* ---- torso (lathe, squashed front-to-back) ---- */
  const curvePts = new THREE.SplineCurve(D.profile.map(([r, y]) => new THREE.Vector2(r, y)))
    .getPoints(40)
    .map((p) => new THREE.Vector2(Math.max(0.001, p.x), p.y));
  const torsoGeo = new THREE.LatheGeometry(curvePts, 40);
  torsoGeo.scale(1, 1, D.depth);
  add(torso, torsoGeo, mat(topColor, 0.85, true));

  const rAt = (y) => {
    for (let i = 1; i < curvePts.length; i++) {
      const p = curvePts[i - 1], q = curvePts[i];
      if (y >= p.y && y <= q.y) return p.x + ((y - p.y) / (q.y - p.y || 1)) * (q.x - p.x);
    }
    return 0.2;
  };

  // pelvis (hides the join between shirt and legs)
  add(body, ball(1, ...D.pelvis, 32, 20), botMat, 0, D.hipY - 0.02, 0);

  // neck + collar
  add(torso, new THREE.CylinderGeometry(0.085, 0.1, 0.3, 20), skin, 0, 1.2, 0);
  if (a.top.type !== "tank") {
    const collar = add(torso, new THREE.TorusGeometry(0.125, 0.022, 10, 28), mat(shade(topColor, 0.88), 0.85), 0, 1.115, 0);
    collar.rotation.x = Math.PI / 2;
    collar.scale.y = 0.85;
  }
  if (a.top.type === "jacket") {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const y = 0.05 + i * 0.09;
      pts.push(new THREE.Vector3(0, y, rAt(y) * D.depth + 0.004));
    }
    add(torso, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.009, 6), mat(shade(topColor, 0.6), 0.5));
  }
  if (a.top.type === "hoodie") {
    const hood = add(torso, new THREE.TorusGeometry(0.15, 0.06, 12, 28), mat(shade(topColor, 0.92), 0.9), 0, 1.1, -0.02);
    hood.rotation.x = Math.PI / 2;
    hood.scale.y = 0.9;
    add(torso, ball(1, 0.16, 0.13, 0.1), mat(shade(topColor, 0.92), 0.9), 0, 1.09, -0.12);
  }

  /* ---- head ---- */
  const neckPivot = new THREE.Group();
  neckPivot.position.y = 1.3;
  torso.add(neckPivot);
  const head = new THREE.Group();
  head.position.y = 0.2;
  neckPivot.add(head);

  add(head, ball(1, HA, HB, HC, 48, 36), skin);
  add(head, ball(1, D.jaw, 0.15, 0.215, 32, 20), skin, 0, -0.14, 0.03); // jaw / chin

  // ears
  for (const s of [1, -1]) add(head, ball(0.04, 0.45, 1.3, 0.8), skin, s * (HA - 0.004), -0.005, -0.005);

  // nose
  add(head, ball(0.026, 1, 1.25, 1.1), skin, 0, -0.03, zAt(0, -0.03) + 0.012);

  // mouth
  const mouthGeo = new THREE.TorusGeometry(0.05, 0.0065, 6, 16, Math.PI);
  mouthGeo.scale(1, 0.5, 1);
  const mouth = add(head, mouthGeo, mat(lipColor, 0.5), 0, -0.1, zAt(0, -0.105) + 0.002);
  mouth.rotation.z = Math.PI;

  // eyes (white, iris, pupil) + brows
  const eyes = [];
  const eyeColor = a.eye || "#3b2616";
  const browColor = shade(a.hairColor, 0.9);
  for (const s of [1, -1]) {
    const ex = s * 0.085, ey = 0.03;
    const z = zAt(ex, ey);
    const eye = new THREE.Group();
    eye.position.set(ex, ey, z - 0.012);
    add(eye, ball(0.04, 1, 0.85, 0.55, 20, 14), mat("#f6f4f0", 0.3));
    add(eye, ball(0.024, 1, 1, 0.35, 16, 12), mat(eyeColor, 0.35), 0, 0, 0.018);
    add(eye, ball(0.012, 1, 1, 0.35, 12, 8), mat("#0b0908", 0.3), 0, 0, 0.024);
    if (female) {
      const lash = add(eye, new THREE.TorusGeometry(0.043, 0.005, 4, 12, Math.PI), mat("#1a1210", 0.7), 0, 0.002, 0.012);
      lash.rotation.z = 0;
    }
    head.add(eye);
    eyes.push(eye);

    const brow = add(
      head,
      capsule(female ? 0.006 : 0.0085, female ? 0.06 : 0.068),
      mat(browColor, 0.8),
      s * 0.088,
      0.088,
      zAt(s * 0.088, 0.088) + 0.004
    );
    brow.rotation.z = Math.PI / 2 - s * 0.12;
  }

  // glasses
  if (a.glasses) {
    const frame = mat("#1d1d22", 0.4);
    const lens = new THREE.MeshStandardMaterial({ color: "#9fd0ff", transparent: true, opacity: 0.14, roughness: 0.1, side: THREE.DoubleSide });
    const gz = zAt(0.085, 0.03) + 0.026;
    for (const s of [1, -1]) {
      add(head, new THREE.TorusGeometry(0.055, 0.0055, 8, 28), frame, s * 0.085, 0.03, gz);
      add(head, new THREE.CircleGeometry(0.052, 24), lens, s * 0.085, 0.03, gz);
      const arm = add(head, new THREE.CylinderGeometry(0.004, 0.004, 0.2, 6), frame, s * 0.228, 0.035, 0.165);
      arm.rotation.x = Math.PI / 2;
    }
    const bridge = add(head, new THREE.CylinderGeometry(0.004, 0.004, 0.04, 6), frame, 0, 0.04, gz);
    bridge.rotation.z = Math.PI / 2;
  }

  // beard + moustache
  if (a.facial === "beard") {
    const hm = mat(a.hairColor, 0.7, true);
    const g = new THREE.SphereGeometry(1, 36, 20, 0, Math.PI, Math.PI * 0.55, Math.PI * 0.45);
    g.scale(D.jaw * 1.07, 0.158, 0.23);
    add(head, g, hm, 0, -0.14, 0.03);
    const stache = add(head, capsule(0.011, 0.075), hm, 0, -0.07, zAt(0, -0.07) + 0.012);
    stache.rotation.z = Math.PI / 2;
  }

  /* ---- hair ---- */
  const hairMat = mat(a.hairColor, 0.5, true);
  const dome = (k, theta, tilt, dy = 0.008, dz = -0.01) => {
    const g = new THREE.SphereGeometry(1, 44, 28, 0, TAU, 0, Math.PI * theta);
    g.scale(HA * k, HB * k, HC * k);
    const m = add(head, g, hairMat, 0, dy, dz);
    m.rotation.x = tilt;
    return m;
  };
  const nape = (k, theta, dy = 0) => {
    const g = new THREE.SphereGeometry(1, 44, 24, Math.PI, Math.PI, 0, Math.PI * theta);
    g.scale(HA * k, HB * k, HC * k);
    return add(head, g, hairMat, 0, dy, -0.005);
  };
  const blob = (sx, sy, sz, x, y, z, rx = 0) => {
    const m = add(head, ball(1, sx, sy, sz, 24, 16), hairMat, x, y, z);
    m.rotation.x = rx;
    return m;
  };
  const standard = () => {
    dome(1.07, 0.46, -0.38);
    nape(1.065, 0.7);
  };

  switch (a.hair) {
    case "bald":
      break;
    case "buzz":
      dome(1.03, 0.46, -0.38);
      nape(1.03, 0.68);
      break;
    case "short":
      standard();
      break;
    case "quiff":
      standard();
      blob(0.17, 0.075, 0.14, 0, 0.285, 0.1, -0.45);
      break;
    case "curly": {
      standard();
      const N = 18;
      for (let i = 0; i < N; i++) {
        const th = Math.acos(1 - ((i + 0.5) / N) * 0.9);
        const ph = i * 2.39996;
        add(
          head,
          ball(0.06, 1, 1, 1, 12, 10),
          hairMat,
          HA * 1.1 * Math.sin(th) * Math.cos(ph),
          HB * 1.08 * Math.cos(th),
          HC * 1.08 * Math.sin(th) * Math.sin(ph) - 0.02
        );
      }
      break;
    }
    case "afro":
      dome(1.38, 0.5, -0.45, 0.03);
      nape(1.34, 0.8, 0.02);
      break;
    case "long":
      standard();
      blob(0.255, 0.5, 0.15, 0, -0.34, -0.15);
      for (const s of [1, -1]) blob(0.04, 0.2, 0.06, s * 0.225, -0.14, 0.05);
      break;
    case "ponytail": {
      standard();
      const tail = add(head, capsule(0.04, 0.36), hairMat, 0, -0.06, -0.32);
      tail.rotation.x = 0.3;
      add(head, ball(0.03), mat("#c9485a", 0.5), 0, 0.09, -0.27);
      break;
    }
    case "bun":
      standard();
      add(head, ball(0.095), hairMat, 0, 0.29, -0.12);
      add(head, new THREE.TorusGeometry(0.1, 0.012, 6, 20), mat("#c9485a", 0.5), 0, 0.22, -0.12).rotation.x = Math.PI / 2.4;
      break;
    case "bob":
      dome(1.1, 0.48, -0.3);
      nape(1.13, 0.85);
      for (const s of [1, -1]) blob(0.035, 0.15, 0.19, s * 0.228, -0.07, 0.01);
      break;
    default:
      standard();
  }

  /* ---- arms ---- */
  const t = a.top.type;
  const shortSleeve = t === "tee";
  const longSleeve = t === "long" || t === "hoodie" || t === "jacket";
  const sleeveMat = mat(topColor, 0.85);
  const arms = [], fores = [];

  for (const s of [1, -1]) {
    const arm = new THREE.Group();
    arm.position.set(s * D.armX, 0.95, 0);
    arm.rotation.z = s * 0.07;
    torso.add(arm);

    const UA = D.upperArm, FA = D.foreArm;
    add(arm, capsule(D.armR, UA), skin, 0, -UA / 2, 0);
    add(arm, ball(D.armR + 0.014), shortSleeve || longSleeve ? sleeveMat : skin);
    if (shortSleeve || longSleeve) {
      const len = longSleeve ? UA * 0.97 : UA * 0.46;
      add(arm, new THREE.CylinderGeometry(D.armR + 0.014, D.armR + 0.02, len, 20), sleeveMat, 0, -len / 2, 0);
    }

    const fore = new THREE.Group();
    fore.position.y = -UA;
    fore.rotation.x = -0.12;
    arm.add(fore);
    add(fore, ball(D.armR * 0.96), longSleeve ? sleeveMat : skin);
    add(fore, capsule(D.foreR, FA), skin, 0, -FA / 2, 0);
    if (longSleeve) {
      const len = FA * 0.88;
      add(fore, new THREE.CylinderGeometry(D.foreR + 0.012, D.foreR + 0.016, len, 20), sleeveMat, 0, -len / 2, 0);
    }
    add(fore, ball(0.058, 1, 1.3, 0.72), skin, 0, -FA - 0.045, 0);

    arms.push(arm);
    fores.push(fore);
  }

  /* ---- legs ---- */
  const bt = a.bottom.type;
  const legSkin = bt === "skirt";
  const legs = [], shins = [];

  for (const s of [1, -1]) {
    const leg = new THREE.Group();
    leg.position.set(s * D.legX, D.hipY, 0);
    body.add(leg);

    const TH = D.thigh, SH = D.shin;
    const thighMat = bt === "pants" ? botMat : skin;
    add(leg, capsule(D.thighR, TH), thighMat, 0, -TH / 2, 0);
    if (bt === "pants") add(leg, ball(D.thighR * 1.05), botMat);
    if (bt === "shorts") {
      const len = 0.46;
      add(leg, new THREE.CylinderGeometry(D.thighR + 0.014, D.thighR + 0.022, len, 22), botMat, 0, -len / 2 + 0.02, 0);
    }

    const shin = new THREE.Group();
    shin.position.y = -TH;
    leg.add(shin);
    add(shin, ball(D.thighR * 0.9), bt === "pants" ? botMat : skin);
    add(shin, capsule(D.shinR, SH), bt === "pants" ? botMat : skin, 0, -SH / 2, 0);

    // shoe (upper + sole)
    add(shin, ball(1, 0.095, 0.065, 0.19, 20, 14), mat(a.shoe, 0.6), 0, -SH + 0.005, 0.07);
    add(shin, ball(1, 0.098, 0.028, 0.2, 20, 10), mat(a.sole || "#efefef", 0.8), 0, -SH - 0.04, 0.07);

    legs.push(leg);
    shins.push(shin);
  }

  /* ---- skirt ---- */
  if (bt === "skirt") {
    const skirtPts = new THREE.SplineCurve(
      [[0.29, 0.12], [0.31, 0], [0.34, -0.25], [0.38, -0.5], [0.4, -0.58]].map(([r, y]) => new THREE.Vector2(r, y))
    ).getPoints(16);
    const g = new THREE.LatheGeometry(skirtPts, 40);
    g.scale(1, 1, 0.9);
    add(body, g, mat(botColor, 0.85, true), 0, D.hipY, 0);
  }

  body.updateMatrixWorld(true);

  return {
    group,
    limbs: {
      body, torso, head: neckPivot, eyes,
      arms, fores, legs, shins,
      stride: bt === "skirt" ? 0.55 : 1,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Animation                                                           */
/* ------------------------------------------------------------------ */

/**
 * Call every frame. `st` is a plain object you keep per avatar ({ phase: 0 } is fine).
 * walking = true plays a walk cycle; false eases back to a relaxed idle with
 * breathing, head movement and blinking.
 */
export function animateLimbs(l, st, dt, walking) {
  st.t = (st.t || 0) + dt;
  st.amp = st.amp || 0;
  st.phase = st.phase || 0;

  st.amp += ((walking ? 1 : 0) - st.amp) * (1 - Math.exp(-8 * dt));
  const A = st.amp;
  if (walking || A > 0.02) st.phase += dt * 7.5;

  const s = Math.sin(st.phase);
  const c = Math.cos(st.phase);
  const k = l.stride;
  const breath = Math.sin(st.t * 1.9);

  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const f = side * s; // >0: this leg is forward

    l.legs[i].rotation.x = -f * 0.6 * A * k;
    l.shins[i].rotation.x = Math.max(0, side * c) * 1.0 * A * k + 0.02;

    l.arms[i].rotation.x = f * 0.55 * A;
    l.arms[i].rotation.z = side * (0.07 + 0.012 * breath * (1 - A));
    l.fores[i].rotation.x = -(0.12 + 0.55 * A * Math.max(0, -f));
  }

  l.body.position.y = (1 - Math.abs(s)) * 0.045 * A;
  l.torso.rotation.y = -s * 0.09 * A;
  l.torso.rotation.z = c * 0.02 * A;
  l.torso.rotation.x = breath * 0.008 * (1 - A) + 0.03 * A;

  l.head.rotation.y = Math.sin(st.t * 0.5) * 0.18 * (1 - A) + s * 0.04 * A;
  l.head.rotation.x = Math.sin(st.t * 0.7) * 0.03 - 0.02 * A;

  // blink every ~3.6s
  const cyc = st.t % 3.6;
  const u = (cyc - 3.45) / 0.15;
  const closed = u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0;
  for (const e of l.eyes) e.scale.y = 1 - 0.92 * closed;
}

/* ------------------------------------------------------------------ */
/* Cleanup                                                             */
/* ------------------------------------------------------------------ */

export function disposeObj(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const m = o.material;
    if (m) (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
  });
}

/* ------------------------------------------------------------------ */
/* Thumbnails (bust shots, one offscreen renderer for all avatars)     */
/* ------------------------------------------------------------------ */

const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

export function renderThumbnails(size = 192) {
  try {
    const canvas = document.createElement("canvas");
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight("#ffffff", "#5a6fa0", 1.5));
    const key = new THREE.DirectionalLight("#fff1d0", 2.2);
    key.position.set(3, 5, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight("#7fb2ff", 1.2);
    rim.position.set(-4, 3, -4);
    scene.add(rim);

    const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
    cam.position.set(0, 2.95, 4.7);
    cam.lookAt(0, 2.88, 0);

    const out = AVATARS.map((av) => {
      const { group } = buildModel(av);
      group.rotation.y = 0.35;
      scene.add(group);
      renderer.render(scene, cam);
      const url = canvas.toDataURL("image/png");
      scene.remove(group);
      disposeObj(group);
      return url;
    });

    renderer.dispose();
    renderer.forceContextLoss?.();
    return out;
  } catch (err) {
    console.warn("Avatar thumbnails failed", err);
    return AVATARS.map(() => BLANK);
  }
}