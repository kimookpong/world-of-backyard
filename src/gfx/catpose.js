/* โครงกระดูกและท่าของเจ้าส้ม เป็นคณิตล้วน ไม่แตะการ์ดจอ
   เกมใช้ขยับตัว ส่วน tools/cat ใช้หาทรงของแต่ละท่าตอนปั้น สองฝั่งจึงตรงกันเสมอ
   พิกัดของตัวแมว: x ซ้าย y ขึ้น z หน้า หน่วยเป็นเซนติเมตร */
import { Quaternion, Vector3 } from 'three';

export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  lerp = (a, b, t) => a + (b - a) * t,
  sstep = (x, a, b) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

/* ---------- ท่ายืนตอนผูกกระดูก ---------- */
export const TAIL = 7;
/** รัศมีหางแต่ละปล้อง ใช้กันหางจมดิน */
const GIRTH = [2, 2.4, 2.8, 3.1, 3.2, 3, 2.4];
const SWAN = [0, 0.4, 0.85, 1.1, 1.0, 0.5, -0.15];
const BIND = {
  hips: V(0, 19, -10),
  chest: V(0, 19.5, 6.5),
  mid: V(0, 19.6, -1.8),
  neckA: V(0, 21.6, 8.8),
  neckB: V(0, 27.4, 13.2),
  head: V(0, 29.4, 14.6),
  ear: V(4.3, 4.3, -0.8), // เทียบกลางหัว
  shoulder: V(3.7, 16.4, 7.6),
  elbow: V(4.1, 10, 5.4),
  wrist: V(3.9, 3.3, 7.8),
  hip: V(4, 16.4, -10.4),
  knee: V(5.1, 10.6, -5.6),
  ankle: V(4.9, 4.9, -13.2),
  toe: V(4.9, 1.6, -10.4),
  tail: Array.from({ length: TAIL + 1 }, (_, i) => V(0, 20.6 + i * 0.25, -16.2 - i * 4.1)),
};
const flip = (v, s) => V(v.x * s, v.y, v.z);
/** กระดูก: a คือจุดหมุน b คือปลาย ชิ้นที่ไม่มี b วางด้วยมุมตรงๆ */
export const BONES = [
  { n: 'hips', a: BIND.hips, b: BIND.mid },
  { n: 'chest', a: BIND.chest, b: BIND.mid },
  { n: 'neck', a: BIND.neckA, b: BIND.neckB },
  { n: 'head', a: BIND.head },
];
for (const s of [1, -1]) {
  const k = s > 0 ? 'L' : 'R',
    p = (n) => flip(BIND[n], s);
  BONES.push(
    { n: 'ear' + k, a: p('ear').add(BIND.head) },
    { n: 'fu' + k, a: p('shoulder'), b: p('elbow') },
    { n: 'fl' + k, a: p('elbow'), b: p('wrist') },
    { n: 'fp' + k, a: p('wrist') },
    { n: 'hu' + k, a: p('hip'), b: p('knee') },
    { n: 'hl' + k, a: p('knee'), b: p('ankle') },
    { n: 'hf' + k, a: p('ankle'), b: p('toe') },
    { n: 'ht' + k, a: p('toe') },
  );
}
for (let i = 0; i < TAIL; i++) BONES.push({ n: 't' + i, a: BIND.tail[i], b: BIND.tail[i + 1] });
const BY = Object.fromEntries(BONES.map((b) => [b.n, b])),
  span = (a, b) => BIND[a].distanceTo(BIND[b]),
  LEN = { fu: span('shoulder', 'elbow'), fl: span('elbow', 'wrist'), hu: span('hip', 'knee'), hl: span('knee', 'ankle') },
  NECK = BIND.head.distanceTo(BIND.neckA);

/* ---------- ท่าต่างๆ ----------
   h สะโพก c อก e หัว f อุ้งหน้า b อุ้งหลัง ank ความสูงข้อเท้าหลัง nod ก้มหน้า
   tail ความชันหาง wrap หางอ้อมตัว lid หนังตา fix* น้ำหนักของทรงที่ปั้นเฉพาะท่า */
const pose = (o) => ({ nod: 0, wrap: 0, lid: 0, fixSit: 0, fixLoaf: 0, fixLow: 0, ...o });
export const POSES = {
  stand: pose({
    hy: 19,
    hz: -10,
    cy: 19.5,
    cz: 6.5,
    ey: 29.4,
    ez: 14.6,
    fz: 7.8,
    fx: 3.9,
    bz: -10.4,
    bx: 4.9,
    ank: 3.3,
    tail: 0.7,
  }),
  sit: pose({
    hy: 7.9,
    hz: -6.6,
    cy: 18.2,
    cz: 2.6,
    ey: 29.8,
    ez: 6.2,
    fz: 6.4,
    fx: 2.9,
    bz: 3.4,
    bx: 6.7,
    ank: 0.5,
    tail: -0.4,
    wrap: 1,
    lid: 0.1,
    fixSit: 1,
  }),
  loaf: pose({
    hy: 7.7,
    hz: -8.4,
    cy: 8,
    cz: 5.4,
    ey: 14.4,
    ez: 13,
    fz: 12,
    fx: 3,
    bz: -1,
    bx: 6.9,
    ank: 0.5,
    nod: 0.12,
    tail: -0.4,
    wrap: 1,
    lid: 1,
    fixLoaf: 1,
  }),
  stalk: pose({
    hy: 14,
    hz: -10.5,
    cy: 11.4,
    cz: 7.4,
    ey: 16.2,
    ez: 17.6,
    fz: 10.5,
    fx: 4.4,
    bz: -9.5,
    bx: 5.6,
    ank: 2.8,
    tail: -0.02,
    lid: 0.16,
    fixLow: 1,
  }),
  peek: pose({
    hy: 18,
    hz: -11,
    cy: 11.4,
    cz: 8.4,
    ey: 12.4,
    ez: 19.4,
    fz: 11.5,
    fx: 5.6,
    bz: -10.4,
    bx: 5.3,
    ank: 3.3,
    tail: 0.55,
    fixLow: 0.6,
  }),
};
/** สถานะนิ่ง ใช้เป็นค่าตั้งต้นและใช้ตอนปั้น */
export const still = () => ({
  t: 0,
  gait: 0,
  moving: 0,
  headYaw: 0,
  headPitch: 0,
  headRoll: 0,
  tailMood: 0,
  sway: 0,
  breathe: 0,
  ears: [0, 0],
  ground: () => 0,
});

/** ข้อต่อสองท่อน คืนตำแหน่งข้อกลาง */
function joint(a, c, la, lb, pole) {
  const d = c.clone().sub(a),
    L = clamp(d.length(), Math.abs(la - lb) + 0.05, (la + lb) * 0.998);
  d.normalize();
  const x = (la * la - lb * lb + L * L) / (2 * L),
    h = Math.sqrt(Math.max(0, la * la - x * x)),
    p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return a.clone().addScaledVector(d, x).addScaledVector(p, h);
}

/** คำนวณตำแหน่งและมุมของกระดูกทุกชิ้น c = ค่าท่าปัจจุบัน m = การเคลื่อนไหว */
export function solve(c, m) {
  const out = {},
    put = (n, a, b) => {
      const o = BY[n];
      out[n] = {
        p: a.clone(),
        q: new Quaternion().setFromUnitVectors(o.b.clone().sub(o.a).normalize(), b.clone().sub(a).normalize()),
      };
    },
    set = (n, p, q = new Quaternion()) => (out[n] = { p: p.clone(), q });
  const g = m.ground,
    crouch = sstep(c.cy, 17, 12),
    low = c.fixSit + c.fixLoaf,
    bob = Math.sin(m.gait * Math.PI * 4) * 0.35 * m.moving,
    gf = (g(4, 8) + g(-4, 8)) / 2,
    gb = (g(5, -10) + g(-5, -10)) / 2;
  const hips = V(Math.sin(m.gait * Math.PI * 2) * 0.5 * m.moving, c.hy + bob + gb * 0.8, c.hz),
    chest = V(-hips.x, c.cy - bob + m.breathe + gf * 0.8, c.cz),
    spine = chest.clone().sub(hips).normalize(),
    down = V(0, -spine.z, spine.y);
  // หลังโค้งขึ้นเล็กน้อย ท่านั่งโค้งไปข้างหลัง
  const mid = hips
    .clone()
    .lerp(chest, 0.5)
    .addScaledVector(down, -lerp(0.35, 1.5, Math.max(crouch * (1 - low), low)));
  put('hips', hips, mid);
  put('chest', chest, mid);
  /* หัวและคอ: ระยะจากโคนคอถึงหัวถูกจำกัด คอจึงไม่มีวันยืดจนขาด */
  const nA = chest
    .clone()
    .addScaledVector(spine, 2.1)
    .add(V(0, 2.1 - spine.y * 1.4, spine.y * 0.6));
  const dip = Math.max(0, m.headPitch),
    want = V(0, c.ey + gf + dip * 1.4, c.ez + dip * 3.4).add(V(Math.sin(m.headYaw) * 1.6, 0, (Math.cos(m.headYaw) - 1) * 1.6)),
    d = want.clone().sub(nA),
    L = clamp(d.length(), NECK * 0.72, NECK * 1.2),
    head = nA.clone().addScaledVector(d.normalize(), L),
    turn = (x, y, z) =>
      new Quaternion()
        .setFromAxisAngle(V(0, 1, 0), y)
        .multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), x).multiply(new Quaternion().setFromAxisAngle(V(0, 0, 1), z))),
    hq = turn(m.headPitch + c.nod, m.headYaw, m.headRoll);
  put('neck', nA, head.clone().add(V(0, -2, -1.4).applyQuaternion(turn((m.headPitch + c.nod) * 0.5, m.headYaw * 0.5, 0))));
  set('head', head, hq);
  for (const side of [1, -1]) {
    const k = side > 0 ? 'L' : 'R',
      e = m.ears[side > 0 ? 0 : 1];
    // หู: e มากคือลู่ไปข้างหลัง
    set(
      'ear' + k,
      flip(BIND.ear, side).applyQuaternion(hq).add(head),
      hq.clone().multiply(turn(-e * 0.35, side * e * 0.7, -side * e * 0.3)),
    );
    const stride = lerp(8.5, 6.6, crouch) * m.moving,
      step = (phase, z0, x0) => {
        const f = (((m.gait + phase) % 1) + 1) % 1,
          duty = 0.64,
          z = f < duty ? lerp(0.5, -0.5, f / duty) : lerp(-0.5, 0.5, sstep(f, duty, 1)),
          up = f < duty ? 0 : Math.sin(((f - duty) / (1 - duty)) * Math.PI) * m.moving,
          p = V(x0 * side, 0, z0 + z * stride);
        p.y = g(p.x, p.z) + up * lerp(3.2, 2, crouch);
        return { p, up };
      };
    // ลำดับก้าวแบบแมว: หลังซ้าย หน้าซ้าย หลังขวา หน้าขวา
    const f = step(side > 0 ? 0.25 : 0.75, c.fz, c.fx),
      b = step(side > 0 ? 0 : 0.5, c.bz, c.bx);
    // หมอบแล้วแขนหน้าวางราบ ข้อมือจึงต่ำลง
    const wrist = f.p.clone().add(V(0, lerp(3.3, 2.1, c.fixLoaf), 0)),
      sh = chest
        .clone()
        .add(V(3.7 * side, 0, 0))
        .addScaledVector(down, 3.1)
        .addScaledVector(spine, 1.1),
      el = joint(sh, wrist, LEN.fu, LEN.fl, V(side * lerp(0.1, 0.6, c.fixLoaf), 0.7 * c.fixLoaf, -1));
    el.y = Math.max(el.y, 2.4 + gf);
    put('fu' + k, sh, el);
    put('fl' + k, el, wrist);
    set('fp' + k, wrist, turn(f.up * 0.75 + c.fixLoaf * 0.05, 0, 0));
    const toe = b.p.clone().add(V(0, 1.6, 0)),
      hi = hips
        .clone()
        .add(V(4 * side, 0, 0))
        .addScaledVector(down, 2.6)
        .addScaledVector(spine, -0.4),
      an = toe.clone().add(V(0, c.ank, -Math.sqrt(Math.max(0.1, 18.7 - c.ank * c.ank)))),
      kn = joint(hi, an, LEN.hu, LEN.hl, V(side * lerp(0.25, 0.7, low), lerp(0.25, 0.8, low), 1));
    put('hu' + k, hi, kn);
    put('hl' + k, kn, an);
    put('hf' + k, an, toe);
    set('ht' + k, toe, turn(b.up * 0.7, 0, 0));
  }
  /* หาง: ท่านั่งและหมอบอ้อมข้างตัวมาจบหน้าอุ้งเท้า */
  let a = hips
    .clone()
    .addScaledVector(spine, -6.2)
    .add(V(0, lerp(1.6, 0, low), 0));
  a.y = Math.max(a.y, 2.4 + gb);
  const lash = lerp(0.22, 0.85, m.tailMood),
    beat = lerp(1.1, 3.4, m.tailMood);
  let yaw = 0;
  for (let i = 0; i < TAIL; i++) {
    const ln = BIND.tail[i].distanceTo(BIND.tail[i + 1]),
      wave = Math.sin(m.t * beat - i * 0.5) * lash;
    yaw += c.wrap * [1.25, 0.8, 0.32, 0.22, 0.32, 0.5, 0.62][i] + wave * (0.05 + i * 0.045) * lerp(1, i > 4 ? 0.8 : 0.12, c.wrap);
    // ชูหาง: ตั้งขึ้นแล้วปลายม้วนออก เป็นตัว S
    const up = c.tail + lerp(i * 0.05, SWAN[i], sstep(c.tail, 0, 0.3)) * (1 - c.wrap),
      b = a.clone().add(V(Math.sin(yaw) * Math.cos(up), Math.sin(up), -Math.cos(yaw) * Math.cos(up)).multiplyScalar(ln));
    b.y = Math.max(b.y, g(b.x, b.z) + GIRTH[i] + 0.2);
    put('t' + i, a, b);
    a = b;
  }
  return out;
}
