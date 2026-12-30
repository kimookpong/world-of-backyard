import * as T from 'three/tsl';
import * as THREE from 'three/webgpu';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  vec3,
  float,
  mix,
  smoothstep,
  sin,
  abs,
  fract,
  pow,
  dot,
  normalize,
  length,
  max,
  clamp,
  uv,
  hash,
  varying,
  instanceIndex,
  positionLocal,
  positionWorld,
  positionGeometry,
  normalView,
  mx_noise_float,
  mx_fractal_noise_float,
  mx_worley_noise_float,
  vertexColor,
  color,
  positionViewDirection,
} from 'three/tsl';
import {
  heightAt as HEIGHT,
  clamp as clampN,
  lerp,
  vn,
  fbm,
  wildness,
  inYard,
  pathX,
  PUDDLE,
  channelZ,
  channelDist,
  toPot,
  POT,
  JAR,
  BRIDGE,
  MUSHROOMS,
  ROCKS,
} from '../world/terrain';
import { MANGO, MANGO_R, ROOTS } from '../world/tree';
import { barkMat, sheet } from './bark.js';
import {
  scene,
  U,
  backlit,
  std,
  phy,
  shadowed,
  fades,
  wind,
  R,
  QT,
  E,
  P,
  S,
  compose,
  inst,
  part,
  ball,
  limb,
  leafGeo,
  upView,
} from './stage.js';

/* ---------- ของตกแต่ง ---------- */
const spots = (n, f, range = [-66, 66, -126, 26]) => {
  const L = [];
  let guard = 0;
  while (L.length < n && guard++ < n * 60) {
    const x = R(range[0], range[1]),
      z = R(range[2], range[3]);
    const e = Math.abs(x - pathX(z)),
      o = wildness(x, z),
      w = Math.hypot(x - PUDDLE.x, z - PUDDLE.z);
    const q = toPot(x, z);
    if (channelDist(x, z) < 6 || (q.u > -5 && q.u < POT.length + 2 && Math.abs(q.v) < 18)) continue;
    if (f(e, o, w, x, z)) L.push([x, z]);
  }
  return L.filter(([x, z]) => !inYard(x, z));
};
{
  // กรวดและก้อนหิน
  const rock = (k) => {
    let g = new THREE.IcosahedronGeometry(1, k);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      P.fromBufferAttribute(p, i);
      const n = 0.72 + 0.5 * fbm(P.x * 1.3 + 5, P.y * 1.3 + P.z * 1.7 + 5, 3);
      p.setXYZ(i, P.x * n, P.y * n * 0.72, P.z * n);
    }
    g.computeVertexNormals();
    return g;
  };
  const m = std({ roughness: 0.82 });
  const r = varying(hash(instanceIndex)),
    n = mx_fractal_noise_float(positionWorld.mul(1.8), 3).mul(0.5).add(0.5);
  m.colorNode = mix(mix(color('#5d5348'), color('#b9a68a'), r), mix(color('#8f7f6b'), color('#4a4a3c'), r), n).mul(
    mix(0.55, 1.15, n),
  );
  const fine = mx_noise_float(positionWorld.mul(9));
  fades(m);
  m.colorNode = m.colorNode.mul(fine.mul(0.16).add(1));
  m.roughnessNode = mix(0.9, 0.55, n);
  const L = [];
  for (const [x, z] of spots(1500, (e, o) => e > 0.3 && o < 0.75)) {
    const s = 0.07 + 0.42 * Math.pow(R(), 4);
    L.push(compose(x, HEIGHT(x, z) + s * 0.18, z, R(6), R(6), R(6), s * R(0.8, 1.3), s, s * R(0.8, 1.3)).clone());
  }
  inst(rock(1), m, L.splice(0), false); // กรวดเล็ก: โมเดลหยาบ ไม่ทอดเงา
  for (const k of ROCKS) L.push(compose(k.x, HEIGHT(k.x, k.z) + k.r * 0.1, k.z, 0.15, k.rot, 0.1, k.r, k.r * 0.86, k.r).clone());
  for (let i = 0; i < 60; i++) {
    const x = R(-70, 70),
      side = R() < 0.5 ? 1 : -1,
      z = channelZ(x) + side * R(3.6, 5.6),
      s = R(0.35, 1.3);
    if (Math.abs(x - BRIDGE.x) < 3) continue;
    L.push(compose(x, HEIGHT(x, z) + s * 0.2, z, R(0.5), R(6), R(0.5), s * 1.2, s, s).clone());
  }
  inst(rock(5), m, L);
}
{
  // ใบมะม่วงแห้ง
  const g = leafGeo(
    13,
    2.1,
    20,
    (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.75) + 0.02,
    (t, s) => 1.7 * Math.pow(t - 0.45, 2) * 4 + 0.25 * Math.sin(t * 9) * s,
    0.32,
  );
  const m = std({ side: THREE.DoubleSide, roughness: 0.62 });
  const r = varying(hash(instanceIndex)),
    u = uv().x.sub(0.5).abs(),
    v = smoothstep(0.75, 1, sin(uv().y.mul(62).sub(u.mul(26))));
  const n = mx_fractal_noise_float(vec3(uv().mul(5), r.mul(30)), 3)
    .mul(0.5)
    .add(0.5);
  m.colorNode = mix(mix(color('#6a3413'), color('#c07b2c'), n), color('#8e9a36'), smoothstep(0.72, 0.8, r).mul(0.8))
    .mul(mix(1, 0.7, v))
    .mul(mix(1.7, 1, smoothstep(0, 0.03, u)));
  fades(m);
  m.emissiveNode = mix(color('#ff8a2a'), color('#d6e04a'), smoothstep(0.72, 0.8, r))
    .mul(U.sunC)
    .mul(U.sunI)
    .mul(backlit(2))
    .mul(mix(0.06, 0.02, v))
    .mul(n.add(0.3));
  inst(
    g,
    m,
    spots(64, (e, o, w) => e > 3.4 && w > 9).map(([x, z]) =>
      compose(x, HEIGHT(x, z) + 0.5, z, R(-0.22, 0.1), R(6.283), R(-0.45, 0.45), R(0.55, 1.05)).clone(),
    ),
  );
}
{
  // ดอกลีลาวดีร่วง: ลายเซ็นของสวนไทย
  const pet = leafGeo(
    3.3,
    1.25,
    14,
    (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.93 + 0.03, 0.62)), 0.8),
    (t, s) => 0.55 + 1.05 * t * (1 - 0.62 * t) - 0.32 * s * t * (1 - t * 0.3) * 1.3,
    0.1,
  );
  const five = [];
  for (let i = 0; i < 5; i++)
    five.push(
      pet
        .clone()
        .rotateZ(0.16)
        .rotateY(i * Math.PI * 0.4),
    );
  const g = mergeGeometries(five);
  const m = std({ side: THREE.DoubleSide, roughness: 0.42 });
  const t = uv().y,
    edge = uv().x,
    r = varying(hash(instanceIndex));
  const blush = color('#f2a3ae').mul(1);
  const base = mix(
    color('#f59a07'),
    mix(color('#ffd45a'), color('#fff8ea'), smoothstep(0.22, 0.55, t)),
    smoothstep(0.02, 0.3, t),
  );
  m.colorNode = mix(
    base,
    blush,
    smoothstep(0.6, 1, edge)
      .mul(smoothstep(0.3, 0.9, t))
      .mul(r.mul(0.75)),
  );
  fades(m);
  m.emissiveNode = mix(color('#ff9c10'), color('#ffe9c4'), smoothstep(0.1, 0.55, t))
    .mul(U.sunC)
    .mul(U.sunI)
    .mul(backlit(1.6))
    .mul(0.045);
  m.normalNode = normalize(mix(normalView, upView, 0.25));
  const L = [
    [-4.6, -5.2, 0.1, 0.3],
    [5.4, -14.5, 0.32, 2],
    [-7.5, -19, -0.5, 4],
    [-14, -31, 0.1, 1],
    [9, -58, 0.2, 2.2],
  ].map(([x, z, t, y]) => compose(x, HEIGHT(x, z) + 0.15, z, t, y, 0.1, 1).clone());
  for (const [x, z] of spots(40, (e, o, w) => e > 3.5 && w > 11))
    L.push(compose(x, HEIGHT(x, z) + 0.2, z, R(-0.4, 0.4), R(6.28), R(-0.4, 0.4), R(0.8, 1.1)).clone());
  inst(g, m, L);
}
export const FLOWERS = [];
{
  // ตีนตุ๊กแก (Tridax) ดอกขาวไส้เหลือง
  const G = [],
    white = '#fff6e2';
  const pet = leafGeo(
    1.5,
    0.62,
    8,
    (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.86 + 0.05, 0.8)), 0.55),
    (t, s) => 0.16 * Math.sin(t * 2.6) - 0.1 * Math.cos(s * 7) * t * t,
    0.05,
  );
  for (let i = 0; i < 7; i++)
    G.push(
      part(
        pet
          .clone()
          .translate(0, 0, 0.42)
          .rotateY((i * Math.PI * 2) / 7),
        white,
        { p: [0, 0.1, 0] },
      ),
    );
  for (let i = 0; i < 90; i++) {
    const a = i * 2.39996,
      q = Math.sqrt(i / 90),
      x = Math.cos(a) * q * 0.66,
      z = Math.sin(a) * q * 0.66;
    G.push(
      part(new THREE.SphereGeometry(0.072, 6, 5), i % 3 ? '#f3a90c' : '#ffd23a', {
        p: [x, 0.36 - 0.26 * q * q, z],
        s: [1, 1.7, 1],
      }),
    );
  }
  G.push(part(ball(14, 8), '#4a6a1c', { p: [0, -0.12, 0], s: [0.62, 0.42, 0.62] }));
  const head = mergeGeometries(G);
  const hm = std({ side: THREE.DoubleSide, roughness: 0.55 });
  fades(hm);
  hm.colorNode = vertexColor();
  hm.emissiveNode = vertexColor().mul(U.sunC).mul(U.sunI).mul(backlit(1.5)).mul(0.05);
  const sm = std({ roughness: 0.7 });
  fades(sm);
  sm.colorNode = mix(color('#5b3d1f'), color('#6f8f2c'), uv().x);
  sm.emissiveNode = U.trans.mul(U.transI).mul(backlit(2)).mul(0.12);
  const near = [
    [-6.8, -9.5],
    [-8.4, -11.6],
    [7.2, -10.2],
    [8.6, -12.4],
    [-13.5, -24],
    [11, -31],
  ];
  const stems = [],
    heads = {};
  for (const [x, z] of [...near, ...spots(44, (e, o, w) => e > 4.2 && e < 26 && w > 13)]) {
    const h = R(9, 16.5),
      bx = R(-2.2, 2.2),
      bz = R(-2.2, 2.2),
      y = HEIGHT(x, z);
    stems.push(
      limb(
        [
          [0, 0, 0],
          [bx * 0.15, h * 0.4, bz * 0.1],
          [bx * 0.7, h * 0.8, bz * 0.7],
          [bx, h, bz],
        ],
        0.15,
        0.085,
        5,
        6,
      ).translate(x, y, z),
    );
    const key = Math.floor(x / 44) + ',' + Math.floor(z / 44);
    (heads[key] ??= []).push(compose(x + bx, y + h, z + bz, R(-0.1, 0.55), R(6.28), R(-0.3, 0.3), R(0.95, 1.45)).clone());
    FLOWERS.push([x + bx, y + h, z + bz]);
  }
  scene.add(shadowed(new THREE.Mesh(mergeGeometries(stems), sm)));
  for (const k in heads) inst(head, hm, heads[k]);
}
export const MIMOSA = [];
let mimMesh;
{
  // ไมยราบ: พู่ชมพู + ใบหุบเมื่อเดินผ่าน
  const pos = [],
    uvs = [];
  for (let i = 0; i < 520; i++) {
    const y = 1 - (2 * (i + 0.5)) / 520,
      a = i * 2.39996,
      q = Math.sqrt(1 - y * y),
      d = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q),
      s = new THREE.Vector3(R(-1, 1), R(-1, 1), R(-1, 1)).cross(d).normalize().multiplyScalar(0.017),
      l = R(0.82, 1.08);
    pos.push(
      d.x * 0.2 - s.x,
      d.y * 0.2 - s.y,
      d.z * 0.2 - s.z,
      d.x * 0.2 + s.x,
      d.y * 0.2 + s.y,
      d.z * 0.2 + s.z,
      d.x * l,
      d.y * l,
      d.z * l,
    );
    uvs.push(0, 0, 1, 0, 0.5, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3));
  const m = std({ side: THREE.DoubleSide, roughness: 0.6 });
  const c = mix(color('#a1286e'), mix(color('#ee86c4'), color('#fff0d8'), smoothstep(0.82, 1, uv().y)), uv().y);
  fades(m);
  m.colorNode = c;
  m.emissiveNode = c.mul(U.sunC).mul(U.sunI).mul(backlit(1.4).mul(0.16).add(0.012));
  const sm = std({ roughness: 0.7 });
  fades(sm);
  sm.colorNode = mix(color('#5a2a20'), color('#8a5a34'), uv().x);
  const stalks = [];
  const L = [];
  for (const [x, z] of [
    [9.6, -5.6],
    [-5.9, -14.5],
    [-6.6, -15.6],
    [6.9, -22],
    [-26, -20],
    [-12, -35],
    [15, -56],
    ...spots(26, (e, o, w) => e > 4 && e < 18 && w > 13),
  ]) {
    const y = HEIGHT(x, z),
      h = R(4.5, 9),
      bx = R(-1.6, 1.6),
      bz = R(-1.6, 1.6);
    stalks.push(
      limb(
        [
          [0, 0, 0],
          [bx * 0.6, h * 0.5, bz * 0.2],
          [bx, h, bz],
        ],
        0.13,
        0.07,
        6,
        6,
      ).translate(x, y, z),
    );
    L.push(compose(x + bx, y + h, z + bz, R(6), R(6), R(6), R(1.05, 1.6)).clone());
    for (let k = 0; k < 4; k++)
      MIMOSA.push({ x: x + R(-1, 1), z: z + R(-1, 1), yaw: k * 1.57 + R(-0.4, 0.4), fold: 0, last: -1 });
  }
  inst(g, m, L, true);
  scene.add(shadowed(new THREE.Mesh(mergeGeometries(stalks), sm)));
  // ใบย่อย: 2 ข้าง x 13 คู่ ต่อก้าน
  const lf = leafGeo(
      0.62,
      0.13,
      4,
      (t) => Math.pow(Math.sin(Math.PI * (t * 0.9 + 0.05)), 0.5),
      () => 0,
      0.06,
    ),
    lm = std({ side: THREE.DoubleSide, roughness: 0.6 });
  fades(lm);
  lm.colorNode = mix(color('#2f5a12'), color('#7fa62c'), uv().y);
  lm.emissiveNode = U.trans.mul(U.transI).mul(backlit(2)).mul(0.28);
  mimMesh = new THREE.InstancedMesh(lf, lm, MIMOSA.length * 26);
  mimMesh.frustumCulled = false;
  scene.add(shadowed(mimMesh));
  const rg = mergeGeometries(
    MIMOSA.map((o) => {
      o.y = HEIGHT(o.x, o.z);
      return limb(
        [
          [0, 0, 0],
          [0, 1.0, 0.9],
          [0, 1.35, 2.2],
          [0, 1.2, 3.5],
        ],
        0.05,
        0.025,
        4,
        5,
      )
        .rotateY(o.yaw)
        .translate(o.x, o.y, o.z);
    }),
  );
  scene.add(shadowed(new THREE.Mesh(rg, sm)));
}
const mA = new THREE.Matrix4(),
  mB = new THREE.Matrix4();
export function updateMimosa(px, pz, py, dt) {
  let dirty = false;
  for (let i = 0; i < MIMOSA.length; i++) {
    const o = MIMOSA[i],
      near = Math.hypot(o.x + Math.sin(o.yaw) * 2 - px, o.z + Math.cos(o.yaw) * 2 - pz) < 3.1 && py < o.y + 5;
    o.fold = clampN(o.fold + (near ? 3.2 : -0.22) * dt, 0, 1);
    if (Math.abs(o.fold - o.last) < 0.004) continue;
    o.last = o.fold;
    dirty = true;
    mA.makeRotationY(o.yaw).setPosition(o.x, o.y, o.z);
    for (let k = 0; k < 26; k++) {
      const t = (k >> 1) / 12,
        side = k & 1 ? 1 : -1,
        z = 1.2 + t * 2.3,
        y = 1.05 + 0.32 * Math.sin(t * 2.2 + 0.4),
        f = clampN(o.fold * 1.6 - (1 - t) * 0.6, 0, 1);
      mB.compose(
        P.set(0, y, z),
        QT.setFromEuler(E.set(-f * 1.15, side * lerp(1.38, 0.42, f), 0, 'YXZ')),
        S.setScalar(1.35 - 0.5 * Math.abs(t - 0.45)),
      );
      mimMesh.setMatrixAt(i * 26 + k, mB.premultiply(mA));
    }
  }
  if (dirty) mimMesh.instanceMatrix.needsUpdate = true;
}
{
  // เห็ด
  const cap = new THREE.LatheGeometry(
      [
        [0, 1.05],
        [0.18, 1.0],
        [0.45, 0.86],
        [0.8, 0.55],
        [1.05, 0.18],
        [1.1, 0],
        [1.02, -0.06],
        [0.6, 0.06],
        [0.14, 0.12],
      ].map((a) => new THREE.Vector2(...a)),
      40,
    ),
    stem = new THREE.LatheGeometry(
      [
        [0.24, -2.9],
        [0.17, -2.2],
        [0.13, -1.2],
        [0.13, -0.2],
        [0.17, 0.14],
      ].map((a) => new THREE.Vector2(...a)),
      18,
    );
  const m = phy({ roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.4, side: THREE.DoubleSide }),
    y = positionGeometry.y,
    a = T.atan(positionGeometry.z, positionGeometry.x),
    q = length(positionGeometry.xz);
  fades(m);
  const under = smoothstep(0.0, 0.08, y.sub(float(0.02)));
  const wart = smoothstep(0.62, 0.7, mx_noise_float(positionGeometry.mul(5.5)).mul(0.5).add(0.5)).mul(smoothstep(0.15, 0.5, y));
  const topc = mix(mix(color('#e07a35'), color('#7d2f14'), smoothstep(0.2, 1, y)), color('#fff2d5'), wart);
  const gill = mix(color('#e9cfa2'), color('#a97a4a'), sin(a.mul(70)).mul(0.5).add(0.5));
  m.colorNode = mix(
    mix(color('#e6dcc0'), gill, smoothstep(0.2, 0.3, q)),
    topc,
    smoothstep(0.1, 0.2, y).max(smoothstep(1.0, 1.08, q)),
  );
  m.emissiveNode = color('#ff9a4a').mul(U.sunC).mul(U.sunI).mul(backlit(1.4)).mul(0.012).mul(under.oneMinus().mul(2).add(1));
  const g = mergeGeometries([cap, stem]);
  const L = MUSHROOMS.map((k) =>
    compose(k.x, HEIGHT(k.x, k.z) + 2.75 * k.s * k.h, k.z, k.tiltX, k.rot, k.tiltZ, k.s, k.s * k.h, k.s).clone(),
  );

  inst(g, m, L);
}
{
  // กิ่งไม้
  const m = std({ roughness: 0.9 });
  const n = mx_fractal_noise_float(positionWorld.mul(vec3(1.4, 1.4, 1.4)), 3)
    .mul(0.5)
    .add(0.5);
  fades(m);
  m.colorNode = mix(color('#3c2817'), color('#94744f'), n);
  for (const [x, z, l, y, r] of [
    [-38, -20, 26, 0.5, 0.8],
    [-40, -78, 34, 2.2, 1.1],
    [40, -24, 20, -0.9, 0.55],
    [-15, -13, 15, 1.9, 0.42],
  ]) {
    const q = [];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5 - 0.5,
        xx = x + Math.cos(y) * l * t,
        zz = z + Math.sin(y) * l * t;
      q.push([xx + R(-0.7, 0.7), HEIGHT(xx, zz) + r * 0.7 + (i === 5 ? r * 3.5 : 0) + R(0.4), zz + R(-0.7, 0.7)]);
    }
    scene.add(shadowed(new THREE.Mesh(limb(q, r, r * 0.35, 8, 10), m)));
  }
}
{
  // หยดน้ำค้างบนพื้นและใบ
  const m = phy({
    roughness: 0.02,
    metalness: 0,
    transparent: true,
    opacity: 0.24,
    envMapIntensity: 2.6,
    clearcoat: 1,
    depthWrite: false,
  });
  m.colorNode = color('#dff0d0');
  m.emissiveNode = U.glow
    .mul(U.sunI)
    .mul(backlit(6))
    .mul(0.12)
    .add(U.hor.mul(pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 3)).mul(0.5));
  inst(
    new THREE.SphereGeometry(1, 16, 12),
    m,
    spots(520, (e, o, w) => e > 1.5 && e < 16 && w > 11).map(([x, z]) => {
      const s = R(0.04, 0.12);
      return compose(x, HEIGHT(x, z) + s * 0.6, z, 0, 0, 0, s, s * 0.85, s).clone();
    }),
    false,
    false,
  );
}
{
  // แลนด์มาร์ก: กระถางแตก โอ่ง รั้วไม้ไผ่ พุ่มไม้
  const clay = (a, b) => {
    const m = std({ roughness: 0.86, side: THREE.DoubleSide });
    const n = mx_fractal_noise_float(positionWorld.mul(0.32), 4).mul(0.5).add(0.5);
    m.colorNode = mix(
      mix(color(a), color(b), n),
      color('#5f6b2c'),
      smoothstep(0.5, 0.85, n)
        .mul(smoothstep(26, 2, positionWorld.y))
        .mul(0.7),
    );
    return fades(m);
  };
  const pot = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        [0, 0],
        [8.6, 0],
        [9.4, 0.8],
        [14, 24],
        [16.2, 24.2],
        [16.6, 30],
        [14.6, 30.2],
        [13.4, 24],
        [8.6, 2],
        [0, 2],
      ].map((a) => new THREE.Vector2(...a)),
      64,
      Math.PI * 1.16,
      Math.PI * 1.68,
    ),
    clay('#8d4524', '#c8754a'),
  );
  pot.position.set(POT.x, HEIGHT(POT.x, POT.z) + POT.axisY, POT.z);
  pot.rotation.set(Math.PI / 2, POT.yaw, 0, 'YXZ');
  scene.add(shadowed(pot));
  const jar = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        [0, 0],
        [16, 0],
        [19, 4],
        [28, 24],
        [31, 42],
        [28, 58],
        [20, 67],
        [17.5, 70],
        [20, 73.5],
        [20.5, 75],
        [16, 75],
        [15, 69],
      ].map((a) => new THREE.Vector2(...a)),
      80,
    ),
    phy({ roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
  );
  {
    const y = positionGeometry.y,
      a = T.atan(positionGeometry.z, positionGeometry.x),
      wave = smoothstep(
        0.1,
        0.0,
        abs(
          y
            .sub(38)
            .sub(sin(a.mul(5)).mul(6))
            .div(9),
        ).sub(0.35),
      ),
      band = smoothstep(0.8, 0.4, abs(y.sub(55))).add(smoothstep(0.8, 0.4, abs(y.sub(21)))),
      scale = mx_worley_noise_float(vec3(a.mul(8), y.mul(0.4), 0));
    jar.material.colorNode = mix(
      mix(color('#4b2411'), color('#6e3617'), mx_noise_float(positionGeometry.mul(0.2)).mul(0.5).add(0.5)),
      mix(color('#d79b3c'), color('#a5661f'), scale),
      clamp(wave.add(band), 0, 1),
    );
  }
  jar.position.set(JAR[0], HEIGHT(...JAR) - 3, JAR[1]);
  fades(jar.material);
  scene.add(shadowed(jar, true));
  const bam = std({ roughness: 0.5 }),
    L = [];
  const by = positionGeometry.y;
  bam.colorNode = mix(color('#8d7a34'), color('#c9b15e'), varying(hash(instanceIndex))).mul(
    mix(0.35, 1, smoothstep(0.0, 0.012, abs(fract(by.mul(5)).sub(0.5)))),
  );
  for (let i = 0; i < 46; i++)
    L.push(
      compose(
        -190 + i * 8.4 + R(-0.6, 0.6),
        70,
        -206 + R(-1, 1),
        R(-0.02, 0.02),
        R(6),
        R(-0.02, 0.02),
        4.0,
        185 + R(-12, 12),
        4.0,
      ).clone(),
    );
  inst(new THREE.CylinderGeometry(1, 1, 1, 14, 20), bam, L, false, false);
  // พุ่มใบด้านหลัง: ช่องแสงระหว่างใบกลายเป็นโบเก้
  const lg = leafGeo(
      1,
      0.27,
      6,
      (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.96 + 0.02, 0.8)), 0.8),
      (t) => -0.25 * t * t,
      0.25,
    ),
    lm = std({ side: THREE.DoubleSide, roughness: 0.42 }),
    r = varying(hash(instanceIndex));
  lm.colorNode = mix(color('#1c3a0d'), color('#5e8a22'), r);
  lm.emissiveNode = U.trans.mul(U.transI).mul(backlit(1.6)).mul(r).mul(0.75);
  lm.positionNode = positionLocal.add(wind(0.35));
  const B = [];
  for (let i = 0; i < 5200; i++) {
    const a = R(6.283),
      far = R(150, 235);
    let x = Math.cos(a) * far,
      z = -60 + Math.sin(a) * far * 0.95;
    if (z < -190) z = -222 - R(30);
    const y = Math.pow(R(), 0.8) * lerp(60, 210, vn(a * 2.4 + 3, 1));
    if (vn(x * 0.03 + y * 0.02, z * 0.03 + y * 0.045) < 0.42) continue;
    B.push(compose(x, y, z, R(-1.4, 1.4), R(6.28), R(-1, 1), R(13, 30)).clone());
  }
  inst(lg, lm, B, false, false);
}

{
  // โคนต้นมะม่วงริมสวนฝั่งเหนือ: รากพูพอนแผ่ออก ลำต้นหายขึ้นไปในพุ่มใบ
  const [x, z] = MANGO,
    N = 96,
    face = Math.atan2(ROOTS[0] - x, ROOTS[1] - z),
    ROWS = 44;
  const trunk = sheet(ROWS, N, (i, j) => {
    const h = (i / ROWS) ** 1.7 * 190 - 5,
      a = ((j % N) / N) * Math.PI * 2,
      flare = Math.exp(-Math.max(0, h) / 11),
      // พูราก: สันแหลมหกสัน เว้นหน้าที่ปีนขึ้นไว้เป็นร่องระหว่างราก
      fin = Math.pow(Math.max(0, Math.cos((a - face) * 3 + Math.PI)), 1.6),
      r =
        (MANGO_R - 4.4) * (1 - 0.0011 * Math.max(0, h)) +
        flare * (2.6 + fin * 7) +
        (vn(Math.sin(a) * 4 + 9, Math.cos(a) * 4 + h * 0.05 + 9) - 0.5) * 2.6;
    return [x + Math.sin(a) * r + h * 0.05, HEIGHT(x, z) + h, z + Math.cos(a) * r, (j / N) * 118, h];
  });
  trunk.deleteAttribute('lift');
  scene.add(shadowed(new THREE.Mesh(trunk, barkMat(1.8))));
}
