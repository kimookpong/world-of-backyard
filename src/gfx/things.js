/* ของที่ผู้เล่นใช้ เก็บ หรือเปลี่ยนสภาพได้ */
import * as THREE from 'three/webgpu';
import {
  Fn,
  color,
  cos,
  float,
  fract,
  hash,
  instanceIndex,
  length,
  mix,
  mx_noise_float,
  positionGeometry,
  positionLocal,
  sin,
  smoothstep,
  time,
  uniform,
  uv,
  varying,
  vec3,
  vertexColor,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BELL,
  HOLES,
  MARBLES,
  NEST,
  NECTAR,
  PERCHES,
  POT,
  RESOURCES,
  SHARDS,
  SPIDER_DEN,
  SPRINGS,
  heightAt,
} from '../world/terrain';
import { U, backlit, ball, clearness, leafGeo, limb, fades, part, phy, scene, shadowed, std } from './stage.js';
import { Bug, legSet } from './insects.js';
import { fur } from './giants.js';

const at = (o, x, z, y = 0) => {
  o.position.set(x, heightAt(x, z) + y, z);
  scene.add(o);
  return o;
};
const plain = std({ roughness: 0.7, side: THREE.DoubleSide });
plain.colorNode = vertexColor();
fades(plain);
const leafy = std({ roughness: 0.6, side: THREE.DoubleSide });
fades(leafy);
leafy.colorNode = vertexColor().mul(mix(1, 0.72, smoothstep(0.7, 1, sin(uv().y.mul(50).sub(uv().x.sub(0.5).abs().mul(22))))));
leafy.emissiveNode = vertexColor().mul(U.sunC).mul(U.sunI).mul(backlit(1.8)).mul(0.04);
/** วงแสงอ่อนบอกว่าของชิ้นนี้หยิบได้ */
const haloM = new THREE.SpriteNodeMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  fog: false,
});
{
  const d = length(uv().sub(0.5));
  haloM.colorNode = color('#ffd98a')
    .mul(smoothstep(0.5, 0.05, d).pow(2))
    .mul(sin(time.mul(2.2)).mul(0.12).add(0.15));
}
export const halo = (o, y, s) => {
  const h = new THREE.Sprite(haloM);
  h.position.y = y;
  h.scale.setScalar(s);
  o.add(h);
  return o;
};

/** ก้อนใยห่อของที่ศัตรูทิ้งไว้ */
export function lootBall() {
  const g = new THREE.Group(),
    G = [part(ball(18, 14), '#efe6d2', { p: [0, 0.55, 0], s: [0.62, 0.52, 0.62] })];
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    G.push(
      part(new THREE.TorusGeometry(0.62, 0.035, 5, 26), i % 2 ? '#fffaf0' : '#d8c8a4', {
        p: [0, 0.55, 0],
        r: [a, a * 1.7, 0],
        s: [1, 0.86, 1],
      }),
    );
  }
  g.add(shadowed(new THREE.Mesh(mergeGeometries(G), plain)));
  halo(g, 0.8, 4.5);
  g.visible = false;
  return g;
}

/* ---------- วัสดุและอาหาร ---------- */
const berryM = phy({ roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15 });
berryM.colorNode = mix(
  color('#8f1220'),
  color('#e8443a'),
  smoothstep(-0.6, 0.8, positionGeometry.y).add(mx_noise_float(positionGeometry.mul(5)).mul(0.15)),
);
fades(berryM);
const dewM = phy({ roughness: 0.02, transparent: true, opacity: 0.4, envMapIntensity: 2.4, clearcoat: 1, depthWrite: false });
dewM.colorNode = color('#d6f0f4');
dewM.emissiveNode = U.glow.mul(U.sunI).mul(backlit(5)).mul(0.1);
const resinM = phy({ roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.86, depthWrite: false });
resinM.colorNode = color('#c8741a');
resinM.opacityNode = clearness().mul(0.86);
resinM.emissiveNode = color('#ff9a22').mul(U.sunI).mul(backlit(1.3)).mul(0.07);
const petalG = leafGeo(
  2.0,
  0.85,
  10,
  (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.93 + 0.03, 0.62)), 0.8),
  (t, s) => 0.2 + 0.4 * t * t - 0.2 * s * t,
  0.08,
);
const scrap = leafGeo(
  2.4,
  1.05,
  12,
  (t) => Math.pow(Math.sin(Math.PI * (t * 0.92 + 0.04)), 0.6),
  (t, s) => 0.15 + 0.35 * Math.sin(t * 3) + 0.1 * s,
  0.2,
);
const straw = leafGeo(
  3.6,
  0.09,
  8,
  () => 1,
  (t) => 0.25 + 0.4 * Math.sin(t * 3),
  0.4,
);
const make = {
  berry: () => {
    const o = new THREE.Group(),
      b = shadowed(new THREE.Mesh(ball(24, 18), berryM));
    b.scale.setScalar(0.62);
    b.position.y = 0.58;
    const s = shadowed(
      new THREE.Mesh(
        limb(
          [
            [0, 1.1, 0],
            [0.12, 1.6, 0],
            [0.4, 1.95, 0.1],
          ],
          0.05,
          0.03,
          4,
          5,
        ),
        plain,
      ),
    );
    s.geometry = part(s.geometry, '#5c6a24');
    o.add(b, s);
    return o;
  },
  dew: () => {
    const o = new THREE.Group(),
      l = shadowed(new THREE.Mesh(part(scrap, '#6f9a2c', { s: 1.25, p: [0, 0, -1.4] }), leafy)),
      d = new THREE.Mesh(ball(24, 18), dewM);
    d.scale.set(0.62, 0.5, 0.62);
    d.position.y = 0.75;
    o.add(l, d);
    return o;
  },
  fiber: () => {
    const L = [];
    for (let i = 0; i < 7; i++)
      L.push(part(straw, i % 2 ? '#d9b763' : '#b88e3e', { r: [0.05 * i, i * 0.35 - 1, 0], p: [0, 0.05 * i, -1.6] }));
    return new THREE.Group().add(shadowed(new THREE.Mesh(mergeGeometries(L), plain)));
  },
  thorn: () => {
    const L = [
      part(
        limb(
          [
            [-1.4, 0.2, 0],
            [0, 0.5, 0.2],
            [1.5, 0.3, 0],
          ],
          0.13,
          0.09,
          5,
          6,
        ),
        '#6a4a2c',
      ),
    ];
    for (let i = 0; i < 5; i++)
      L.push(
        part(new THREE.ConeGeometry(0.1, 0.75, 7), '#c0502e', {
          p: [-1 + i * 0.5, 0.75, 0.1],
          r: [0.3 * (i % 2 ? 1 : -1), 0, 0.15],
        }),
      );
    return new THREE.Group().add(shadowed(new THREE.Mesh(mergeGeometries(L), plain)));
  },
  resin: () => {
    const o = new THREE.Group();
    for (const [x, y, z, s] of [
      [0, 0.32, 0, 0.45],
      [0.5, 0.2, 0.2, 0.28],
      [-0.35, 0.18, 0.35, 0.24],
    ]) {
      const b = shadowed(new THREE.Mesh(ball(18, 12), resinM));
      b.position.set(x, y, z);
      b.scale.set(s, s * 0.85, s);
      o.add(b);
    }
    return o;
  },
  petal: () => {
    const p = shadowed(new THREE.Mesh(part(petalG, '#fff3dc', { p: [0, 0, -1] }), leafy));
    return new THREE.Group().add(p);
  },
  leaf: () =>
    new THREE.Group().add(
      shadowed(
        new THREE.Mesh(
          mergeGeometries([
            part(scrap, '#8a9a34', { p: [0, 0, -1.2] }),
            part(scrap, '#a8752c', { p: [0.4, 0.12, -1], r: [0, 0.9, 0.1] }),
          ]),
          leafy,
        ),
      ),
    ),
};
export const resources = RESOURCES.map((r) => {
  const o = halo(make[r.kind](), 0.7, 3.4);
  o.rotation.y = r.id * 1.7;
  return at(o, r.x, r.z, 0.04);
});

/* ---------- ดอกน้ำหวาน ---------- */
export const nectars = [];
{
  const L = [],
    pet = leafGeo(
      1.5,
      0.75,
      8,
      (t) => Math.pow(Math.sin(Math.PI * (t * 0.86 + 0.07)), 0.6),
      (t) => 0.9 * t * t,
      0.15,
    );
  for (let i = 0; i < 6; i++)
    L.push(part(pet.clone().rotateY((i * Math.PI) / 3), i % 2 ? '#8f5cd6' : '#b184ec', { p: [0, 1.1, 0] }));
  L.push(
    part(
      limb(
        [
          [0, 0, 0],
          [0.05, 0.6, 0],
          [0, 1.15, 0],
        ],
        0.13,
        0.1,
        4,
        6,
      ),
      '#5d8a2a',
    ),
  );
  const geo = mergeGeometries(L),
    drop = new THREE.Mesh(ball(18, 12), resinM);
  for (const [x, z] of NECTAR) {
    const o = new THREE.Group();
    o.add(shadowed(new THREE.Mesh(geo, leafy)));
    const d = drop.clone();
    d.scale.setScalar(0.36);
    d.position.y = 1.5;
    o.add(d);
    halo(o, 1.6, 4);
    nectars.push(at(o, x, z));
  }
}
/** ใบไม้กลางแดดที่เต่าทองชอบเกาะ */
for (const [x, z] of PERCHES) at(shadowed(new THREE.Mesh(part(scrap, '#7fa334', { s: 2.6, p: [0, 0, -3] }), leafy)), x, z, 0.1);

/* ---------- ลูกแก้ว ---------- */
export const marbles = MARBLES.map((k) => {
  const m = phy({ roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 2.2, transparent: true, opacity: 0.72 }),
    p = positionGeometry;
  const swirl = smoothstep(
    0.1,
    0.45,
    sin(
      p.y
        .mul(5)
        .add(p.x.mul(4))
        .add(mx_noise_float(p.mul(1.6)).mul(3)),
    ),
  );
  m.colorNode = mix(color(k.hue), color('#f6fbff'), swirl.mul(0.65));
  m.emissiveNode = color(k.hue).mul(U.sunI.mul(backlit(1.4)).mul(0.16).add(0.1));
  const o = new THREE.Mesh(ball(32, 24).scale(0.78, 0.78, 0.78), m);
  o.position.set(k.x, k.y, k.z);
  o.castShadow = true;
  scene.add(o);
  return halo(o, 0, 5);
});

/* ---------- หญ้าสปริง ---------- */
export const springs = SPRINGS.map((s) => {
  const N = 14,
    g = new THREE.PlaneGeometry(1, 1, 2, N),
    m = std({ side: THREE.DoubleSide, roughness: 0.45 });
  m.colorNode = mix(color('#3f7a14'), color('#e9d24a'), uv().y).mul(mix(1.35, 1, smoothstep(0, 0.16, uv().x.sub(0.5).abs())));
  m.emissiveNode = color('#ffe04a')
    .mul(uv().y)
    .mul(U.sunI.mul(backlit(1.6)).mul(0.07).add(0.05));
  fades(m);
  const o = shadowed(new THREE.Mesh(g, m)),
    base = heightAt(s.x, s.z),
    p = g.attributes.position;
  o.position.set(s.x, base, s.z);
  o.frustumCulled = false;
  scene.add(o);
  const S = {
    ...s,
    o,
    bend: 0.16,
    target: 0.16,
    vel: 0,
    tip: new THREE.Vector3(),
    /** จุดบนใบที่ระยะ t (0 โคน, 1 ปลาย) */
    point(t, out = new THREE.Vector3()) {
      const a = S.bend * t * t * 1.9,
        r = s.h * t;
      const fwd = Math.sin(a) * r * 0.86,
        up = Math.cos(a * 0.9) * r;
      return out.set(s.x + Math.sin(s.yaw) * fwd, base + up, s.z + Math.cos(s.yaw) * fwd);
    },
    update(dt) {
      S.vel += (S.target - S.bend) * 130 * dt;
      S.vel *= Math.exp(-5.5 * dt);
      S.bend += S.vel * dt;
      const c = Math.cos(s.yaw),
        n = Math.sin(s.yaw),
        v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        const j = Math.floor(i / 3),
          t = 1 - j / N,
          side = (i % 3) - 1,
          w = 0.62 * Math.pow(1 - t, 0.55) + 0.05;
        S.point(t, v);
        p.setXYZ(i, v.x - s.x + side * w * c, v.y - base + (side ? 0 : -0.16), v.z - s.z - side * w * n);
      }
      p.needsUpdate = true;
      if (Math.abs(S.vel) > 0.01 || !S.done) {
        g.computeVertexNormals();
        S.done = true;
      }
      S.point(0.93, S.tip);
    },
  };
  S.update(0.016);
  return S;
});

/* ---------- เส้นกลิ่นน้ำหวาน ---------- */
export const SCENT_MAX = 160;
const scentM = phy({ roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.85 });
scentM.colorNode = color('#ffb52e');
scentM.emissiveNode = color('#ffa31a').mul(
  sin(time.mul(3).add(varying(hash(instanceIndex)).mul(20)))
    .mul(0.15)
    .add(0.5),
);
export const scentMesh = new THREE.InstancedMesh(ball(12, 8), scentM, SCENT_MAX);
scentMesh.frustumCulled = false;
scentMesh.count = 0;
scene.add(scentMesh);

/* ---------- จุดแสงและวงแรงสั่น ---------- */
const spotM = new THREE.SpriteNodeMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  fog: false,
});
spotM.colorNode = color('#ffcf6a')
  .mul(smoothstep(0.5, 0, length(uv().sub(0.5))).pow(2))
  .mul(2.4);
export const lightSpot = new THREE.Sprite(spotM);
lightSpot.scale.setScalar(4);
lightSpot.visible = false;
scene.add(lightSpot);
const RING = 8;
export const rings = Array.from({ length: RING }, () => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    o = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), m);
  m.color.set('#ffe9b0');
  m.opacity = 0;
  o.visible = false;
  scene.add(o);
  return { o, m, t: 1, r: 1 };
});
let ringI = 0;
export function showRing(x, y, z, r) {
  const k = rings[ringI++ % RING];
  k.t = 0;
  k.r = r;
  k.o.position.set(x, y + 0.25, z);
  k.o.visible = true;
}
export function updateRings(dt) {
  for (const k of rings) {
    if (!k.o.visible) continue;
    k.t += dt * 1.5;
    k.o.scale.setScalar(Math.max(0.01, k.r * (1 - (1 - k.t) ** 3)));
    k.m.opacity = Math.max(0, 0.32 * (1 - k.t));
    if (k.t >= 1) k.o.visible = false;
  }
}

/* ---------- เศษกระถางขวางปาก + กระดิ่ง ---------- */
const clay = std({ roughness: 0.86, side: THREE.DoubleSide });
clay.colorNode = mix(color('#8d4524'), color('#c8754a'), mx_noise_float(positionGeometry.mul(0.5)).mul(0.5).add(0.5));
fades(clay);
export const shards = SHARDS.map(([x, z], i) => {
  const sh = new THREE.Shape(
    [
      [-3.9, 0],
      [3.7, 0],
      [3.2, 5.5],
      [1.4, 9.4 - i * 0.7],
      [-0.6, 7.6],
      [-2.6, 8.9 + (i % 2)],
      [-3.6, 4],
    ].map((a) => new THREE.Vector2(...a)),
  );
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.9, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }),
    p = g.attributes.position;
  for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) - p.getX(k) ** 2 * 0.055);
  g.computeVertexNormals();
  const o = at(shadowed(new THREE.Mesh(g, clay)), x, z, -0.5);
  o.rotation.order = 'YXZ';
  o.rotation.y = POT.yaw + (i - 1) * 0.16;
  return { o, fall: 0, dir: 1, falling: false };
});
const gold = phy({ roughness: 0.2, metalness: 1, clearcoat: 0.4, envMapIntensity: 1.7 });
gold.colorNode = mix(color('#f3bf49'), color('#1a0f04'), smoothstep(0.11, 0.07, positionGeometry.y.add(0.1).abs()).mul(0.65));
gold.emissiveNode = color('#ffb52e').mul(0.06);
export const bell = new THREE.Group();
{
  const b = shadowed(new THREE.Mesh(ball(36, 26).scale(1.25, 1.25, 1.25), gold)),
    loop = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 8, 18), gold));
  loop.position.y = 1.45;
  const strap = shadowed(
    new THREE.Mesh(
      part(
        limb(
          [
            [0, 1.5, 0],
            [1.6, 0.9, 0.7],
            [3, 0.15, 0.4],
            [4.4, 0.14, 1.6],
          ],
          0.24,
          0.2,
          6,
          6,
        ),
        '#c22a1c',
      ),
      plain,
    ),
  );
  bell.add(b, loop, strap);
  halo(bell, 0.4, 7);
  at(bell, ...BELL, 1.2);
}
/** ลำแสงจากรอยแตกบนกระถาง ตกลงบนกระดิ่ง */
const beamM = new THREE.MeshBasicNodeMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  fog: false,
});
beamM.colorNode = U.glow
  .mul(smoothstep(0, 0.5, uv().y))
  .mul(smoothstep(0, 0.35, uv().x))
  .mul(smoothstep(1, 0.65, uv().x))
  .mul(0.16);
const beam = new THREE.Group();
for (let i = 0; i < 3; i++) {
  const q = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 22), beamM);
  q.rotation.y = (i * Math.PI) / 3;
  beam.add(q);
}
at(beam, ...BELL, 10.5);

/* ---------- ที่พักใบไม้ ---------- */
export const camp = new THREE.Group();
{
  const big = leafGeo(
      6.4,
      2.5,
      16,
      (t) => Math.pow(Math.sin(Math.PI * (t * 0.9 + 0.05)), 0.55),
      (t, s) => 0.6 * Math.sin(t * Math.PI) - 0.25 * s * s,
      0,
    ),
    L = [];
  for (const s of [1, -1]) L.push(part(big, s > 0 ? '#6f8f2c' : '#93752a', { r: [0, 0, s * 0.95], p: [s * 1.15, 1.55, -3.1] }));
  const f = [
    part(
      limb(
        [
          [0, 0, -3.1],
          [0, 3.1, -2.9],
        ],
        0.12,
        0.09,
        4,
        6,
      ),
      '#7a5a34',
    ),
    part(
      limb(
        [
          [0, 0, 2.6],
          [0, 3.1, 2.6],
        ],
        0.12,
        0.09,
        4,
        6,
      ),
      '#7a5a34',
    ),
    part(
      limb(
        [
          [0, 3.05, -3.2],
          [0, 3.05, 3],
        ],
        0.09,
        0.08,
        4,
        6,
      ),
      '#8a6a3c',
    ),
    part(straw, '#d9b763', { s: [9, 1, 1.1], p: [0, 0.02, -2] }),
  ];
  camp.add(shadowed(new THREE.Mesh(mergeGeometries(L), leafy)), shadowed(new THREE.Mesh(mergeGeometries(f), plain)));
  const glowM = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  glowM.colorNode = spotM.colorNode.mul(U.night);
  const glow = new THREE.Sprite(glowM);
  glow.position.set(0, 2.1, 2.4);
  glow.scale.setScalar(1.6);
  camp.add(glow);
  camp.visible = false;
  scene.add(camp);
}

/* ---------- ประตูอาณาจักรและธงใบไม้ ---------- */
export const flags = [];
{
  const post = (x, z, h) =>
      part(
        limb(
          [
            [x, heightAt(x, z) - 0.4, z],
            [x + 0.2, heightAt(x, z) + h * 0.5, z],
            [x, heightAt(x, z) + h, z],
          ],
          0.22,
          0.13,
          6,
          7,
        ),
        '#7a5a38',
      ),
    L = [],
    z = -12.5;
  const y = Math.max(heightAt(-4.6, z), heightAt(4.2, z)) + 7.4;
  L.push(
    post(-4.6, z, y - heightAt(-4.6, z) + 0.8),
    post(4.2, z, y - heightAt(4.2, z) + 0.8),
    part(
      limb(
        [
          [-5.6, y - 0.2, z],
          [-0.2, y + 0.9, z],
          [5.2, y - 0.3, z],
        ],
        0.17,
        0.14,
        8,
        7,
      ),
      '#8a6a40',
    ),
  );
  scene.add(shadowed(new THREE.Mesh(mergeGeometries(L), plain)));
  const fl = leafGeo(
      1.7,
      0.55,
      8,
      (t) => Math.pow(1 - t, 0.7) + 0.02,
      () => 0,
      0.05,
    ).rotateX(Math.PI / 2),
    fm = std({ side: THREE.DoubleSide, roughness: 0.6 });
  fades(fm);
  fm.colorNode = vertexColor();
  fm.emissiveNode = vertexColor().mul(U.sunC).mul(U.sunI).mul(backlit(1.4)).mul(0.07);
  fm.positionNode = positionLocal.add(
    vec3(
      0,
      0,
      sin(time.mul(2).add(positionLocal.x.mul(1.3)))
        .mul(uv().y)
        .mul(0.22),
    ),
  );
  const F = [],
    cols = ['#d8452e', '#f0b32e', '#5f9a34', '#e88aa8'];
  for (let i = 0; i < 9; i++) {
    const u = i / 8,
      x = -4.4 + u * 8.4;
    F.push(part(fl, cols[i % 4], { p: [x, y + 0.35 - Math.pow(u - 0.5, 2) * 4, z + 0.18] }));
  }
  const flagsM = shadowed(new THREE.Mesh(mergeGeometries(F), fm));
  scene.add(flagsM);
  flags.push(flagsM);
  // โคมเมล็ดหญ้าสองข้างทาง สว่างตอนกลางคืน
  const seed = new THREE.MeshStandardNodeMaterial({ roughness: 0.5 });
  fades(seed);
  seed.colorNode = color('#ffcf7a');
  seed.emissiveNode = color('#ff9f2e').mul(mix(0.15, 3.2, U.night));
  const P = [],
    S = [];
  for (const [x, zz] of [
    [-3.4, -21],
    [2.2, -27],
    [-13.2, -30],
    [-4.4, -37],
  ]) {
    const h = heightAt(x, zz);
    P.push(
      part(
        limb(
          [
            [x, h - 0.3, zz],
            [x, h + 3.4, zz],
            [x + 0.9, h + 4.0, zz],
          ],
          0.1,
          0.06,
          6,
          5,
        ),
        '#7a5a38',
      ),
    );
    S.push(
      ball(16, 12)
        .scale(0.42, 0.55, 0.42)
        .translate(x + 0.9, h + 3.4, zz),
    );
  }
  scene.add(shadowed(new THREE.Mesh(mergeGeometries(P), plain)), new THREE.Mesh(mergeGeometries(S), seed));
}

/* ---------- แมงมุมหมาป่า ---------- */
export const spider = (() => {
  const eyeM = phy({ roughness: 0.05, clearcoat: 1 });
  eyeM.colorNode = color('#0b0808');
  eyeM.emissiveNode = color('#9fe8c8').mul(U.night).mul(0.022);
  const E = [];
  for (const s of [1, -1]) {
    E.push(
      ball(12, 10)
        .scale(0.2, 0.2, 0.16)
        .translate(0.22 * s, 0.42, 1.36),
    );
    E.push(
      ball(10, 8)
        .scale(0.1, 0.1, 0.08)
        .translate(0.46 * s, 0.4, 1.2),
      ball(8, 6)
        .scale(0.08, 0.08, 0.06)
        .translate(0.16 * s, 0.12, 1.46),
    );
  }
  const hips = [
    [0.55, 0, 0.75, -0.75],
    [0.62, 0, 0.3, -0.25],
    [0.62, 0, -0.15, 0.3],
    [0.52, 0, -0.55, 0.85],
  ];
  const b = new Bug({
    id: 'spider',
    parts: [new THREE.Mesh(mergeGeometries(E), eyeM)],
    h: 1.05,
    scale: 1.7,
    at: [SPIDER_DEN[0], 0, SPIDER_DEN[1]],
    legs: legSet(2.5, 1.15, 1.15, 0.13, '#4a3626', hips),
  });
  const coat = (a, c) => (p) =>
    mix(
      color(a),
      color(c),
      smoothstep(0.05, 0.3, p.x.abs())
        .mul(smoothstep(0.9, 0.5, p.x.abs()))
        .mul(0.7)
        .add(mx_noise_float(p.mul(4)).mul(0.2)),
    );
  b.body.add(
    fur(ball(26, 18).scale(0.78, 0.6, 0.95).translate(0, 0.12, 0.45), {
      len: 0.14,
      dens: 13,
      shells: 8,
      col: coat('#3a2a1e', '#a88a62'),
    }),
    fur(ball(28, 20).scale(0.95, 0.82, 1.25).translate(0, 0.25, -1.5), {
      len: 0.2,
      dens: 11,
      shells: 8,
      col: coat('#4a3524', '#b89a6e'),
    }),
  );
  return b;
})();

/* ---------- รังนก ขนนก และโพรงหนู ---------- */
export const feather = new THREE.Group();
{
  const L = [],
    y = heightAt(...NEST),
    cols = ['#8a6a40', '#6b4c2a', '#a58550'];
  for (let i = 0; i < 90; i++) {
    const a = i * 2.39996,
      r = 6.4 + Math.sin(i * 1.7) * 0.9,
      h = 0.25 + (i % 6) * 0.32,
      len = 2.4 + (i % 4) * 0.6,
      x = NEST[0] + Math.sin(a) * r,
      z = NEST[1] + Math.cos(a) * r,
      c = Math.cos(a + 0.35 * Math.sin(i)),
      q = Math.sin(a + 0.35 * Math.sin(i));
    L.push(
      part(
        limb(
          [
            [x - c * len, y + h - 0.3, z + q * len],
            [x + Math.sin(a) * 0.7, y + h + 0.25, z + Math.cos(a) * 0.7],
            [x + c * len, y + h - 0.2, z - q * len],
          ],
          0.13,
          0.07,
          3,
          5,
        ),
        cols[i % 3],
      ),
    );
  }
  scene.add(shadowed(new THREE.Mesh(mergeGeometries(L), plain)));
  const vane = leafGeo(
    4.6,
    0.55,
    12,
    (t) => Math.pow(Math.sin(Math.PI * (t * 0.9 + 0.08)), 0.5),
    (t, s) => 0.7 * t * t + 0.12 * s * s,
    0.1,
  );
  feather.add(
    shadowed(
      new THREE.Mesh(
        mergeGeometries([
          part(vane, '#1c2740'),
          part(
            limb(
              [
                [0, 0.05, -0.9],
                [0, 0.1, 1],
                [0, 0.72, 4.5],
              ],
              0.07,
              0.02,
              6,
              5,
            ),
            '#f0ead8',
          ),
        ]),
        leafy,
      ),
    ),
  );
  halo(feather, 0.8, 4);
  feather.rotation.y = 0.8;
  at(feather, NEST[0] - 2, NEST[1] + 1, 0.15);
}
{
  const dirt = [],
    dark = [];
  for (const [x, z] of [HOLES.south, HOLES.north]) {
    const y = heightAt(x, z);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * 6.283,
        k = 0.75 + 0.35 * Math.abs(Math.sin(i * 2.3));
      dirt.push(
        part(ball(12, 8), i % 2 ? '#6d452a' : '#7d5233', {
          p: [x + Math.sin(a) * 2.1, y + 0.25, z + Math.cos(a) * 2.1],
          s: [k, k * 0.75, k],
        }),
      );
    }
    dark.push(new THREE.CircleGeometry(2, 28).rotateX(-Math.PI / 2).translate(x, y + 0.42, z));
  }
  const m = new THREE.MeshBasicNodeMaterial();
  m.colorNode = mix(color('#020101'), color('#1d110a'), smoothstep(0.15, 0.5, length(uv().sub(0.5))));
  scene.add(shadowed(new THREE.Mesh(mergeGeometries(dirt), plain)), new THREE.Mesh(mergeGeometries(dark), m));
}

/* ---------- ละอองนำทาง: ลมพัดเกสรไปหาเป้าหมาย ---------- */
const uFrom = uniform(new THREE.Vector3()),
  uTo = uniform(new THREE.Vector3()),
  uShow = uniform(0);
{
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    N = 46,
    i = float(instanceIndex),
    r = hash(instanceIndex);
  const q = varying(fract(i.div(N).add(time.mul(0.24))));
  m.positionNode = Fn(() => {
    const p = mix(uFrom, uTo, q),
      k = q.mul(9).add(r.mul(6.283)),
      w = smoothstep(0, 0.2, q).mul(0.55);
    return p.add(vec3(sin(k).mul(w), sin(k.mul(1.3)).mul(0.35).add(0.4), cos(k).mul(w)));
  })();
  m.scaleNode = r.mul(0.14).add(0.13);
  m.colorNode = color('#ffd76a')
    .mul(smoothstep(0.5, 0, length(uv().sub(0.5))).pow(2))
    .mul(1.5)
    .mul(sin(q.mul(3.1416)))
    .mul(uShow);
  const s = new THREE.Sprite(m);
  s.count = N;
  s.frustumCulled = false;
  scene.add(s);
}
let guideT = 0;
export const guide = (sec = 7) => (guideT = sec);
export function updateGuide(dt, p, to, hush = false) {
  guideT = to ? Math.max(0, guideT - dt) : 0;
  uShow.value += ((guideT > 0 && !hush ? 1 : 0) - uShow.value) * (1 - Math.exp(-(hush ? 9 : 3) * dt));
  if (!to) return;
  const dx = to[0] - p.x,
    dz = to[1] - p.z,
    d = Math.hypot(dx, dz) || 1,
    L = Math.min(d, 20),
    x = p.x + (dx / d) * L,
    z = p.z + (dz / d) * L;
  uFrom.value.set(p.x, p.y + 1.2, p.z);
  // บนต้นไม้ข้างหน้าอาจเป็นอากาศ เส้นนำจึงไม่ทิ้งตัวลงเหว
  uTo.value.set(x, Math.max(heightAt(x, z) + 2, p.y - 1), z);
}

/* ---------- เงานก: วนบนพื้นใกล้ตัวเรา แล้วหดเข้ามาตอนโฉบ ---------- */
const uShade = uniform(0);
const shade = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1, 14, 14),
  new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }),
);
{
  const u = uv().sub(0.5).mul(2),
    x = u.x.abs(),
    y = u.y,
    body = smoothstep(1, 0.75, length(vec3(x.div(0.17), y.div(0.55), 0))),
    // ปีกกวาดไปด้านหลัง ปลายเรียว
    mid = float(0.18).sub(x.mul(0.32)),
    wing = smoothstep(0.27, 0.17, y.sub(mid).abs().add(x.mul(x).mul(0.17))).mul(smoothstep(0.98, 0.88, x)),
    tail = smoothstep(0.17, 0.11, x.add(y.add(0.95).mul(-0.07)))
      .mul(smoothstep(-0.95, -0.86, y))
      .mul(smoothstep(-0.2, -0.3, y));
  shade.material.colorNode = color('#0d0a08');
  shade.material.opacityNode = body.max(wing).max(tail).mul(uShade);
  shade.frustumCulled = false;
  shade.renderOrder = 2;
  scene.add(shade);
}
export function updateShade(brain, p, dt) {
  const on = brain.state === 'circle' || brain.state === 'dive';
  uShade.value += ((on ? 0.8 : 0) - uShade.value) * (1 - Math.exp(-4 * dt));
  shade.visible = uShade.value > 0.01;
  if (!shade.visible) return;
  const cx = p.x + (brain.x - p.x) * 0.24,
    cz = p.z + (brain.z - p.z) * 0.24,
    size = 6 + brain.y * 0.35,
    c = Math.cos(brain.yaw),
    s = Math.sin(brain.yaw),
    a = shade.geometry.attributes.position,
    q = shade.geometry.attributes.uv;
  for (let i = 0; i < a.count; i++) {
    const u = (q.getX(i) - 0.5) * size,
      v = (q.getY(i) - 0.5) * size,
      x = cx + u * c + v * s,
      z = cz - u * s + v * c;
    a.setXYZ(i, x, heightAt(x, z) + 0.4, z);
  }
  a.needsUpdate = true;
}
