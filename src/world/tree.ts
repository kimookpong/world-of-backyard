/** ต้นมะม่วงของบทที่ 3: กิ่งกับลานใบไม้ อยู่ไกลออกไปทางแกน x ฝั่งลบ
 *  ทางขึ้นวนรอบลำต้นโดยไม่ทับตัวเองเมื่อมองจากข้างบน พื้น กล้อง และแผนที่จึงใช้ระบบเดียวกับสวน */
import { clamp, lerp, sstep, vn, type XZ } from './noise';

export const TREE_X = -600;
export const isTree = (x: number) => x < -300;
/** ใต้กิ่งคืออากาศ */
export const ABYSS = -70;
const at = (x: number, z: number): XZ => [x + TREE_X, z];

/* ---------- ลาน ---------- */
export type DiscId = 'gate' | 'nest' | 'bloom' | 'hollow' | 'song' | 'leaf1' | 'leaf2' | 'arena' | 'top' | 'side1' | 'side2';
export interface Disc {
  id: DiscId;
  name: string;
  x: number;
  z: number;
  r: number;
  y: number;
  /** เปลือกไม้ หรือใบไม้ซ้อนกัน */
  leaf: boolean;
  /** อยู่บนทางหลัก ตกแล้วกลับมายืนตรงนี้ได้ */
  main: boolean;
}
const disc = (id: DiscId, name: string, x: number, z: number, r: number, y: number, leaf: boolean, main = true): Disc => ({
  id,
  name,
  x: x + TREE_X,
  z,
  r,
  y,
  leaf,
  main,
});
export const DISCS: Disc[] = [
  disc('gate', 'ง่ามไม้ใหญ่', 0, 27, 12, 0, false),
  disc('nest', 'รังใบไม้ของมดช่างเย็บ', 89, 50, 13, 14, true),
  disc('bloom', 'กิ่งช่อดอก', 93, -1, 9, 26, false),
  disc('hollow', 'โพรงไม้เก่า', 9, -31, 16, 38, false),
  disc('song', 'กิ่งจักจั่น', -77, 13, 10, 52, false),
  disc('leaf1', 'ใบลอย', -84, -30, 6.5, 60, true),
  disc('leaf2', 'ใบลอย', -67, -64, 6.5, 71, true),
  disc('arena', 'ลานใบอ่อน', -33, -79, 17, 79, true),
  disc('top', 'ยอดมะม่วง', 28, -114, 9, 92, false),
  disc('side1', 'ใบลอย', 120, 17, 5.5, 24, true, false),
  disc('side2', 'ใบลอย', -37, -1, 5, 43, true, false),
];
const discs = Object.fromEntries(DISCS.map((d) => [d.id, d])) as Record<DiscId, Disc>;
export const plaza = (id: DiscId) => discs[id];
export const spotOf = (id: DiscId): XZ => [discs[id].x, discs[id].z];

/* ---------- กิ่ง ---------- */
export interface Limb {
  id: 'low' | 'bloom' | 'west' | 'lead';
  /** เส้นกลางกิ่งแบบถี่ [x, z, ความสูงผิวบน] */
  pts: [number, number, number][];
  r0: number;
  r1: number;
  len: number;
}
type P3 = [number, number, number];
const cat = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function limb(id: Limb['id'], keys: P3[], r0: number, r1: number): Limb {
  const pts: P3[] = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const q = [keys[Math.max(0, i - 1)], keys[i], keys[i + 1], keys[Math.min(keys.length - 1, i + 2)]],
      n = Math.ceil(Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]) / 1.6);
    for (let k = 0; k < n; k++) pts.push([0, 1, 2].map((c) => cat(q[0][c], q[1][c], q[2][c], q[3][c], k / n)) as P3);
  }
  pts.push(keys.at(-1)!);
  for (const p of pts) p[0] += TREE_X;
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { id, pts, r0, r1, len };
}
/** กิ่งแรกโน้มลงเพราะมะม่วงสุกถ่วงปลาย ปลดครบแล้วดีดขึ้นไปถึงรังมด */
export const LIFT = 10.2;
export const LIMBS: Limb[] = [
  limb(
    'low',
    [
      [5, 32, 0.1],
      [20, 44, 1.6],
      [38, 53, 3.2],
      [56, 57, 3.8],
      [76.5, 54.5, 3.6],
    ],
    6.4,
    5,
  ),
  limb(
    'bloom',
    [
      [90, -2, 26],
      [76, -7, 28.4],
      [58, -13, 31.4],
      [42, -18, 34.6],
      [31, -23, 37],
      [19, -27, 38.1],
    ],
    5.4,
    6.4,
  ),
  limb(
    'west',
    [
      [-3, -33, 38.1],
      [-22, -31, 41],
      [-40, -23, 44.6],
      [-56, -9, 48.2],
      [-71, 8, 51.9],
    ],
    6.2,
    5.6,
  ),
  limb(
    'lead',
    [
      [-19, -84, 79.1],
      [-5, -90, 82.6],
      [9, -98, 87.2],
      [18, -106, 91.2],
      [25, -112, 92.1],
    ],
    5.4,
    4.8,
  ),
];
/** ความสูงที่กิ่งแรกดีดขึ้นแล้วตอนนี้ ภาพและตรรกะใช้ค่าเดียวกัน */
export const sag = { lift: 0 };
export const liftAt = (k: number) => sstep(k, 0.42, 1);

/* ---------- ลมหอบ ---------- */
export interface Draft {
  x: number;
  z: number;
  r: number;
  y0: number;
  top: number;
  /** พัดเป็นช่วง: ทุกกี่วินาที พัดนานเท่าไร (0 = พัดตลอด) */
  every: number;
  on: number;
}
const draft = (x: number, z: number, r: number, y0: number, top: number, every = 0, on = 0): Draft => ({
  x: x + TREE_X,
  z,
  r,
  y0,
  top,
  every,
  on,
});
export const DRAFTS: Draft[] = [
  draft(91, 23, 8, 0, 36),
  draft(-80, -10.5, 7.5, 38, 71),
  draft(-79, -48, 8, 46, 84, 7, 4.6),
  draft(-55, -70, 6.5, 58, 88),
];
/** ลมแรงแค่ไหน 0..1 ค่อยๆ มาและค่อยๆ หมด ให้อ่านจังหวะจากกลีบดอกได้ */
export function gust(d: Draft, t: number): number {
  if (!d.every) return 1;
  const k = ((t % d.every) + d.every) % d.every;
  return sstep(k, 0, 0.7) * (1 - sstep(k, d.on - 0.6, d.on));
}
/** แรงยกที่จุดหนึ่ง 0..1 */
export function liftForce(x: number, y: number, z: number, t: number): number {
  for (const d of DRAFTS) {
    const l = Math.hypot(x - d.x, z - d.z);
    if (l < d.r && y > d.y0 && y < d.top) return gust(d, t) * sstep(d.top - y, 0, 3);
  }
  return 0;
}

/* ---------- พื้น ---------- */
export interface Ledge {
  y: number;
  /** ระยะจากขอบเข้ามาข้างใน */
  edge: number;
  leaf: boolean;
  main: boolean;
}
export const bark = (x: number, z: number) => (vn(x * 0.8, z * 0.8) - 0.5) * 0.34;
/** ผิวโค้งของกิ่งที่ห่างแกน d */
export const crown = (d: number, r: number) => -r * 0.42 * (1 - Math.sqrt(Math.max(0, 1 - (d / r) ** 2)));
const WALK = 0.93;
/** ทุกผิวที่ยืนได้ตรงจุดนี้ ซ้อนกันได้ตรงรอยต่อ */
export function ledges(x: number, z: number, out: Ledge[] = []): Ledge[] {
  out.length = 0;
  for (const d of DISCS) {
    const l = Math.hypot(x - d.x, z - d.z),
      R = d.r * (0.95 + 0.1 * vn(x * 0.22 + 7, z * 0.22));
    if (l >= R) continue;
    out.push({
      y: d.leaf ? d.y + 0.5 * (l / d.r) ** 2 - 0.2 : d.y + bark(x, z),
      edge: R - l,
      leaf: d.leaf,
      main: d.main,
    });
  }
  for (const b of LIMBS) {
    let bd = 1e9,
      bi = 0,
      bk = 0;
    const n = b.pts.length - 1;
    for (let i = 0; i < n; i++) {
      const p = b.pts[i],
        q = b.pts[i + 1],
        ux = q[0] - p[0],
        uz = q[1] - p[1],
        k = clamp(((x - p[0]) * ux + (z - p[1]) * uz) / (ux * ux + uz * uz), 0, 1),
        d = Math.hypot(x - p[0] - ux * k, z - p[1] - uz * k);
      if (d < bd) [bd, bi, bk] = [d, i, k];
    }
    const s = (bi + bk) / n,
      R = lerp(b.r0, b.r1, s);
    if (bd >= R * WALK) continue;
    let y = lerp(b.pts[bi][2], b.pts[bi + 1][2], bk) + crown(bd, R) + bark(x, z);
    if (b.id === 'low') y += sag.lift * liftAt(s);
    out.push({ y, edge: R * WALK - bd, leaf: false, main: true });
  }
  return out;
}
const tmp: Ledge[] = [];
export function treeFloor(x: number, z: number): number {
  let y = ABYSS;
  for (const l of ledges(x, z, tmp)) y = Math.max(y, l.y);
  return y;
}
/** ผิวสูงสุดที่เท้าระดับ y ขึ้นถึง */
export function treeGround(x: number, z: number, y: number, step = 0.9): Ledge | null {
  let best: Ledge | null = null;
  for (const l of ledges(x, z, tmp)) if (l.y <= y + step && (!best || l.y > best.y)) best = { ...l };
  return best;
}
export const TRUNK = { x: TREE_X, z: 0, r0: 15, r1: 9, y1: 62 };
export const trunkR = (y: number) => lerp(TRUNK.r0, TRUNK.r1, clamp(y / TRUNK.y1, 0, 1));

/* ---------- ของบนต้น ---------- */
/** ขั้วมะม่วงสุกสามลูกบนกิ่งแรก [x, z] อยู่บนผิวกิ่ง ลูกห้อยลงข้างๆ */
export interface Fruit {
  x: number;
  z: number;
  side: 1 | -1;
  /** ตำแหน่งตามความยาวกิ่ง 0..1 */
  s: number;
}
export const FRUITS: Fruit[] = [
  [0.56, 1],
  [0.74, -1],
  [0.92, 1],
].map(([s, side]) => {
  const b = LIMBS[0],
    f = s * (b.pts.length - 1),
    i = Math.min(b.pts.length - 2, Math.floor(f)),
    p = b.pts[i],
    q = b.pts[i + 1],
    l = Math.hypot(q[0] - p[0], q[1] - p[1]),
    nx = -(q[1] - p[1]) / l,
    nz = (q[0] - p[0]) / l,
    w = lerp(b.r0, b.r1, s) * 0.66 * side;
  return { x: lerp(p[0], q[0], f - i) + nx * w, z: lerp(p[1], q[1], f - i) + nz * w, side: side as 1 | -1, s };
});
export const STALK_HP = 36;

export const GATE: XZ = at(1, 31);
export const EXIT: XZ = at(-7, 24);
export const WEAVER: XZ = at(94, 55);
export const BED: XZ = at(84, 55);
export const PANICLE: XZ = at(95, 43);
export const FEAST: XZ = at(81.5, 47);
/** พ้นโพรงไม้มาแล้ว */
export const PASSED: XZ = at(-22, -31);
export const CICADA: XZ = at(-83, 18);
/** ใบอ่อนที่หุบปิดทางขึ้นยอดจนกว่าผู้เฝ้าจะยอมให้ผ่าน */
export const VEIL: XZ = at(-14.5, -86);
/** ทิศที่กิ่งพุ่งผ่านใบอ่อน */
export const VEIL_DIR: XZ = [0.919, -0.394];
export const DAWN_SPOT: XZ = at(28, -115);
/** รอยสลักของปู่ตอนเป็นเด็ก */
export const NOTES: XZ[] = [at(6.5, 21), at(58, -11.5), at(-71, 17.5), at(24.5, -108.5)];
/** ที่พักบนต้นไม้ เรียงจากล่างขึ้นบน */
export const RESTS: { id: DiscId; at: XZ }[] = [
  { id: 'gate', at: GATE },
  { id: 'nest', at: at(86, 47) },
  { id: 'song', at: at(-74, 11) },
  { id: 'arena', at: at(-44, -75) },
];

export function placeName(x: number, z: number): string {
  const d = DISCS.reduce((a, b) => (Math.hypot(x - a.x, z - a.z) - a.r <= Math.hypot(x - b.x, z - b.z) - b.r ? a : b));
  return d.name === 'ใบลอย' && Math.hypot(x - d.x, z - d.z) > d.r + 3 ? 'กลางลม' : d.name;
}

/* ---------- ทางเดินไปยังเป้าหมาย ---------- */
/** ทางหลักเส้นเดียวจากง่ามไม้ถึงยอด รวมช่วงที่ต้องร่อน */
export const PATH: XZ[] = (() => {
  const keys: XZ[] = [GATE];
  const go = (id: Limb['id']) => {
    const p = LIMBS.find((l) => l.id === id)!.pts;
    for (let i = 0; i < p.length; i += 2) keys.push([p[i][0], p[i][1]]);
    keys.push([p.at(-1)![0], p.at(-1)![1]]);
  };
  const by = (i: number) => keys.push([DRAFTS[i].x, DRAFTS[i].z]);
  go('low');
  keys.push(spotOf('nest'));
  by(0);
  go('bloom');
  keys.push(spotOf('hollow'));
  go('west');
  keys.push(spotOf('song'));
  by(1);
  keys.push(spotOf('leaf1'));
  by(2);
  keys.push(spotOf('leaf2'));
  by(3);
  keys.push(spotOf('arena'));
  go('lead');
  keys.push(spotOf('top'));
  // แบ่งให้ถี่เท่ากัน
  const out: XZ[] = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const [a, b] = [keys[i], keys[i + 1]],
      n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5));
    for (let k = 0; k < n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
  }
  out.push(keys.at(-1)!);
  return out;
})();
const DIST = PATH.map(() => 0);
for (let i = 1; i < PATH.length; i++)
  DIST[i] = DIST[i - 1] + Math.hypot(PATH[i][0] - PATH[i - 1][0], PATH[i][1] - PATH[i - 1][1]);
const nearest = (p: XZ) => {
  let b = 0,
    bd = 1e9;
  PATH.forEach(([x, z], i) => {
    const d = Math.hypot(x - p[0], z - p[1]);
    if (d < bd) [b, bd] = [i, d];
  });
  return b;
};
/** ระยะตามทางหลักจากง่ามไม้ ใช้บอกว่าไปถึงไหนแล้ว */
export const progress = (x: number, z: number) => DIST[nearest([x, z])];
/** จุดเลี้ยวถัดไปบนกิ่ง และระยะเดินจริง */
export function treeRoute(from: XZ, to: XZ): { via: XZ; d: number } {
  const a = nearest(from),
    b = nearest(to),
    direct = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (Math.abs(DIST[a] - DIST[b]) < 9 || direct < 9) return { via: to, d: direct };
  const dir = b > a ? 1 : -1;
  let i = a;
  while (i !== b && Math.abs(DIST[i] - DIST[a]) < 8) i += dir;
  return { via: PATH[i], d: Math.abs(DIST[b] - DIST[a]) };
}

/** ชนลำต้น และใบอ่อนที่ยังหุบ ย่องอยู่จะไม่ก้าวพ้นขอบกิ่ง */
export function resolveTree(
  p: { x: number; y: number; z: number },
  prev: { x: number; z: number },
  o: { veil: boolean; hold: boolean },
) {
  const push = (x: number, z: number, r: number) => {
    const a = p.x - x,
      b = p.z - z,
      l = Math.hypot(a, b) || 0.01;
    if (l < r) {
      p.x = x + (a / l) * r;
      p.z = z + (b / l) * r;
    }
  };
  if (p.y < TRUNK.y1) push(TRUNK.x, TRUNK.z, trunkR(p.y) + 0.4);
  if (o.veil && Math.abs(p.y - discs.arena.y) < 14) {
    // เป็นกำแพงกว้าง ร่อนอ้อมออกนอกกิ่งก็ผ่านไม่ได้
    const a = (p.x - VEIL[0]) * VEIL_DIR[0] + (p.z - VEIL[1]) * VEIL_DIR[1],
      b = (p.z - VEIL[1]) * VEIL_DIR[0] - (p.x - VEIL[0]) * VEIL_DIR[1];
    if (a > -3 && a < 9 && Math.abs(b) < 20) {
      p.x -= VEIL_DIR[0] * (a + 3);
      p.z -= VEIL_DIR[1] * (a + 3);
    }
  }
  if (!o.hold || !treeGround(prev.x, prev.z, p.y, 1.2)) return;
  if (treeGround(p.x, p.z, p.y, 1.2)) return;
  // เลื่อนไปตามขอบ: ลองทีละแกนก่อนหยุดสนิท
  if (treeGround(p.x, prev.z, p.y, 1.2)) p.z = prev.z;
  else if (treeGround(prev.x, p.z, p.y, 1.2)) p.x = prev.x;
  else [p.x, p.z] = [prev.x, prev.z];
}

/* ---------- โคนต้นในสวน ---------- */
export const MANGO: XZ = [96, -104];
export const MANGO_R = 21;
export const ROOTS: XZ = [71, -100];
