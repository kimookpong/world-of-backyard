/* สัตว์ประกอบฉากและการวางโมเดลของสัตว์หลักตามสมอง */
import * as THREE from 'three/webgpu';
import { ANT_CAMP, ANT_MILL, BRIDGE, NEST, clamp, h2, heightAt, lerp, pathX, sstep } from '../world/terrain';
import { bees, dragon, flies, jewel, lady, rhino, snail } from '../gfx/insects.js';
import { bird, mouse } from '../gfx/giants.js';
import { ANT_N, flushAnts, setAnt } from '../gfx/ants.js';
import { spider } from '../gfx/things.js';
import { UP } from '../gfx/stage.js';

export const angTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const damp = (k, dt) => 1 - Math.exp(-k * dt);

function wander(b, dt, t, sp, rad, h) {
  const d = Math.hypot(b.pos.x - h[0], b.pos.z - h[1]);
  b.yaw =
    d > rad ? angTo(b.yaw, Math.atan2(h[0] - b.pos.x, h[1] - b.pos.z), dt * 1.2) : b.yaw + Math.sin(t * 0.4 + h[0]) * 0.4 * dt;
  b.speed = lerp(b.speed, Math.sin(t * 0.23 + h[1]) > -0.35 ? sp : 0, dt * 2);
  b.pos.x += Math.sin(b.yaw) * b.speed * dt;
  b.pos.z += Math.cos(b.yaw) * b.speed * dt;
}

export const ELDER_AT = [1.5, -21.5];
snail.pos.set(ELDER_AT[0], 0, ELDER_AT[1]);
snail.yaw = 0.35;

export function updateAmbient(dt, t) {
  wander(jewel, dt, t + 9, 1.5, 5, [40, -62]);
  jewel.place(dt, t);
  snail.yaw = 0.35 + Math.sin(t * 0.09) * 0.25;
  snail.place(dt, t);
  snail.body.scale.z = 1 + 0.035 * Math.sin(t * 1.4);
  dragon.n.copy(UP);
  dragon.place(dt, t);
  dragon.wings.forEach((w) => (w.rotation.x = 0.08 - Math.sin(t * 0.9) * 0.08));
  for (const b of flies) {
    const q = t * 0.32 + b.k * 2.1,
      px = b.c[0] + Math.sin(q) * 8 + Math.sin(q * 2.7) * 2,
      pz = b.c[1] + Math.cos(q * 0.8) * 8;
    b.yaw = angTo(b.yaw, Math.atan2(px - b.pos.x, pz - b.pos.z), dt * 3);
    b.pos.set(px, heightAt(px, pz) + 9.5 + Math.sin(q * 3.1) * 2.4 + Math.sin(t * 9 + b.k) * 0.22, pz);
    b.place(dt, t);
    b.wings.forEach((w) => (w.rotation.z = w.userData.s * (0.32 + Math.sin((t + b.k) * 9.5) * 0.95)));
  }
  for (const b of bees) {
    const [x, y, z] = b.f,
      q = t * 0.8 + b.k * 2,
      r = 2.1 + Math.sin(t * 0.5 + b.k);
    b.pos.set(x + Math.cos(q) * r, y + 1.3 + Math.sin(q * 2.3) * 0.5, z + Math.sin(q) * r);
    b.yaw = Math.atan2(x - b.pos.x, z - b.pos.z);
    b.place(dt, t);
    b.wings.forEach((w) => w.rotation.set(-(0.2 + Math.sin(t * 120 + b.k) * 0.6), w.userData.s * 1.75, 0));
  }
}
export function placeMouse(brain, dt, t) {
  mouse.pos.x = brain.x;
  mouse.pos.z = brain.z;
  mouse.yaw = brain.yaw;
  mouse.speed = brain.speed;
  mouse.place(dt, t);
  const run = Math.min(1, mouse.speed / 5),
    wary = brain.state === 'freeze' ? 1 : 0;
  mouse.gait += mouse.speed * dt * 1.1;
  mouse.feet.forEach((l) => (l.rotation.x = Math.sin(mouse.gait * 1.1 + l.userData.phase) * 0.85 * run));
  mouse.body.rotation.x = (1 - run) * Math.sin(t * (wary ? 17 : 9)) * 0.014 - (1 - run) * (0.05 + wary * 0.08);
  mouse.body.position.y = 0.1 + Math.abs(Math.sin(mouse.gait * 1.1)) * 0.3 * run;
}
/** บนพื้นนกกระโดดหากินรอบรังเอง เมื่อสมองสั่งบินจึงตามตำแหน่งในอากาศ */
bird.pos.set(NEST[0], 0, NEST[1]);
bird.to.copy(bird.pos);
export function placeBird(brain, dt, t) {
  const b = bird,
    flying = brain.state !== 'ground' || brain.y > 0.4;
  b.wings.forEach((w) => {
    w.visible = flying;
    w.rotation.z = w.userData.s * (brain.state === 'dive' ? 0.75 : 0.12 + Math.sin(t * 13) * 0.62);
  });
  if (flying) {
    b.pos.x = lerp(b.pos.x, brain.x, damp(9, dt));
    b.pos.z = lerp(b.pos.z, brain.z, damp(9, dt));
    b.yaw = angTo(b.yaw, brain.yaw, damp(8, dt));
    b.to.set(b.pos.x, 0, b.pos.z);
    b.hop = 1;
    b.next = 1;
    b.g.position.set(b.pos.x, heightAt(b.pos.x, b.pos.z) + brain.y - 5, b.pos.z);
    b.g.rotation.y = b.yaw;
    b.body.position.y = 0;
    b.body.rotation.x = lerp(b.body.rotation.x, brain.state === 'dive' ? 0.75 : 0.15, damp(5, dt));
    b.head.rotation.set(0, 0, 0);
    return;
  }
  b.next -= dt;
  if (b.hop >= 1 && b.next < 0) {
    if (Math.random() < 0.45) {
      b.peck = 1;
      b.next = 1.1;
    } else {
      const an = Math.random() * 6.283;
      b.from.copy(b.pos);
      b.to
        .set(NEST[0] + Math.cos(an) * 9, 0, NEST[1] + Math.sin(an) * 9)
        .sub(b.from)
        .clampLength(0, 6)
        .add(b.from);
      b.hop = 0;
      b.next = 0.7 + Math.random() * 1.4;
    }
    b.hy = (Math.random() - 0.5) * 1.5;
    b.ht = (Math.random() - 0.5) * 0.6;
  }
  if (b.hop < 1) {
    b.hop = Math.min(1, b.hop + dt * 3.2);
    b.pos.lerpVectors(b.from, b.to, b.hop);
    b.yaw = angTo(b.yaw, Math.atan2(b.to.x - b.from.x, b.to.z - b.from.z), damp(12, dt));
  }
  b.peck = Math.max(0, b.peck - dt * 2.1);
  const pk = Math.sin(b.peck * Math.PI);
  b.g.position.set(b.pos.x, heightAt(b.pos.x, b.pos.z) + Math.sin(Math.min(1, b.hop) * Math.PI) * 2.6, b.pos.z);
  b.g.rotation.y = b.yaw;
  b.body.position.set(0, pk * -0.6, 0);
  b.body.rotation.x = pk * 0.85;
  b.head.rotation.y = angTo(b.head.rotation.y, b.hy * (1 - pk), damp(22, dt));
  b.head.rotation.z = lerp(b.head.rotation.z, b.ht * (1 - pk), damp(22, dt));
  b.head.rotation.x = pk * 0.5;
}

/* ---------- เต่าทอง ด้วง แมงมุม ---------- */
export function placeLady(brain, riding, vel, dt, t) {
  const flying = riding || brain.state === 'flee' || brain.calling;
  if (!riding) {
    lady.pos.x = brain.x;
    lady.pos.z = brain.z;
    const g = heightAt(brain.x, brain.z);
    lady.pos.y = flying ? lerp(lady.pos.y, g + 7, damp(2.2, dt)) : Math.max(g, lady.pos.y - 9 * dt);
    lady.fly = lady.pos.y > g + 0.05 ? 1 : 0;
    lady.yaw = angTo(lady.yaw, brain.yaw, damp(6, dt));
    lady.speed = 0;
  } else lady.fly = 1;
  lady.open = lerp(lady.open, lady.fly ? 1 : 0, damp(7, dt));
  lady.el.forEach((e) =>
    e.rotation.set(0.62 * lady.open, -e.userData.s * 0.78 * lady.open, e.userData.s * 0.3 * lady.open, 'YXZ'),
  );
  lady.wings.forEach((w) => {
    w.visible = lady.open > 0.15;
    w.rotation.set(-(0.12 + Math.sin(t * 88) * 0.55), w.userData.s * lerp(2.9, 1.85, lady.open), 0);
  });
  lady.place(dt, t);
  // ระแวง: หมอบต่ำ
  lady.body.position.y -= brain.state === 'wary' ? 0.28 * (1 - brain.trust) : 0;
  lady.body.rotation.x = lerp(lady.body.rotation.x, riding ? clamp(Math.hypot(vel.x, vel.z) * 0.011, 0, 0.2) : 0, damp(5, dt));
}
export function placeWalker(bug, brain, dt, t) {
  bug.pos.x = brain.x;
  bug.pos.z = brain.z;
  bug.yaw = brain.yaw;
  bug.speed = brain.speed;
  bug.place(dt, t);
}
export const placeRhino = (b, dt, t) => placeWalker(rhino, b, dt, t);
/** แมงมุม: ยกขาหน้าตั้งการ์ด ง้างแล้วผงะตัวขึ้น พุ่ง แล้วหมอบหอบตอนพลาด */
const pose = { lift: 0, tip: 0, drop: 0 };
export function placeSpider(b, dt, t) {
  placeWalker(spider, b, dt, t);
  const w = b.windup,
    tired = b.state === 'recover' || b.state === 'stagger',
    scared = b.engaged && b.morale < b.max * 0.35 && !tired ? 1 : 0,
    want = {
      lift: b.state === 'circle' ? 0.55 : b.state === 'windup' ? 0.6 + w * 0.75 : b.state === 'lunge' ? 0.25 : 0,
      tip: b.state === 'windup' ? -0.12 - w * 0.5 : b.state === 'lunge' ? 0.28 : tired ? 0.16 : b.state === 'circle' ? -0.1 : 0,
      drop: tired ? 0.42 : b.state === 'windup' ? w * 0.12 : 0,
    },
    q = damp(b.state === 'lunge' ? 30 : 10, dt);
  for (const k in pose) pose[k] = lerp(pose[k], want[k], q);
  spider.flinch = Math.max(0, (spider.flinch ?? 0) - dt * 5);
  spider.body.rotation.set(
    pose.tip - spider.flinch * 0.3,
    0,
    b.state === 'stagger' ? Math.sin(t * 10) * 0.16 : Math.sin(t * 34) * (0.02 * scared + 0.03 * w),
  );
  spider.body.position.y -= pose.drop;
  spider.body.position.z = -spider.flinch * 0.35 - w * 0.4;
  // สองคู่หน้ายกสูง คู่แรกมากกว่า
  spider.legs.forEach((l, i) => {
    if (i < 4) l.rotation.z += pose.lift * (i < 2 ? 1 : 0.4) + (i < 2 ? Math.sin(t * 5 + i * 2) * 0.12 * pose.lift : 0);
    else if (pose.drop > 0.05) l.rotation.z += pose.drop * 0.3;
  });
}

/* ---------- มด: ทุกตัวเดินไปหาจุดหมายของตัวเองด้วยความเร็วจำกัด ---------- */
const LOST = 12,
  BUILD = 18,
  MAIN = ANT_N - LOST;
const ants = Array.from({ length: ANT_N }, (_, i) => ({ x: 0, z: 0, yaw: 0, gait: i * 2, set: false, y: 0 }));
const trailHist = [];
const laneX = (z) => pathX(z) + (-2.35 + Math.sin(z * 0.3) * 0.55) * sstep(Math.abs(z + 46), 6, 13);
export const antPos = ants;
/** สะพานพร้อมใช้เมื่อมดช่างก่อสร้างเข้าที่ครบ */
export function updateAnts(brain, world, dt, t) {
  const home = brain.state === 'home',
    far = world.bridgeOpen ? -66 : ANT_CAMP[1],
    len = 4.5 - far;
  if (brain.state === 'follow') {
    const h = trailHist[0];
    if (!h || Math.hypot(h[0] - brain.x, h[1] - brain.z) > 0.3) trailHist.unshift([brain.x, brain.z]);
    if (trailHist.length > 60) trailHist.pop();
  }
  let ready = 0;
  for (let i = 0; i < ANT_N; i++) {
    const a = ants[i];
    let x,
      z,
      vmax = 6,
      bridge = -1,
      carry = 0;
    const lost = i >= MAIN && !home;
    if (lost) {
      const k = i - MAIN;
      if (brain.state === 'follow') [x, z] = trailHist[Math.min(trailHist.length - 1, k * 3)] ?? [brain.x, brain.z];
      else {
        const an = (k / LOST) * 6.283 - t * 0.62;
        x = brain.x + Math.cos(an) * ANT_MILL.r;
        z = brain.z + Math.sin(an) * ANT_MILL.r;
      }
    } else if (home && i < BUILD) {
      bridge = i;
      const row = i % 2 ? 1 : -1,
        u = (Math.floor(i / 2) + 0.5) / (BUILD / 2);
      x = BRIDGE.x + row * 0.78;
      z = lerp(BRIDGE.z0, BRIDGE.z1, u);
      vmax = 9;
    } else {
      const back = i % 3 === 0,
        s = ((((i / ANT_N) * len + (back ? -1 : 1) * t * 1.7) % len) + len) % len;
      z = 4.5 - s;
      x = laneX(z) + (back ? -1.25 : 0) + sstep(Math.abs(z + 46), 13, 6) * 0.6;
      carry = !back && i % 3 !== 2 ? 0.62 + 0.4 * h2(i, 3) : 0;
      if (a.set && Math.hypot(x - a.x, z - a.z) > len * 0.7) a.set = false; // วนกลับต้นขบวน
      vmax = 7;
    }
    if (!a.set) Object.assign(a, { x, z, set: true });
    const dx = x - a.x,
      dz = z - a.z,
      d = Math.hypot(dx, dz),
      s = Math.min(d, vmax * dt);
    if (d > 0.002) {
      a.x += (dx / d) * s;
      a.z += (dz / d) * s;
      a.yaw = angTo(a.yaw, Math.atan2(dx, dz), damp(10, dt));
    }
    a.gait += (s / Math.max(dt, 1e-3)) * dt * 8.8;
    const placed = bridge >= 0 && d < 0.4;
    if (placed) {
      ready++;
      a.yaw = angTo(a.yaw, bridge % 4 < 2 ? 0 : Math.PI, damp(6, dt));
      a.gait += Math.sin(t * 3 + i) * 0.01;
    }
    const deck = world.deck(a.z);
    const y =
      bridge >= 0
        ? Math.max(heightAt(a.x, a.z), deck - 0.95)
        : world.bridgeOpen && Math.abs(a.z + 46) < 9
          ? Math.max(heightAt(a.x, a.z), a.z < BRIDGE.z0 && a.z > BRIDGE.z1 ? deck : -99)
          : heightAt(a.x, a.z);
    a.y = lerp(a.y || y, y, damp(14, dt));
    setAnt(i, a.x, a.y, a.z, a.yaw, a.gait, carry, bridge >= 0 ? 1.5 : 1.18, bridge >= 0 ? 0.001 : 0);
  }
  flushAnts();
  return home && ready >= BUILD;
}
export const tmpV = new THREE.Vector3();
