/* สัตว์บนต้นมะม่วง: ตั๊กแตนตำข้าวผู้เฝ้ายอด ตะขาบในโพรงไม้ และจักจั่น */
import * as THREE from 'three/webgpu';
import { color, mix, mx_noise_float, positionGeometry, smoothstep, vertexColor } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, sstep } from '../world/noise';
import { CICADA, treeFloor } from '../world/tree';
import { PEDE } from '../creatures/tree';
import { U, backlit, ball, chitin, limb, part, phy, shadowed } from './stage.js';
import { EYE, wing } from './insects.js';
import { tree } from './tree.js';

const damp = (k, dt) => 1 - Math.exp(-k * dt);
const C = (h) => new THREE.Color(h);
/** ลำตัวต่อเนื่องไร้รอยต่อ: keys = [y, z, กว้าง, สูง, สี] เรียงตามแนวตัว ใช้กับร่างที่สมมาตรซ้ายขวา */
function loft(keys, seg = 44, rad = 22, under = null) {
  const path = new THREE.CatmullRomCurve3(
      keys.map(([y, z]) => new THREE.Vector3(0, y, z)),
      false,
      'centripetal',
    ),
    P = [],
    K = [],
    UV = [],
    I = [],
    o = new THREE.Vector3(),
    t = new THREE.Vector3(),
    cols = keys.map((k) => C(k[4])),
    c = new THREE.Color(),
    belly = under && C(under);
  for (let i = 0; i <= seg; i++) {
    const u = i / seg,
      f = u * (keys.length - 1),
      a = Math.min(keys.length - 2, Math.floor(f)),
      k = f - a,
      s = k * k * (3 - 2 * k),
      rx = lerp(keys[a][2], keys[a + 1][2], s),
      ry = lerp(keys[a][3], keys[a + 1][3], s);
    path.getPoint(u, o);
    path.getTangent(u, t);
    for (let j = 0; j <= rad; j++) {
      const q = (j / rad) * Math.PI * 2,
        x = Math.sin(q) * rx,
        n = Math.cos(q) * ry;
      P.push(x, o.y + t.z * n, o.z - t.y * n);
      UV.push(j / rad, u);
      c.copy(cols[a]).lerp(cols[a + 1], s);
      // ด้านท้องคือด้านล่างของท่อนนอน และด้านหน้าของท่อนที่ตั้งขึ้น
      if (belly) c.lerp(belly, sstep(-Math.cos(q) * (t.z + t.y), 0.1, 0.75) * 0.8);
      K.push(c.r, c.g, c.b);
      if (i < seg && j < rad) {
        const e = i * (rad + 1) + j,
          w = e + rad + 1;
        I.push(e, e + 1, w, e + 1, w + 1, w);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  // แกน z เพิ่มขึ้นหรือลดลงก็ต้องหันผิวออกนอก
  const m = g.attributes.position,
    N = g.attributes.normal,
    mid = Math.floor(seg / 2) * (rad + 1) + Math.floor(rad / 4);
  if (m.getX(mid) * N.getX(mid) < 0) {
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    g.computeVertexNormals();
  }
  const r = g.toNonIndexed();
  return r;
}
const Y = new THREE.Vector3(0, 1, 0),
  va = new THREE.Vector3(),
  vb = new THREE.Vector3(),
  vc = new THREE.Vector3(),
  q0 = new THREE.Quaternion(),
  e0 = new THREE.Euler(0, 0, 0, 'YXZ'),
  m0 = new THREE.Matrix4();

/* ---------- ตั๊กแตนตำข้าว ---------- */
const mantisM = phy({ roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 1.1 });
{
  const n = mx_noise_float(positionGeometry.mul(2.4)).mul(0.5).add(0.5);
  mantisM.colorNode = vertexColor().mul(mix(0.86, 1.12, n));
  mantisM.emissiveNode = vertexColor().mul(U.sunC).mul(U.sunI).mul(backlit(2)).mul(0.05);
}
const capeM = phy({ roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.3, side: THREE.DoubleSide });
{
  const p = positionGeometry,
    vein = smoothstep(0.04, 0.015, p.x.abs().mul(0.9).sub(p.z.mul(0.02)).sub(0.42).abs());
  capeM.colorNode = mix(vertexColor(), color('#e6efb0'), vein.mul(0.55));
  capeM.emissiveNode = vertexColor().mul(U.sunC).mul(U.sunI).mul(backlit(1.6)).mul(0.16);
}
const G1 = '#6fa32c',
  G2 = '#9cc94a',
  G3 = '#d6e88e',
  PINK = '#e8907e';
export const mantis = (() => {
  const g = new THREE.Group(),
    body = new THREE.Group(),
    chest = new THREE.Group(),
    head = new THREE.Group();
  // ท้องยาวแบ่งปล้องอ่อนๆ
  const belly = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12,
      fat = Math.sin(Math.PI * Math.pow(u * 0.92 + 0.06, 0.8));
    belly.push([
      lerp(3.0, 2.15, u ** 1.6),
      lerp(0.7, -5.2, u),
      0.16 + 0.78 * fat * (i % 2 ? 1 : 0.94),
      0.14 + 0.72 * fat * (i % 2 ? 1 : 0.94),
      i % 2 ? G2 : G1,
    ]);
  }
  body.add(shadowed(new THREE.Mesh(loft(belly, 60, 22, G3), mantisM)));
  // ปีกพับเป็นผ้าคลุมทรงใบไม้
  for (const s of [1, -1]) {
    const w = new THREE.PlaneGeometry(1, 1, 8, 26),
      p = w.attributes.position,
      a = w.attributes.uv,
      K = new Float32Array(p.count * 3),
      c1 = C('#5f9426'),
      c2 = C('#a8cf52'),
      c3 = C(PINK),
      c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const v = a.getX(i),
        t = a.getY(i),
        wide = 1.32 * Math.pow(Math.sin(Math.PI * Math.pow(t * 0.93 + 0.05, 0.8)), 0.62),
        ang = v * 1.5,
        // แนบเหนือผิวท้องเล็กน้อยตลอดความยาว
        u = clamp((0.15 + 6.45 * t) / 5.9, 0, 1.08),
        spine =
          lerp(3.0, 2.15, u ** 1.6) +
          0.98 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(Math.min(1, u) * 0.92 + 0.06, 0.8))), 0.8);
      p.setXYZ(
        i,
        s * Math.sin(ang) * wide * 1.02,
        spine - (1 - Math.cos(ang)) * wide * 1.05 + 0.04 * Math.sin(t * 30) * v,
        lerp(0.55, -5.9, t),
      );
      c.copy(c2)
        .lerp(c1, sstep(v, 0.15, 0.7))
        .lerp(c3, sstep(t, 0.72, 1) * 0.75);
      K.set([c.r, c.g, c.b], i * 3);
    }
    w.setAttribute('color', new THREE.BufferAttribute(K, 3));
    w.computeVertexNormals();
    body.add(shadowed(new THREE.Mesh(w, capeM)));
  }
  // อกยาวเชิดขึ้น
  chest.position.set(0, 3.05, 0.35);
  chest.add(
    shadowed(
      new THREE.Mesh(
        loft(
          [
            [-0.35, -0.75, 0.3, 0.3, G1],
            [0.0, -0.1, 0.62, 0.56, G2],
            [0.75, 0.55, 0.46, 0.42, G2],
            [1.7, 1.05, 0.44, 0.38, G1],
            [2.55, 1.5, 0.62, 0.48, G2],
            [3.05, 1.78, 0.4, 0.34, G2],
            [3.35, 1.98, 0.16, 0.16, G1],
          ],
          46,
          20,
          G3,
        ),
        mantisM,
      ),
    ),
  );
  // หัวสามเหลี่ยม ตาโต
  head.position.set(0, 3.45, 2.05);
  const H = [
    part(ball(30, 20), G2, { p: [0, 0.18, 0.12], s: [0.86, 0.56, 0.52] }),
    part(ball(22, 16), G3, { p: [0, -0.32, 0.34], s: [0.42, 0.52, 0.36], r: [0.35, 0, 0] }),
    part(ball(12, 10), '#c9705c', { p: [0, -0.72, 0.5], s: [0.2, 0.16, 0.16] }),
  ];
  for (const s of [1, -1]) {
    H.push(
      part(ball(12, 8), PINK, { p: [0.36 * s, -0.12, 0.62], s: [0.13, 0.07, 0.05] }),
      part(
        limb(
          [
            [0.2 * s, 0.62, 0.4],
            [0.5 * s, 1.5, 0.75],
            [1.15 * s, 2.2, 0.7],
            [1.9 * s, 2.35, 0.3],
          ],
          0.05,
          0.018,
          8,
          6,
        ),
        '#a8703c',
      ),
    );
    for (const [x, y] of [
      [0.12, 0.62],
      [0.0, 0.72],
    ])
      H.push(part(ball(8, 6), '#e8c84a', { p: [x * s, y, 0.44], s: 0.06 }));
  }
  // มงกุฎช่อดอกมะม่วง
  for (let i = 0; i < 9; i++) {
    const a = -1.25 + (i / 8) * 2.5,
      s = 0.13 + 0.05 * Math.cos(a);
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * 6.283;
      H.push(
        part(ball(8, 6), i % 2 ? '#fff0d6' : '#f7b9ae', {
          p: [
            Math.sin(a) * 0.72 + Math.cos(b) * s * 0.7,
            0.62 + Math.cos(a) * 0.2 + Math.sin(b) * s * 0.7,
            0.02 + (i % 2) * 0.08,
          ],
          s: [s * 0.62, s * 0.62, s * 0.4],
        }),
      );
    }
    H.push(part(ball(8, 6), '#f0b02a', { p: [Math.sin(a) * 0.72, 0.62 + Math.cos(a) * 0.2, 0.1 + (i % 2) * 0.08], s: s * 0.4 }));
  }
  head.add(shadowed(new THREE.Mesh(mergeGeometries(H), mantisM)));
  const eyeM = phy({ roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 });
  eyeM.colorNode = vertexColor();
  const pupils = [1, -1].map((s) => {
    const e = shadowed(
      new THREE.Mesh(
        mergeGeometries([
          part(ball(26, 20), '#d9e67a', { s: [0.42, 0.52, 0.42] }),
          part(ball(16, 12), '#8fb23a', { p: [0.06 * s, 0, -0.06], s: [0.43, 0.5, 0.4] }),
        ]),
        eyeM,
      ),
    );
    e.position.set(0.78 * s, 0.34, 0.28);
    head.add(e);
    const p = new THREE.Mesh(
      mergeGeometries([
        part(ball(14, 10), EYE, { s: [0.17, 0.22, 0.08] }),
        part(ball(8, 6), '#ffffff', { p: [0.06, 0.09, 0.06], s: [0.05, 0.06, 0.03] }),
      ]),
      eyeM,
    );
    e.add(p);
    return p;
  });
  chest.add(head);
  // แขนตำข้าว: โคนแขน ท่อนมีหนาม และเคียว
  const spine = (n, len, x0, x1, y, col) =>
    Array.from({ length: n }, (_, i) =>
      part(new THREE.ConeGeometry(0.05, len * (1 - 0.35 * (i % 2)), 6), col, {
        p: [0, y, lerp(x0, x1, i / (n - 1))],
        r: [Math.PI + 0.35, 0, 0],
      }),
    );
  const arms = [1, -1].map((s) => {
    const coxa = new THREE.Group(),
      femur = new THREE.Group(),
      tibia = new THREE.Group();
    coxa.rotation.order = femur.rotation.order = 'YXZ';
    coxa.position.set(0.5 * s, 2.45, 1.62);
    coxa.add(
      shadowed(
        new THREE.Mesh(
          loft(
            [
              [0, -0.15, 0.16, 0.16, G1],
              [0.02, 0.35, 0.3, 0.32, G2],
              [0, 1.2, 0.22, 0.24, G2],
              [0, 1.9, 0.18, 0.18, G1],
            ],
            20,
            14,
          ),
          mantisM,
        ),
      ),
    );
    femur.position.z = 1.8;
    femur.add(
      shadowed(
        new THREE.Mesh(
          mergeGeometries(
            [
              loft(
                [
                  [0, -0.12, 0.13, 0.13, G1],
                  [0.03, 0.55, 0.27, 0.44, G2],
                  [0.05, 1.35, 0.25, 0.42, G2],
                  [0, 2.25, 0.15, 0.2, PINK],
                  [0, 2.5, 0.1, 0.12, PINK],
                ],
                26,
                14,
              ),
              ...spine(7, 0.34, 0.6, 2.1, -0.42, '#7a4a2a'),
              part(ball(12, 8), '#f4e6a0', { p: [0.24 * s, 0.05, 0.85], s: [0.05, 0.16, 0.16] }),
              part(ball(12, 8), '#3a2a1a', { p: [0.27 * s, 0.05, 0.85], s: [0.04, 0.09, 0.09] }),
            ].map((x) => (x.index ? x.toNonIndexed() : x)),
          ),
          mantisM,
        ),
      ),
    );
    tibia.position.z = 2.42;
    tibia.add(
      shadowed(
        new THREE.Mesh(
          mergeGeometries([
            part(
              limb(
                [
                  [0, 0, -0.05],
                  [0, 0.12, 0.75],
                  [0, 0.05, 1.45],
                  [0, -0.42, 1.98],
                ],
                0.17,
                0.035,
                8,
                10,
              ),
              '#d98a5c',
            ),
            ...spine(6, 0.24, 0.3, 1.45, -0.12, '#7a4a2a'),
          ]),
          mantisM,
        ),
      ),
    );
    femur.add(tibia);
    coxa.add(femur);
    chest.add(coxa);
    return { s, coxa, femur, tibia, a: [0, 0, 0, 0] };
  });
  // ขาเดินสี่ข้าง
  const legGeo = (r0, r1, c1, c2) => {
    const k = loft(
      [
        [0, 0, r0, r0, c1],
        [0, 0.5, (r0 + r1) / 2, (r0 + r1) / 2, c1],
        [0, 1, r1, r1, c2],
      ],
      8,
      9,
    );
    return k.rotateX(-Math.PI / 2); // แกน z กลายเป็น +y
  };
  const up = legGeo(0.15, 0.09, G1, G2),
    low = legGeo(0.09, 0.045, G2, '#a8703c'),
    knee = part(ball(10, 8), G3, { s: 0.13 });
  const legs = [
    [1, 0.35, 2.75, 3.1, 2.5],
    [-1, 0.35, 2.75, 3.1, 2.5],
    [1, -0.9, 2.65, 3.4, -3.3],
    [-1, -0.9, 2.65, 3.4, -3.3],
  ].map(([s, z, y, fx, fz], i) => {
    const a = shadowed(new THREE.Mesh(up, mantisM)),
      b = shadowed(new THREE.Mesh(low, mantisM)),
      k = new THREE.Mesh(knee, mantisM);
    g.add(a, b, k);
    return { s, hip: [0.42 * s, y, z], foot: [fx * s, 0, fz], ph: [0, Math.PI, Math.PI, 0][i], a, b, k };
  });
  body.add(chest);
  g.add(body);
  tree.add(g);
  return {
    g,
    body,
    chest,
    head,
    arms,
    legs,
    pupils,
    pos: new THREE.Vector3(),
    yaw: 0,
    gait: 0,
    lean: 0,
    dip: 0,
    flinch: 0,
    up: 0,
    look: 0,
  };
})();
const L1 = 2.9,
  L2 = 3.25;
/** ท่าแขน [โคนแขน, กาง, ท่อนกลาง, เคียว] */
const ARM = {
  pray: [0.75, 0.05, -2.0, 2.5],
  raise: [-0.75, 0.75, -0.75, 1.0],
  cock: [-1.0, 1.05, -1.0, 1.7],
  cut: [0.35, -0.35, -0.05, 0.12],
  drop: [1.1, 0.3, -0.7, 1.1],
};
export function placeMantis(b, look, dt, t) {
  const m = mantis,
    st = b.state,
    y = Math.max(treeFloor(b.x, b.z), 70) + b.y;
  m.pos.set(b.x, y, b.z);
  m.yaw += Math.atan2(Math.sin(b.yaw - m.yaw), Math.cos(b.yaw - m.yaw)) * damp(12, dt);
  m.flinch = Math.max(0, m.flinch - dt * 4);
  m.gait += b.speed * dt * 1.5;
  const w = b.windup,
    fight = b.engaged,
    calm = st === 'watch' || st === 'greet' || st === 'pray',
    bow = st === 'bow' ? sstep(b.u, 0.1, 0.6) * (1 - sstep(b.u, 1.9, 2.5)) : 0,
    leap = st === 'leap' ? 1 : 0,
    crouch = st === 'crouch' ? w : 0,
    hurt = st === 'stagger' || st === 'recover' ? 1 : 0;
  // โยกตัวไปมาเหมือนใบไม้ต้องลม
  const sway = Math.sin(t * 1.7) * (calm ? 0.09 : 0.035),
    lean = 0.12 - w * 0.34 + (st === 'slash' ? 0.42 : 0) + bow * 0.95 + hurt * 0.34 - leap * 0.2 + crouch * 0.6;
  m.lean = lerp(m.lean, lean, damp(st === 'slash' ? 24 : 8, dt));
  m.dip = lerp(m.dip, crouch * 1.15 + bow * 0.6 + hurt * 0.35, damp(9, dt));
  m.g.position.copy(m.pos);
  m.g.rotation.set(0, m.yaw, 0);
  m.body.position.set(sway * 1.6, Math.sin(t * 1.3) * 0.05 - m.dip, -m.flinch * 0.5);
  m.body.rotation.set(-leap * 0.25, 0, sway * 0.5 + hurt * Math.sin(t * 7) * 0.05);
  m.chest.rotation.set(m.lean, sway * 0.7, 0);
  // หัวหันตามเราเสมอ เอียงคอเวลาสงสัย
  const a = Math.atan2(look.x - b.x, look.z - b.z) - m.yaw,
    turn = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.1, 1.1);
  m.look = lerp(m.look, turn, damp(6, dt));
  const d = Math.hypot(look.x - b.x, look.z - b.z);
  m.head.rotation.set(
    clamp(0.62 - d * 0.035, 0.1, 0.6) - m.lean * 0.8 + bow * 0.5,
    m.look,
    (calm ? Math.sin(t * 0.6) * 0.22 : 0) + hurt * Math.sin(t * 5) * 0.2,
  );
  m.pupils.forEach((p, i) => p.position.set((i ? 1 : -1) * 0.1 + m.look * 0.06, -0.1, 0.4));
  for (const r of m.arms) {
    const mine = r.s === b.arm,
      pose =
        st === 'windup'
          ? w > 0.55
            ? ARM.cock
            : ARM.raise
          : st === 'slash'
            ? mine
              ? ARM.cut
              : ARM.cock
            : st === 'gap'
              ? mine
                ? ARM.drop
                : ARM.cock
              : st === 'leap' || st === 'crouch'
                ? ARM.raise
                : hurt
                  ? ARM.drop
                  : fight
                    ? ARM.raise.map((v, i) => lerp(ARM.pray[i], v, 0.35))
                    : ARM.pray,
      k = damp(st === 'slash' ? 34 : 9, dt);
    for (let i = 0; i < 4; i++) r.a[i] = lerp(r.a[i], pose[i], k);
    const idle = Math.sin(t * 1.4 + r.s) * 0.05;
    r.coxa.rotation.set(r.a[0] + idle, r.s * r.a[1], 0);
    r.femur.rotation.set(r.a[2] - idle, 0, 0);
    r.tibia.rotation.x = r.a[3];
  }
  const go = Math.min(1, b.speed / 3);
  for (const l of m.legs) {
    const ph = m.gait + l.ph,
      A = va.set(l.hip[0] + m.body.position.x, l.hip[1] + m.body.position.y, l.hip[2] + m.body.position.z),
      B = vb.set(
        l.foot[0] * (1 - leap * 0.4),
        Math.max(0, Math.cos(ph)) * 0.8 * go - leap * 0.9 + crouch * 0,
        l.foot[2] + Math.sin(ph) * 1.1 * go - leap * 1.4,
      );
    const wx = m.pos.x + Math.sin(m.yaw) * B.z + Math.cos(m.yaw) * B.x,
      wz = m.pos.z + Math.cos(m.yaw) * B.z - Math.sin(m.yaw) * B.x,
      f = treeFloor(wx, wz);
    if (!leap && f > y - 3) B.y += clamp(f - y, -1.2, 1.2);
    const D = Math.min(L1 + L2 - 0.05, A.distanceTo(B)),
      along = (L1 * L1 - L2 * L2 + D * D) / (2 * D),
      h = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    const dir = vc.copy(B).sub(A).normalize();
    // เข่าชี้ขึ้นและออกข้าง
    const kx = A.x + dir.x * along,
      ky = A.y + dir.y * along,
      kz = A.z + dir.z * along;
    let nx = l.s * 0.45,
      ny = 1,
      nz = 0;
    const dt0 = nx * dir.x + ny * dir.y + nz * dir.z;
    nx -= dir.x * dt0;
    ny -= dir.y * dt0;
    nz -= dir.z * dt0;
    const nl = Math.hypot(nx, ny, nz) || 1;
    const K = [kx + (nx / nl) * h, ky + (ny / nl) * h, kz + (nz / nl) * h];
    l.k.position.set(...K);
    l.a.position.copy(A);
    dir.set(K[0] - A.x, K[1] - A.y, K[2] - A.z);
    l.a.scale.set(1, dir.length(), 1);
    l.a.quaternion.setFromUnitVectors(Y, dir.normalize());
    l.b.position.set(...K);
    dir.set(B.x - K[0], B.y - K[1], B.z - K[2]);
    l.b.scale.set(1, dir.length(), 1);
    l.b.quaternion.setFromUnitVectors(Y, dir.normalize());
  }
}

/* ---------- ตะขาบ ---------- */
const NS = PEDE.segments;
export const pede = (() => {
  const g = new THREE.Group(),
    shell = chitin({ roughness: 0.24, clearcoatRoughness: 0.08, envMapIntensity: 1.4 }),
    // แผ่นหลังหนึ่งปล้อง: ขอบหลังเข้ม ขอบข้างส้ม
    plate = mergeGeometries([
      part(ball(26, 16), '#7a2413', { p: [0, 0.03, 0], s: [0.98, 0.42, 0.66] }),
      part(ball(26, 12), '#4a130a', { p: [0, 0.09, -0.3], s: [0.9, 0.38, 0.34] }),
      part(ball(20, 12), '#e08a3a', { p: [0, -0.12, 0.02], s: [1.06, 0.26, 0.5] }),
      part(ball(14, 10), '#b8482a', { p: [0, 0.22, 0.12], s: [0.34, 0.26, 0.4] }),
    ]),
    segs = shadowed(new THREE.InstancedMesh(plate, shell, NS)),
    leg = mergeGeometries([
      part(
        limb(
          [
            [0, 0, 0],
            [0.62, 0.34, 0.04],
            [1.25, 0.05, 0],
            [1.62, -0.6, -0.1],
          ],
          0.13,
          0.035,
          5,
          8,
        ),
        '#f0a23c',
      ),
      part(ball(8, 6), '#c9571f', { p: [0.62, 0.32, 0.04], s: 0.13 }),
      part(ball(8, 6), '#c9571f', { p: [1.25, 0.05, 0], s: 0.1 }),
    ]),
    legs = shadowed(new THREE.InstancedMesh(leg, shell, NS * 2)),
    head = new THREE.Group(),
    H = [
      part(ball(28, 18), '#9a2f16', { p: [0, 0.08, 0.1], s: [0.98, 0.46, 0.86] }),
      part(ball(20, 14), '#d9622a', { p: [0, 0.2, 0.42], s: [0.7, 0.34, 0.52] }),
      part(ball(18, 12), '#e89a4a', { p: [0, -0.18, 0.5], s: [0.66, 0.26, 0.5] }),
    ];
  for (const s of [1, -1]) {
    // ตาเล็กจิ๋ว เพราะมันแทบมองไม่เห็น
    H.push(
      part(ball(12, 10), EYE, { p: [0.5 * s, 0.34, 0.66], s: [0.13, 0.14, 0.12] }),
      part(ball(6, 5), '#fff6e0', { p: [0.52 * s, 0.4, 0.75], s: 0.04 }),
    );
  }
  const skull = shadowed(new THREE.Mesh(mergeGeometries(H), shell));
  head.add(skull);
  const jaws = [1, -1].map((s) => {
    const j = shadowed(
      new THREE.Mesh(
        part(
          limb(
            [
              [0, 0, 0],
              [0.42 * s, -0.05, 0.4],
              [0.36 * s, -0.1, 0.95],
              [-0.08 * s, -0.14, 1.24],
            ],
            0.24,
            0.04,
            7,
            10,
          ),
          '#5a1a0c',
        ),
        shell,
      ),
    );
    j.position.set(0.5 * s, -0.16, 0.55);
    head.add(j);
    return j;
  });
  const feelers = [1, -1].map((s) => {
    const G = [],
      pts = [
        [0, 0, 0],
        [0.5 * s, 0.6, 0.8],
        [1.3 * s, 0.75, 1.9],
        [2.1 * s, 0.35, 2.9],
      ];
    G.push(part(limb(pts, 0.09, 0.03, 9, 7), '#f0a23c'));
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))),
      o = new THREE.Vector3();
    for (let i = 1; i < 11; i++) {
      c.getPoint(i / 11, o);
      G.push(part(ball(8, 6), i % 2 ? '#e07a2c' : '#ffc060', { p: o.toArray(), s: 0.115 - i * 0.006 }));
    }
    const a = shadowed(new THREE.Mesh(mergeGeometries(G), shell));
    a.position.set(0.3 * s, 0.24, 0.8);
    head.add(a);
    return a;
  });
  const tail = [1, -1].map((s) => {
    const m = shadowed(
      new THREE.Mesh(
        part(
          limb(
            [
              [0, 0, 0],
              [0.4 * s, 0.25, -0.8],
              [0.75 * s, 0.15, -1.7],
              [0.7 * s, -0.25, -2.4],
            ],
            0.17,
            0.04,
            7,
            8,
          ),
          '#e07a2c',
        ),
        shell,
      ),
    );
    g.add(m);
    return m;
  });
  segs.frustumCulled = legs.frustumCulled = false;
  g.add(segs, legs, head);
  tree.add(g);
  return { g, segs, legs, head, jaws, feelers, tail, pos: new THREE.Vector3(), rear: 0, gait: 0, flinch: 0, sink: 0 };
})();
const sv = new THREE.Vector3();
export function placePede(b, dt, t) {
  const m = pede;
  m.g.visible = b.state !== 'gone';
  m.pos.set(b.x, treeFloor(b.x, b.z), b.z);
  if (!m.g.visible) return;
  m.flinch = Math.max(0, m.flinch - dt * 4.5);
  m.gait += b.speed * dt * 1.9;
  const asleep = b.state === 'sleep',
    w = b.windup,
    rear =
      b.state === 'windup'
        ? 0.35 + 0.65 * w
        : b.state === 'stagger'
          ? 0.55
          : b.state === 'listen'
            ? 0.5
            : b.state === 'lunge'
              ? 0.12
              : 0;
  m.rear = lerp(m.rear, rear, damp(b.state === 'lunge' ? 26 : 9, dt));
  m.sink = b.state === 'leave' ? sstep(b.t, 1.4, 3) : 0;
  const lift = (k) => m.rear * 3.4 * Math.max(0, 1 - k / 5.5) ** 1.5; // หัวชูขึ้นตอนง้าง
  const spot = (i) => (i < 0 ? [b.x, b.z] : b.segment(i));
  let ph = spot(-1),
    py = 0;
  for (let i = 0; i < NS; i++) {
    const s = spot(i),
      yaw = Math.atan2(ph[0] - s[0], ph[1] - s[1]),
      floor = Math.max(treeFloor(s[0], s[1]), 36),
      u = i / (NS - 1),
      size = lerp(1.18, 0.74, u ** 1.4) * (0.9 + 0.1 * Math.sin(Math.min(1, u * 5) * 1.57)),
      breathe = asleep ? Math.sin(t * 1.2 - i * 0.3) * 0.05 : 0,
      y = floor + 0.62 * size + lift(i + 1) + breathe - m.sink * (2.2 - u * 0.4) * 1.2,
      pitch = i === 0 ? 0 : clamp((py - y) * 0.75, -1, 1);
    py = y;
    segPose(m.segs, i, s[0], y, s[1], -pitch, yaw, Math.sin(m.gait * 2 - i * 0.7) * 0.05, size);
    const go = Math.min(1, b.speed / 3),
      air = Math.min(1, lift(i + 1) * 0.6);
    for (const [j, sd] of [1, -1].entries()) {
      const q = m.gait * 3 - i * 0.62 + j * Math.PI,
        wave = Math.sin(q) * 0.42 * go + air * Math.sin(t * 13 + i + j) * 0.3,
        raise = Math.max(0, Math.cos(q)) * 0.35 * go + air * 0.4 + (asleep ? 0.08 : 0);
      e0.set(0, yaw + (sd > 0 ? 0 : Math.PI) + (wave - 0.18) * sd, raise);
      const off = 0.72 * size;
      m0.compose(
        sv.set(s[0] + Math.cos(yaw) * off * sd, y - 0.1 * size, s[1] - Math.sin(yaw) * off * sd),
        q0.setFromEuler(e0),
        vb.setScalar(size * 0.98),
      );
      m.legs.setMatrixAt(i * 2 + j, m0);
    }
    ph = s;
    if (i === NS - 1)
      m.tail.forEach((o) => {
        o.position.set(s[0], y, s[1]);
        o.rotation.set(0, yaw, 0);
        o.scale.setScalar(size);
      });
  }
  m.segs.instanceMatrix.needsUpdate = m.legs.instanceMatrix.needsUpdate = true;
  const n = spot(0),
    yaw = b.state === 'windup' || b.state === 'listen' ? b.yaw : Math.atan2(b.x - n[0], b.z - n[1]) || b.yaw;
  m.head.position.set(
    b.x - Math.sin(yaw) * m.flinch * 0.6,
    m.pos.y + 0.72 + lift(0) - m.sink * 2.6 + (asleep ? -0.1 : 0),
    b.z - Math.cos(yaw) * m.flinch * 0.6,
  );
  m.head.rotation.set(
    m.rear * 0.55 - (b.state === 'stagger' ? 0.4 : 0),
    yaw,
    b.state === 'stagger' ? Math.sin(t * 7) * 0.3 : 0,
    'YXZ',
  );
  m.head.scale.setScalar(1.16);
  const open = b.state === 'lunge' ? 0.55 : w * 0.8 + (b.state === 'stagger' ? 0.3 : 0);
  m.jaws.forEach((j, i) => (j.rotation.y = (i ? -1 : 1) * (0.1 + open + (w > 0 ? Math.sin(t * 40) * 0.06 * w : 0))));
  m.feelers.forEach((a, i) => {
    const k = asleep ? 0.25 : 1;
    a.rotation.set(Math.sin(t * 2.1 * k + i * 2) * 0.22 * k + (asleep ? 0.3 : 0), Math.sin(t * 2.7 * k + i) * 0.3 * k, 0);
  });
}
function segPose(mesh, i, x, y, z, rx, ry, rz, s) {
  e0.set(rx, ry, rz);
  mesh.setMatrixAt(i, m0.compose(va.set(x, y, z), q0.setFromEuler(e0), vb.setScalar(s)));
}

/* ---------- จักจั่น ---------- */
export const cicada = (() => {
  const g = new THREE.Group(),
    m = chitin({ roughness: 0.34 }),
    dark = '#3f4a1c',
    mid = '#7d8f34',
    pale = '#d8c67a',
    G = [
      loft(
        [
          [0.98, 1.86, 0.5, 0.3, dark],
          [1.0, 1.55, 1.02, 0.62, mid],
          [1.06, 1.0, 1.2, 0.8, '#93a63e'],
          [1.08, 0.82, 1.16, 0.8, dark],
          [1.08, 0.3, 1.24, 0.9, mid],
          [1.0, -0.4, 1.16, 0.86, '#69792a'],
          [0.94, -0.6, 1.02, 0.78, dark],
          [0.88, -1.0, 1.06, 0.78, mid],
          [0.84, -1.25, 0.96, 0.7, dark],
          [0.8, -1.65, 0.94, 0.68, mid],
          [0.76, -1.9, 0.82, 0.6, dark],
          [0.7, -2.4, 0.66, 0.5, mid],
          [0.66, -2.7, 0.46, 0.38, dark],
          [0.6, -3.3, 0.05, 0.05, dark],
        ],
        90,
        28,
        pale,
      ),
      // หัวกว้างสั้น ตาอยู่ปลายสองข้างพอดี
      part(ball(28, 18), mid, { p: [0, 1.06, 1.86], s: [1.02, 0.46, 0.42] }),
      part(ball(24, 16), '#a9b75a', { p: [0, 0.92, 2.16], s: [0.36, 0.36, 0.26] }),
      ...[-2, -1, 0, 1, 2].map((i) =>
        part(ball(12, 8), dark, {
          p: [0, 0.92 + i * 0.12, 2.39 - Math.abs(i) * 0.035 - i * i * 0.018],
          s: [0.24 - Math.abs(i) * 0.04, 0.022, 0.03],
        }),
      ),
      // ลายตัว W บนหลัง
      part(ball(16, 10), pale, { p: [0, 1.93, 0.2], s: [0.07, 0.06, 0.42], r: [0.03, 0, 0] }),
    ];
  for (const s of [1, -1])
    G.push(
      part(ball(24, 16), '#a8321f', { p: [0.98 * s, 1.14, 1.86], s: [0.35, 0.35, 0.34] }),
      part(ball(10, 8), EYE, { p: [1.12 * s, 1.16, 2.1], s: [0.15, 0.17, 0.12] }),
      part(ball(8, 6), '#ffffff', { p: [1.13 * s, 1.24, 2.2], s: 0.05 }),
      ...[0, 0.15].map((k) => part(ball(10, 8), '#f0b03c', { p: [k * s, 1.5 - k * 0.1, 1.92 - k * 0.4], s: 0.065 })),
      part(ball(10, 8), '#e59a86', { p: [0.62 * s, 0.92, 2.17], s: [0.14, 0.08, 0.06] }),
      part(ball(16, 10), pale, { p: [0.44 * s, 1.86, 0.28], s: [0.07, 0.06, 0.4], r: [0.03, 0.34 * s, -0.35 * s] }),
      part(ball(16, 10), dark, { p: [0.72 * s, 1.72, 0.46], s: [0.12, 0.06, 0.3], r: [0, -0.2 * s, -0.6 * s] }),
      part(
        limb(
          [
            [0.42 * s, 1.2, 2.15],
            [0.62 * s, 1.55, 2.6],
            [0.8 * s, 1.6, 3.05],
          ],
          0.04,
          0.02,
          4,
          5,
        ),
        dark,
      ),
      ...[1.2, 0.3, -0.6].map((z, i) =>
        part(
          limb(
            [
              [0.7 * s, 0.6, z],
              [1.6 * s, 0.75, z + 0.4 - i * 0.4],
              [1.9 * s, 0.05, z + 0.6 - i * 0.7],
            ],
            0.13,
            0.05,
            4,
            7,
          ),
          mid,
        ),
      ),
    );
  g.add(shadowed(new THREE.Mesh(mergeGeometries(G.map((x) => (x.index ? x.toNonIndexed() : x))), m)));
  const wings = [];
  for (const s of [1, -1])
    for (const [len, wid, z, y, a] of [
      [6.1, 1.25, 0.75, 1.6, 0.13],
      [4, 1, 0.3, 1.5, 0.22],
    ]) {
      const w = wing(len, wid);
      w.position.set(0.82 * s, y, z);
      w.rotation.set(0.1, Math.PI - a * s, 0.72 * s);
      g.add(w);
      wings.push({ w, s, a, z: 0.72 * s });
    }
  const [x, z] = CICADA;
  g.position.set(x, treeFloor(x, z) + 0.05, z);
  g.rotation.y = 2.5;
  g.scale.setScalar(1.25);
  tree.add(g);
  return { g, wings, pos: g.position, sing: 0 };
})();
/** ร้องเป็นช่วง ปีกสั่นตาม */
export function animateCicada(t, singing) {
  const c = cicada;
  c.sing = lerp(c.sing, singing ? 1 : 0, 0.08);
  for (const k of c.wings) k.w.rotation.z = k.z + Math.sin(t * 90) * 0.03 * c.sing;
  c.g.scale.y = 1.25 * (1 + Math.sin(t * 26) * 0.012 * c.sing);
}
