/** รูปร่างพื้นดินและการจัดวางของบทที่ 1 (1 หน่วย = 1 ซม.) ไม่พึ่ง three.js เพื่อให้ทดสอบได้ */
import { fbm, lerp, makeRandom, sstep, vn, type XZ } from './noise';
import { caveFloor, isCave } from './cave';
import { ROOTS, TREE_X, isTree, treeFloor } from './tree';
export * from './noise';

export const BOUNDS = { x0: -85, x1: 85, z0: -130, z1: 40 };
/** ทางเดินหลักจากจุดเริ่มไปทางเหนือ */
export const pathX = (z: number) => Math.sin(z * 0.038) * 13 * sstep(Math.abs(z), 4, 34);

export const SPAWN: XZ = [0, 3];
export const PUDDLE = { x: 26, z: -41, r: 10 };
export const ANT_MILL = { x: -21, z: -24, r: 3.1 }; // มดหลงเดินวน
export const RHINO_HOME: XZ = [-27, -66];
export const CAT_SIT: XZ = [-7, -82];
export const CAT_BED: XZ = [-34, -108];
export const JAR: XZ = [-62, -142];
/** กระถางล้มตะแคง: u วัดจากก้นไปทางปาก, v วัดด้านข้าง */
export const POT = { x: 17, z: -108, yaw: 0.14, length: 30, half: 8.6, axisY: 11 };
export const toPot = (x: number, z: number) => {
  const s = Math.sin(POT.yaw),
    c = Math.cos(POT.yaw),
    dx = x - POT.x,
    dz = z - POT.z;
  return { u: dx * s + dz * c, v: dx * c - dz * s };
};
export const fromPot = (u: number, v: number): XZ => {
  const s = Math.sin(POT.yaw),
    c = Math.cos(POT.yaw);
  return [POT.x + u * s + v * c, POT.z + u * c - v * s];
};
export const BELL: XZ = fromPot(8, 0);
export const SHARDS: XZ[] = [fromPot(31, -6.2), fromPot(31.6, 0), fromPot(31, 6.2)];

/** รังนกอยู่ฝั่งใต้ ถูกคาบไปแล้วยังเดินกลับเองได้ */
export const NEST: XZ = [54, -20];
/** ปากโพรงหนูสองฝั่งของร่องน้ำ */
export const HOLES: { south: XZ; north: XZ } = { south: [-27, -9], north: [-44, -72] };

/** เนินปากรังมด ทางลงสู่บทที่ 2 */
export const ANTHILL: XZ = [21, -5];

const CLEAR: [number, number, number][] = [
  [ANTHILL[0], ANTHILL[1], 12],
  [NEST[0], NEST[1], 9],
  [HOLES.south[0], HOLES.south[1], 7],
  [HOLES.north[0], HOLES.north[1], 6],

  [0, 2, 8],
  [ANT_MILL.x, ANT_MILL.z, 9],
  [24, -26, 7],
  [26, -41, 13],
  [RHINO_HOME[0], RHINO_HOME[1], 11],
  [3, -64, 10],
  [-6, -84, 17],
  [22, -76, 13],
  [CAT_BED[0], CAT_BED[1], 15],
  [38, -8, 7],
  [-44, -34, 7],
  [48, -78, 8],
];

/** ร่องน้ำตัดขวางสวน แบ่งฝั่งใต้ (ปลอดภัย) กับฝั่งเหนือ (ถิ่นแมว) */
export const channelZ = (x: number) => -46 + Math.sin(x * 0.06 + 0.6) * 3.2;
export const channelDist = (x: number, z: number) => (isCave(x) || isTree(x) ? 999 : Math.abs(z - channelZ(x)));

const hills = (x: number, z: number) => (fbm(x * 0.021 + 3, z * 0.021) - 0.5) * 15;
export const WATER_Y = (() => {
  let m = 1e9;
  for (let x = -85; x <= 85; x += 5) m = Math.min(m, hills(x, channelZ(x)));
  return m * 0.5 - 1.5;
})();

/** ลานซ้อมมือท้ายสวนหลังจุดเริ่ม บ้านของกระสุนพระอินทร์ */
export const ROLLER_HOME: XZ = [4, 18];
const YARD = 9;
export const inYard = (x: number, z: number) => Math.hypot(x - ROLLER_HOME[0], z - ROLLER_HOME[1]) < YARD;
/** 1 = ดงหญ้า, 0 = ทางเดินหรือลาน */
export const openness = (x: number, z: number) =>
  wildness(x, z) *
  sstep(Math.hypot(x - ROLLER_HOME[0], z - ROLLER_HOME[1]) + (vn(x * 0.25, z * 0.25) - 0.5) * 3, YARD * 0.78, YARD * 1.2) *
  sstep(Math.hypot(x - ROOTS[0], z - ROOTS[1]) + (vn(x * 0.25, z * 0.25) - 0.5) * 4, 8, 13);
/** ความรกก่อนถางลานซ้อม ใช้สุ่มวางของ ของทั้งสวนจึงอยู่ที่เดิม */
export const wildness = (x: number, z: number) => {
  if (isCave(x) || isTree(x)) return 0;
  let m = sstep(Math.abs(x - pathX(z)) + (vn(x * 0.3, z * 0.3) - 0.5) * 3, 2.6, 7.5);
  for (const [cx, cz, r] of CLEAR)
    m *= sstep(Math.hypot(x - cx, z - cz) + (vn(x * 0.25, z * 0.25) - 0.5) * 4, r * 0.72, r * 1.25);
  m *= sstep(channelDist(x, z), 4.5, 8.5);
  const p = toPot(x, z);
  if (p.u > -4 && p.u < POT.length + 2) m *= sstep(Math.abs(p.v), 12, 17);
  return m;
};

export const heightAt = (x: number, z: number) => {
  if (isCave(x)) return caveFloor(x, z);
  if (isTree(x)) return treeFloor(x, z);
  let h = hills(x, z) + (fbm(x * 0.1, z * 0.1 + 9, 3) - 0.5) * 2.6 + openness(x, z) * 0.9;
  const hill = Math.hypot(x - ANTHILL[0], z - ANTHILL[1]);
  if (hill < 8) h += 3.6 * sstep(hill, 7.5, 1.8) - 2.4 * sstep(hill, 1.9, 0.5);
  const d = channelDist(x, z),
    bank = WATER_Y + 1.5;
  h = lerp(bank + (h - bank) * 0.12, h, sstep(d, 6, 24));
  h = lerp(WATER_Y - 2.8, h, sstep(d, 1.6, 5));
  h = lerp(WATER_Y - 2.0, h, sstep(Math.hypot(x - PUDDLE.x, z - PUDDLE.z), PUDDLE.r * 0.35, PUDDLE.r * 1.35));
  if (!Number.isFinite(POT_FLOOR)) return h; // กำลังหาระดับพื้นกระถางเอง
  const p = toPot(x, z); // พื้นในกระถางเรียบ
  const flat = sstep(Math.abs(p.v), 14, 9) * sstep(p.u, -6, 0) * sstep(p.u, POT.length + 12, POT.length + 2);
  return lerp(h, POT_FLOOR, flat);
};
let POT_FLOOR = NaN;
POT_FLOOR = heightAt(...fromPot(POT.length + 8, 0));
export const potFloor = () => POT_FLOOR;

const nearWater = (x: number, z: number) => channelDist(x, z) < 6.5 || Math.hypot(x - PUDDLE.x, z - PUDDLE.z) < PUDDLE.r * 1.4;
export const waterDepth = (x: number, z: number) => (nearWater(x, z) ? Math.max(0, WATER_Y - heightAt(x, z)) : 0);
export const isDeepWater = (x: number, z: number) => waterDepth(x, z) > 1.15;
export const isNorth = (x: number, z: number) => !isCave(x) && !isTree(x) && z < channelZ(x);

/** สะพานมด อยู่ตรงที่ทางเดินตัดร่องน้ำ */
export const BRIDGE = (() => {
  const x = pathX(-46),
    zc = channelZ(x);
  return { x, z0: zc + 6.4, z1: zc - 6.4, half: 1.7 };
})();
/** จุดที่ขบวนมดตัวจริงมาหยุดรอ มดหลงต้องตามกลิ่นมาถึงตรงนี้ */
export const ANT_CAMP: XZ = [pathX(-34) - 2.2, -34];

/* ---------- ของที่วางไว้ ---------- */
export interface Mushroom {
  x: number;
  z: number;
  s: number;
  h: number;
  tiltX: number;
  tiltZ: number;
  rot: number;
}
const rm = makeRandom(4021);
const cluster = (cx: number, cz: number, s: number): Mushroom[] =>
  (
    [
      [0, 0, 1, 1.25],
      [1.7, 0.9, 0.62, 1.0],
      [-1.3, 1.3, 0.44, 0.9],
      [0.8, -1.5, 0.35, 0.8],
    ] as const
  ).map(([dx, dz, k, h]) => ({
    x: cx + dx * s,
    z: cz + dz * s,
    s: s * k,
    h,
    tiltX: rm(-0.09, 0.09),
    tiltZ: rm(-0.09, 0.09),
    rot: rm(6),
  }));
export const MUSHROOMS: Mushroom[] = [
  ...cluster(-7.8, -4.4, 1.5),
  ...cluster(8.4, -20, 2.3),
  ...cluster(-31, -30, 3.0),
  ...cluster(-9, -58, 2.4),
  ...cluster(31, -66, 3.2),
  ...cluster(-50, -96, 3),
  ...cluster(36, -12, 2.2),
  ...cluster(52, -84, 2.8),
];
export const capTop = (m: Mushroom) => heightAt(m.x, m.z) + 2.75 * m.s * m.h + 1.0 * m.s * m.h;
export const capRadius = (m: Mushroom) => 1.05 * m.s;

/** หญ้าสปริง: ปีน โน้ม แล้วดีดตัว */
export interface Spring {
  x: number;
  z: number;
  h: number;
  yaw: number;
}
export const SPRINGS: Spring[] = [
  { x: 3.4, z: -17, h: 11, yaw: 3.1 },
  { x: 12, z: -24.5, h: 12, yaw: 2.2 },
  { x: BRIDGE.x + 5.5, z: BRIDGE.z0 + 3.5, h: 14, yaw: 3.14 },
  { x: -33, z: -36.5, h: 14, yaw: 3.0 },
  { x: 31, z: -20, h: 13, yaw: 1.2 },
  { x: -10, z: -68, h: 13, yaw: 4.4 },
  { x: 10, z: -66, h: 13, yaw: 2.4 },
  { x: 44, z: -72, h: 14, yaw: 3.6 },
  { x: -40, z: -30, h: 12, yaw: 1.0 },
];

/** ดอกที่มีน้ำหวานระดับพื้น ใช้เติมกลิ่น */
export const NECTAR: XZ[] = [
  [-9.5, -16],
  [-14.5, -32],
  [6.5, -33],
  [-17, -62.5],
  [5, -60],
  [30, -28],
];

/** ดอกที่เต่าทองใช้พัก */
export const PERCHES: XZ[] = [
  [13.5, -13],
  [21, -23.5],
  [27.5, -14],
];

/** ลูกแก้วที่เด็กเคยทำหาย: [x, z, ความสูงเหนือพื้นหรือหมวกเห็ด] */
export interface Marble {
  x: number;
  z: number;
  y: number;
  hue: string;
  memory: string;
}
const onCap = (i: number, hue: string, memory: string): Marble => ({
  x: MUSHROOMS[i].x,
  z: MUSHROOMS[i].z,
  y: capTop(MUSHROOMS[i]) + 0.75,
  hue,
  memory,
});
const onLand = (x: number, z: number, hue: string, memory: string): Marble => ({ x, z, y: heightAt(x, z) + 0.75, hue, memory });
export const MARBLES: Marble[] = [
  onLand(-4.6, -9.2, '#3aa0ff', 'ลูกสีฟ้า ลูกแรกที่ปู่ให้'),
  onCap(4, '#ff7a2a', 'ลูกสีส้ม สีเดียวกับเจ้าส้มเลย'),
  onLand(38, -8, '#38c172', 'ลูกสีเขียว กลิ้งหายตอนเล่นกับพี่'),
  onLand(-44, -34, '#b56cff', 'ลูกสีม่วง แลกมาด้วยสติกเกอร์สามแผ่น'),
  onCap(8, '#ffd23a', 'ลูกสีเหลือง เคยส่องดูพระอาทิตย์'),
  onLand(-20, -57, '#ff5a7a', 'ลูกสีชมพู นึกว่าส้มคาบไปซ่อน'),
  onCap(16, '#33d6d0', 'ลูกสีเขียวน้ำทะเล เก็บไว้ในกล่องขนมตั้งนาน'),
  onLand(48, -78, '#ffffff', 'ลูกใส มองแล้วเห็นโลกกลับหัว'),
  onLand(...CAT_BED, '#d43a2a', 'ลูกสีแดง อยู่ในที่นอนของส้มจริงๆ ด้วย'),
  onLand(...fromPot(4.6, -4), '#7a8cff', 'ลูกลายกาแล็กซี ลูกที่ทำให้เรามาอยู่ตรงนี้'),
  // บนต้นมะม่วง: ต่อท้ายเสมอ เพราะเซฟจำลูกแก้วด้วยลำดับ
  onLand(TREE_X + 121, 16, '#ffb03a', 'ลูกสีมะม่วงสุก มีชื่อปู่ขีดไว้จางๆ'),
  onLand(TREE_X - 36, 0, '#7fd06a', 'ลูกสีใบอ่อน ปู่คงทำหล่นตอนปีนขึ้นมา'),
];

export interface Rock {
  x: number;
  z: number;
  r: number;
  top: number;
  rot: number;
}
export const ROCKS: Rock[] = (() => {
  const R = makeRandom(97),
    out: Rock[] = [];
  let guard = 0;
  while (out.length < 44 && guard++ < 4000) {
    const x = R(-62, 62),
      z = R(-122, 26),
      e = Math.abs(x - pathX(z)),
      p = toPot(x, z);
    const near = [
      ...SPRINGS.map((s): XZ => [s.x, s.z]),
      ...NECTAR,
      ...PERCHES,
      ...MARBLES.map((m): XZ => [m.x, m.z]),
      ANT_CAMP,
      NEST,
      HOLES.south,
      HOLES.north,
      ANTHILL,
    ];
    if (e < 4.6 || e > 34 || channelDist(x, z) < 6 || Math.hypot(x - PUDDLE.x, z - PUDDLE.z) < 14) continue;
    if (p.u > -6 && p.u < 50 && Math.abs(p.v) < 19) continue;
    if (Math.hypot(x - ANT_MILL.x, z - ANT_MILL.z) < 8 || Math.hypot(x - CAT_SIT[0], z - CAT_SIT[1]) < 24) continue;
    if (near.some(([a, b]) => Math.hypot(a - x, b - z) < (a === ANTHILL[0] ? 9 : 4))) continue;
    const r = R(0.9, 2.7);
    out.push({ x, z, r, top: heightAt(x, z) + r * 0.62, rot: R(6) });
  }
  return out;
})();

/* ---------- ของสำหรับเอาตัวรอด ---------- */
export type Material = 'fiber' | 'thorn' | 'resin' | 'petal' | 'leaf';
export type NodeKind = Material | 'berry' | 'dew';
export interface ResourceNode {
  id: number;
  kind: NodeKind;
  x: number;
  z: number;
}
export const RESOURCES: ResourceNode[] = (() => {
  const R = makeRandom(5511),
    out: ResourceNode[] = [];
  const fixed: [NodeKind, number, number][] = [
    ['berry', 2.6, -7.5],
    ['dew', -3.2, -3.4],
    ['fiber', 5.2, -2.6],
    ['petal', -4.6, -6.3],
    ['leaf', 6.6, -7.4],
    ['resin', -9.6, -12.6],
    ['thorn', 9.2, -5.2],
    ['berry', RHINO_HOME[0] + 9, RHINO_HOME[1] + 10],
    ['dew', 10, -57],
    ['leaf', 1.5, -66],
    ['fiber', 7.5, -63.5],
  ];
  for (const [kind, x, z] of fixed) out.push({ id: out.length, kind, x, z });
  const want: [NodeKind, number][] = [
    ['berry', 7],
    ['dew', 9],
    ['fiber', 10],
    ['thorn', 7],
    ['resin', 7],
    ['petal', 8],
    ['leaf', 9],
  ];
  for (const [kind, n] of want) {
    let made = 0,
      guard = 0;
    while (made < n && guard++ < 3000) {
      const x = R(-56, 56),
        z = R(-116, 22),
        p = toPot(x, z);
      if (
        [...NECTAR, ...SPRINGS.map((s): XZ => [s.x, s.z]), HOLES.south, HOLES.north, NEST, ANTHILL].some(
          ([a, b]) => Math.hypot(a - x, b - z) < (a === ANTHILL[0] ? 8 : 3.4),
        )
      )
        continue;
      if (wildness(x, z) > 0.72 || channelDist(x, z) < 6.5 || Math.hypot(x - PUDDLE.x, z - PUDDLE.z) < 13) continue;
      if (Math.abs(p.v) < 19 && p.u > -6 && p.u < POT.length) continue;
      if (ROCKS.some((k) => Math.hypot(k.x - x, k.z - z) < k.r + 1.2) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 4.5))
        continue;
      out.push({ id: out.length, kind, x, z });
      made++;
    }
  }
  return out;
})();
/** ของแต่งตัวที่ซ่อนอยู่ในสวน */
export const KEEPSAKES: { id: string; x: number; z: number; text: string; got: string }[] = [
  { id: 'sandalL', x: -47, z: -30, text: 'เก็บรองเท้าแตะข้างซ้าย', got: 'รองเท้าแตะของปู่ข้างซ้าย ขนาดพอดีเท้าเราเลย' },
  { id: 'sandalR', x: 40, z: -3, text: 'เก็บรองเท้าแตะข้างขวา', got: 'รองเท้าแตะของปู่ข้างขวา มีรอยเย็บด้ายแดงที่สาย' },
  { id: 'moss', x: 40, z: -40, text: 'เก็บรองเท้ามอส', got: 'มอสนุ่มพันเชือกฟางไว้เป็นรองเท้า ใครกันนะที่ทำทิ้งไว้' },
  { id: 'jewel', x: 52, z: -75, text: 'เก็บคราบปีกแมลงทับ', got: 'ปีกแข็งที่แมลงทับทิ้งไว้ เบาแต่ตีไม่เข้า' },
];
/** โพรงแมงมุม: กลางวันซ่อนอยู่ที่นี่ */
export const SPIDER_DEN: XZ = [-52, -14];
