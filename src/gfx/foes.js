/* กระสุนพระอินทร์ และเอฟเฟกต์ตอนต่อสู้: ละอองตอนโดน และดาววนตอนมึน */
import * as THREE from 'three/webgpu';
import { color, mix, positionGeometry, smoothstep, uv, vertexColor } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROLLER_HOME, heightAt, lerp } from '../world/terrain';
import { NORMAL, ball, chitin, limb, part, phy, scene, shadowed } from './stage.js';
import { EYE, antennae } from './insects.js';

const damp = (k, dt) => 1 - Math.exp(-k * dt);

/* ---------- กระสุนพระอินทร์ ----------
   ลำตัวเป็นโซ่เกราะ 11 ชิ้นวางตามเส้นโค้งเดียว โค้งมากขึ้นจนปลายบรรจบกันก็กลายเป็นลูกกลม */
const N = 11,
  STEP = 0.47,
  FULL = (Math.PI * 2 * 0.95) / (N * STEP), // ความโค้งเมื่อม้วนสนิท
  WIDE = 1.68,
  TALL = 0.92,
  OUT = 1 / FULL + TALL, // รัศมีลูกกลม
  FEET = 0.42;
function plate() {
  const g = new THREE.PlaneGeometry(1, 1, 26, 8),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) * Math.PI * 1.12,
      v = p.getY(i) + 0.5, // 0 = ขอบหน้า 1 = ขอบหลังที่เกยทับชิ้นถัดไป
      bulge = 0.93 + 0.09 * Math.sin(v * 2.6),
      lip = v > 0.9 ? 0.02 : 0;
    p.setXYZ(i, Math.sin(a) * WIDE * bulge, Math.cos(a) * (TALL * bulge + lip), STEP * (0.75 - v * 1.6));
  }
  g.computeVertexNormals();
  return g;
}
const shellM = phy({ roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.4, side: THREE.DoubleSide });
{
  // หลังเข้ม สีข้างอมทอง ขอบท้ายเป็นแถบครีม
  const v = uv().y,
    side = smoothstep(0.15, 0.95, positionGeometry.y);
  shellM.colorNode = mix(
    mix(color('#c9853c'), color('#5a2a14'), side),
    color('#f1d49a'),
    smoothstep(0.86, 0.93, v).mul(mix(0.95, 0.5, side)),
  ).mul(mix(0.55, 1, smoothstep(0.02, 0.35, v)));
}
export const roller = (() => {
  const g = new THREE.Group(),
    spin = new THREE.Group(),
    plates = shadowed(new THREE.InstancedMesh(plate(), shellM, N)),
    legs = shadowed(
      new THREE.InstancedMesh(
        part(
          limb(
            [
              [0, 0, 0],
              [0.3, 0.02, 0],
              [0.5, -0.42, 0],
            ],
            0.085,
            0.04,
            3,
            6,
          ),
          '#8a5a30',
        ),
        chitin({ roughness: 0.4 }),
        N * 2,
      ),
    ),
    H = [part(ball(20, 14), '#4a2412', { p: [0, 0.2, 0.18], s: [0.78, 0.55, 0.42] })];
  for (const s of [1, -1])
    H.push(
      part(ball(16, 12), EYE, { p: [0.44 * s, 0.3, 0.46], s: [0.21, 0.23, 0.17] }),
      part(ball(8, 6), '#fff8e8', { p: [0.4 * s, 0.39, 0.61], s: [0.06, 0.06, 0.04] }),
      part(ball(10, 8), '#e0905a', { p: [0.56 * s, 0.04, 0.42], s: [0.12, 0.07, 0.07] }),
    );
  H.push(...antennae([0.24, 0.38, 0.42], 0.6, '#8a5a30', 0.05));
  const head = shadowed(new THREE.Mesh(mergeGeometries(H), chitin({ roughness: 0.28 })));
  plates.frustumCulled = legs.frustumCulled = false;
  spin.add(plates, legs, head);
  g.add(spin);
  scene.add(g);
  const pos = new THREE.Vector3(ROLLER_HOME[0], heightAt(...ROLLER_HOME), ROLLER_HOME[1]);
  return { g, spin, plates, legs, head, pos, yaw: 0, curl: 0, turn: 0, gait: 0, flinch: 0, OUT };
})();
const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  EU = new THREE.Euler(0, 0, 0, 'YXZ'),
  PV = new THREE.Vector3(),
  SV = new THREE.Vector3(),
  UPN = new THREE.Vector3();
export function placeRoller(b, dt, t) {
  const r = roller;
  r.pos.set(b.x, heightAt(b.x, b.z), b.z);
  r.g.visible = b.state !== 'gone';
  if (!r.g.visible) return;
  r.curl += ((b.curled ? 1 : 0) - r.curl) * damp(b.curled ? 13 : 7, dt);
  r.yaw += Math.atan2(Math.sin(b.yaw - r.yaw), Math.cos(b.yaw - r.yaw)) * damp(12, dt);
  r.flinch = Math.max(0, r.flinch - dt * 5);
  const c = r.curl,
    dizzy = b.state === 'dizzy',
    w = b.windup,
    moving = b.state === 'roll' || b.state === 'leave';
  if (moving) r.turn += (b.speed * dt) / OUT;
  else {
    // ก่อนพุ่งโยกถอยหลังและสั่น พอหยุดแล้วหมุนกลับให้เท้าลงพื้น
    const base = Math.round(r.turn / (Math.PI * 2)) * Math.PI * 2;
    r.turn += (base - w * 0.9 + Math.sin(t * 46) * 0.07 * w - r.turn) * damp(b.state === 'windup' ? 9 : 6, dt);
  }
  r.g.position.copy(r.pos);
  r.g.position.y += moving ? Math.abs(Math.sin(r.turn * 1.5)) * 0.22 : 0;
  r.g.rotation.set(0, r.yaw, 0);
  if (!b.curled) {
    // เอียงตามพื้น
    NORMAL(b.x, b.z, UPN);
    Q.setFromUnitVectors(PV.set(0, 1, 0), UPN);
    r.g.quaternion.premultiply(Q);
  }
  r.spin.position.y = OUT;
  r.spin.position.z = -r.flinch * 0.25 - w * 0.35;
  r.spin.rotation.set(r.turn, 0, dizzy ? Math.sin(t * 9) * 0.12 : 0);
  r.gait += b.speed * dt * 5;
  const k = Math.max(0.001, c * FULL),
    top = lerp(FEET - OUT, 1 / FULL, c),
    // มึนแล้วตัวแอ่นหน้าหงาย
    sway = dizzy ? 0.1 : 0;
  const at = (s, i) => {
    const a = k * s;
    PV.set(Math.sin(t * 7 + i * 0.5) * sway * (1 - c), top + (Math.cos(a) - 1) / k, Math.sin(a) / k);
    return a;
  };
  for (let i = 0; i < N; i++) {
    const s = ((N - 1) / 2 - i) * STEP,
      e = Math.abs(i - (N - 1) / 2) / ((N - 1) / 2),
      size = lerp(1 - 0.34 * e ** 3, 1 - 0.12 * e ** 3, c),
      a = at(s, i);
    r.plates.setMatrixAt(i, M.compose(PV, Q.setFromEuler(EU.set(a, 0, 0)), SV.set(size, size, lerp(1, 1.62, c))));
    for (const [j, sd] of [1, -1].entries()) {
      const q = r.gait - i * 0.75 + j * Math.PI,
        go = Math.min(1, b.speed),
        x = PV.x;
      PV.x = x + sd * WIDE * 0.62 * size;
      EU.set(0, (sd > 0 ? 0 : Math.PI) + Math.sin(q) * 0.45 * go * sd, Math.max(0, Math.cos(q)) * 0.4 * go);
      const y = PV.y;
      PV.y += 0.1;
      SV.setScalar(Math.max(0.001, (1 - c * 1.6) * 0.95));
      r.legs.setMatrixAt(i * 2 + j, M.compose(PV, Q.setFromEuler(EU), SV));
      PV.y = y;
      PV.x = x;
    }
  }
  const a = at(((N - 1) / 2) * STEP + STEP * 0.55, 0);
  r.head.position.copy(PV);
  r.head.rotation.set(a - (dizzy ? 0.25 : 0), dizzy ? Math.sin(t * 5) * 0.35 : 0, 0);
  r.head.scale.setScalar(lerp(1, 0.55, c));
  r.plates.instanceMatrix.needsUpdate = r.legs.instanceMatrix.needsUpdate = true;
}

/* ---------- ละอองตอนโดน ---------- */
const BITS = 48,
  bitM = new THREE.MeshBasicNodeMaterial({ fog: false });
export const bits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), bitM, BITS);
const B = Array.from({ length: BITS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 0 }));
bits.frustumCulled = false;
bits.visible = false;
bits.setColorAt(0, new THREE.Color('#fff'));
scene.add(bits);
let next = 0;
const tint = new THREE.Color();
/** col: สีของละออง power: แรงที่กระเด็น */
export function burst(x, y, z, col, n = 10, power = 6) {
  tint.set(col);
  for (let i = 0; i < n; i++) {
    const b = B[next],
      a = Math.random() * 6.283,
      up = Math.random();
    b.p.set(x, y, z);
    b.v.set(Math.sin(a) * power * (0.4 + Math.random()), power * (0.3 + up), Math.cos(a) * power * (0.4 + Math.random()));
    b.life = 1;
    b.s = 0.05 + Math.random() * 0.08;
    bits.setColorAt(next, tint);
    next = (next + 1) % BITS;
  }
  bits.instanceColor.needsUpdate = true;
  bits.visible = true;
}

/* ---------- ดาววนเหนือหัวตอนมึน = ช่องให้สวน ---------- */
const starM = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide });
starM.colorNode = vertexColor().mul(1.6);
export const stars = (() => {
  const S = new THREE.Shape(),
    G = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.11 : 0.25,
      a = (i / 10) * Math.PI * 2;
    S[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    G.push(part(new THREE.ShapeGeometry(S), '#ffd84a', { p: [Math.sin(a) * 1.05, 0, Math.cos(a) * 1.05], r: [0, a, 0] }));
  }
  const m = new THREE.Mesh(mergeGeometries(G), starM);
  m.visible = false;
  scene.add(m);
  return m;
})();
/** at = จุดเหนือหัวของตัวที่มึนอยู่ หรือ null */
export function updateFx(dt, t, at) {
  stars.visible = at !== null;
  if (at) {
    stars.position.set(...at);
    stars.rotation.set(Math.sin(t * 3) * 0.12, t * 3.4, 0);
  }
  if (!bits.visible) return;
  let live = 0;
  B.forEach((b, i) => {
    if (b.life > 0) {
      live++;
      b.life -= dt * 2.4;
      b.v.y -= 20 * dt;
      b.p.addScaledVector(b.v, dt);
    }
    const s = b.s * Math.max(0, b.life);
    bits.setMatrixAt(i, M.makeScale(s, s, s).setPosition(b.p));
  });
  bits.instanceMatrix.needsUpdate = true;
  bits.visible = live > 0;
}
