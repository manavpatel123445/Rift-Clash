import * as T from "./vendor/three.module.min.js";
import { buildNaruto } from "./naruto.js";
import { buildNaruto as firstNaruto } from "./naruto-first.js";

const cache = new Map(),
  materials = new Map();
function geometry(shape) {
  if (!cache.has(shape))
    cache.set(
      shape,
      {
        box: () => new T.BoxGeometry(),
        cyl: () => new T.CylinderGeometry(0.5, 0.5, 1, 10),
        cone: () => new T.ConeGeometry(0.5, 1, 6),
        rock: () => new T.IcosahedronGeometry(0.55, 0),
        ball: () => new T.SphereGeometry(0.5, 12, 8),
        disc: () => new T.CylinderGeometry(0.5, 0.5, 1, 64),
        torus: () => new T.TorusGeometry(0.49, 0.011, 5, 64),
        shard: () => new T.OctahedronGeometry(0.6),
        coat: () => new T.CylinderGeometry(0.39, 0.55, 1, 8),
      }[shape](),
    );
  return cache.get(shape);
}
const ramp = new T.DataTexture(
  new Uint8Array([
    63, 63, 63, 255, 123, 123, 123, 255, 217, 217, 217, 255, 255, 255, 255, 255,
  ]),
  4,
  1,
);
ramp.minFilter = ramp.magFilter = T.NearestFilter;
ramp.needsUpdate = true;
function mat(c, lit = true) {
  const key = c + lit;
  if (!materials.has(key))
    materials.set(
      key,
      lit
        ? new T.MeshToonMaterial({ color: c, gradientMap: ramp })
        : new T.MeshBasicMaterial({ color: c }),
    );
  return materials.get(key);
}
export function piece(
  parent,
  shape,
  c,
  x,
  y,
  z,
  sx = 1,
  sy = 1,
  sz = 1,
  lit = true,
) {
  let m = new T.Mesh(geometry(shape), mat(c, lit));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}
function group(parent, x = 0, y = 0, z = 0) {
  let g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function ring(p, c, r, y) {
  let m = piece(p, "torus", c, 0, y, 0, r * 2, r * 2, 1, false);
  m.rotation.x = -Math.PI / 2;
  return m;
}
function batch(group) {
  group.updateWorldMatrix(true, true);
  const bins = new Map();
  group.traverse((m) => {
    if (!m.isMesh) return;
    const k = m.geometry.uuid + m.material.uuid;
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(m);
  });
  group.clear();
  const inv = group.matrixWorld.clone().invert();
  for (let list of bins.values()) {
    const batch = new T.InstancedMesh(
      list[0].geometry,
      list[0].material,
      list.length,
    );
    list.forEach((m, i) =>
      batch.setMatrixAt(
        i,
        new T.Matrix4().multiplyMatrices(inv, m.matrixWorld),
      ),
    );
    group.add(batch);
  }
}
function gate(root, x, z, rot, size) {
  let g = group(root, x, 0, z);
  g.rotation.y = rot;
  g.scale.setScalar(size);
  for (let s of [-1, 1]) {
    piece(g, "cyl", "#8d334d", s * 2.2, 2.2, 0, 0.42, 4.4, 0.42);
    piece(g, "cyl", "#342b42", s * 2.2, 0.4, 0, 0.6, 0.8, 0.6);
  }
  piece(g, "box", "#a63f57", 0, 3.5, 0, 5.6, 0.29, 0.38);
  piece(g, "box", "#ae4258", 0, 4.5, 0, 6.2, 0.38, 0.5);
  piece(g, "box", "#282338", 0, 4.78, 0, 6.7, 0.22, 0.65);
  piece(g, "box", "#725169", 0, 4, 0, 0.6, 0.8, 0.23);
}
export function buildStage(scene) {
  scene.background = new T.Color("#8b7ba5");
  scene.fog = new T.FogExp2("#8b7ba5", 0.015);
  scene.add(new T.HemisphereLight(0xf3defd, 0x64587e, 2.1));
  let sun = new T.DirectionalLight(0xffe3bd, 2.3);
  sun.position.set(-20, 35, -18);
  scene.add(sun);
  let rim = new T.DirectionalLight(0x99c8ff, 1.1);
  rim.position.set(20, 12, 12);
  scene.add(rim);
  let env = group(scene);
  const rnd = (i) => {
    let n = Math.sin(i * 78.233) * 43758.5453;
    return n - Math.floor(n);
  };
  piece(env, "disc", "#424456", 0, -1.8, 0, 49, 3.5, 49);
  piece(env, "disc", "#9898ad", 0, -0.14, 0, 48, 0.28, 48);
  for (let n = 0; n < 7; n++)
    ring(env, n === 6 ? "#c9b8e3" : "#86869d", 2.8 + n * 3.25, 0.015);
  for (let n = 0; n < 24; n++) {
    let a = (n * Math.PI) / 12;
    let m = piece(
      env,
      "box",
      "#858397",
      Math.sin(a) * 13,
      0.013,
      Math.cos(a) * 13,
      0.04,
      0.012,
      20,
    );
    m.rotation.y = a;
  }
  for (let i = 0; i < 55; i++) {
    let a = i * 0.42,
      r = 54 + rnd(i) * 32;
    let m = piece(
      env,
      "cone",
      ["#5c6581", "#7a7791", "#65768d"][i % 3],
      Math.sin(a) * r,
      -12,
      Math.cos(a) * r,
      13 + rnd(i + 50) * 22,
      27 + rnd(i + 20) * 40,
      20,
    );
    m.rotation.z = (rnd(i + 4) - 0.5) * 0.3;
  }
  piece(env, "ball", "#ffeecc", -38, 32, -62, 11, 11, 11, false);
  for (let i = 0; i < 4; i++) {
    let a = i * Math.PI * 0.5;
    gate(env, Math.sin(a) * 22, Math.cos(a) * 22, a, 1.45);
  }
  for (let i = 0; i < 20; i++) {
    let a = ((i + 0.45) * Math.PI) / 10,
      x = Math.sin(a) * 23,
      z = Math.cos(a) * 23;
    piece(env, "cyl", "#4d495e", x, 0.85, z, 0.45, 1.7, 0.45);
    piece(env, "box", "#ffe6a2", x, 1.85, z, 0.7, 0.65, 0.7, false);
    piece(env, "cone", "#46384e", x, 2.35, z, 1.3, 0.5, 1.3);
  }
  for (let i = 0; i < 14; i++) {
    let a = (i + 0.3) * 0.46,
      x = Math.sin(a) * 29,
      z = Math.cos(a) * 29;
    piece(env, "rock", "#635b73", x, -1.35, z, 8, 3.6, 7);
    let trunk = piece(env, "cyl", "#533c53", x, 2.7, z, 0.7, 6, 0.7);
    trunk.rotation.z = 0.12;
    for (let j = 0; j < 6; j++)
      piece(
        env,
        "rock",
        ["#cf8ea9", "#b57796", "#e4adc6"][j % 3],
        x + Math.sin(j * 2) * 2,
        5.2 + rnd(i + j) * 2,
        z + Math.cos(j * 2) * 2,
        5,
        3,
        4,
      );
  }
  batch(env);
  const props = [];
  for (let i = 0; i < 15; i++) {
    let a = i * 2.39996,
      r = 5 + (i % 3) * 4,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    let g = group(scene, x, 0, z),
      c = i % 2 ? "#776782" : "#94795e";
    if (i % 2) {
      piece(g, "box", c, 0, 0.26, 0, 1.25, 0.52, 1.25);
      piece(g, "cyl", c, 0, 1.1, 0, 0.8, 1.45, 0.8);
      piece(g, "cone", "#9d8faa", 0, 2.04, 0, 1.55, 0.5, 1.55);
    } else {
      piece(g, "box", c, 0, 0.65, 0, 1.45, 1.3, 1.45);
      for (let y of [0.2, 1.12])
        piece(g, "box", "#514452", 0, y, 0, 1.48, 0.13, 1.48);
    }
    props.push({ g, c });
  }
  return props;
}
// Open-front jacket, cuffed shorts, sandals, and back-mounted straw hat from the turnaround.
function luffyRig(body) {
  const skin = "#edb487",
    red = "#bb2939",
    darkRed = "#832336",
    indigo = "#395783",
    ink = "#211d27",
    gold = "#e9a62f",
    straw = "#dfaf60";
  function fabric(parent, profile, color, x, y, z, depth = 1, opening = 0) {
    const points = profile.map(([r, h]) => new T.Vector2(r, h));
    const geo = new T.LatheGeometry(
      points,
      16,
      opening / 2,
      Math.PI * 2 - opening,
    );
    const surface = new T.Mesh(geo, mat(color));
    surface.position.set(x, y, z);
    surface.scale.z = depth;
    parent.add(surface);
    return surface;
  }
  function stitch(parent, start, end, width, color) {
    const a = new T.Vector3(...start),
      b = new T.Vector3(...end),
      d = b.clone().sub(a),
      mid = a.add(b).multiplyScalar(0.5);
    const m = piece(
      parent,
      "cyl",
      color,
      mid.x,
      mid.y,
      mid.z,
      width,
      d.length(),
      width,
    );
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
    return m;
  }
  const arms = [],
    legs = [];
  fabric(
    body,
    [
      [0.18, 0],
      [0.23, 0.14],
      [0.225, 0.32],
      [0.3, 0.52],
      [0.34, 0.66],
      [0.24, 0.7],
      [0.1, 0.77],
    ],
    skin,
    0,
    1.03,
    0,
    0.74,
  );
  fabric(
    body,
    [
      [0.37, 0],
      [0.3, 0.14],
      [0.27, 0.33],
      [0.31, 0.6],
      [0.37, 0.82],
      [0.26, 0.87],
      [0.145, 0.82],
    ],
    red,
    0,
    0.92,
    -0.012,
    0.81,
    1.22,
  );
  piece(body, "cyl", skin, 0, 1.84, 0, 0.19, 0.24, 0.18);
  for (const side of [-1, 1]) {
    piece(body, "ball", skin, side * 0.126, 1.62, 0.14, 0.32, 0.2, 0.15);
    for (let j = 0; j < 3; j++)
      piece(
        body,
        "ball",
        skin,
        side * 0.082,
        1.47 - j * 0.098,
        0.145,
        0.155,
        0.13,
        0.095,
      );
    stitch(
      body,
      [side * 0.167, 1.68, 0.195],
      [-side * 0.14, 1.44, 0.193],
      0.035,
      "#a66c59",
    );
    for (let j = 0; j < 3; j++)
      piece(
        body,
        "ball",
        "#ffc453",
        side * 0.188,
        1.65 - j * 0.17,
        0.21,
        0.047,
        0.047,
        0.026,
      );
    let leg = group(body, side * 0.168, 1.1, 0);
    legs.push(leg);
    fabric(
      leg,
      [
        [0.075, 0],
        [0.071, 0.11],
        [0.108, 0.32],
        [0.088, 0.52],
        [0.115, 0.64],
      ],
      skin,
      0,
      -1.002,
      0,
      0.93,
    );
    fabric(
      leg,
      [
        [0.158, 0],
        [0.17, 0.08],
        [0.197, 0.19],
        [0.18, 0.39],
        [0.15, 0.53],
      ],
      indigo,
      0,
      -0.52,
      0,
      1.02,
    );
    fabric(
      leg,
      [
        [0.155, 0],
        [0.18, 0.025],
        [0.17, 0.072],
        [0.15, 0.087],
      ],
      "#ebe6db",
      0,
      -0.545,
      0,
    );
    piece(leg, "ball", "#bd8653", 0, -1.046, 0.065, 0.218, 0.085, 0.374);
    piece(leg, "ball", skin, 0, -1.001, 0.072, 0.196, 0.097, 0.321);
    for (const k of [-1, 1])
      stitch(leg, [k * 0.093, -1.001, 0.04], [0, -0.944, 0.168], 0.028, ink);
    let arm = group(body, side * 0.321, 1.73, 0);
    arm.rotation.z = side * 0.19;
    arms.push(arm);
    fabric(
      arm,
      [
        [0.083, 0],
        [0.098, 0.13],
        [0.102, 0.23],
        [0.078, 0.33],
        [0.107, 0.45],
        [0.106, 0.53],
      ],
      skin,
      0,
      -0.703,
      0,
    );
    fabric(
      arm,
      [
        [0.152, 0],
        [0.15, 0.04],
        [0.112, 0.12],
        [0.111, 0.26],
        [0.137, 0.35],
        [0.09, 0.405],
      ],
      red,
      0,
      -0.4,
      0,
    );
    fabric(
      arm,
      [
        [0.151, 0],
        [0.158, 0.022],
        [0.14, 0.071],
      ],
      darkRed,
      0,
      -0.412,
      0,
    );
    piece(arm, "ball", skin, 0, -0.719, 0.025, 0.185, 0.205, 0.184);
    piece(arm, "ball", skin, -side * 0.079, -0.68, 0.078, 0.081, 0.112, 0.086);
    stitch(
      body,
      [side * 0.155, 1.81, 0.065],
      [side * 0.167, 1.68, 0.197],
      0.018,
      "#966c46",
    );
  }
  fabric(
    body,
    [
      [0.267, 0],
      [0.295, 0.038],
      [0.278, 0.078],
      [0.287, 0.135],
      [0.258, 0.158],
    ],
    gold,
    0,
    1.065,
    0,
    0.85,
  );
  const knot = piece(
    body,
    "ball",
    "#f4bb41",
    0.244,
    1.138,
    0.136,
    0.15,
    0.14,
    0.153,
  );
  knot.rotation.z = -0.32;
  for (let i = 0; i < 2; i++) {
    const tail = piece(
      body,
      "coat",
      i ? gold : "#f2b63b",
      0.303 + i * 0.045,
      0.92 - i * 0.04,
      0.047,
      0.14,
      0.44 + i * 0.11,
      0.13,
    );
    tail.rotation.z = 0.18 + i * 0.08;
  }
  const hat = group(body, 0, 1.56, -0.286);
  hat.rotation.x = -Math.PI * 0.54;
  hat.rotation.z = -0.085;
  fabric(
    hat,
    [
      [0.01, -0.038],
      [0.32, -0.038],
      [0.452, -0.008],
      [0.459, 0.009],
      [0.39, 0.022],
      [0.27, 0.04],
      [0.253, 0.129],
      [0.209, 0.193],
      [0.11, 0.225],
      [0.001, 0.231],
    ],
    straw,
    0,
    0,
    0,
  );
  fabric(
    hat,
    [
      [0.27, 0],
      [0.265, 0.036],
      [0.256, 0.067],
    ],
    "#ad3135",
    0,
    0.039,
    0,
  );
  for (const r of [0.3, 0.345, 0.39, 0.438]) {
    let braid = ring(hat, "#c89750", r, 0.015);
    braid.scale.z = 0.43;
  }
  const head = group(body, 0, 2.035, 0);
  fabric(
    head,
    [
      [0.06, -0.21],
      [0.157, -0.145],
      [0.206, -0.055],
      [0.211, 0.1],
      [0.182, 0.187],
      [0.072, 0.219],
    ],
    skin,
    0,
    0,
    0,
    0.87,
  );
  piece(head, "ball", ink, 0, 0.108, -0.019, 0.455, 0.336, 0.424);
  // Forelock and side fringe sweep over the brow, leaving the eyes and cheek scar visible.
  for (let i = 0; i < 13; i++) {
    let a = i * 2.39996,
      side = Math.sin(a),
      front = Math.cos(a),
      pos = group(head, side * 0.169, 0.116 + (i % 3) * 0.035, front * 0.146);
    let lock = piece(
      pos,
      "cone",
      i % 3 === 0 ? "#30282c" : ink,
      0,
      0,
      0,
      0.137,
      0.246,
      0.13,
    );
    lock.rotation.z = side * 0.74;
    lock.rotation.x = -front * 0.73;
    if (i % 4 !== 0) lock.rotation.z += Math.PI;
  }
  for (let k = -2; k <= 2; k++) {
    let lock = piece(
      head,
      "cone",
      ink,
      k * 0.068,
      0.106 - Math.abs(k) * 0.013,
      0.158 - Math.abs(k) * 0.017,
      0.115,
      0.214,
      0.09,
    );
    lock.rotation.z = Math.PI + k * 0.18;
  }
  for (let s of [-1, 1]) {
    piece(head, "ball", skin, s * 0.21, -0.006, -0.003, 0.077, 0.126, 0.087);
    piece(
      head,
      "ball",
      "#fff6e6",
      s * 0.082,
      0.018,
      0.164,
      0.129,
      0.103,
      0.052,
    );
    piece(head, "ball", "#25212b", s * 0.078, 0.017, 0.189, 0.04, 0.054, 0.022);
    stitch(
      head,
      [s * 0.037, 0.078, 0.171],
      [s * 0.141, 0.093, 0.13],
      0.018,
      ink,
    );
  }
  piece(head, "ball", skin, 0, -0.028, 0.184, 0.054, 0.073, 0.072);
  stitch(head, [-0.087, -0.104, 0.144], [0, -0.12, 0.164], 0.015, "#794940");
  stitch(head, [0, -0.12, 0.164], [0.093, -0.09, 0.141], 0.014, "#794940");
  stitch(
    head,
    [0.099, -0.045, 0.157],
    [0.168, -0.038, 0.102],
    0.011,
    "#9c5c54",
  );
  for (let j = 0; j < 2; j++)
    stitch(
      head,
      [0.115 + j * 0.022, -0.054, 0.146 - j * 0.018],
      [0.118 + j * 0.022, -0.032, 0.146 - j * 0.018],
      0.009,
      "#9c5c54",
    );
  return { arms, legs };
}
export function model(scene, f, { legacyNaruto = false, firstPrototype = false } = {}) {
  let g = group(scene),
    body = group(g, 0, 0, 0);
  let skin = ["#e6b394", "#edc2a0", "#e7b58e", "#e4b59d"][f.series],
    hair =
      f.id === 0
        ? "#f7c240"
        : f.id === 60
          ? "#eb873a"
          : ["#292633", "#42303b", "#252733", "#302635", "#80586a"][f.id % 5];
  let shadow = piece(g, "disc", "#514d66", 0, 0.035, 0, 1.2, 0.025, 0.8);
  let legs = [],
    arms = [], naruto;
  if (f.id === 0 && !legacyNaruto) {
    ({ legs, arms, naruto } = (firstPrototype ? firstNaruto : buildNaruto)(body, mat, piece, group));
  } else if (f.id === 20) {
    ({ legs, arms } = luffyRig(body));
  } else {
    for (let s of [-1, 1]) {
      let leg = group(body, s * 0.215, 0.99, 0);
      piece(
        leg,
        "coat",
        f.id === 0
          ? "#de7633"
          : f.series === 2 && f.id < 50
            ? f.coat
            : f.series === 3
              ? "#292d3a"
              : "#373d52",
        0,
        -0.37,
        0,
        0.37,
        0.76,
        0.42,
      );
      piece(leg, "box", "#292b3b", 0, -0.81, 0.05, 0.34, 0.28, 0.53);
      legs.push(leg);
      let arm = group(body, s * 0.47, 1.71, 0);
      arm.rotation.z = s * 0.15;
      piece(arm, "coat", f.coat, 0, -0.21, 0, 0.38, 0.43, 0.4);
      piece(arm, "cyl", skin, 0, -0.52, 0.02, 0.25, 0.4, 0.25);
      piece(arm, "ball", skin, 0, -0.73, 0.06, 0.28, 0.26, 0.28);
      arms.push(arm);
    }
    piece(body, "coat", f.coat, 0, 1.41, 0, 0.96, 0.83, 0.66);
    piece(body, "cyl", "#3c384c", 0, 1.12, 0, 0.87, 0.14, 0.59);
    let head = group(body, 0, 2.02, 0);
    piece(head, "ball", skin, 0, 0, 0, 0.68, 0.74, 0.61);
    piece(head, "ball", hair, 0, 0.19, -0.046, 0.71, 0.51, 0.65);
    for (let s of [-1, 1]) {
      piece(
        head,
        "box",
        "#302838",
        s * 0.135,
        0.017,
        0.273,
        0.119,
        0.052,
        0.023,
      );
      let brow = piece(
        head,
        "box",
        hair,
        s * 0.135,
        0.084,
        0.275,
        0.142,
        0.031,
        0.022,
      );
      brow.rotation.z = s * 0.2;
    }
    for (let i = 0; i < 7; i++) {
      let a = i * 0.91;
      let m = piece(
        head,
        "cone",
        hair,
        Math.sin(a) * 0.235,
        0.38 + (i % 2) * 0.035,
        Math.cos(a) * 0.17,
        0.27,
        0.38 + (f.series === 2 ? 0.22 : 0),
        0.28,
      );
      m.rotation.z = -Math.sin(a) * 0.65;
      m.rotation.x = Math.cos(a) * 0.42;
    }
    if (f.series === 0) {
      piece(head, "cyl", "#414d61", 0, 0.135, 0, 0.7, 0.13, 0.62);
      piece(head, "box", "#aeb8c9", 0, 0.139, 0.298, 0.31, 0.105, 0.028);
      piece(body, "box", "#393644", 0, 1.53, 0.25, 0.15, 0.62, 0.1);
    }
    if (f.id === 27) {
      piece(head, "cyl", "#e6b464", 0, 0.34, 0, 1.06, 0.09, 0.98);
      piece(head, "cyl", "#d49d4e", 0, 0.43, 0, 0.62, 0.3, 0.62);
      piece(head, "cyl", "#c74e4c", 0, 0.37, 0, 0.64, 0.075, 0.64);
    }
    if (f.series === 2) {
      let lapel = piece(body, "box", "#324875", 0, 1.62, 0.23, 0.13, 0.52, 0.1);
      lapel.rotation.z = -0.55;
    }
    if (f.series === 3 || f.id === 21 || f.id === 1) {
      let sword = group(arms[1], 0, -0.7, 0.12);
      sword.rotation.x = 0.85;
      piece(sword, "box", "#cae1ed", 0, 0.06, 0.61, 0.11, 0.065, 1.3);
      piece(sword, "box", "#aa8650", 0, 0, 0.07, 0.31, 0.09, 0.09);
    }
    for (let side of [-1, 1])
      piece(head, "ball", skin, side * 0.321, -0.016, -0.01, 0.12, 0.18, 0.11);
    piece(head, "ball", skin, 0, -0.03, 0.295, 0.07, 0.11, 0.075);
    piece(head, "box", "#885d58", 0, -0.135, 0.272, 0.105, 0.014, 0.015);
    if (f.id === 0) {
      piece(body, "coat", "#393947", 0, 1.71, 0, 0.93, 0.23, 0.68);
      const crest = piece(
        body,
        "torus",
        "#ba4645",
        0,
        1.48,
        -0.276,
        0.32,
        0.32,
        1,
      );
      crest.rotation.z = 0.4;
      piece(body, "ball", "#bf4545", 0, 1.48, -0.28, 0.11, 0.11, 0.015);
      for (let side of [-1, 1]) {
        const tail = piece(
          head,
          "box",
          "#343749",
          side * 0.09,
          0.02,
          -0.34,
          0.085,
          0.39,
          0.035,
        );
        tail.rotation.z = side * 0.35;
        for (let k = 0; k < 3; k++) {
          const mark = piece(
            head,
            "box",
            "#9f6b52",
            side * 0.225,
            -0.045 - k * 0.032,
            0.218,
            0.087,
            0.013,
            0.014,
          );
          mark.rotation.z = side * (k - 1) * 0.15;
        }
      }
    }
    if (f.id === 40) {
      const patch = piece(
        body,
        "disc",
        "#f2deb8",
        0.13,
        1.55,
        -0.27,
        0.29,
        0.022,
        0.29,
      );
      patch.rotation.x = Math.PI / 2;
      piece(body, "box", "#242433", 0.13, 1.55, -0.294, 0.1, 0.11, 0.024);
      for (let arm of arms)
        piece(arm, "cyl", "#345490", 0, -0.6, 0.035, 0.278, 0.13, 0.28);
    }
    if (f.series === 3) {
      piece(body, "cyl", "#ddd5ce", 0, 1.12, 0, 0.93, 0.11, 0.64);
      for (let side of [-1, 1]) {
        let seam = piece(
          body,
          "box",
          "#dedbd6",
          side * 0.105,
          1.71,
          0.224,
          0.055,
          0.43,
          0.05,
        );
        seam.rotation.z = -side * 0.4;
      }
    }
  }
  let aura = new Float32Array(24 * 3);
  for (let i = 0; i < 24; i++) {
    let a = i * 2.4;
    aura[i * 3] = Math.sin(a) * 0.72;
    aura[i * 3 + 1] = (i % 12) * 0.21;
    aura[i * 3 + 2] = Math.cos(a) * 0.72;
  }
  let ag = new T.BufferGeometry();
  ag.setAttribute("position", new T.BufferAttribute(aura, 3));
  let clouds = new T.Points(
    ag,
    new T.PointsMaterial({
      color: f.glow,
      size: 0.07,
      transparent: true,
      opacity: 0.8,
    }),
  );
  g.add(clouds);
  return { g, body, arms, legs, clouds, shadow, naruto };
}
export function disposeScene(scene) {
  const geo = new Set(),
    mats = new Set();
  scene.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && !Array.from(cache.values()).includes(o.geometry))
      geo.add(o.geometry);
    if (o.material && !Array.from(materials.values()).includes(o.material))
      mats.add(o.material);
  });
  geo.forEach((o) => o.dispose());
  mats.forEach((o) => o.dispose());
}
