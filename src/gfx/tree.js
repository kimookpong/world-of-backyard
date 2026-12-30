/* บทที่ 3: ต้นมะม่วง กิ่ง ลานใบไม้ ผล ช่อดอก ลมหอบ และสวนกับบ้านที่เห็นจากข้างบน
   โหลดเมื่อปีนต้นไม้ครั้งแรก ไม่ทำให้หน้าเปิดเกมช้าลง */
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  abs,
  attribute,
  color,
  cos,
  float,
  fract,
  hash,
  instanceIndex,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalView,
  positionGeometry,
  positionLocal,
  positionWorld,
  sin,
  smoothstep,
  time,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { clamp, h2, lerp, makeRandom, sstep, vn } from '../world/noise';
import * as W from '../world/tree';
import {
  U,
  applyPreset,
  backlit,
  ball,
  compose,
  fades,
  leafGeo,
  limb,
  part,
  phy,
  scene,
  shadowed,
  std,
  sun,
  upView,
} from './stage.js';
import { barkMat, sheet } from './bark.js';
import { galaxy, uMend } from './cave.js';

export const tree = new THREE.Group();
const add = (...o) => (tree.add(...o), o[0]);
const R = makeRandom(31);
const X = W.TREE_X;
const inst = (geo, mat, list, cast = true) => {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((a, i) => m.setMatrixAt(i, a));
  m.computeBoundingSphere();
  return add(shadowed(m, cast));
};

/* ---------- เปลือกไม้ ---------- */
/** ความสูงที่กิ่งแรกดีดขึ้น ใช้ค่าเดียวกับ sag.lift ในตรรกะ */
const uLift = uniform(0);
const barkM = barkMat();
barkM.positionNode = positionLocal.add(vec3(0, uLift.mul(attribute('lift', 'float')), 0));
const BARK = [];
/** กิ่งที่เดินได้: ครึ่งบนตรงกับพื้นในตรรกะพอดี ครึ่งล่างหนากว่า */
function walkLimb(L) {
  const n = L.pts.length,
    CAP = 5,
    rad = 26,
    rows = [];
  const tan = (i) => {
    const a = L.pts[Math.max(0, i - 1)],
      b = L.pts[Math.min(n - 1, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  for (let c = CAP; c > 0; c--) rows.push([0, -1, c / CAP]);
  for (let i = 0; i < n; i++) rows.push([i, 0, 0]);
  for (let c = 1; c <= CAP; c++) rows.push([n - 1, 1, c / CAP]);
  let v = 0,
    last = null;
  const at = rows.map(([i, side, c]) => {
    const p = L.pts[i],
      [tx, tz] = tan(i),
      s = i / (n - 1),
      R0 = lerp(L.r0, L.r1, s),
      a = (c * Math.PI) / 2,
      o = side * Math.sin(a) * R0,
      x = p[0] + tx * o,
      z = p[1] + tz * o;
    if (last) v += Math.hypot(x - last[0], z - last[1]) + 0.05;
    last = [x, z];
    return { x, z, y: p[2], nx: -tz, nz: tx, R: Math.max(0.02, R0 * Math.cos(a)), R0, v, lift: L.id === 'low' ? W.liftAt(s) : 0 };
  });
  return sheet(rows.length - 1, rad, (i, j) => {
    const r = at[i],
      a = (j / rad) * Math.PI * 2 + Math.PI,
      s = Math.sin(a),
      c = Math.cos(a),
      x = r.x + r.nx * s * r.R,
      z = r.z + r.nz * s * r.R,
      k = r.R / r.R0,
      top = sstep(c, -0.1, 0.3),
      lump = (vn(x * 0.5 + 9, z * 0.5 + r.v * 0.1) - 0.5) * 1.5;
    // ปลายมน: ความสูงของผิวยังตรงกับ crown() เพราะระยะจากแกนรวมส่วนที่ยื่นไปแล้ว
    const y = r.y - 0.42 * r.R0 + (c > 0 ? c * 0.42 * r.R0 * k : c * 0.95 * r.R0 * k) + W.bark(x, z) * top + lump * (1 - top) * k;
    return [x, y, z, (j / rad) * r.R0 * 6, r.v, r.lift];
  });
}
/** ปุ่มไม้ใหญ่: ลานกลมผิวตรงกับตรรกะ แล้วโค้งลงไปบรรจบข้างใต้ */
function burl(d) {
  const N = 60,
    TOP = 13,
    UNDER = [
      [1.03, -0.7],
      [1.05, -1.8],
      [1.0, -3.2],
      [0.88, -0.32 * d.r],
      [0.66, -0.5 * d.r],
      [0.36, -0.64 * d.r],
      [0.02, -0.7 * d.r],
    ];
  const edge = (a) => {
    let l = d.r;
    for (let i = 0; i < 6; i++) l = d.r * (0.95 + 0.1 * vn((d.x + Math.sin(a) * l) * 0.22 + 7, (d.z + Math.cos(a) * l) * 0.22));
    return l;
  };
  const E = Array.from({ length: N + 1 }, (_, j) => edge(((j % N) / N) * Math.PI * 2));
  return sheet(TOP + UNDER.length, N, (i, j) => {
    const a = ((j % N) / N) * Math.PI * 2,
      under = i > TOP ? UNDER[i - TOP - 1] : null,
      l = (under ? under[0] : i / TOP) * E[j],
      x = d.x + Math.sin(a) * l,
      z = d.z + Math.cos(a) * l,
      lump = under ? (vn(x * 0.4 + i, z * 0.4) - 0.5) * 1.6 : 0;
    // ลายไม้บนลานเป็นวงปีเอียงๆ
    return [x, d.y + (under ? under[1] + lump : W.bark(x, z)), z, under ? (j / N) * d.r * 6 : x * 0.9, under ? l : z * 1.5];
  });
}
/** กิ่งประดับ [x, y, z, รัศมี] */
function branch(keys, rad = 16) {
  const c = new THREE.CatmullRomCurve3(
      keys.map(([x, y, z]) => new THREE.Vector3(x + X, y, z)),
      false,
      'centripetal',
    ),
    len = c.getLength(),
    n = Math.max(6, Math.ceil(len / 2)),
    F = c.computeFrenetFrames(n, false);
  // ค่า t ของจุดคุม เพื่อไล่รัศมี
  const cum = [0];
  for (let i = 1; i < keys.length; i++) cum.push(cum[i - 1] + Math.hypot(...[0, 1, 2].map((k) => keys[i][k] - keys[i - 1][k])));
  const radius = (t) => {
    const s = t * cum.at(-1);
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    return lerp(keys[i - 1][3], keys[i][3], clamp((s - cum[i - 1]) / (cum[i] - cum[i - 1]), 0, 1));
  };
  const o = new THREE.Vector3();
  return sheet(n, rad, (i, j) => {
    const t = i / n,
      a = (j / rad) * Math.PI * 2,
      r0 = radius(t);
    c.getPointAt(t, o);
    const nx = F.normals[i],
      b = F.binormals[i],
      s = Math.sin(a),
      k = Math.cos(a),
      dx = nx.x * k + b.x * s,
      dy = nx.y * k + b.y * s,
      dz = nx.z * k + b.z * s,
      r = r0 * (0.9 + 0.22 * vn(dx * 2.2 + 20 + t * len * 0.05, dz * 2.2 + dy * 2.2 + 20 + t * len * 0.05));
    let y = o.y + dy * r;
    // กิ่งที่ค้ำลานใบต้องอยู่ใต้ใบเสมอ ไม่ทะลุขึ้นมา
    for (const d of W.DISCS)
      if (d.leaf && Math.hypot(o.x + dx * r - d.x, o.z + dz * r - d.z) < d.r * 1.08 && Math.abs(y - d.y) < 6)
        y = Math.min(y, d.y - 0.6);
    return [o.x + dx * r, y, o.z + dz * r, (j / rad) * r0 * 6, t * len];
  });
}
/** กิ่งที่ค้ำของทุกชิ้นไว้ ให้ไม่มีอะไรลอยอยู่เฉยๆ */
const HOLD = [
  // ลำต้นแล้วโค้งไปรับลานใบอ่อน
  [
    [2, -112, 6, 24],
    [0, -50, 3, 18],
    [0, 0, 0, 15.2],
    [0, 34, 0, 11.8],
    [0, 60, -2, 9.2],
    [-6, 71, -20, 7.4],
    [-18, 74, -46, 5.6],
    [-30, 76, -68, 4],
    [-34, 77.4, -82, 2.4],
  ],
  // ง่ามอีกข้าง พุ่งไปทางใต้
  [
    [-6, -34, 6, 12],
    [-24, -12, 28, 9.5],
    [-36, 12, 50, 7.6],
    [-44, 42, 70, 5.6],
    [-44, 78, 86, 3.4],
    [-38, 102, 94, 1.2],
  ],
  // ใต้รังมด
  [
    [10, -12, 8, 6],
    [34, 4, 22, 4.4],
    [62, 11, 32, 3.4],
    [82, 12.2, 44, 2.6],
    [92, 13, 54, 1],
  ],
  // ใบลอยข้างกิ่งช่อดอก
  [
    [93, 22, -2, 3],
    [104, 21, 6, 2],
    [116, 22.6, 14, 1.2],
    [122, 23.4, 19, 0.5],
  ],
  // ใบลอยใต้กิ่งตะวันตก
  [
    [-6, 30, -3, 3.4],
    [-18, 37, -5, 2.2],
    [-31, 41.4, -2, 1.3],
    [-39, 42.4, 0, 0.5],
  ],
  // ใบลอยสองใบกลางลม
  [
    [-40, 42, -24, 3.4],
    [-62, 50, -30, 2.6],
    [-78, 57.4, -31, 1.7],
    [-87, 59.4, -30, 0.6],
  ],
  [
    [-28, 74, -64, 3],
    [-46, 70, -62, 2.4],
    [-60, 69.4, -63, 1.6],
    [-70, 70.4, -65, 0.6],
  ],
  // ปลายกิ่งช่อดอกและกิ่งจักจั่นยื่นต่อไปเป็นพุ่มใบ
  [
    [94, 23, -4, 5],
    [108, 24, -14, 3.2],
    [122, 30, -22, 1.6],
    [130, 36, -26, 0.5],
  ],
  [
    [-78, 48, 14, 5],
    [-92, 50, 24, 3.2],
    [-106, 56, 32, 1.6],
    [-114, 62, 35, 0.5],
  ],
  // หลังยอด
  [
    [30, 88, -114, 4.2],
    [38, 90, -106, 3],
    [48, 96, -96, 1.8],
    [54, 104, -90, 0.6],
  ],
];
for (const d of W.DISCS) if (!d.leaf) BARK.push(burl(d));
for (const l of W.LIMBS) BARK.push(walkLimb(l));
for (const h of HOLD) BARK.push(branch(h, h[0][3] > 8 ? 34 : 14));
{
  // โพรงไม้เก่า: เปลือกงุ้มเป็นเพิงทางทิศเหนือ ขอบแหว่งเหมือนไม้ผุ
  const d = W.plaza('hollow'),
    A0 = Math.PI * 0.6,
    A1 = Math.PI * 1.36;
  const rim = (u) => 13 * sstep(u, 0, 0.3) * (1 - sstep(u, 0.74, 1)) * (0.74 + 0.5 * vn(u * 11, 3));
  // สองผิว: ข้างนอกหนา ข้างในเรียบกว่า
  for (const inner of [0, 1])
    BARK.push(
      sheet(16, 60, (i, j) => {
        const u = inner ? 1 - j / 60 : j / 60,
          a = lerp(A0, A1, u),
          h = i / 16,
          thick = inner ? 0 : 1.5 * (1 - h ** 3) + 0.25,
          r = d.r * (1 - (1 - Math.cos(h * 1.45)) * 0.62) + thick + (vn(u * 26, h * 5) - 0.5) * 0.9;
        return [d.x + Math.sin(a) * r, d.y - 1.2 + Math.sin(h * 1.45) * rim(u) * 1.02, d.z + Math.cos(a) * r, u * 34, h * 16];
      }),
    );
}
export const barkMesh = add(shadowed(new THREE.Mesh(mergeGeometries(BARK), barkM)));
barkMesh.frustumCulled = false;

/* ---------- ใบมะม่วง ---------- */
const mangoShape = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.97 + 0.015, 0.86)), 0.72);
/** เนื้อใบ: เส้นกลางใบสว่าง เส้นแขนงถี่ ผิวมัน และแสงทะลุเมื่อย้อนแดด */
function leafMat(sway, instanced) {
  const m = std({ side: THREE.DoubleSide, roughness: 0.58 }),
    u = abs(uv().x.sub(0.5)),
    rib = smoothstep(0.03, 0.008, u),
    vein = smoothstep(0.8, 1, sin(uv().y.mul(96).sub(u.mul(52)))),
    n = mx_noise_float(positionWorld.mul(0.5)).mul(0.5).add(0.5),
    r = instanced ? varying(hash(instanceIndex)) : float(0.5),
    base = vertexColor()
      .mul(mix(0.78, 1.2, n))
      .mul(mix(0.8, 1.25, r));
  m.colorNode = mix(base.mul(mix(1, 1.28, vein)), base.mul(0.5).add(color('#dfe0a0').mul(0.5)), rib);
  m.emissiveNode = vertexColor()
    .mul(U.sunC)
    .mul(U.sunI)
    .mul(backlit(1.7))
    .mul(mix(0.2, 0.08, vein.max(rib)))
    .add(m.colorNode.mul(U.env).mul(0.1));
  if (sway)
    m.positionNode = positionLocal.add(
      vec3(
        sin(time.mul(1.1).add(r.mul(40)).add(positionLocal.x.mul(0.06))).mul(0.32),
        sin(time.mul(1.5).add(r.mul(70))).mul(0.42),
        cos(time.mul(0.9).add(r.mul(30))).mul(0.3),
      )
        .mul(uv().y.pow(1.5))
        .mul(sway),
    );
  return fades(m);
}
const padM = leafMat(0, false),
  whorlM = leafMat(1, true);
const GREEN = ['#4d7d22', '#5c8c28', '#3f6d1e', '#6d9a2e'],
  YOUNG = ['#c8583a', '#d9784a', '#b8465a', '#e09a5c', '#cf6a4e'],
  LIME = ['#8fb83a', '#a5c648', '#7fae34'];
/** ใบหนึ่งใบของลาน วางแนบกับพื้นในตรรกะ แล้วขอบงอนขึ้นเล็กน้อย */
function padLeaf(d, a, from, to, wid, layer, col, { lift = 0, curl = 0 } = {}) {
  const seg = 18,
    g = new THREE.PlaneGeometry(1, 1, 6, seg),
    p = g.attributes.position,
    q = g.attributes.uv,
    s = Math.sin(a),
    c = Math.cos(a);
  for (let i = 0; i < p.count; i++) {
    const v = q.getX(i) * 2 - 1,
      t = q.getY(i),
      w = (mangoShape(t) + 0.02) * wid * v,
      along = lerp(from, to, t),
      over = Math.max(0, along - d.r * 0.96),
      x = s * along + c * w,
      z = c * along - s * w,
      l = Math.hypot(x, z),
      floor = 0.5 * (Math.min(l, d.r) / d.r) ** 2 - 0.2;
    p.setXYZ(
      i,
      d.x + x - s * curl * over * over * 0.1,
      d.y + floor - layer * 0.07 - 0.03 - (1 - Math.abs(v)) * 0.09 + over * lift + (vn(x * 0.4 + layer, z * 0.4) - 0.5) * 0.12,
      d.z + z - c * curl * over * over * 0.1,
    );
  }
  g.computeVertexNormals();
  // ผิวบนของใบต้องหันขึ้น
  if (g.attributes.normal.getY(Math.floor(p.count / 2)) < 0) {
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    g.computeVertexNormals();
  }
  return part(g, col);
}
{
  const G = [];
  for (const d of W.DISCS) {
    if (!d.leaf) continue;
    const pal = d.id === 'arena' ? YOUNG : d.id === 'nest' ? GREEN : LIME,
      n = Math.round(d.r * 1.05) + 5;
    // ซ้อนสามชั้น: วงนอก วงกลาง และใบกลางลาน
    for (let i = 0; i < n; i++)
      G.push(
        padLeaf(
          d,
          (i / n) * 6.283 + R(0.12),
          d.r * 0.22,
          d.r * R(1.08, 1.26),
          d.r * R(0.24, 0.3),
          1 + (i % 3),
          pal[i % pal.length],
          {
            lift: d.id === 'nest' ? 0.1 : R(-0.25, 0.2),
          },
        ),
      );
    for (let i = 0; i < 7; i++)
      G.push(
        padLeaf(d, (i / 7) * 6.283 + 0.3, -d.r * 0.16, d.r * R(0.72, 0.84), d.r * 0.24, i * 0.12, pal[(i * 2 + 1) % pal.length]),
      );
  }
  {
    // ผนังรังมดช่างเย็บ: ใบใหญ่โค้งขึ้นมาหุ้ม เว้นทางเข้าจากกิ่งและทางออกไปหาลม
    const d = W.plaza('nest');
    for (let i = 0; i < 15; i++) {
      const a = -0.55 + (i / 14) * 3.05,
        col = GREEN[(i * 3) % 4],
        g = new THREE.PlaneGeometry(1, 1, 6, 20),
        p = g.attributes.position,
        q = g.attributes.uv,
        tall = R(17, 21);
      for (let k = 0; k < p.count; k++) {
        const v = q.getX(k) * 2 - 1,
          t = q.getY(k),
          w = (mangoShape(t * 0.9 + 0.08) + 0.05) * 3.7 * v,
          b = t * 2.05,
          r = d.r * 0.98 + (i % 2) * 0.35 - (1 - Math.cos(b)) * 5.6 + Math.sin(b) * 0.8 - Math.abs(v) * 0.5,
          y = d.y - 0.6 + Math.sin(b * 0.83) * tall * 0.62;
        p.setXYZ(k, d.x + Math.sin(a) * r + Math.cos(a) * w, y, d.z + Math.cos(a) * r - Math.sin(a) * w);
      }
      g.computeVertexNormals();
      G.push(part(g, col));
    }
  }
  add(shadowed(new THREE.Mesh(mergeGeometries(G), padM)));
}

/* ---------- พุ่มใบ ---------- */
const TIPS = [];
{
  const one = leafGeo(
      13,
      1.75,
      9,
      mangoShape,
      (t, s) => 2.1 * Math.sin(t * 2.1) - 5.4 * t * t + 0.1 * Math.sin(t * 16) * s,
      0.26,
      4,
    ),
    G = [];
  for (let i = 0; i < 10; i++)
    G.push(
      part(one, GREEN[i % 4], {
        r: [-0.35 + (i % 3) * 0.32, i * 2.4, 0],
        s: 0.78 + 0.34 * h2(i, 4),
        p: [0, (i % 4) * 0.35, 0],
      }),
    );
  const whorl = mergeGeometries(G);
  const clear = (x, y, z, r) => {
    // ห้ามทับทางเดิน ลำลม หรือบังกลางลาน
    for (const d of W.DRAFTS) if (Math.hypot(x - d.x, z - d.z) < d.r + 11 && y > d.y0 - 14 && y < d.top + 12) return false;
    for (const d of W.DISCS) if (Math.hypot(x - d.x, z - d.z) < d.r + r && y > d.y - 5 && y < d.y + 26) return false;
    for (const [px, pz] of W.PATH) {
      const f = Math.max(W.treeFloor(px, pz), -60);
      if (f > -60 && Math.hypot(x - px, z - pz) < r + 6 && y > f - 7 && y < f + 24) return false;
    }
    return true;
  };
  const L = [];
  const put = (x, y, z, s, tilt = 0.5) => L.push(compose(x, y, z, R(-tilt, tilt), R(6.283), R(-tilt, tilt), s).clone());
  // ปลายกิ่งประดับทุกกิ่ง
  for (const h of HOLD.slice(1)) {
    const e = h.at(-1);
    if (e[3] > 1.3) continue;
    for (let i = 0; i < 5; i++) {
      const x = e[0] + X + R(-5, 5),
        y = e[1] + R(-3, 4),
        z = e[2] + R(-5, 5);
      if (clear(x, y, z, 3)) put(x, y, z, R(0.8, 1.15));
    }
    TIPS.push(e);
  }
  // เปลือกพุ่มรอบต้น: หนาข้างล่าง บางข้างบน และเปิดทางทิศเหนือให้เห็นบ้าน
  let guard = 0;
  while (L.length < 330 && guard++ < 9000) {
    const a = R(6.283),
      y = lerp(-46, 118, R() ** 1.5),
      rr = lerp(40, 150, Math.sqrt(R())),
      x = X + Math.sin(a) * rr,
      z = -20 + Math.cos(a) * rr;
    if (z < -110 && y > 40) continue;
    if (y > 60 && rr < 90) continue;
    if (clear(x, y, z, 12)) put(x, y, z, R(1, 1.7));
  }
  const m = inst(whorl, whorlM, L);
  m.frustumCulled = false;
  // ใบเล็กแซมข้างกิ่ง
  const S = [];
  for (const b of W.LIMBS)
    for (let i = 4; i < b.pts.length - 2; i += 5) {
      const p = b.pts[i],
        q = b.pts[i + 1],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]),
        side = i % 2 ? 1 : -1,
        r = lerp(b.r0, b.r1, i / b.pts.length) * 1.02;
      if (b.id === 'low') continue;
      S.push(
        compose(
          p[0] - ((q[1] - p[1]) / l) * r * side,
          p[2] - 3.4,
          p[1] + ((q[0] - p[0]) / l) * r * side,
          R(-0.3, 0.3),
          R(6.283),
          side * 0.7,
          R(0.42, 0.62),
        ).clone(),
      );
    }
  inst(whorl, whorlM, S);
}

/* ---------- ช่อดอกมะม่วง ---------- */
{
  const G = [],
    stem = '#b04a56',
    AX = [
      [0, 0, 0],
      [0.4, 3, 0.2],
      [0.2, 6.4, 0.7],
      [-0.3, 9.6, 1.6],
    ];
  G.push(part(limb(AX, 0.2, 0.05, 5, 6), stem));
  const c = new THREE.CatmullRomCurve3(AX.map((p) => new THREE.Vector3(...p))),
    o = new THREE.Vector3(),
    petal = leafGeo(
      0.3,
      0.12,
      2,
      (t) => Math.sin(Math.PI * (t * 0.8 + 0.12)),
      (t) => 0.12 * t * t,
      0.1,
      2,
    );
  for (let i = 0; i < 30; i++) {
    const t = 0.16 + (i / 30) * 0.82,
      a = i * 2.4,
      l = (1 - t) * 2.9 + 0.5;
    c.getPoint(t, o);
    const e = [o.x + Math.sin(a) * l, o.y + l * 0.42, o.z + Math.cos(a) * l];
    G.push(
      part(limb([[o.x, o.y, o.z], [(o.x + e[0]) / 2, (o.y + e[1]) / 2 - 0.1, (o.z + e[2]) / 2], e], 0.07, 0.03, 2, 4), stem),
    );
    for (let k = 0; k < 5; k++) {
      const u = 0.45 + k * 0.14,
        x = lerp(o.x, e[0], u) + (h2(i, k) - 0.5) * 0.5,
        y = lerp(o.y, e[1], u) + 0.16 + h2(k, i) * 0.22,
        z = lerp(o.z, e[2], u) + (h2(i + 9, k) - 0.5) * 0.5,
        col = ['#fff0d0', '#ffd9c2', '#f8b9b4', '#fff6de'][(i + k) % 4];
      for (let j = 0; j < 5; j++) G.push(part(petal, col, { p: [x, y, z], r: [-0.5, (j / 5) * 6.283 + k, 0], s: 2.1 }));
      G.push(part(new THREE.OctahedronGeometry(0.12, 0), '#e8a020', { p: [x, y + 0.05, z] }));
    }
  }
  const m = std({ side: THREE.DoubleSide, roughness: 0.6 });
  fades(m);
  m.colorNode = vertexColor();
  m.emissiveNode = vertexColor().mul(U.sunC.mul(U.sunI).mul(backlit(1.6).mul(0.06).add(0.018)).add(U.env.mul(0.12)));
  m.normalNode = mix(normalView, upView, 0.6).normalize();
  m.positionNode = positionLocal.add(vec3(sin(time.mul(1.2).add(positionLocal.x)).mul(0.03).mul(uv().y), 0, 0));
  const d = W.plaza('bloom'),
    L = [];
  const put = (x, z, s, tilt = 0.18) =>
    L.push(compose(x, Math.max(W.treeFloor(x, z), -60) - 0.1, z, R(-tilt, tilt), R(6.283), R(-tilt, tilt), s).clone());
  for (const [a, l, s] of [
    [0.9, 0.86, 1.1],
    [1.7, 0.8, 1.35],
    [2.5, 0.88, 1.2],
    [3.1, 0.7, 0.85],
    [0.2, 0.9, 0.7],
  ])
    put(d.x + Math.sin(a) * d.r * l, d.z + Math.cos(a) * d.r * l, s);
  put(...W.PANICLE, 0.62);
  const top = W.plaza('top');
  for (const [a, s] of [
    [0.9, 0.8],
    [1.7, 1],
    [2.4, 0.6],
    [-1.5, 0.7],
  ])
    put(top.x + Math.sin(a) * top.r * 0.86, top.z + Math.cos(a) * top.r * 0.86, s);
  // ช่อที่ปลายกิ่งประดับ
  for (const e of TIPS) L.push(compose(e[0] + X, e[1] - 0.4, e[2], R(-0.3, 0.3), R(6.283), R(-0.3, 0.3), R(0.8, 1.1)).clone());
  inst(mergeGeometries(G), m, L);
}

/* ---------- มะม่วงสุกสามลูก ---------- */
const mangoGeo = (() => {
  const g = ball(36, 26),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k = 1 - 0.2 * y - 0.1 * y * y; // ขั้วอวบ ปลายเรียว
    p.setXYZ(
      i,
      x * 3.3 * (y > 0 ? 1 + 0.08 * y : k * 0.96) + 0.9 * (1 - y) * (1 - y) * 0.42,
      y * 5,
      z * 2.95 * (y > 0 ? 1.03 : k * 0.94),
    );
  }
  g.computeVertexNormals();
  return g;
})();
const mangoM = phy({ roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.3 });
{
  const p = positionGeometry,
    n = mx_fractal_noise_float(p.mul(0.35), 3).mul(0.5).add(0.5),
    speck = smoothstep(0.6, 0.72, mx_noise_float(p.mul(3.4)).mul(0.5).add(0.5));
  mangoM.colorNode = mix(
    mix(color('#f0a01a'), color('#ffc62e'), n),
    mix(color('#e0502a'), color('#a8b83a'), smoothstep(0.55, 0.9, n)),
    smoothstep(-0.5, 4.2, p.y.add(n.mul(2.4))).mul(0.85),
  ).mul(mix(1, 0.72, speck.mul(0.5)));
  mangoM.emissiveNode = mangoM.colorNode.mul(U.sunI).mul(backlit(2)).mul(0.025);
  fades(mangoM);
}
const stalkM = std({ roughness: 0.75 });
stalkM.colorNode = vertexColor();
fades(stalkM);
export const fruits = W.FRUITS.map((f, i) => {
  const g = new THREE.Group(),
    fall = new THREE.Group(),
    b = W.LIMBS[0],
    k = Math.min(b.pts.length - 2, Math.floor(f.s * (b.pts.length - 1))),
    [a, c] = [b.pts[k], b.pts[k + 1]],
    l = Math.hypot(c[0] - a[0], c[1] - a[1]),
    ox = (-(c[1] - a[1]) / l) * f.side,
    oz = ((c[0] - a[0]) / l) * f.side,
    G = [
      part(ball(16, 12), '#8a5a34', { p: [0, 0.1, 0], s: [1.05, 0.62, 1.05] }),
      part(ball(14, 10), '#c98a4a', { p: [0, 0.55, 0], s: [0.55, 0.4, 0.55] }),
    ];
  // ก้านพาดจากปุ่มบนกิ่งออกไปข้างนอกแล้วห้อยลง
  G.push(
    part(
      limb(
        [
          [0, 0.4, 0],
          [ox * 1.6, 0.9, oz * 1.6],
          [ox * 3.4, 0.2, oz * 3.4],
          [ox * 4.4, -3, oz * 4.4],
          [ox * 4.6, -7 - i, oz * 4.6],
        ],
        0.42,
        0.3,
        7,
        9,
      ),
      '#8f9a3c',
    ),
  );
  g.add(shadowed(new THREE.Mesh(mergeGeometries(G), stalkM)));
  const m = shadowed(new THREE.Mesh(mangoGeo, mangoM));
  m.position.set(ox * 4.6, -11.6 - i, oz * 4.6);
  m.rotation.y = i * 2;
  fall.add(m);
  g.add(fall);
  add(g);
  return { ...f, g, fall, drop: 0, vy: 0, swing: 0 };
});

/* ---------- ของบนลาน ---------- */
{
  // เนื้อมะม่วงที่มดหั่นไว้ และที่นอนใยไหม
  const G = [],
    d = W.plaza('nest'),
    y = (x, z) => W.treeFloor(x, z);
  const [fx, fz] = W.FEAST;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      r = Math.sqrt(i) * 0.75,
      s = 0.62 + 0.25 * h2(i, 1);
    G.push(
      part(new THREE.IcosahedronGeometry(1, 2), ['#ffb52a', '#ffc94a', '#f59a1a'][i % 3], {
        p: [fx + Math.sin(a) * r, y(fx, fz) + 0.45 + (i < 3 ? 0.7 : 0), fz + Math.cos(a) * r],
        r: [a, a * 2, 0],
        s: [s, s * 0.8, s],
      }),
    );
  }
  const feastM = phy({ roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.15 });
  feastM.colorNode = vertexColor();
  feastM.emissiveNode = vertexColor().mul(0.12);
  add(shadowed(new THREE.Mesh(mergeGeometries(G), feastM)));
  const silk = std({ roughness: 0.55, side: THREE.DoubleSide }),
    [bx, bz] = W.BED,
    F = [];
  const strand = mx_fractal_noise_float(vec3(positionWorld.x.mul(1.2), positionWorld.y.mul(3), positionWorld.z.mul(1.2)), 3)
    .mul(0.5)
    .add(0.5);
  silk.colorNode = mix(color('#cfc8b4'), color('#fffaf0'), strand);
  silk.emissiveNode = U.sunC.mul(U.sunI).mul(backlit(1.6)).mul(0.03);
  fades(silk);
  F.push(part(ball(30, 16), '#fff', { p: [bx, y(bx, bz) + 0.25, bz], s: [2.6, 0.75, 3.2] }));
  F.push(part(ball(20, 14), '#fff', { p: [bx + 0.3, y(bx, bz) + 1.05, bz + 2], s: [1.4, 0.5, 0.8], r: [0.2, 0.1, 0] }));
  // ตะเข็บไหมที่เย็บใบติดกัน
  for (let i = 0; i < 14; i++) {
    const a = -0.55 + ((i + 0.5) / 14) * 3.05;
    for (let k = 0; k < 6; k++) {
      const b = 0.25 + k * 0.24,
        r = d.r * 0.98 + 0.18 - (1 - Math.cos(b)) * 5.6 + Math.sin(b) * 0.8 + (k % 2 ? 0.28 : -0.5),
        h = d.y - 0.6 + Math.sin(b * 0.83) * 11.6;
      F.push(
        part(new THREE.CapsuleGeometry(0.055, 1.5, 3, 5), '#fff', {
          p: [d.x + Math.sin(a) * r, h, d.z + Math.cos(a) * r],
          r: [0, a, Math.PI / 2 + (k % 2 ? 0.5 : -0.5)],
        }),
      );
    }
  }
  add(shadowed(new THREE.Mesh(mergeGeometries(F), silk)));
}
{
  // โพรงไม้เก่า: เห็ดหิ้ง ขุยไม้ และคราบเก่าของตะขาบ
  const d = W.plaza('hollow'),
    G = [];
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * lerp(0.66, 1.3, h2(i, 2)),
      h = 1 + h2(i, 5) * 7,
      r = d.r * (1 - (1 - Math.cos((h / 12.5) * 1.3)) * 0.62) - 0.3,
      s = 0.9 + h2(i, 8) * 1.3;
    for (const [k, col] of [
      [1, '#a9552a'],
      [0.8, '#d98a4a'],
      [0.55, '#f4d6a0'],
    ])
      G.push(
        part(ball(18, 8), col, {
          p: [d.x + Math.sin(a) * r, d.y + h + (1 - k) * 0.35, d.z + Math.cos(a) * r],
          r: [0, a, 0],
          s: [s * k * 1.2, 0.24, s * k],
        }),
      );
  }
  for (let i = 0; i < 120; i++) {
    const a = i * 2.4,
      r = Math.sqrt(i / 120) * d.r * 0.86,
      x = d.x + Math.sin(a) * r,
      z = d.z + Math.cos(a) * r,
      s = 0.1 + h2(i, 3) * 0.28;
    G.push(
      part(new THREE.IcosahedronGeometry(1, 0), ['#c79a62', '#8d6238', '#e0bd86'][i % 3], {
        p: [x, W.treeFloor(x, z) + s * 0.25, z],
        r: [a, a, 0],
        s: [s * 1.8, s * 0.5, s],
      }),
    );
  }
  const m = std({ roughness: 0.8 });
  m.colorNode = vertexColor();
  fades(m);
  add(shadowed(new THREE.Mesh(mergeGeometries(G), m)));
}

/* ---------- รอยสลักของปู่ ---------- */
function drawing(i) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d9b27c';
  g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 70; k++) {
    g.strokeStyle = `rgba(${k % 2 ? '120,78,40' : '245,214,160'},.18)`;
    g.lineWidth = 1 + (k % 3);
    g.beginPath();
    const y = h2(k, i) * 256;
    g.moveTo(0, y);
    g.bezierCurveTo(80, y + 8, 160, y - 8, 256, y + 4);
    g.stroke();
  }
  g.strokeStyle = '#4a2a14';
  g.lineWidth = 9;
  g.lineCap = g.lineJoin = 'round';
  const line = (...p) => {
    g.beginPath();
    p.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  const ring = (x, y, r, a = 0, b = 7) => {
    g.beginPath();
    g.arc(x, y, r, a, b);
    g.stroke();
  };
  const kid = (x, y) => {
    ring(x, y, 15);
    line([x - 26, y - 12], [x + 26, y - 12]);
    line([x, y + 15], [x, y + 52], [x - 15, y + 80]);
    line([x, y + 52], [x + 15, y + 80]);
    line([x - 22, y + 34], [x + 22, y + 34]);
  };
  if (i === 0) {
    kid(66, 122);
    ring(172, 128, 46);
    line([134, 100], [136, 58], [160, 82]);
    line([186, 82], [208, 58], [212, 102]);
    line([155, 122], [155, 130]);
    line([190, 122], [190, 130]);
    line([172, 142], [160, 152]);
    line([172, 142], [184, 152]);
  } else if (i === 1) {
    kid(128, 118);
    ring(128, 96, 58, Math.PI, 0);
    line([70, 96], [186, 96]);
    for (const x of [48, 208]) line([x, 220], [x + 8, 190], [x - 8, 160], [x + 6, 130]);
  } else if (i === 2) {
    kid(56, 130);
    line([176, 60], [152, 44], [200, 44], [176, 60], [176, 124], [206, 190]);
    line([176, 90], [140, 72], [126, 104]);
    line([176, 98], [146, 92], [134, 124]);
    line([176, 124], [150, 210]);
    line([180, 128], [214, 214]);
  } else {
    line([48, 140], [128, 72], [208, 140]);
    line([66, 128], [66, 208], [190, 208], [190, 128]);
    line([112, 208], [112, 166], [144, 166], [144, 208]);
    ring(206, 58, 20);
    for (let k = 0; k < 7; k++)
      line(
        [206 + Math.cos(k * 0.9) * 28, 58 + Math.sin(k * 0.9) * 28],
        [206 + Math.cos(k * 0.9) * 40, 58 + Math.sin(k * 0.9) * 40],
      );
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export const notes = W.NOTES.map(([x, z], i) => {
  const g = new THREE.Group(),
    S = new THREE.Shape(),
    n = 22;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.283,
      r = 1.15 + 0.17 * h2(k, i + 3);
    S[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * 1.12);
  }
  const face = new THREE.ShapeGeometry(S),
    p = face.attributes.position,
    q = face.attributes.uv;
  for (let k = 0; k < p.count; k++) q.setXY(k, p.getX(k) / 2.7 + 0.5, p.getY(k) / 2.9 + 0.5);
  const m = std({ roughness: 0.7 });
  m.map = drawing(i);
  const back = std({ roughness: 0.9, color: '#5a3d26' });
  const slab = shadowed(
    new THREE.Mesh(
      new THREE.ExtrudeGeometry(S, { depth: 0.28, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.1, bevelSegments: 2 }),
      back,
    ),
  );
  slab.position.z = -0.4;
  const f = new THREE.Mesh(face, m);
  f.position.z = 0.02;
  f.receiveShadow = true;
  g.add(slab, f);
  g.position.set(x, W.treeFloor(x, z) + 1.05, z);
  // หันหน้าไปทางที่คนเดินมา
  const a = W.PATH.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a)),
    dx = a[0] - x,
    dz = a[1] - z;
  g.rotation.set(-0.32, Math.hypot(dx, dz) > 0.6 ? Math.atan2(dx, dz) : 0.5, 0, 'YXZ');
  return add(g);
});

/* ---------- ใบอ่อนที่ปิดทางขึ้นยอด ---------- */
const veilLeaves = [];
{
  const [x, z] = W.VEIL,
    yaw = Math.atan2(W.VEIL_DIR[0], W.VEIL_DIR[1]),
    base = new THREE.Group();
  base.position.set(x, W.treeFloor(x, z) - 0.9, z);
  base.rotation.y = yaw;
  const g = leafGeo(17, 2.9, 20, mangoShape, (t, s) => 1.5 * Math.sin(t * 2.6) + 0.14 * Math.sin(t * 22) * s, 0.3);
  for (let i = 0; i < 9; i++) {
    const k = i - 4,
      p = new THREE.Group(),
      m = shadowed(new THREE.Mesh(part(g, YOUNG[i % 5]), padM));
    m.rotation.x = -Math.PI / 2;
    p.add(m);
    p.position.set(k * 1.55, -Math.abs(k) * 0.35, (i % 2) * 0.9);
    p.rotation.order = 'ZXY';
    p.userData = { k, shut: -k * 0.085 };
    base.add(p);
    veilLeaves.push(p);
  }
  add(base);
}

/* ---------- ลมหอบ: กลีบดอกหมุนลอยขึ้น และริ้วลม ---------- */
const gusts = W.DRAFTS.map((d) => {
  const g = uniform(1),
    N = 54,
    h = (k) => hash(instanceIndex.add(k * 97 + Math.round(d.x))),
    petal = leafGeo(
      0.95,
      0.36,
      5,
      (t) => Math.pow(Math.sin(Math.PI * (t * 0.86 + 0.08)), 0.8),
      (t) => 0.3 * t * t,
      0.2,
    ),
    m = std({ side: THREE.DoubleSide, roughness: 0.5 });
  const t = fract(h(1).add(time.mul(h(2).mul(0.05).add(0.13)))),
    a = h(3).mul(6.283).add(t.mul(9)).add(time.mul(0.35)),
    r = float(d.r).mul(h(4).mul(0.62).add(0.28)),
    spin = time.mul(h(5).mul(2).add(1)).add(h(6).mul(6)),
    p = positionGeometry,
    // หมุนรอบสองแกนแบบถูกๆ
    q1 = vec3(p.x, p.y.mul(cos(spin)).sub(p.z.mul(sin(spin))), p.y.mul(sin(spin)).add(p.z.mul(cos(spin)))),
    q = vec3(q1.x.mul(cos(a)).add(q1.z.mul(sin(a))), q1.y, q1.z.mul(cos(a)).sub(q1.x.mul(sin(a))));
  m.positionNode = q
    .mul(
      smoothstep(0, 0.1, t)
        .mul(smoothstep(1, 0.86, t))
        .mul(g),
    )
    .add(vec3(sin(a).mul(r), t.mul(d.top - d.y0), cos(a).mul(r)));
  m.colorNode = mix(color('#fff3da'), color('#f4a8a4'), uv().y.mul(varying(h(7))));
  m.emissiveNode = color('#ffe6c8').mul(U.sunI.mul(0.028).add(0.06));
  const o = new THREE.InstancedMesh(petal, m, N);
  for (let i = 0; i < N; i++) o.setMatrixAt(i, new THREE.Matrix4());
  o.position.set(d.x, d.y0, d.z);
  o.frustumCulled = false;
  add(o);
  // ริ้วลม
  const rows = 46,
    G = [];
  for (let k = 0; k < 4; k++) {
    const b = new THREE.PlaneGeometry(1, 1, 1, rows),
      bp = b.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const v = bp.getY(i) + 0.5,
        w = bp.getX(i),
        an = k * 1.57 + v * 6.4,
        rr = d.r * (0.62 + 0.2 * Math.sin(v * 5 + k));
      bp.setXYZ(i, Math.sin(an) * rr, v * (d.top - d.y0) + w * 1.5, Math.cos(an) * rr);
    }
    G.push(b);
  }
  const wm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  wm.colorNode = mix(color('#ffffff'), U.hor, 0.4);
  const flow = smoothstep(
    0.35,
    0.8,
    sin(uv().y.mul(11).sub(time.mul(3.2)))
      .mul(0.5)
      .add(0.5),
  );
  wm.opacityNode = flow
    .mul(smoothstep(0, 0.16, uv().y))
    .mul(smoothstep(1, 0.8, uv().y))
    .mul(smoothstep(0.5, 0.1, abs(uv().x.sub(0.5))))
    .mul(g)
    .mul(0.26);
  const wisp = new THREE.Mesh(mergeGeometries(G), wm);
  wisp.position.copy(o.position);
  add(wisp);
  return g;
});

/* ---------- สวน รั้ว และบ้านที่เห็นไกลๆ ---------- */
const GROUND = -118;
export const HOUSE = [X + 30, -505];
const HS = 0.82; // ย่อบ้านทั้งหลังให้ดูไกล
{
  const g = new THREE.CircleGeometry(560, 72).rotateX(-Math.PI / 2),
    m = std({ roughness: 1 }),
    w = positionWorld.xz,
    n = mx_fractal_noise_float(vec3(w.mul(0.022), 2), 4)
      .mul(0.5)
      .add(0.5),
    f = mx_noise_float(vec3(w.mul(0.16), 7))
      .mul(0.5)
      .add(0.5),
    path = smoothstep(16, 7, abs(w.x.sub(X + 20).sub(sin(w.y.mul(0.02)).mul(30))));
  m.colorNode = mix(mix(color('#2f4d14'), color('#7f9e34'), n.mul(0.7).add(f.mul(0.3))), color('#a98a58'), path.mul(0.8));
  const o = new THREE.Mesh(g, m);
  o.position.set(X, GROUND, -60);
  o.receiveShadow = false;
  add(o);
  // พุ่มไม้กลมๆ เป็นกลุ่ม
  const bush = new THREE.IcosahedronGeometry(1, 4),
    p = bush.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i),
      k = 0.82 + 0.4 * vn(v.x * 3 + 9, v.y * 3 + v.z * 2.3 + 9);
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  bush.computeVertexNormals();
  const bm = std({ roughness: 0.95 }),
    leafy = mx_fractal_noise_float(positionWorld.mul(0.22), 3).mul(0.5).add(0.5);
  bm.colorNode = mix(color('#243f10'), color('#7c9c36'), leafy).mul(mix(0.75, 1.2, varying(hash(instanceIndex))));
  bm.emissiveNode = U.trans.mul(U.transI).mul(backlit(3)).mul(leafy).mul(0.12);
  const L = [];
  for (let i = 0; i < 120; i++) {
    const a = R(6.283),
      r = lerp(120, 420, Math.sqrt(R())),
      x = X + Math.sin(a) * r,
      z = -60 + Math.cos(a) * r,
      s = R(12, 34);
    if (Math.abs(x - HOUSE[0]) < 130 && z < -335) continue;
    if (Math.abs(x - X - 20 - Math.sin(z * 0.02) * 30) < 26) continue;
    L.push(compose(x, GROUND + s * 0.35, z, 0, R(6.283), 0, s * R(0.9, 1.4), s * R(0.7, 1.1), s * R(0.9, 1.4)).clone());
  }
  // แนวไม้รอบนอกบังเส้นขอบพื้น
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * 6.283,
      r = R(470, 520),
      x = X + Math.sin(a) * r,
      z = -60 + Math.cos(a) * r,
      s = R(42, 74);
    if (Math.abs(x - HOUSE[0]) < 120 && z < -400) continue;
    L.push(compose(x, GROUND + s * 0.3, z, 0, R(6.283), 0, s * 1.3, s * R(0.7, 1.25), s).clone());
  }
  inst(bush, bm, L, false);
  // รั้วไม้ไผ่
  const F = [];
  for (let i = 0; i < 74; i++) {
    const x = X - 330 + i * 9.4,
      h = 44 + h2(i, 1) * 8;
    if (Math.abs(x - X - 20 - Math.sin(-330 * 0.02) * 30) < 20) continue;
    F.push(
      part(new THREE.CylinderGeometry(2.1, 2.3, h, 8), i % 3 ? '#c9a862' : '#a8874a', {
        p: [x, GROUND + h / 2, -330 + Math.sin(i) * 0.8],
      }),
    );
  }
  for (const y of [14, 34])
    F.push(
      part(new THREE.CylinderGeometry(1.4, 1.4, 690, 6), '#8d6d3a', { p: [X + 10, GROUND + y, -327], r: [0, 0, Math.PI / 2] }),
    );
  const fm = std({ roughness: 0.8 });
  fm.colorNode = vertexColor();
  add(new THREE.Mesh(mergeGeometries(F), fm));
}
{
  const shrink = (o) => {
    o.scale.setScalar(HS);
    o.position.set(HOUSE[0] * (1 - HS), GROUND * (1 - HS), HOUSE[1] * (1 - HS));
  };
  // บ้านไม้ใต้ถุนสูงหลังเดิม หน้าต่างครัวเปิดไฟตอนมืด
  const [hx, hz] = HOUSE,
    G = [],
    box = (w, h, d, col, x, y, z, r = [0, 0, 0]) =>
      G.push(part(new THREE.BoxGeometry(w, h, d), col, { p: [hx + x, GROUND + y, hz + z], r }));
  box(270, 92, 110, '#b98a5a', 0, 92, 0);
  for (let i = 0; i < 27; i++) box(1.1, 92, 1, '#8d6238', -130 + i * 10, 92, 55.4);
  box(280, 5, 150, '#7d5632', 0, 44, 18);
  for (let i = 0; i < 6; i++) box(6, 46, 6, '#6a4a2c', -125 + i * 50, 22, 86);
  for (let i = 0; i < 6; i++) box(4, 48, 4, '#8d6238', -125 + i * 50, 70, 88);
  box(262, 3, 3, '#a87a4a', 0, 66, 90);
  for (let i = 0; i < 44; i++) box(1.4, 20, 1.4, '#a87a4a', -129 + i * 6, 56, 90);
  // หลังคาจั่วซ้อนสองชั้น
  const roof = (w, h, d, y, z, col) => {
    const S = new THREE.Shape();
    S.moveTo(-d / 2, 0);
    S.quadraticCurveTo(-d * 0.2, h * 0.36, 0, h);
    S.quadraticCurveTo(d * 0.2, h * 0.36, d / 2, 0);
    S.lineTo(d / 2 - 4, -4);
    S.quadraticCurveTo(d * 0.18, h * 0.3, 0, h - 7);
    S.quadraticCurveTo(-d * 0.18, h * 0.3, -d / 2 + 4, -4);
    G.push(
      part(new THREE.ExtrudeGeometry(S, { depth: w, bevelEnabled: false, curveSegments: 14 }), col, {
        p: [hx - w / 2, GROUND + y, hz + z],
        r: [0, Math.PI / 2, 0],
      }),
    );
  };
  roof(300, 74, 170, 136, 6, '#a4492e');
  roof(296, 20, 78, 124, 74, '#8d3d28');
  // จั่วหน้าบ้าน
  for (const s of [1, -1]) box(2, 52, 60, '#c79a66', 134 * s, 152, 6);
  box(16, 52, 16, '#8f6a4a', 78, 196, -20);
  const m = std({ roughness: 0.85, side: THREE.DoubleSide }),
    tile = smoothstep(0.7, 1, sin(positionWorld.x.mul(1.15))).mul(0.16);
  m.colorNode = vertexColor().mul(float(1).sub(tile));
  shrink(add(new THREE.Mesh(mergeGeometries(G), m)));
  const L = [];
  for (const [x, w] of [
    [-92, 30],
    [-40, 30],
    [60, 34],
    [104, 26],
  ])
    L.push(part(new THREE.PlaneGeometry(w, 38), '#fff', { p: [hx + x, GROUND + 98, hz + 56.6] }));
  const lm = new THREE.MeshBasicNodeMaterial();
  const bar = smoothstep(0.46, 0.49, abs(fract(uv().x.mul(3)).sub(0.5))).max(
    smoothstep(0.47, 0.49, abs(fract(uv().y.mul(2)).sub(0.5))),
  );
  lm.colorNode = mix(mix(color('#4a4030'), color('#ffbe5a').mul(2.6), U.night.mul(0.85).add(0.15)), color('#4a2f1a'), bar);
  shrink(add(new THREE.Mesh(mergeGeometries(L), lm)));
}

scene.add(tree);
tree.visible = false;

/* ---------- แสงบนต้นไม้ ---------- */
const SKY = {
  day: { top: new THREE.Color('#1f7fe0'), hor: new THREE.Color('#bfe4f4'), fog: new THREE.Color('#b4dcea') },
  night: { top: new THREE.Color('#0b1a3c'), hor: new THREE.Color('#2c4f86'), fog: new THREE.Color('#2a4870') },
};
/** บนนี้อากาศโปร่งกว่าในพงหญ้า เรียกหลัง setTime ทุกครั้ง */
export function treeMood(night) {
  const e = night * night * (3 - 2 * night);
  for (const c of ['top', 'hor', 'fog']) U[c].value.copy(SKY.day[c]).lerp(SKY.night[c], e);
  U.fog.value.multiplyScalar(lerp(1.75, 1.25, e));
  U.fogD.value = lerp(0.0015, 0.003, e);
}

/* ---------- แสงรุ่งเช้า ---------- */
const DAWN = {
  sun: new THREE.Vector3(0.09, 0.075, -1).normalize(),
  sunC: new THREE.Color('#ffb070'),
  top: new THREE.Color('#5a7fc0'),
  hor: new THREE.Color('#ffc79a'),
  glow: new THREE.Color('#ff9a50'),
  fog: new THREE.Color('#e8a884'),
};
/** k: 0 ยังมืด -> 0.55 ดวงอาทิตย์โผล่พ้นหลังคา -> 1 เช้าเต็มที่ */
export function dawnLight(k) {
  const n = clamp(1 - k * 1.9, 0, 1);
  applyPreset(n);
  treeMood(n);
  const w = sstep(k, 0.05, 0.4) * 0.92;
  for (const c of ['sunC', 'top', 'hor', 'glow', 'fog']) U[c].value.lerp(DAWN[c], w);
  U.sun.value.copy(DAWN.sun);
  U.sun.value.y = lerp(-0.05, 0.15, k);
  U.sun.value.normalize();
  U.sunI.value = lerp(0.6, 7.6, sstep(k, 0.25, 0.75));
  U.night.value = 1 - sstep(k, 0.05, 0.5);
  sun.color.copy(U.sunC.value);
  sun.intensity = U.sunI.value;
}
export { galaxy, uMend };

/* ---------- ความเคลื่อนไหว ---------- */
/** เริ่มใหม่ตามเซฟ: ลูกที่หลุดไปแล้วไม่ต้องร่วงให้ดูอีก */
export function setTree({ cut, veil }) {
  fruits.forEach((f, i) => {
    f.drop = cut.includes(i) ? 9 : 0;
    f.fall.visible = f.g.visible = !cut.includes(i);
  });
  open = veil ? 0 : 1;
}
let open = 0;
export function animateTree(dt, t, { brain, veil }) {
  uLift.value = W.sag.lift;
  fruits.forEach((f, i) => {
    f.g.position.set(f.x, W.treeFloor(f.x, f.z) + 0.1, f.z);
    const s = brain.shake[i];
    f.g.rotation.x = Math.sin(t * 34) * 0.05 * s;
    if (brain.hp[i] <= 0 && f.drop < 4) {
      f.drop += dt;
      f.vy -= 60 * dt;
      f.fall.position.y += f.vy * dt;
      f.fall.rotation.x += dt * 1.6;
      f.fall.visible = f.drop < 2.6;
      if (f.drop > 0.5) f.g.children[0].scale.setScalar(Math.max(0.35, 1 - (f.drop - 0.5) * 2));
      if (f.drop >= 2.6) f.g.visible = false;
    } else if (brain.hp[i] > 0)
      f.fall.rotation.set(Math.sin(t * 0.9 + i) * 0.02 + s * 0.05 * Math.sin(t * 9), 0, Math.cos(t * 0.8 + i) * 0.02);
  });
  open += ((veil ? 0 : 1) - open) * (1 - Math.exp(-1.6 * dt));
  for (const p of veilLeaves) {
    const { k, shut } = p.userData,
      s = k === 0 ? 1 : Math.sign(k);
    p.rotation.set(
      Math.sin(t * 1.3 + k) * 0.025 + open * 0.25 * (k % 2 ? 1 : -1),
      0,
      shut - s * open * (1.25 + Math.abs(k) * 0.12) + Math.sin(t * 1.1 + k * 2) * 0.02,
    );
    p.position.x = k * lerp(1.55, 0.7, open) + s * open * 5.2;
  }
  W.DRAFTS.forEach((d, i) => (gusts[i].value = W.gust(d, t)));
}
