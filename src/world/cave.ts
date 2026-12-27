/** รังมดใต้ดินของบทที่ 2: ห้องกับอุโมงค์ อยู่ไกลออกไปทางแกน x เพื่อใช้ระบบพื้นและกล้องเดียวกับสวน */
import { clamp, fbm, lerp, makeRandom, sstep, vn, type XZ } from './noise';

export const CAVE_X = 600;
export const isCave = (x: number) => x > 300;
const at = (x: number, z: number): XZ => [x + CAVE_X, z];

export type ChamberId = 'gate' | 'hub' | 'nursery' | 'honey' | 'garden' | 'sand' | 'amber' | 'throne';
export interface Chamber {
  id: ChamberId;
  name: string;
  x: number;
  z: number;
  r: number;
  /** ระดับพื้น และความสูงเพดาน */
  y: number;
  h: number;
}
const room = (id: ChamberId, name: string, x: number, z: number, r: number, y: number, h: number): Chamber => ({
  id,
  name,
  x: x + CAVE_X,
  z,
  r,
  y,
  h,
});
export const CHAMBERS: Chamber[] = [
  room('gate', 'โถงปากรัง', 0, 44, 13, 0, 13),
  room('hub', 'ลานกลางรัง', 0, 0, 19, -3, 19),
  room('nursery', 'ห้องอนุบาล', -40, 30, 14, -2, 12),
  room('honey', 'ห้องโอ่งน้ำผึ้ง', 44, 14, 16, -4, 15),
  room('garden', 'สวนเห็ด', -44, -24, 19, -7, 18),
  room('sand', 'ห้องทรายเก่า', 48, -34, 18, -8, 14),
  room('amber', 'ห้องอำพัน', 58, -70, 10, -10, 11),
  room('throne', 'ห้องราชินี', 0, -56, 19, -9, 22),
];
const byId = Object.fromEntries(CHAMBERS.map((c) => [c.id, c])) as Record<ChamberId, Chamber>;
export const chamber = (id: ChamberId) => byId[id];

export interface Tunnel {
  a: Chamber;
  b: Chamber;
  r: number;
  h: number;
  len: number;
}
const link = (a: ChamberId, b: ChamberId, r: number, h: number): Tunnel => ({
  a: byId[a],
  b: byId[b],
  r,
  h,
  len: Math.hypot(byId[a].x - byId[b].x, byId[a].z - byId[b].z),
});
export const TUNNELS: Tunnel[] = [
  link('gate', 'hub', 5.6, 9),
  link('gate', 'nursery', 5, 8),
  link('nursery', 'garden', 5, 8),
  link('hub', 'garden', 5.2, 8.5),
  link('hub', 'honey', 5.6, 9),
  link('honey', 'sand', 4.8, 7.5),
  link('sand', 'amber', 4.6, 7),
  link('hub', 'throne', 6.2, 10),
];

/** หลุมแมลงช้างในห้องทราย: ช่องระหว่างหลุมแคบพอให้ต้องคิด */
export interface Pit {
  x: number;
  z: number;
  r: number;
  depth: number;
}
const pit = (x: number, z: number, r: number): Pit => ({ x: x + CAVE_X, z, r, depth: r * 0.78 });
export const PITS: Pit[] = [pit(46, -24.5, 4.6), pit(56, -34, 5), pit(41, -36, 5.4), pit(53, -45.5, 4.4)];

/* ---------- รูปทรง ---------- */
const K = 2.4;
export interface Spot {
  /** ระยะจากผนัง ติดลบ = อยู่ข้างใน */
  s: number;
  y: number;
  h: number;
  R: number;
  w: Float64Array;
}
const cache: Spot & { kx: number; kz: number } = {
  s: 0,
  y: 0,
  h: 0,
  R: 1,
  w: new Float64Array(CHAMBERS.length),
  kx: NaN,
  kz: NaN,
};
/** ผสมทุกห้องและอุโมงค์ที่จุดเดียว ใช้ค่าซ้ำเมื่อถามจุดเดิม */
export function spot(x: number, z: number): Spot {
  const c = cache;
  if (c.kx === x && c.kz === z) return c;
  c.kx = x;
  c.kz = z;
  let W = 0,
    y = 0,
    h = 0,
    R = 0;
  const add = (s: number, cy: number, ch: number, cr: number) => {
    const w = Math.exp(-s / K);
    W += w;
    y += w * cy;
    h += w * ch;
    R += w * cr;
    return w;
  };
  CHAMBERS.forEach((m, i) => {
    c.w[i] = add(Math.hypot(x - m.x, z - m.z) - m.r, m.y, m.h, m.r);
  });
  for (const t of TUNNELS) {
    const ux = (t.b.x - t.a.x) / t.len,
      uz = (t.b.z - t.a.z) / t.len,
      along = clamp((x - t.a.x) * ux + (z - t.a.z) * uz, 0, t.len),
      side = Math.sin((along / t.len) * Math.PI * 2) * 2.2, // อุโมงค์คดเล็กน้อย
      d = Math.hypot(x - t.a.x - ux * along + uz * side, z - t.a.z - uz * along - ux * side),
      k = sstep(along, t.a.r, t.len - t.b.r);
    add(d - t.r, lerp(t.a.y, t.b.y, k), t.h, t.r);
  }
  let tot = 0;
  for (const w of c.w) tot += w;
  for (let i = 0; i < c.w.length; i++) c.w[i] /= tot;
  c.s = -K * Math.log(W) + (vn(x * 0.23, z * 0.23) - 0.5) * 2;
  c.y = y / W;
  c.h = h / W;
  c.R = R / W;
  return c;
}
export function caveFloor(x: number, z: number): number {
  const c = spot(x, z);
  let f = c.y + (vn(x * 0.33, z * 0.33) - 0.5) * 0.8 + 2.6 * sstep(c.s, -4.5, 0.5);
  for (const p of PITS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r * 1.35) f += d < p.r ? 0.45 - (1 - d / p.r) * (p.depth + 0.45) : 0.45 * sstep(d, p.r * 1.35, p.r);
  }
  return f;
}
export function caveCeil(x: number, z: number): number {
  const c = spot(x, z),
    u = 1 - clamp(-c.s / c.R, 0, 1),
    k = c.s > 0 ? -c.s * 0.4 : Math.sqrt(1 - u * u);
  return c.y + c.h * k - fbm(x * 0.16, z * 0.16, 3) * 3 * Math.max(0, k);
}
export const WALL = 1.3;
export const inCave = (x: number, z: number, margin = WALL) => spot(x, z).s < -margin;

/* ---------- ของในรัง ---------- */
export const GATE_IN: XZ = at(0, 39.5);
export const GATE_OUT: XZ = at(0, 48);
export const GREETER: XZ = at(4.5, 37.5);
export const COCOON: XZ = at(-44, 33);
export const QUEEN: XZ = at(0, -64);
export const QUEEN_TALK: XZ = at(0, -56.5);
export const PORTER_HOME: XZ = at(36, 11);
export const PORTER_GOAL: XZ = at(0, -40);
export const HONEY: XZ[] = [at(45, 16), at(50, 9), at(-6, 6)];
export const LAMP_CAP: XZ = at(-36, -13);
export const BUDS: XZ[] = [at(-52, -15), at(-56, -30), at(-40, -35)];
export const AMBER: XZ = at(59, -73);

export interface Prop {
  x: number;
  z: number;
  s: number;
  rot: number;
}
/** โปรยของในห้องโดยเว้นจุดสำคัญ */
function scatter(id: ChamberId, n: number, lo: number, hi: number, near: number, far: number, seed: number, gap = 0.9): Prop[] {
  const R = makeRandom(seed),
    c = byId[id],
    keep: XZ[] = [
      ...BUDS,
      LAMP_CAP,
      COCOON,
      QUEEN,
      QUEEN_TALK,
      AMBER,
      ...HONEY,
      GREETER,
      GATE_IN,
      GATE_OUT,
      PORTER_HOME,
      PORTER_GOAL,
    ],
    out: Prop[] = [];
  for (let g = 0; out.length < n && g < n * 60; g++) {
    const a = R(6.283),
      d = c.r * Math.sqrt(R(near * near, far * far)),
      x = c.x + Math.sin(a) * d,
      z = c.z + Math.cos(a) * d,
      s = R(lo, hi);
    if (!inCave(x, z, 0.5) || keep.some(([u, v]) => Math.hypot(u - x, v - z) < 3 + s)) continue;
    if (TUNNELS.some((t) => (t.a === c || t.b === c) && nearAxis(t, x, z) < t.r * 0.8)) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < (o.s + s) * gap)) continue;
    out.push({ x, z, s, rot: R(6.283) });
  }
  return out;
}
function nearAxis(t: Tunnel, x: number, z: number) {
  const ux = (t.b.x - t.a.x) / t.len,
    uz = (t.b.z - t.a.z) / t.len,
    k = clamp((x - t.a.x) * ux + (z - t.a.z) * uz, 0, t.len);
  return Math.hypot(x - t.a.x - ux * k, z - t.a.z - uz * k);
}
export const FUNGI = {
  garden: scatter('garden', 46, 0.7, 2.6, 0.35, 0.96, 11),
  throne: scatter('throne', 16, 0.7, 1.7, 0.72, 0.95, 23),
  hub: scatter('hub', 14, 0.5, 1.4, 0.74, 0.95, 37),
};
export const JARS = scatter('honey', 26, 1.2, 2.3, 0, 0.82, 41, 0.86);
export const LUMPS = scatter('amber', 9, 1.1, 2.4, 0.6, 0.98, 59, 0.7);
/** กองรังไหมชิดผนังห้องอนุบาล */
export const PILES: Prop[] = scatter('nursery', 7, 2.2, 3.4, 0.62, 0.86, 71, 0.8);
export interface Solid {
  x: number;
  z: number;
  r: number;
}
export const SOLIDS: Solid[] = [
  { x: QUEEN[0], z: QUEEN[1] - 1, r: 5 },
  { x: COCOON[0], z: COCOON[1], r: 2 },
  ...BUDS.map(([x, z]) => ({ x, z, r: 0.9 })),
  ...Object.values(FUNGI)
    .flat()
    .map((f) => ({ x: f.x, z: f.z, r: f.s * 0.3 + 0.25 })),
  ...LUMPS.map((l) => ({ x: l.x, z: l.z, r: l.s * 0.95 })),
  ...PILES.map((l) => ({ x: l.x, z: l.z, r: l.s * 0.9 })),
];
/** ดันออกจากผนังและของแข็ง ใช้ทั้งผู้เล่นและมดยาม */
export function resolveCave(p: { x: number; z: number }, solids = true) {
  if (solids)
    for (const o of SOLIDS) {
      const a = p.x - o.x,
        b = p.z - o.z,
        l = Math.hypot(a, b) || 0.01,
        r = o.r + 0.35;
      if (l < r) {
        p.x = o.x + (a / l) * r;
        p.z = o.z + (b / l) * r;
      }
    }
  for (let i = 0; i < 4; i++) {
    const s = spot(p.x, p.z).s;
    if (s < -WALL) return;
    const e = 0.4,
      gx = spot(p.x + e, p.z).s - spot(p.x - e, p.z).s,
      gz = spot(p.x, p.z + e).s - spot(p.x, p.z - e).s,
      l = Math.hypot(gx, gz) || 1;
    p.x -= (gx / l) * (s + WALL + 0.02);
    p.z -= (gz / l) * (s + WALL + 0.02);
  }
}

/* ---------- ทางเดินไปยังเป้าหมาย ---------- */
const clear = (a: XZ, b: XZ) => {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.2);
  for (let i = 1; i < n; i++) if (!inCave(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), 1)) return false;
  return true;
};
export function chamberAt(x: number, z: number): Chamber {
  return CHAMBERS.reduce((a, b) => (Math.hypot(x - a.x, z - a.z) - a.r <= Math.hypot(x - b.x, z - b.z) - b.r ? a : b));
}
/** จุดถัดไปที่มองเห็นได้ระหว่างทาง และระยะเดินจริง ลูกศรจะได้ไม่ชี้ทะลุผนัง */
export function route(from: XZ, to: XZ): { via: XZ; d: number } {
  const A = chamberAt(...from),
    B = chamberAt(...to),
    best = new Map<Chamber, { d: number; prev: Tunnel | null }>([[A, { d: 0, prev: null }]]),
    todo = new Set(CHAMBERS);
  while (todo.size) {
    const c = [...todo].filter((k) => best.has(k)).sort((a, b) => best.get(a)!.d - best.get(b)!.d)[0];
    if (!c || c === B) break;
    todo.delete(c);
    for (const t of TUNNELS) {
      const n = t.a === c ? t.b : t.b === c ? t.a : null;
      if (n && best.get(c)!.d + t.len < (best.get(n)?.d ?? Infinity)) best.set(n, { d: best.get(c)!.d + t.len, prev: t });
    }
  }
  const pts: XZ[] = [to];
  for (let c = B; c !== A;) {
    const t = best.get(c)!.prev!,
      o = t.a === c ? t.b : t.a,
      k = (d: number): XZ => [lerp(c.x, o.x, d / t.len), lerp(c.z, o.z, d / t.len)];
    pts.unshift(k(t.len - o.r + 3), k(t.len / 2), k(c.r - 3));
    c = o;
  }
  let i = pts.length - 1;
  while (i > 0 && !clear(from, pts[i])) i--;
  let d = Math.hypot(pts[i][0] - from[0], pts[i][1] - from[1]);
  const via = pts[i];
  for (; i < pts.length - 1; i++) d += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  return { via, d };
}
