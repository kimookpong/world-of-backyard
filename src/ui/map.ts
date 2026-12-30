/** แผนที่วาดมือ: วงเล็กบน HUD หมุนตามกล้อง และแผ่นใหญ่เมื่อกด M */
import * as C from '../world/cave';
import * as T from '../world/tree';
import * as W from '../world/terrain';

type Ctx = CanvasRenderingContext2D;
export type IconKind =
  | 'camp'
  | 'elder'
  | 'bridge'
  | 'hole'
  | 'anthill'
  | 'cat'
  | 'nest'
  | 'exit'
  | 'silk'
  | 'honey'
  | 'queen'
  | 'bud'
  | 'tree'
  | 'mango'
  | 'wind'
  | 'pede'
  | 'mantis'
  | 'cicada'
  | 'note';
export type Realm = 'garden' | 'nest' | 'tree';
export interface Icon {
  at: W.XZ;
  kind: IconKind;
  name: string;
}
export interface MapState {
  x: number;
  z: number;
  /** ทิศกล้อง และทิศที่ตัวเราหัน */
  cam: number;
  yaw: number;
  realm: Realm;
  /** รัศมีที่เห็นในวงเล็ก เป็นเซนติเมตร */
  span: number;
  clock: number;
  goal: W.XZ | null;
  goalName: string;
  icons: Icon[];
}
interface Sheet {
  img: HTMLCanvasElement;
  x0: number;
  z0: number;
  w: number;
  h: number;
  k: number;
}
const INK = '#2c2a1c',
  PAPER = '#f1e6c9',
  SUN = '#ffd27a';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixTo = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * W.clamp(t, 0, 1));

/** ระบายสีจากข้อมูลแผนที่จริงแบบหยาบ แล้วขยายให้ขอบนุ่มเหมือนสีน้ำ */
function paint(
  x0: number,
  z0: number,
  w: number,
  h: number,
  res: number,
  k: number,
  at: (x: number, z: number) => number[],
): Sheet {
  const small = document.createElement('canvas'),
    img = document.createElement('canvas');
  small.width = Math.round(w * res);
  small.height = Math.round(h * res);
  const g = small.getContext('2d')!,
    d = g.createImageData(small.width, small.height);
  for (let j = 0; j < small.height; j++)
    for (let i = 0; i < small.width; i++) {
      const c = at(x0 + (i + 0.5) / res, z0 + (j + 0.5) / res),
        o = (j * small.width + i) * 4;
      d.data[o] = c[0];
      d.data[o + 1] = c[1];
      d.data[o + 2] = c[2];
      d.data[o + 3] = 255;
    }
  g.putImageData(d, 0, 0);
  img.width = w * k;
  img.height = h * k;
  const b = img.getContext('2d')!;
  b.imageSmoothingQuality = 'high';
  b.drawImage(small, 0, 0, img.width, img.height);
  return { img, x0, z0, w, h, k };
}
const pen = (s: Sheet, draw: (g: Ctx) => void) => {
  const g = s.img.getContext('2d')!;
  g.save();
  g.scale(s.k, s.k);
  g.translate(-s.x0, -s.z0);
  g.lineJoin = g.lineCap = 'round';
  draw(g);
  g.restore();
  return s;
};
const dot = (g: Ctx, x: number, z: number, r: number, fill: string, line = 0.35) => {
  g.beginPath();
  g.arc(x, z, r, 0, 7);
  g.fillStyle = fill;
  g.fill();
  if (line) {
    g.lineWidth = line;
    g.strokeStyle = INK;
    g.stroke();
  }
};
function garden(): Sheet {
  const path = rgb('#ecd9ac'),
    low = rgb('#c5cc86'),
    tall = rgb('#93ac58'),
    water = rgb('#86bccd'),
    deep = rgb('#5d9ab3'),
    paper = rgb(PAPER),
    B = W.BOUNDS;
  const s = paint(-95, -140, 190, 190, 1.25, 4, (x, z) => {
    const o = W.openness(x, z),
      wet = W.waterDepth(x, z);
    let c = wet > 0 ? mixTo(water, deep, wet / 2.4) : mixTo(mixTo(path, low, o * 1.6), tall, (o - 0.55) * 2.2);
    c = c.map((v) => v + (W.vn(x * 0.35, z * 0.35) - 0.5) * 16);
    const edge = Math.min(x - B.x0, B.x1 - x, z - B.z0, B.z1 - z) + (W.vn(x * 0.2, z * 0.2) - 0.5) * 7;
    return mixTo(paper, c, edge / 5);
  });
  return pen(s, (g) => {
    for (const r of W.ROCKS) dot(g, r.x, r.z, r.r * 0.9, '#a9a394', 0.3);
    for (const m of W.MUSHROOMS) {
      dot(g, m.x, m.z, W.capRadius(m), '#cf6040', 0.35);
      dot(g, m.x - m.s * 0.3, m.z - m.s * 0.2, m.s * 0.2, '#fff3dc', 0);
    }
    // กระถางล้ม
    g.beginPath();
    for (const [i, [u, v]] of (
      [
        [0, -8.6],
        [24, -14],
        [24, -16.5],
        [30, -16.5],
        [30, 16.5],
        [24, 16.5],
        [24, 14],
        [0, 8.6],
      ] as W.XZ[]
    ).entries()) {
      const p = W.fromPot(u, v);
      if (i) g.lineTo(...p);
      else g.moveTo(...p);
    }
    g.closePath();
    g.fillStyle = '#c9794d';
    g.globalAlpha = 0.85;
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 0.7;
    g.strokeStyle = INK;
    g.stroke();
  });
}
const TINT: Record<C.ChamberId, string> = {
  gate: '#f3dfb0',
  hub: '#e8cfa2',
  nursery: '#f2cfc4',
  honey: '#f3c56a',
  garden: '#a9dcd2',
  sand: '#d9d2c2',
  amber: '#f0a56a',
  throne: '#d9c0ea',
};
function nest(): Sheet {
  const earth = rgb('#5b4230'),
    dark = rgb('#4a3526'),
    tint = C.CHAMBERS.map((c) => rgb(TINT[c.id]));
  const s = paint(C.CAVE_X - 70, -88, 150, 150, 2, 5, (x, z) => {
    const c = C.spot(x, z),
      soil = mixTo(earth, dark, W.vn(x * 0.4, z * 0.4));
    if (c.s > 1.2) return soil;
    const room = [0, 1, 2].map((k) => tint.reduce((a, t, i) => a + t[k] * c.w[i], 0) + (W.vn(x * 0.5, z * 0.5) - 0.5) * 14);
    return c.s > 0 ? mixTo(room, rgb(INK), 0.9) : room;
  });
  return pen(s, (g) => {
    for (const p of C.PITS)
      for (const k of [1, 0.66, 0.33]) {
        dot(g, p.x, p.z, p.r * k, k === 1 ? '#c7b48c' : k > 0.5 ? '#a8926a' : '#6d5a40', k === 1 ? 0.3 : 0);
      }
    for (const f of [...C.FUNGI.garden, ...C.FUNGI.throne, ...C.FUNGI.hub]) dot(g, f.x, f.z, f.s * 0.62, '#6fbdb8', 0.2);
    for (const p of C.PILES) dot(g, p.x, p.z, p.s * 0.8, '#fff6e6', 0.25);
    for (const l of C.LUMPS) dot(g, l.x, l.z, l.s * 0.8, '#e07a30', 0.25);
  });
}
/** กิ่งกับลานใบไม้เหนือสวนที่มองเห็นลิบๆ ข้างล่าง */
function tree(): Sheet {
  const far = rgb('#b9c98f'),
    haze = rgb('#d8dcae');
  const s = paint(T.TREE_X - 125, -145, 280, 250, 1, 4, (x, z) =>
    mixTo(far, haze, W.vn(x * 0.06, z * 0.06) * 1.3 + (W.vn(x * 0.3, z * 0.3) - 0.5) * 0.4),
  );
  return pen(s, (g) => {
    const limb = (b: T.Limb, extra: number, c: string) => {
      g.strokeStyle = c;
      for (let i = 1; i < b.pts.length; i++) {
        g.beginPath();
        g.moveTo(b.pts[i - 1][0], b.pts[i - 1][1]);
        g.lineTo(b.pts[i][0], b.pts[i][1]);
        g.lineWidth = 2 * W.lerp(b.r0, b.r1, i / b.pts.length) + extra;
        g.stroke();
      }
    };
    dot(g, T.TRUNK.x, T.TRUNK.z, 13, '#7a5a3a', 1);
    for (const b of T.LIMBS) limb(b, 1.6, INK);
    for (const d of T.DISCS) if (!d.leaf) dot(g, d.x, d.z, d.r, '#a98054', 1.6);
    for (const b of T.LIMBS) limb(b, -0.4, '#a98054');
    for (const d of T.DISCS) if (!d.leaf) dot(g, d.x, d.z, d.r - 0.8, '#b58c5e', 0);
    for (const d of T.DISCS) {
      if (!d.leaf) continue;
      const c = d.id === 'arena' ? '#d98a68' : d.id === 'nest' ? '#7f9f3c' : '#a9c455',
        n = Math.round(d.r) + 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283;
        g.save();
        g.translate(d.x + Math.sin(a) * d.r * 0.56, d.z + Math.cos(a) * d.r * 0.56);
        g.rotate(-a);
        g.beginPath();
        g.ellipse(0, 0, d.r * 0.2, d.r * 0.5, 0, 0, 7);
        g.fillStyle = c;
        g.fill();
        g.lineWidth = 0.45;
        g.strokeStyle = INK;
        g.stroke();
        g.restore();
      }
    }
  });
}
const sheets: Partial<Record<Realm, Sheet>> = {},
  MAKE = { garden, nest, tree };
const sheet = (r: Realm) => (sheets[r] ??= MAKE[r]());
/** วาดแผ่นแผนที่ไว้ก่อนเริ่มเล่น จะได้ไม่สะดุดตอนลงรัง */
export const prepareMaps = () => void (sheet('garden'), sheet('nest'));

/* ---------- ไอคอน: วาดตั้งตรงเสมอ ขนาดเป็นพิกเซล ---------- */
const SHAPE: Record<IconKind, (g: Ctx, r: number) => void> = {
  camp: (g, r) => (
    poly(
      g,
      [
        [-r, r * 0.8],
        [0, -r],
        [r, r * 0.8],
      ],
      '#7f9a3a',
    ),
    poly(
      g,
      [
        [-r * 0.3, r * 0.8],
        [0, 0],
        [r * 0.3, r * 0.8],
      ],
      INK,
    )
  ),
  elder: (g, r) => {
    blob(g, 0, 0, r, '#b98552');
    g.beginPath();
    for (let a = 0; a < 9; a += 0.4) g.lineTo(Math.cos(a) * a * r * 0.08, Math.sin(a) * a * r * 0.08);
    g.stroke();
  },
  bridge: (g, r) => (
    g.strokeRect(-r * 0.45, -r, r * 0.9, r * 2),
    blob(g, 0, -r * 0.5, r * 0.3, '#b5400f'),
    blob(g, 0, r * 0.5, r * 0.3, '#b5400f')
  ),
  hole: (g, r) => (blob(g, 0, 0, r, '#a5764a'), blob(g, 0, 0, r * 0.5, INK)),
  anthill: (g, r) => (
    poly(
      g,
      [
        [-r * 1.2, r * 0.8],
        [-r * 0.35, -r * 0.8],
        [r * 0.35, -r * 0.8],
        [r * 1.2, r * 0.8],
      ],
      '#a5683c',
    ),
    blob(g, 0, -r * 0.7, r * 0.3, INK)
  ),
  cat: (g, r) => (
    poly(
      g,
      [
        [-r, 0],
        [-r * 0.85, -r * 1.25],
        [-r * 0.1, -r * 0.7],
      ],
      '#ef8f3a',
    ),
    poly(
      g,
      [
        [r, 0],
        [r * 0.85, -r * 1.25],
        [r * 0.1, -r * 0.7],
      ],
      '#ef8f3a',
    ),
    blob(g, 0, 0, r, '#ef8f3a'),
    blob(g, -r * 0.35, 0, r * 0.1, INK),
    blob(g, r * 0.35, 0, r * 0.1, INK)
  ),
  nest: (g, r) => (blob(g, 0, 0, r, '#8a6a40'), blob(g, 0, 0, r * 0.55, '#e6d6ac')),
  exit: (g, r) => (
    blob(g, 0, 0, r, '#fff3c4'),
    poly(
      g,
      [
        [-r * 0.5, r * 0.3],
        [0, -r * 0.55],
        [r * 0.5, r * 0.3],
      ],
      INK,
    )
  ),
  silk: (g, r) => (
    blob(g, -r * 0.45, r * 0.2, r * 0.6, '#fffaf0'),
    blob(g, r * 0.45, r * 0.2, r * 0.6, '#fffaf0'),
    blob(g, 0, -r * 0.45, r * 0.6, '#fffaf0')
  ),
  honey: (g, r) => {
    g.beginPath();
    g.moveTo(0, -r * 1.2);
    g.quadraticCurveTo(r * 1.2, r * 0.3, 0, r);
    g.quadraticCurveTo(-r * 1.2, r * 0.3, 0, -r * 1.2);
    g.fillStyle = '#f0a01e';
    g.fill();
    g.stroke();
  },
  queen: (g, r) =>
    poly(
      g,
      [
        [-r, r * 0.7],
        [-r, -r * 0.6],
        [-r * 0.45, 0],
        [0, -r],
        [r * 0.45, 0],
        [r, -r * 0.6],
        [r, r * 0.7],
      ],
      '#f3b63a',
    ),
  tree: (g, r) => (
    g.strokeRect(-r * 0.18, 0, r * 0.36, r),
    blob(g, 0, -r * 0.35, r * 0.85, '#5f8f2c'),
    blob(g, r * 0.3, -r * 0.1, r * 0.22, '#ffb52a')
  ),
  mango: (g, r) => {
    g.beginPath();
    g.ellipse(0, 0, r * 0.72, r, 0.4, 0, 7);
    g.fillStyle = '#ffb52a';
    g.fill();
    g.stroke();
  },
  wind: (g, r) => {
    for (const k of [-0.6, 0.1, 0.8]) {
      g.beginPath();
      g.moveTo(-r, k * r);
      g.quadraticCurveTo(-r * 0.3, k * r - r * 0.6, r * 0.2, k * r);
      g.quadraticCurveTo(r * 0.6, k * r + r * 0.4, r, k * r - r * 0.3);
      g.stroke();
    }
  },
  pede: (g, r) => {
    for (let i = 0; i < 5; i++) blob(g, -r + i * r * 0.5, Math.sin(i * 1.4) * r * 0.4, r * 0.38, i === 4 ? '#e07a2c' : '#8f2c16');
  },
  mantis: (g, r) => (
    poly(
      g,
      [
        [-r, -r * 0.6],
        [r, -r * 0.6],
        [0, r],
      ],
      '#8fbf3c',
    ),
    blob(g, -r * 0.75, -r * 0.55, r * 0.34, '#e6ee9a'),
    blob(g, r * 0.75, -r * 0.55, r * 0.34, '#e6ee9a')
  ),
  cicada: (g, r) => (
    blob(g, 0, 0, r * 0.75, '#7d8f34'),
    blob(g, -r * 0.6, -r * 0.6, r * 0.25, '#b8402a'),
    blob(g, r * 0.6, -r * 0.6, r * 0.25, '#b8402a')
  ),
  note: (g, r) => (
    poly(
      g,
      [
        [-r * 0.8, -r],
        [r * 0.8, -r * 0.85],
        [r * 0.75, r],
        [-r * 0.85, r * 0.9],
      ],
      '#d9b27c',
    ),
    g.strokeRect(-r * 0.35, -r * 0.2, r * 0.7, r * 0.6)
  ),
  bud: (g, r) => (g.strokeRect(-r * 0.15, 0, r * 0.3, r), blob(g, 0, -r * 0.1, r * 0.7, '#4fd0c8')),
};
function blob(g: Ctx, x: number, y: number, r: number, c: string) {
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = c;
  g.fill();
  g.stroke();
}
function poly(g: Ctx, p: W.XZ[], c: string) {
  g.beginPath();
  p.forEach(([x, y]) => g.lineTo(x, y));
  g.closePath();
  g.fillStyle = c;
  g.fill();
  g.stroke();
}
function icon(g: Ctx, k: IconKind, x: number, y: number, r: number) {
  g.save();
  g.translate(x, y);
  g.lineWidth = r * 0.22;
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  SHAPE[k](g, r);
  g.restore();
}
function me(g: Ctx, x: number, y: number, a: number, r: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.lineWidth = r * 0.3;
  g.strokeStyle = PAPER;
  g.lineJoin = 'round';
  poly(
    g,
    [
      [0, -r * 1.25],
      [r * 0.9, r],
      [0, r * 0.45],
      [-r * 0.9, r],
    ],
    '#d9483b',
  );
  g.restore();
}
function pin(g: Ctx, x: number, y: number, r: number) {
  g.save();
  g.translate(x, y);
  g.lineWidth = r * 0.28;
  g.strokeStyle = INK;
  blob(g, 0, 0, r, SUN);
  g.lineWidth = 0.001;
  blob(g, 0, 0, r * 0.35, INK);
  g.restore();
}

/* ---------- วงเล็กบน HUD: ขอบคือเวลาของวัน ---------- */
const HOURS = [
  [0, 0.56, '#ffd27a'],
  [0.56, 0.64, '#ef8354'],
  [0.64, 0.92, '#3c5a94'],
  [0.92, 1, '#ef8354'],
] as const;
let span = 34;
export function drawMini(s: MapState) {
  const cv = $<HTMLCanvasElement>('dial'),
    g = cv.getContext('2d')!,
    S = cv.width,
    c = S / 2,
    ring = S * 0.052,
    rad = c - ring * 1.9,
    m = sheet(s.realm);
  span += (s.span - span) * 0.12;
  const k = rad / span,
    co = Math.cos(s.cam),
    si = Math.sin(s.cam);
  /** จุดในโลก -> พิกเซลในวง ด้านบนคือทางที่กล้องมอง */
  const put = (x: number, z: number): W.XZ => [
    c + ((x - s.x) * co - (z - s.z) * si) * k,
    c + ((x - s.x) * si + (z - s.z) * co) * k,
  ];
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath();
  g.arc(c, c, rad, 0, 7);
  g.fillStyle = s.realm === 'nest' ? '#523b2a' : s.realm === 'tree' ? '#c6d29a' : PAPER;
  g.fill();
  g.clip();
  g.translate(c, c);
  g.rotate(s.cam);
  g.scale(k, k);
  g.translate(-s.x, -s.z);
  g.drawImage(m.img, m.x0, m.z0, m.w, m.h);
  g.restore();
  for (const i of s.icons) {
    const [x, y] = put(...i.at);
    if (Math.hypot(x - c, y - c) < rad - S * 0.03) icon(g, i.kind, x, y, S * 0.034);
  }
  // ขอบเวลา
  const top = -Math.PI / 2;
  g.lineWidth = ring;
  for (const [f, t, col] of HOURS) {
    g.beginPath();
    g.strokeStyle = col;
    g.arc(c, c, rad + ring * 0.55, top + f * 6.2832, top + t * 6.2832);
    g.stroke();
  }
  const h = top + s.clock * 6.2832;
  g.lineWidth = S * 0.012;
  g.strokeStyle = INK;
  blob(g, c + Math.cos(h) * (rad + ring * 0.55), c + Math.sin(h) * (rad + ring * 0.55), ring * 0.72, '#fffaf0');
  if (s.goal) {
    let [x, y] = put(...s.goal);
    const d = Math.hypot(x - c, y - c),
      lim = rad - S * 0.045;
    if (d > lim) [x, y] = [c + ((x - c) / d) * lim, c + ((y - c) / d) * lim];
    pin(g, x, y, S * 0.036);
  }
  me(g, c, c, Math.PI - s.yaw + s.cam, S * 0.042);
}

/* ---------- แผ่นใหญ่ ---------- */
export function openMap(s: MapState) {
  const d = $<HTMLDialogElement>('map'),
    m = sheet(s.realm),
    names: { at: W.XZ; name: string }[] =
      s.realm === 'tree'
        ? T.DISCS.filter((d) => d.name !== 'ใบลอย').map((d) => ({ at: [d.x, d.z - d.r - 3], name: d.name }))
        : s.realm === 'nest'
          ? C.CHAMBERS.map((c) => ({ at: [c.x, c.z - (c.id === 'throne' ? 13 : c.r * 0.5)], name: c.name }))
          : [
              { at: [W.pathX(-46) + 27, -46], name: 'ร่องน้ำ' },
              { at: W.fromPot(13, 0), name: 'กระถางแตก' },
              { at: [0, 13], name: 'ฝั่งใต้' },
              { at: [-46, -90], name: 'ฝั่งเหนือ' },
            ];
  d.innerHTML = `<h2>${{ garden: 'แผนที่สวนหลังบ้าน', nest: 'แผนที่รังมด', tree: 'แผนที่ต้นมะม่วง' }[s.realm]}</h2><canvas role="img" aria-label="แผนที่ เราอยู่ที่ลูกศรสีแดง${s.goal ? ` จุดหมายคือ${s.goalName}` : ''}"></canvas><div class="foot"><button>ปิด</button><span>ลูกศรแดงคือเรา${s.goal ? ` จุดเหลืองคือ${s.goalName}` : ''}</span></div>`;
  d.showModal();
  const cv = d.querySelector('canvas')!,
    g = cv.getContext('2d')!,
    k = 1240 / m.w;
  cv.width = 1240;
  cv.height = Math.round(m.h * k);
  const put = ([x, z]: W.XZ): W.XZ => [(x - m.x0) * k, (z - m.z0) * k];
  g.drawImage(m.img, 0, 0, cv.width, cv.height);
  g.textAlign = 'center';
  g.lineJoin = 'round';
  const label = (t: string, x: number, y: number, size: number) => {
    g.font = `600 ${size}px Mali, sans-serif`;
    g.lineWidth = size * 0.28;
    g.strokeStyle = PAPER;
    g.strokeText(t, x, y);
    g.fillStyle = INK;
    g.fillText(t, x, y);
  };
  for (const n of names) label(n.name, ...put(n.at), 32);
  for (const i of s.icons) {
    const [x, y] = put(i.at);
    icon(g, i.kind, x, y, 17);
    if (i.name) label(i.name, x, y + 47, 25);
  }
  if (s.goal) pin(g, ...put(s.goal), 17);
  me(g, ...put([s.x, s.z]), Math.PI - s.yaw, 21);
  d.querySelector('button')!.onclick = () => d.close();
}
