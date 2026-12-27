/* เจ้าส้ม: แมวมีโครงกระดูก ทุกท่ามาจากตำแหน่งสะโพก อก หัว และอุ้งเท้า แล้วแก้ข้อต่อด้วย IK
   ขนเป็น shell texturing รวมทุกชั้นไว้ใน SkinnedMesh เดียว */
import * as THREE from 'three/webgpu';
import {
  Fn,
  Discard,
  abs,
  attribute,
  color,
  dot,
  float,
  length,
  max,
  min,
  mix,
  mx_noise_float,
  normalLocal,
  normalView,
  normalize,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  pow,
  sin,
  smoothstep,
  varying,
  vec2,
} from 'three/tsl';
import { clamp, heightAt, lerp, sstep } from '../world/terrain';
import { NOFX, QS, U, backlit, ball, phy, scene, shadowed, std } from './stage.js';
import { fur, pinkM, sdfMesh, whiteM, whisk } from './giants.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tabby = (c, white) => mix(mix(color('#b35a16'), color('#efa04a'), c), color('#fff3e0'), white);

/* ---------- ท่ายืนตอนผูกกระดูก ---------- */
const BIND = {
  hips: V(0, 20, -11),
  chest: V(0, 20.5, 8),
  head: V(0, 30.5, 17.5),
  neckBase: V(0, 23, 11.5),
  shoulder: V(4.2, 17, 9.5),
  elbow: V(4.6, 9.6, 6.9),
  fpaw: V(4.2, 1.7, 9.2),
  hip: V(4.6, 17, -11.5),
  knee: V(5.5, 10.6, -6.6),
  ankle: V(5.2, 5.4, -14.2),
  hpaw: V(5.2, 1.5, -11),
  tail: [V(0, 22.5, -19), V(0, 23, -26), V(0, 23.5, -32.5), V(0, 24, -38.5), V(0, 24.5, -44)],
};
const flip = (v, s) => V(v.x * s, v.y, v.z);
// กระดูกแต่ละชิ้น = ท่อนจาก a ไป b
const BONES = [
  { n: 'hips', a: BIND.hips, b: V(0, 20.2, -1) },
  { n: 'chest', a: BIND.chest, b: V(0, 20.4, -1) },
  { n: 'neck', a: BIND.neckBase, b: BIND.head },
];
for (const s of [1, -1]) {
  const k = s > 0 ? 'L' : 'R',
    p = (n) => flip(BIND[n], s);
  BONES.push({ n: 'fu' + k, a: p('shoulder'), b: p('elbow') }, { n: 'fl' + k, a: p('elbow'), b: p('fpaw') });
  BONES.push(
    { n: 'hu' + k, a: p('hip'), b: p('knee') },
    { n: 'hl' + k, a: p('knee'), b: p('ankle') },
    { n: 'hf' + k, a: p('ankle'), b: p('hpaw') },
  );
}
for (let i = 0; i < 4; i++) BONES.push({ n: 't' + i, a: BIND.tail[i], b: BIND.tail[i + 1] });
const IDX = Object.fromEntries(BONES.map((b, i) => [b.n, i]));

const cap = (bone, a, b, r0, r1) => ({ bone, c: [a.x, a.y, a.z, b.x, b.y, b.z, r0, r1] });
const PRIMS = [
  cap('hips', V(0, 19.6, -11.5), V(0, 19, -2), 7.4, 7.0),
  { bone: 'hips', e: [0, 18.6, -12.5, 7.8, 8, 7.4] },
  cap('chest', V(0, 19, -2), V(0, 19.4, 8.5), 7.0, 7.2),
  { bone: 'chest', e: [0, 17.4, 10.5, 5.6, 6.6, 4.6] },
  cap('neck', BIND.neckBase, V(0, 28.5, 16), 5.8, 4.9),
];
for (const s of [1, -1]) {
  const k = s > 0 ? 'L' : 'R',
    p = (n) => flip(BIND[n], s);
  PRIMS.push(cap('fu' + k, p('shoulder'), p('elbow'), 3.9, 2.6), cap('fl' + k, p('elbow'), V(4.2 * s, 2.6, 8.7), 2.5, 1.9));
  PRIMS.push({ bone: 'fl' + k, e: [4.2 * s, 1.8, 10, 2.4, 1.8, 2.9] });
  PRIMS.push({ bone: 'hu' + k, e: [4.9 * s, 14.4, -9.6, 3.7, 6.4, 6.2] }, cap('hu' + k, p('hip'), p('knee'), 4.6, 3.0));
  PRIMS.push(cap('hl' + k, p('knee'), p('ankle'), 2.9, 1.8), cap('hf' + k, p('ankle'), V(5.2 * s, 2.0, -11.5), 1.8, 1.8), {
    bone: 'hf' + k,
    e: [5.2 * s, 1.6, -10.4, 2.2, 1.6, 2.9],
  });
}
for (let i = 0; i < 4; i++) PRIMS.push(cap('t' + i, BIND.tail[i], BIND.tail[i + 1], 2.0 - i * 0.12, 1.88 - i * 0.12));

const primDist = (p, x, y, z) => {
  if (p.e) {
    const [a, b, c, r, s, t] = p.e;
    return (Math.hypot((x - a) / r, (y - b) / s, (z - c) / t) - 1) * Math.min(r, s, t);
  }
  const [a, b, c, a2, b2, c2, r0, r1] = p.c,
    dx = a2 - a,
    dy = b2 - b,
    dz = c2 - c;
  const q = clamp(((x - a) * dx + (y - b) * dy + (z - c) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return Math.hypot(x - a - dx * q, y - b - dy * q, z - c - dz * q) - lerp(r0, r1, q);
};

function skinned(geo, shells) {
  const pos = geo.attributes.position,
    n = pos.count,
    si = new Uint16Array(n * 4),
    sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i),
      w = new Map();
    for (const p of PRIMS) {
      const d = Math.max(0, primDist(p, x, y, z)),
        k = Math.exp(-d * 0.95),
        b = IDX[p.bone];
      if (k > (w.get(b) ?? 0)) w.set(b, k);
    }
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4),
      sum = top.reduce((s, t) => s + t[1] ** 2, 0);
    top.forEach(([b, k], j) => {
      si[i * 4 + j] = b;
      sw[i * 4 + j] = (k * k) / sum;
    });
  }
  const g = new THREE.BufferGeometry(),
    rep = (src, size, T) => {
      const out = new T(src.length * shells);
      for (let s = 0; s < shells; s++) out.set(src, s * src.length);
      return new THREE.BufferAttribute(out, size);
    };
  g.setAttribute('position', rep(pos.array, 3, Float32Array));
  g.setAttribute('normal', rep(geo.attributes.normal.array, 3, Float32Array));
  g.setAttribute('skinIndex', rep(si, 4, Uint16Array));
  g.setAttribute('skinWeight', rep(sw, 4, Float32Array));
  const sh = new Float32Array(n * shells);
  for (let s = 0; s < shells; s++) sh.fill(s / (shells - 1), s * n, (s + 1) * n);
  g.setAttribute('shell', new THREE.BufferAttribute(sh, 1));
  const src = geo.index.array,
    idx = new Uint32Array(src.length * shells);
  for (let s = 0; s < shells; s++) for (let i = 0; i < src.length; i++) idx[s * src.length + i] = src[i] + s * n;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

const root = new THREE.Group();
scene.add(root);
const shells = NOFX.has('fur') ? 2 : Math.max(4, Math.ceil(14 * QS.shells));
const furMat = std({ roughness: 0.74 });
{
  const t = varying(attribute('shell', 'float')),
    p = positionGeometry,
    len = 1.75;
  furMat.positionNode = Fn(() => {
    const q = positionLocal.add(normalize(normalLocal).mul(t.mul(len))).toVar();
    q.y.subAssign(t.mul(t).mul(len * 0.4));
    return q;
  })();
  furMat.opacityNode = Fn(() => {
    const n = mx_noise_float(p.mul(3.1)).mul(0.5).add(0.5);
    Discard(t.greaterThan(0.01).and(n.lessThan(t.mul(0.62).add(0.2))));
    return float(1);
  })();
  const n = mx_noise_float(p.mul(0.17)),
    ax = abs(p.x);
  const body = smoothstep(-0.2, 0.35, sin(p.z.mul(1.02).add(p.y.mul(0.22)).add(n.mul(2.4))));
  const legs = smoothstep(-0.2, 0.35, sin(p.y.mul(1.5).add(n.mul(1.6))));
  const stripes = mix(legs, body, smoothstep(11, 14, p.y))
    .mul(0.8)
    .add(0.12);
  const belly = smoothstep(13.6, 11.6, p.y.add(n)).mul(smoothstep(5, 3.2, ax));
  const bib = smoothstep(4.8, 3, ax.add(n))
    .mul(smoothstep(9.5, 12, p.z))
    .mul(smoothstep(27.5, 24, p.y));
  const socks = smoothstep(5.2, 3.6, p.y.add(n));
  const tip = smoothstep(-41, -43.5, p.z);
  const c = mix(tabby(stripes, max(belly, max(bib, socks))), color('#a34c10'), tip);
  furMat.colorNode = c.mul(mix(0.5, 1.12, t));
  const rim = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 2);
  furMat.emissiveNode = c.mul(U.sunC).mul(U.sunI).mul(backlit(1.3)).mul(rim).mul(t).mul(0.2);
}
const bones = BONES.map((b) => {
  const o = new THREE.Bone();
  o.position.copy(b.a);
  return o;
});
const body = new THREE.SkinnedMesh(skinned(sdfMesh(PRIMS, 3.0, [-13, -1.2, -47.5], [13, 35, 18.5], 1.0), shells), furMat);
bones.forEach((b) => root.add(b));
root.add(body);
root.updateMatrixWorld(true);
body.bind(new THREE.Skeleton(bones));
body.frustumCulled = false;
shadowed(body);

/* ---------- หัว ---------- */
const head = new THREE.Group();
root.add(head);
const headGeo = sdfMesh(
  [
    { e: [0, 2, 0, 6.7, 5.9, 6.2] },
    { m: 1, e: [3.6, 0, 2.3, 3.5, 3.0, 3.4] },
    { m: 1, e: [1.35, -1.1, 6.0, 1.9, 1.55, 1.8] },
    { e: [0, -2.5, 5.2, 1.8, 1.25, 1.5] },
    { e: [0, 1.0, 5.2, 1.7, 2, 2] },
    { m: 1, c: [4.3, 5.6, -0.6, 5.9, 11.4, -1.0, 2.7, 0.25] },
  ],
  1.7,
  [-10, -6, -8.5],
  [10, 13.5, 9.5],
  0.55,
);
head.add(
  fur(headGeo, {
    len: 1.05,
    dens: 4.6,
    shells: 13,
    col: (p) => {
      const ax = abs(p.x),
        n = mx_noise_float(p.mul(0.4));
      const brow = smoothstep(0.1, 0.5, sin(ax.mul(2.5).add(0.9))).mul(smoothstep(4, 5.6, p.y));
      const chk = smoothstep(0, 0.5, sin(p.y.mul(2.1).add(ax.mul(0.9)))).mul(smoothstep(3.6, 5.2, ax));
      const w = smoothstep(3.4, 1.9, length(vec2(ax.mul(0.85), p.y.add(1.6)))).mul(smoothstep(3.6, 5.2, p.z));
      const ear = smoothstep(7, 8.4, p.y).mul(smoothstep(-0.5, 0.3, p.z.add(0.4)));
      return mix(tabby(float(0.86).add(n.mul(0.15)).sub(brow.max(chk).mul(0.75)), w), color('#e8a08c'), ear.mul(0.85));
    },
  }),
);
const eyeM = phy({ roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 1.6 });
{
  const p = positionGeometry,
    slit = smoothstep(0.34, 0.26, length(vec2(p.x.mul(mix(2.5, 1.25, U.night)), p.y.mul(0.42)))),
    r = length(p.xy);
  const iris = mix(color('#d8e04a'), color('#5f8f2a'), smoothstep(0.25, 0.72, r)).mul(mix(1, 0.1, smoothstep(0.74, 0.84, r)));
  eyeM.colorNode = mix(iris, color('#050403'), slit);
  eyeM.emissiveNode = iris.mul(mix(0.12, 1.5, U.night)).mul(min(slit.oneMinus(), 1));
}
const lidM = std({ roughness: 0.8 });
lidM.colorNode = color('#c06a22');
const lids = [1, -1].map((s) => {
  const e = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), eyeM);
  e.scale.setScalar(2.05);
  e.position.set(2.85 * s, 1.8, 5.15);
  e.rotation.y = 0.2 * s;
  const l = new THREE.Mesh(new THREE.SphereGeometry(2.17, 24, 14, 0, 6.283, 0, Math.PI / 2), lidM);
  l.position.copy(e.position);
  l.rotation.order = 'YXZ';
  l.rotation.y = 0.2 * s;
  head.add(e, l);
  return l;
});
head.add(
  new THREE.Mesh(ball(14, 10).scale(0.72, 0.46, 0.5).translate(0, -0.05, 8.05), pinkM),
  whisk(2.4, [-1.3, 7.0], 5, 0.55, 9, whiteM),
);
/** ปลอกคอและกระดิ่ง โผล่เมื่อจบบท */
const collar = new THREE.Group();
{
  const red = phy({ roughness: 0.5, clearcoat: 0.3 }),
    gold = phy({ roughness: 0.22, metalness: 1, envMapIntensity: 1.6 });
  red.colorNode = color('#c22a1c');
  gold.colorNode = color('#e9b23c');
  const ring = shadowed(new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.6, 10, 40), red));
  ring.rotation.x = 1.05;
  const bell = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 18), gold));
  bell.position.set(0, -4.2, 5.6);
  collar.add(ring, bell);
  collar.visible = false;
  root.add(collar);
}

/* ---------- ท่าต่างๆ ---------- */
export const POSES = {
  stand: { hy: 20, hz: -11, cy: 20.5, cz: 8, ey: 31, ez: 18, fz: 9.2, fx: 4.2, bz: -11, bx: 5.2, ank: 3.9, tail: 0.25, lid: 0 },
  stalk: {
    hy: 15.5,
    hz: -11,
    cy: 11.5,
    cz: 9.5,
    ey: 14.5,
    ez: 22,
    fz: 12,
    fx: 4.8,
    bz: -10,
    bx: 5.8,
    ank: 3.2,
    tail: -0.05,
    lid: 0.12,
  },
  sit: { hy: 9.6, hz: -7, cy: 21, cz: 4.5, ey: 34, ez: 9.5, fz: 9, fx: 3.5, bz: 2, bx: 7.6, ank: 1.4, tail: -0.5, lid: 0 },
  loaf: { hy: 8.6, hz: -9, cy: 8.2, cz: 8, ey: 13.5, ez: 18, fz: 14, fx: 3.6, bz: -2, bx: 7.4, ank: 1.2, tail: -0.35, lid: 1 },
  peek: { hy: 19, hz: -12, cy: 11, cz: 10, ey: 10.5, ez: 24, fz: 13, fx: 6.2, bz: -11, bx: 5.6, ank: 3.9, tail: 0.5, lid: 0 },
};
const cur = { ...POSES.sit };
const q1 = new THREE.Quaternion();
/** วางกระดูก i ให้ชี้จาก a ไป b โดยหมุนน้อยที่สุดจากท่าผูก */
function place(name, a, b) {
  const i = IDX[name],
    d0 = V().subVectors(BONES[i].b, BONES[i].a).normalize(),
    d1 = V().subVectors(b, a).normalize();
  bones[i].position.copy(a);
  bones[i].quaternion.copy(q1.setFromUnitVectors(d0, d1));
}
/** ข้อต่อสองท่อน: คืนตำแหน่งข้อกลาง */
function joint(a, c, la, lb, pole) {
  const d = V().subVectors(c, a),
    L = clamp(d.length(), 0.5, (la + lb) * 0.998);
  d.normalize();
  const x = (la * la - lb * lb + L * L) / (2 * L),
    h = Math.sqrt(Math.max(0, la * la - x * x));
  const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return a.clone().addScaledVector(d, x).addScaledVector(p, h);
}
const len = (a, b) => BIND[a].distanceTo(BIND[b]);
const L = { fu: len('shoulder', 'elbow'), fl: len('elbow', 'fpaw'), hu: len('hip', 'knee'), hl: len('knee', 'ankle') };

export const cat = {
  root,
  head,
  collar,
  pos: V(0, 0, 0),
  yaw: 0,
  pose: 'sit',
  speed: 0,
  gait: 0,
  lookAt: V(),
  headYaw: 0,
  headPitch: 0,
  blink: 3,
  slow: 0,
  tailMood: 0,
  closed: 0,
  /** ตำแหน่งปลายจมูกในโลก */
  nose(o = V()) {
    return head.localToWorld(o.set(0, 0, 8));
  },
  /** จุดนั่งบนหัวแมว */
  crown(o = V()) {
    return head.localToWorld(o.set(0, 9.0, -0.6));
  },
  update(dt, t) {
    const k = 1 - Math.exp(-3.2 * dt),
      target = POSES[this.pose];
    for (const key in cur) cur[key] = lerp(cur[key], target[key], k);
    const v = this.speed,
      moving = sstep(v, 0.3, 3),
      crouch = sstep(cur.cy, 18, 12);
    this.gait += (v * dt) / lerp(22, 16, crouch);
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      bob = Math.sin(this.gait * Math.PI * 4) * 0.35 * moving,
      breathe = Math.sin(t * 1.25) * 0.16;
    // ระดับและความชันของพื้นใต้ตัว
    const ground = (x, z) => heightAt(this.pos.x + x * c + z * s, this.pos.z - x * s + z * c);
    const gf = (ground(4, 9) + ground(-4, 9)) / 2,
      gb = (ground(5, -11) + ground(-5, -11)) / 2;
    this.pos.y = lerp(this.pos.y, (gf + gb) / 2, 1 - Math.exp(-7 * dt));
    root.position.copy(this.pos);
    root.rotation.y = this.yaw;
    const ry = this.pos.y;
    const hips = V(Math.sin(this.gait * Math.PI * 2) * 0.5 * moving, cur.hy + bob + (gb - ry) * 0.8, cur.hz),
      chest = V(-hips.x, cur.cy - bob + breathe + (gf - ry) * 0.8, cur.cz);
    const mid = hips.clone().lerp(chest, 0.52);
    mid.y += lerp(0.6, 2.2, crouch) * (cur.hy > cur.cy - 6 ? 1 : 0);
    place('hips', hips, mid);
    place('chest', chest, mid);
    // แกนของอกและสะโพก ใช้หาจุดไหล่
    const spine = V().subVectors(chest, hips).normalize(),
      dirDown = V(0, -spine.z, spine.y);
    const want = V(0, cur.ey + (gf - ry), cur.ez),
      headP = want.addScaledVector(V(Math.sin(this.headYaw), 0, Math.cos(this.headYaw) - 1), 2.5);
    place(
      'neck',
      chest
        .clone()
        .addScaledVector(spine, 2.4)
        .add(V(0, 1.6, 0)),
      headP.clone().add(V(0, -1.2, -1)),
    );
    head.position.copy(headP).add(V(0, 1.2, 0.4));
    head.rotation.set(this.headPitch, this.headYaw, Math.sin(t * 0.35) * 0.05, 'YXZ');
    collar.position.lerpVectors(chest, headP, 0.62).add(V(0, 0.6, 0.6));
    collar.rotation.x = lerp(0.1, 0.7, crouch);
    for (const side of [1, -1]) {
      const n = side > 0 ? 'L' : 'R',
        stride = lerp(9, 7, crouch) * moving;
      const foot = (phase, z0, x0) => {
        const f = (((this.gait + phase) % 1) + 1) % 1,
          duty = 0.64;
        const z = f < duty ? lerp(0.5, -0.5, f / duty) : lerp(-0.5, 0.5, sstep(f, duty, 1)),
          lift = f < duty ? 0 : Math.sin(((f - duty) / (1 - duty)) * Math.PI) * lerp(3.4, 2.1, crouch) * moving;
        const p = V(x0 * side, 0, z0 + z * stride);
        p.y = ground(p.x, p.z) - ry + lift;
        return p;
      };
      // ลำดับก้าวแบบแมว: หลังซ้าย หน้าซ้าย หลังขวา หน้าขวา
      const fp = foot(side > 0 ? 0.25 : 0.75, cur.fz, cur.fx).add(V(0, 1.7, 0)),
        hp = foot(side > 0 ? 0 : 0.5, cur.bz, cur.bx).add(V(0, 1.5, 0));
      const sh = chest
        .clone()
        .add(V(4.2 * side, 0, 0))
        .addScaledVector(dirDown, 3.2)
        .addScaledVector(spine, 1.2);
      const el = joint(sh, fp, L.fu, L.fl, V(side * 0.15, 0, -1));
      place('fu' + n, sh, el);
      place('fl' + n, el, fp);
      const hi = hips
        .clone()
        .add(V(4.6 * side, 0, 0))
        .addScaledVector(dirDown, 2.4);
      const an = hp.clone().add(V(0, cur.ank, -lerp(4.6, 3.2, sstep(cur.ank, 2, 3.6))));
      const kn = joint(hi, an, L.hu, L.hl, V(side * 0.35, 0.25, 1));
      place('hu' + n, hi, kn);
      place('hl' + n, kn, an);
      place('hf' + n, an, hp);
    }
    let a = hips
      .clone()
      .addScaledVector(spine, -7.6)
      .add(V(0, 1.6, 0));
    a.y = Math.max(a.y, 2.6);
    for (let i = 0; i < 4; i++) {
      const ln = BIND.tail[i].distanceTo(BIND.tail[i + 1]),
        lash = lerp(0.25, 0.85, this.tailMood);
      const yaw =
          Math.sin(t * lerp(1.1, 3.4, this.tailMood) - i * 0.7) * lash * (0.25 + i * 0.22) +
          (cur.tail < -0.3 ? 0.75 * (i + 0.4) : 0),
        up = cur.tail + i * lerp(0.1, 0.22, sstep(cur.tail, 0, 0.3));
      const b = a.clone().add(V(Math.sin(yaw) * Math.cos(up), Math.sin(up), -Math.cos(yaw) * Math.cos(up)).multiplyScalar(ln));
      b.y = Math.max(b.y, 2.0);
      place('t' + i, a, b);
      a = b;
    }
    this.look(dt, crouch);
  },
  look(dt, crouch) {
    const w = head.getWorldPosition(V()),
      dx = this.lookAt.x - w.x,
      dz = this.lookAt.z - w.z;
    const rel = Math.atan2(Math.sin(Math.atan2(dx, dz) - this.yaw), Math.cos(Math.atan2(dx, dz) - this.yaw)),
      k = 1 - Math.exp(-3 * dt);
    const asleep = this.pose === 'loaf';
    this.headYaw = lerp(this.headYaw, asleep ? 0.35 : clamp(rel, -1.1, 1.1), k);
    this.headPitch = lerp(
      this.headPitch,
      asleep ? 0.45 : clamp(-Math.atan2(this.lookAt.y - w.y, Math.hypot(dx, dz)), -0.4, 0.75),
      k,
    );
    this.blink -= dt;
    const dur = this.slow > 0 ? 1.9 : 0.4;
    if (this.blink < -dur) {
      this.blink = 2.5 + Math.random() * 4;
      this.slow = 0;
    }
    const b = this.blink < 0 ? Math.sin(Math.min(1, -this.blink / dur) * Math.PI) : 0;
    this.closed = lerp(this.closed, Math.max(cur.lid * 0.96, b), 1 - Math.exp(-16 * dt));
    lids.forEach((l) => (l.rotation.x = lerp(-1.0 + crouch * 0.25, 1.1, this.closed)));
  },
  blinkSlow() {
    this.slow = 1;
    this.blink = 0;
  },
};
