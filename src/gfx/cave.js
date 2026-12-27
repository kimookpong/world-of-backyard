/* รังมดใต้ราก: ผนังดิน แสงอบไว้ในจุดยอด และของเรืองแสงในแต่ละห้อง */
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  attribute,
  cameraPosition,
  cameraViewMatrix,
  color,
  cos,
  dot,
  float,
  hash,
  instanceIndex,
  length,
  max,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalView,
  normalize,
  normalWorld,
  positionGeometry,
  positionViewDirection,
  positionWorld,
  pow,
  sin,
  smoothstep,
  texture,
  time,
  uniform,
  uv,
  varying,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import * as C from '../world/cave';
import { clamp, h2, lerp, makeRandom } from '../world/noise';
import { ANTHILL, heightAt } from '../world/terrain';
import { U, ball, chitin, compose, leafGeo, limb, nearFade, part, phy, pmrem, scene, shadowed, std, sun } from './stage.js';
import { EYE } from './insects.js';
import { soilH, soilN } from './ground.js';

export const cave = new THREE.Group();
const add = (o) => (cave.add(o), o);
/** ความสว่างของสวนเห็ด: มืดก่อนปลุก สว่างเต็มเมื่อบาน */
export const uBloom = uniform(0.3);
const uDay = uniform(1);
const R = makeRandom(313);
const cv = (h) => new THREE.Color(h);

/* ---------- บรรยากาศของแต่ละห้อง ---------- */
const MOOD = {
  gate: { key: '#ffe2b0', i: 3, fog: '#4a3a26', glow: '#ffcf86' },
  hub: { key: '#ffd0a0', i: 1.7, fog: '#2e2117', glow: '#ffb070' },
  nursery: { key: '#fff0dc', i: 1.9, fog: '#3a3028', glow: '#ffdcb8' },
  honey: { key: '#ffcf8a', i: 1.7, fog: '#3c2810', glow: '#ffae40' },
  garden: { key: '#93e4dc', i: 1.7, fog: '#10383c', glow: '#4fd8d0' },
  sand: { key: '#b9c8ee', i: 2.3, fog: '#2a3044', glow: '#8ea2d8' },
  amber: { key: '#ffb27a', i: 1.6, fog: '#381a0c', glow: '#ff8a3a' },
  throne: { key: '#e6c4ff', i: 2, fog: '#2a1e40', glow: '#c48cff' },
};
for (const m of Object.values(MOOD)) for (const k of ['key', 'fog', 'glow']) m[k] = cv(m[k]);
const envS = new THREE.Scene();
{
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false }),
    d = normalize(positionWorld);
  const spots = pow(smoothstep(0.35, 0.95, mx_noise_float(d.mul(3.2)).mul(0.5).add(0.5)), 2).mul(3);
  m.colorNode = mix(color('#2a1a10'), color('#6a5648'), smoothstep(-0.4, 0.9, d.y)).add(color('#ffcf9a').mul(spots));
  envS.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), m));
}
const ENV = pmrem.fromScene(envS, 0.02, 0.1, 100).texture;
const keyDir = new THREE.Vector3(0.22, 0.93, -0.3).normalize(),
  tmpC = new THREE.Color();
/** ปรับแสงทั้งฉากตามห้องที่ยืนอยู่ */
export function caveLight(x, z, night, dt) {
  const w = C.spot(x, z).w,
    k = 1 - Math.exp(-2.5 * dt);
  const mixed = (key, out) => {
    out.setRGB(0, 0, 0);
    C.CHAMBERS.forEach((c, i) => {
      out.r += MOOD[c.id][key].r * w[i];
      out.g += MOOD[c.id][key].g * w[i];
      out.b += MOOD[c.id][key].b * w[i];
    });
    return out;
  };
  let I = 0;
  C.CHAMBERS.forEach(
    (c, i) =>
      (I += MOOD[c.id].i * w[i] * (c.id === 'garden' ? 0.5 + 0.5 * uBloom.value : c.id === 'gate' ? 1 - 0.55 * night : 1)),
  );
  U.sunC.value.lerp(mixed('key', tmpC), k);
  U.fog.value.lerp(mixed('fog', tmpC), k);
  U.glow.value.lerp(mixed('glow', tmpC), k);
  U.trans.value.lerp(tmpC, k);
  U.sunI.value = lerp(U.sunI.value, I, k);
  U.sun.value.copy(keyDir);
  U.fogD.value = lerp(U.fogD.value, 0.013, k);
  U.transI.value = 0.6;
  U.env.value = 0.55;
  U.exp.value = lerp(U.exp.value, 1.22, k);
  U.night.value = 0;
  uDay.value = 1 - night;
  scene.environment = ENV;
  scene.environmentIntensity = 0.55;
  sun.color.copy(U.sunC.value);
  sun.intensity = U.sunI.value;
}

/* ---------- แสงที่อบไว้ ---------- */
const LIGHTS = [],
  glowAt = (x, z, up, col, pow, range, bloom = false) =>
    LIGHTS.push({ x, y: C.caveFloor(x, z) + up, z, c: cv(col).multiplyScalar(pow), r: range, bloom });
{
  const [gx, gz] = C.GATE_OUT;
  glowAt(gx, gz, 9, '#ffd798', 3.4, 9);
  for (const [x, z] of [C.CHAMBERS[1]].map((c) => [c.x, c.z])) glowAt(x, z, 8, '#ffb884', 0.8, 12);
  C.PILES.forEach((p) => glowAt(p.x, p.z, 3.5, '#ff9f92', 1.5, 6));
  glowAt(...C.COCOON, 3.5, '#ffc0a8', 1.6, 6);
  C.JARS.forEach((j) =>
    LIGHTS.push({
      x: j.x,
      y: C.caveCeil(j.x, j.z) - j.s * 2,
      z: j.z,
      c: cv('#ff9016').multiplyScalar(1.1),
      r: 5.5,
      bloom: false,
    }),
  );
  C.HONEY.forEach(([x, z]) => glowAt(x, z, 1.5, '#ffa21e', 1.5, 4));
  C.FUNGI.garden.forEach(
    (f) => f.s > 1.2 && glowAt(f.x, f.z, f.s * 2.4, f.rot > 3 ? '#26d8c8' : '#5a8cff', f.s * 0.8, 6.5, true),
  );
  C.FUNGI.throne.forEach((f) => glowAt(f.x, f.z, f.s * 2.4, '#c27aff', f.s * 1.1, 7));
  C.FUNGI.hub.forEach((f) => glowAt(f.x, f.z, f.s * 2.4, '#ffb36a', f.s * 1.3, 7));
  glowAt(C.QUEEN[0], C.QUEEN[1], 11, '#ffcf8a', 2, 11);
  C.LUMPS.forEach((l) => glowAt(l.x, l.z, l.s, '#ff6a14', l.s * 0.95, 5.5));
  glowAt(C.chamber('sand').x, C.chamber('sand').z, 10, '#7c90d0', 1.1, 13);
  for (const t of C.TUNNELS) glowAt((t.a.x + t.b.x) / 2, (t.a.z + t.b.z) / 2, 4, '#d8a070', 0.5, 7);
}
/** คำนวณแสงกระจายลงจุดยอดครั้งเดียวตอนโหลด: ได้แสงหลายสิบดวงโดยไม่เสียเวลาต่อเฟรม */
function bake(g) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    a = new Float32Array(p.count * 3),
    b = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    for (const L of LIGHTS) {
      const dx = L.x - x,
        dy = L.y - y,
        dz = L.z - z,
        d2 = dx * dx + dy * dy + dz * dz,
        lim = L.r * 3.2;
      if (d2 > lim * lim) continue;
      const d = Math.sqrt(d2) || 1,
        nl = (dx * n.getX(i) + dy * n.getY(i) + dz * n.getZ(i)) / d,
        k = (Math.max(0, nl * 0.75 + 0.25) / (1 + d2 / (L.r * L.r * 0.35))) * (1 - d / lim),
        o = L.bloom ? b : a;
      o[i * 3] += L.c.r * k;
      o[i * 3 + 1] += L.c.g * k;
      o[i * 3 + 2] += L.c.b * k;
    }
  }
  g.setAttribute('glow', new THREE.BufferAttribute(a, 3));
  g.setAttribute('glowB', new THREE.BufferAttribute(b, 3));
  return g;
}
const baked = (alb) => alb.mul(attribute('glow', 'vec3').add(attribute('glowB', 'vec3').mul(uBloom)));

/* ---------- พื้น ผนัง เพดาน ---------- */
{
  const H = 0.8,
    x0 = C.CAVE_X - 68,
    x1 = C.CAVE_X + 76,
    z0 = -86,
    z1 = 64,
    nx = Math.round((x1 - x0) / H),
    nz = Math.round((z1 - z0) / H);
  const id = new Int32Array((nx + 1) * (nz + 1)).fill(-1),
    F = [],
    T = [],
    sand = [],
    pit = [],
    idx = [],
    top = [];
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * H,
        z = z0 + j * H,
        c = C.spot(x, z);
      if (c.s > 2.2) continue;
      id[j * (nx + 1) + i] = F.length / 3;
      sand.push(c.w[5]);
      const hole = C.PITS.map((p) => Math.hypot(p.x - x, p.z - z) / p.r).reduce((a, b) => Math.min(a, b));
      pit.push(hole < 1 ? 0.16 + 0.84 * hole ** 1.4 : hole < 1.3 ? 1.12 : 1);
      F.push(x, C.caveFloor(x, z), z);
      T.push(x, C.caveCeil(x, z), z);
    }
  const at = (i, j) => id[j * (nx + 1) + i];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = at(i, j),
        b = at(i + 1, j),
        c = at(i, j + 1),
        d = at(i + 1, j + 1);
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      idx.push(a, c, b, b, c, d);
      top.push(a, b, c, b, d, c);
    }
  const geo = (pos, index) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('sand', new THREE.Float32BufferAttribute(sand, 1));
    g.setAttribute('pit', new THREE.Float32BufferAttribute(pit, 1));
    g.setIndex(index);
    g.computeVertexNormals();
    return bake(g);
  };
  // เนื้อดินจากชุดเดียวกับในสวน ฉายสามแกนเพื่อไม่ให้ยืดบนผนัง
  const w = positionWorld,
    ax = pow(normalWorld.abs(), 4),
    wt = ax.div(ax.x.add(ax.y).add(ax.z)),
    tri = (tex, k) =>
      texture(tex, w.zy.mul(k))
        .mul(wt.x)
        .add(texture(tex, w.xz.mul(k)).mul(wt.y))
        .add(texture(tex, w.xy.mul(k)).mul(wt.z));
  const big = mx_noise_float(w.mul(0.13)).mul(0.5).add(0.5),
    hgt = tri(soilH, 0.09).r.mul(0.55).add(tri(soilH, 0.31).r.mul(0.45)),
    strata = smoothstep(
      0.3,
      0.7,
      sin(w.y.mul(1.7).add(big.mul(8)))
        .mul(0.5)
        .add(0.5),
    ).mul(float(1).sub(normalWorld.y.abs()));
  const earth = mix(color('#22160d'), color('#94704c'), hgt.mul(0.95).add(big.mul(0.3)).add(strata.mul(0.14)).sub(0.16)),
    dune = mix(
      color('#7d6c54'),
      color('#d6c29c'),
      hgt
        .mul(0.5)
        .add(sin(w.x.mul(1.6).add(w.z.mul(0.9)).add(big.mul(14))).mul(0.16))
        .add(0.3),
    ),
    alb = mix(earth, dune, smoothstep(0.35, 0.8, attribute('sand', 'float')).mul(smoothstep(0.3, 0.7, normalWorld.y))).mul(
      attribute('pit', 'float'),
    );
  const m = std({ roughness: 0.94 });
  m.colorNode = alb;
  m.emissiveNode = baked(alb).mul(0.95);
  const bn = (uvn) => texture(soilN, uvn).xy.mul(2).sub(1),
    nx3 = bn(w.zy.mul(0.16)),
    ny3 = bn(w.xz.mul(0.16)),
    nz3 = bn(w.xy.mul(0.16)),
    bump = vec3(
      ny3.x.mul(wt.y).add(nz3.x.mul(wt.z)),
      nx3.y.mul(wt.x).add(nz3.y.mul(wt.z)),
      nx3.x.mul(wt.x).sub(ny3.y.mul(wt.y)),
    ).mul(1.1);
  m.normalNode = normalize(normalView.add(cameraViewMatrix.mul(vec4(bump, 0)).xyz));
  add(shadowed(new THREE.Mesh(geo(F, idx), m), false, true));
  add(shadowed(new THREE.Mesh(geo(T, top), m), false, false));
}

/* ---------- รากไม้ ---------- */
{
  const L = [];
  const strand = (x, z, x2, z2, r) => {
    const a = C.caveCeil(x, z) + 0.8,
      b = C.caveFloor(x2, z2) - 0.4,
      m = (k) => [lerp(x, x2, k) + R(-1.6, 1.6), lerp(a, b, k * k * 0.6 + k * 0.4), lerp(z, z2, k) + R(-1.6, 1.6)];
    L.push(part(limb([[x, a, z], m(0.3), m(0.65), [x2, b, z2]], r, r * 0.45, 6, 6), R() < 0.5 ? '#8c6a45' : '#a5835a'));
    for (let i = 0; i < 3; i++) {
      const s = m(R(0.2, 0.7));
      L.push(
        part(
          limb(
            [
              s,
              [s[0] + R(-1, 1), s[1] - R(1, 2.4), s[2] + R(-1, 1)],
              [s[0] + R(-1.5, 1.5), s[1] - R(2, 4.6), s[2] + R(-1.5, 1.5)],
            ],
            r * 0.2,
            0.015,
            4,
            4,
          ),
          '#c2a47c',
        ),
      );
    }
  };
  for (const c of C.CHAMBERS) {
    const n = Math.round(c.r * 0.75);
    for (let i = 0; i < n; i++) {
      const a = R(6.283),
        d = c.r * R(0.72, 0.94),
        a2 = a + R(-0.25, 0.25),
        d2 = c.r * R(0.86, 1.0),
        q = [c.x + Math.sin(a) * d, c.z + Math.cos(a) * d],
        e = [c.x + Math.sin(a2) * d2, c.z + Math.cos(a2) * d2];
      // ไม่ขวางปากอุโมงค์
      if (C.spot(...e).s < -1.5 || C.spot(...q).s > -0.5) continue;
      strand(...q, ...e, R(0.16, 0.5));
    }
    // รากฝอยห้อยจากเพดาน
    for (let i = 0; i < c.r * 1.6; i++) {
      const a = R(6.283),
        d = c.r * Math.sqrt(R()) * 0.9,
        x = c.x + Math.sin(a) * d,
        z = c.z + Math.cos(a) * d;
      if (C.spot(x, z).s > -1) continue;
      const y = C.caveCeil(x, z) + 0.3,
        l = R(1, Math.min(6.5, c.h * 0.36));
      L.push(
        part(
          limb(
            [
              [x, y, z],
              [x + R(-0.5, 0.5), y - l * 0.5, z + R(-0.5, 0.5)],
              [x + R(-1, 1), y - l, z + R(-1, 1)],
            ],
            R(0.04, 0.11),
            0.012,
            4,
            4,
          ),
          '#b99b70',
        ),
      );
    }
  }
  const m = std({ roughness: 0.8 }),
    alb = vertexColor().mul(
      mx_noise_float(positionWorld.mul(vec3(3, 0.8, 3)))
        .mul(0.3)
        .add(0.85),
    );
  m.opacityNode = nearFade();
  m.colorNode = alb;
  m.emissiveNode = baked(alb).mul(1.2);
  add(shadowed(new THREE.Mesh(bake(mergeGeometries(L)), m)));
}
const instanced = (g, m, list, cast = true) => {
  const o = new THREE.InstancedMesh(g, m, list.length);
  list.forEach((a, i) => o.setMatrixAt(i, a));
  o.computeBoundingSphere();
  return add(shadowed(o, cast));
};
{
  // กรวดบนพื้น
  const L = [];
  for (const c of C.CHAMBERS)
    for (let i = 0; i < c.r * 4; i++) {
      const a = R(6.283),
        d = c.r * Math.sqrt(R(0.15, 1.1)),
        x = c.x + Math.sin(a) * d,
        z = c.z + Math.cos(a) * d,
        s = R(0.07, 0.34) * (R() < 0.08 ? 2.4 : 1);
      if (C.spot(x, z).s > -0.3 || C.PITS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r)) continue;
      L.push(compose(x, C.caveFloor(x, z) + s * 0.2, z, R(6), R(6), R(6), s, s * 0.7, s * 0.9).clone());
    }
  const m = std({ roughness: 0.75 });
  m.colorNode = mix(color('#5d4a3a'), color('#a08a70'), varying(hash(instanceIndex)));
  instanced(new THREE.IcosahedronGeometry(1, 1), m, L);
}

/* ---------- เห็ดเรืองแสง ---------- */
const capG = new THREE.LatheGeometry(
    [
      [0, 1],
      [0.28, 0.95],
      [0.6, 0.76],
      [0.86, 0.45],
      [1, 0.08],
      [0.96, 0],
      [0.7, 0.12],
      [0.3, 0.2],
      [0, 0.22],
    ]
      .map((a) => new THREE.Vector2(...a))
      .reverse(),
    28,
  ),
  stemG = limb(
    [
      [0, 0, 0],
      [0.06, 0.9, 0],
      [0, 2, 0],
    ],
    0.2,
    0.13,
    5,
    8,
  );
const ndv = max(dot(normalView, positionViewDirection), 0);
const capMat = (a, b, k) => {
  const m = phy({ roughness: 0.35, clearcoat: 0.6 });
  const y = positionGeometry.y,
    under = smoothstep(0.1, -0.35, normalWorld.y),
    gill = sin(varying(uv().x).mul(180)).mul(0.25).add(0.75),
    dots = smoothstep(0.62, 0.72, mx_noise_float(positionGeometry.mul(5.5)).mul(0.5).add(0.5));
  m.opacityNode = nearFade();
  m.colorNode = mix(color(b), color(a), y).mul(0.6);
  m.emissiveNode = mix(
    color(a)
      .mul(mix(0.25, 1, pow(float(1).sub(ndv), 1.6)))
      .add(color('#ffffff').mul(dots).mul(0.7)),
    color(b).mul(gill).mul(2.4),
    under,
  )
    .mul(
      sin(time.mul(0.9).add(varying(hash(instanceIndex)).mul(6.28)))
        .mul(0.12)
        .add(0.88),
    )
    .mul(k);
  return m;
};
const stemMat = (a, k) => {
  const m = std({ roughness: 0.5 });
  m.opacityNode = nearFade();
  m.colorNode = mix(color('#d8cbb4'), color(a), 0.25);
  m.emissiveNode = color(a)
    .mul(smoothstep(0.2, 2, positionGeometry.y))
    .mul(k)
    .mul(0.35);
  return m;
};
for (const [list, a, b, k] of [
  [C.FUNGI.garden.filter((f) => f.rot > 3), '#1fb8b0', '#7dfff0', uBloom],
  [C.FUNGI.garden.filter((f) => f.rot <= 3), '#3a62d8', '#8fb8ff', uBloom],
  [C.FUNGI.throne, '#9a4fe0', '#e6b4ff', float(0.9)],
  [C.FUNGI.hub, '#d8702a', '#ffc070', float(0.8)],
]) {
  const S = [],
    H = [];
  for (const f of list) {
    const y = C.caveFloor(f.x, f.z) - 0.15,
      h = f.s * lerp(0.8, 1.5, h2(f.x, f.z)),
      tx = 0.12 * Math.sin(f.rot * 5),
      tz = 0.12 * Math.cos(f.rot * 7);
    S.push(compose(f.x, y, f.z, tx, f.rot, tz, f.s, h, f.s).clone());
    const top = new THREE.Vector3(0, 2, 0).applyMatrix4(S.at(-1));
    H.push(compose(top.x, top.y - f.s * 0.18, top.z, tx, f.rot, tz, f.s, f.s * 0.85, f.s).clone());
  }
  instanced(stemG, stemMat(a, k), S);
  instanced(capG, capMat(a, b, k), H);
}
/** ดอกตูมสามดอกที่ต้องปลุก */
export const buds = C.BUDS.map(([x, z], i) => {
  const g = new THREE.Group(),
    lit = uniform(0),
    m = phy({ roughness: 0.3, clearcoat: 0.8 }),
    under = smoothstep(0.1, -0.35, normalWorld.y);
  m.colorNode = mix(color('#2a5a68'), color('#9af8ff'), lit).mul(0.6);
  m.emissiveNode = mix(color('#12606c').mul(0.35), mix(color('#38e8dc'), color('#f4ffd0'), under).mul(2), lit).mul(
    sin(time.mul(1.7).add(i * 2))
      .mul(0.1)
      .add(0.9),
  );
  const stem = shadowed(new THREE.Mesh(stemG, stemMat('#48d8d0', lit.add(0.25)))),
    cap = shadowed(new THREE.Mesh(capG, m));
  stem.scale.set(2.1, 2, 2.1);
  g.add(stem, cap);
  g.position.set(x, C.caveFloor(x, z) - 0.1, z);
  add(g);
  return {
    g,
    set(o) {
      lit.value = o;
      const e = 1 - (1 - o) ** 2;
      cap.scale.set(lerp(0.95, 2.9, e), lerp(2.7, 1.7, e), lerp(0.95, 2.9, e));
      cap.position.y = lerp(3.1, 3.75, e);
    },
  };
});
{
  // ละอองลอยขึ้นจากสวนเห็ด
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    c = C.chamber('garden'),
    h = (k) => hash(instanceIndex.add(k * 977)),
    a = h(1).mul(6.283),
    d = h(2)
      .sqrt()
      .mul(c.r * 0.92),
    q = h(3)
      .add(time.mul(h(4).mul(0.03).add(0.018)))
      .fract();
  m.positionNode = vec3(
    sin(a)
      .mul(d)
      .add(sin(time.mul(0.4).add(h(5).mul(9))))
      .add(c.x),
    q.mul(14).add(c.y),
    cos(a).mul(d).add(c.z),
  );
  m.scaleNode = h(6).mul(0.16).add(0.07);
  m.colorNode = mix(color('#4ffbe8'), color('#a8c4ff'), varying(h(7)))
    .mul(smoothstep(0.5, 0, length(uv().sub(0.5))).pow(2))
    .mul(4)
    .mul(varying(sin(q.mul(3.1416))))
    .mul(pow(uBloom, 1.5));
  const s = new THREE.Sprite(m);
  s.count = 240;
  s.frustumCulled = false;
  add(s);
}
/** เห็ดโคม: ให้แสงคนที่ยังไม่มีโคม */
export const lampCap = new THREE.Group();
{
  const [x, z] = C.LAMP_CAP;
  for (const [dx, dz, s] of [
    [0, 0, 0.7],
    [0.9, 0.4, 0.45],
    [-0.6, 0.7, 0.5],
  ]) {
    const a = shadowed(new THREE.Mesh(stemG, stemMat('#ffb84a', float(1)))),
      b = shadowed(new THREE.Mesh(capG, capMat('#e88a1e', '#ffe08a', float(1.3))));
    a.scale.set(s, s * 0.7, s);
    b.scale.setScalar(s);
    a.position.set(dx, 0, dz);
    b.position.set(dx, s * 1.3, dz);
    lampCap.add(a, b);
  }
  lampCap.position.set(x, C.caveFloor(x, z), z);
  add(lampCap);
}

/* ---------- น้ำผึ้งและอำพัน ---------- */
const honeyMat = (deep, hot, k) => {
  const m = phy({ roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6 }),
    n = mx_noise_float(positionWorld.mul(0.9)).mul(0.5).add(0.5);
  m.colorNode = color(deep);
  m.emissiveNode = mix(color(deep), color(hot), pow(ndv, 1.3).mul(0.75).add(n.mul(0.25)))
    .mul(mix(0.35, 1, ndv))
    .mul(k);
  return m;
};
const hm = honeyMat('#8a3602', '#ff9a0c', 0.5),
  am = honeyMat('#6e1e02', '#ff6a0c', 0.55);
{
  const B = [],
    A = [];
  const ant = mergeGeometries([
    part(ball(10, 8), '#5a2208', { p: [0, 0.35, 0], s: [0.24, 0.3, 0.24] }),
    part(ball(12, 8), '#7a300c', { p: [0, 0.75, 0.1], s: [0.2, 0.42, 0.2] }),
    part(ball(12, 8), '#7a300c', { p: [0, 1.15, 0.42], s: [0.3, 0.26, 0.32] }),
    ...[0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 6) * 6.283 + 0.4;
      return part(
        limb(
          [
            [0, 0.8, 0],
            [Math.sin(a) * 0.7, 0.7, Math.cos(a) * 0.7],
            [Math.sin(a) * 1.05, 1.5, Math.cos(a) * 1.05],
          ],
          0.06,
          0.03,
          4,
          5,
        ),
        '#5a2208',
      );
    }),
    // แถบเกล็ดบนท้องที่พองจนแยกจากกัน
    ...[0.86, 0.35, -0.3].map((y, i) =>
      part(new THREE.TorusGeometry(Math.sqrt(1 - y * y) * 1.005, 0.035 + i * 0.008, 5, 28).rotateX(Math.PI / 2), '#4a1c06', {
        p: [0, y - 0.95, 0],
      }),
    ),
  ]);
  for (const j of C.JARS) {
    const y = C.caveCeil(j.x, j.z) - j.s * 0.75;
    A.push(compose(j.x, y - j.s * 0.6, j.z, 0.1 * Math.sin(j.rot * 3), j.rot, 0.1 * Math.cos(j.rot * 4), j.s).clone());
    B.push(
      A.at(-1)
        .clone()
        .multiply(new THREE.Matrix4().makeTranslation(0, -0.95, 0)),
    );
  }
  instanced(ball(28, 20), hm, B);
  instanced(ant, chitin(), A);
  // แอ่งน้ำผึ้งที่ตักได้
  for (const [x, z] of C.HONEY) {
    const y = C.caveFloor(x, z);
    add(shadowed(new THREE.Mesh(ball(28, 14), hm), false)).position.set(x, y + 0.05, z);
    cave.children.at(-1).scale.set(1.7, 0.3, 1.4);
    const d = add(shadowed(new THREE.Mesh(ball(18, 14), hm)));
    d.position.set(x + 0.9, y + 0.4, z + 0.7);
    d.scale.setScalar(0.5);
  }
  const g = new THREE.IcosahedronGeometry(1, 4),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i),
      k =
        0.82 +
        0.3 * h2(Math.round(v.x * 2.4), Math.round(v.y * 2.4) + Math.round(v.z * 2.4) * 7) * 0.4 +
        0.1 * Math.sin(v.x * 5 + v.z * 3);
    p.setXYZ(i, v.x * k, v.y * k * 1.25, v.z * k);
  }
  g.computeVertexNormals();
  instanced(
    g,
    am,
    C.LUMPS.map((l) =>
      compose(l.x, C.caveFloor(l.x, l.z) + l.s * 0.55, l.z, 0.2 * Math.sin(l.rot), l.rot, 0.25 * Math.cos(l.rot), l.s).clone(),
    ),
  );
}
/** แสงวงอ่อนรอบของที่หยิบได้ */
const haloM = new THREE.SpriteNodeMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  fog: false,
});
haloM.colorNode = color('#ffb45a')
  .mul(smoothstep(0.5, 0.03, length(uv().sub(0.5))).pow(2))
  .mul(sin(time.mul(2.2)).mul(0.15).add(0.45));
const halo = (o, y, s) => {
  const h = new THREE.Sprite(haloM);
  h.position.y = y;
  h.scale.setScalar(s);
  o.add(h);
  return o;
};
halo(lampCap, 1, 4);
export const amber = new THREE.Group();
{
  const [x, z] = C.AMBER,
    m = shadowed(new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), honeyMat('#b83c04', '#ffb040', 1.5)));
  m.scale.y = 1.3;
  amber.add(m);
  halo(amber, 0, 6);
  amber.position.set(x, C.caveFloor(x, z) + 1.2, z);
  add(amber);
}
const loadM = honeyMat('#8a3602', '#ff9a0c', 0.5);
loadM.opacityNode = nearFade();
export const loads = new THREE.InstancedMesh(ball(20, 14), loadM, 6);
loads.frustumCulled = false;
add(shadowed(loads));

/* ---------- ห้องอนุบาล ---------- */
{
  const L = [];
  const pile = (x, z, r, n) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996,
        k = Math.sqrt(i / n),
        d = r * k,
        px = x + Math.sin(a) * d,
        pz = z + Math.cos(a) * d,
        s = R(0.5, 0.74);
      if (C.spot(px, pz).s > -0.2) continue;
      L.push(
        compose(
          px,
          C.caveFloor(px, pz) + (1 - k * k) * r * 0.62 + 0.25,
          pz,
          R(-0.5, 0.5),
          a + 1.2 + R(-0.5, 0.5),
          R(-0.4, 0.4),
          s,
          s * 0.92,
          s * 1.75,
        ).clone(),
      );
    }
  };
  for (const p of C.PILES) pile(p.x, p.z, p.s, Math.round(p.s * p.s * 5.5));
  pile(...C.COCOON, 2.7, 42);
  const m = phy({ roughness: 0.32, sheen: 1, sheenRoughness: 0.4, clearcoat: 0.35 }),
    r = varying(hash(instanceIndex)),
    silk = mx_noise_float(positionGeometry.mul(vec3(5, 5, 1.6)).add(r.mul(20)))
      .mul(0.5)
      .add(0.5);
  m.opacityNode = nearFade();
  m.colorNode = mix(color('#c9a88c'), color('#efe0c8'), silk);
  // ตัวอ่อนข้างในเป็นเงาจางๆ
  const inner = smoothstep(0.75, 0.2, length(positionGeometry.mul(vec3(1.3, 1.3, 0.8)))).mul(0.5);
  m.emissiveNode = mix(color('#ff8a70'), color('#ffd9b0'), pow(ndv, 0.8))
    .mul(float(0.15).sub(inner.mul(0.05)))
    .mul(
      sin(time.mul(1.1).add(r.mul(6.28)))
        .mul(0.14)
        .add(0.86),
    );
  instanced(ball(16, 12), m, L);
}

/* ---------- ราชินี ---------- */
export const queen = new THREE.Group();
const qHead = new THREE.Group(),
  qBody = new THREE.Group();
{
  const c1 = '#8a2a10',
    c2 = '#c4521c',
    gold = '#e0a030',
    G = [
      part(ball(24, 18), c1, { p: [0, 0.1, 0], s: [0.42, 0.46, 0.72] }),
      part(ball(16, 12), c2, { p: [0, 0.12, -0.8], s: [0.16, 0.24, 0.18] }),
    ],
    ab = [];
  // ท้องใหญ่มีปล้อง
  for (let i = 0; i < 7; i++) {
    const t = i / 6,
      r = 0.95 * Math.sin(Math.PI * (0.18 + t * 0.72));
    ab.push(
      part(ball(26, 16), i % 2 ? '#7a2008' : '#a83c12', {
        p: [0, 0.18 + Math.sin(t * 2.6) * 0.2, -1.25 - t * 2.5],
        s: [r, r * 0.92, 0.42],
      }),
    );
    ab.push(
      part(new THREE.TorusGeometry(r * 0.985, 0.035, 6, 36), gold, {
        p: [0, 0.18 + Math.sin(t * 2.6) * 0.2, -1.42 - t * 2.5],
        s: [1, 0.92, 1],
      }),
    );
  }
  for (const s of [1, -1]) {
    [
      [0.45, 0.5],
      [0, 0.05],
      [-0.4, -0.5],
    ].forEach(([z, f]) =>
      G.push(
        part(
          limb(
            [
              [0.3 * s, 0, z],
              [0.95 * s, 0.62, z + f * 0.7],
              [1.45 * s, -0.35, z + f * 1.5],
              [1.75 * s, -0.72, z + f * 1.8],
            ],
            0.1,
            0.045,
            5,
            7,
          ),
          c1,
        ),
      ),
    );
  }
  const m = chitin({ roughness: 0.26 });
  m.emissiveNode = vertexColor()
    .mul(pow(float(1).sub(ndv), 2.5))
    .mul(U.glow)
    .mul(1.4);
  qBody.add(shadowed(new THREE.Mesh(mergeGeometries([...G, ...ab]), m)));
  const wm = phy({
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.42,
    roughness: 0.15,
    iridescence: 1,
    iridescenceIOR: 1.5,
    depthWrite: false,
  });
  wm.colorNode = mix(color('#ffe0b0'), color('#d8b0ff'), uv().y);
  wm.emissiveNode = color('#e0b8ff')
    .mul(smoothstep(0.86, 1, sin(uv().y.mul(26).add(uv().x.mul(14)))))
    .mul(0.6);
  for (const s of [1, -1])
    for (const [l, a] of [
      [3.7, 0.3],
      [2.6, 0.62],
    ]) {
      const w = new THREE.Mesh(
        leafGeo(
          l,
          0.62,
          14,
          (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.95 + 0.03, 0.75)), 0.6),
          (t) => 0.5 * t,
          0.04,
        ),
        wm,
      );
      w.position.set(0.2 * s, 0.5, -0.1);
      w.rotation.set(0, Math.PI - a * s, 0);
      qBody.add(w);
    }
  const Hd = [part(ball(22, 16), c2, { s: [0.44, 0.38, 0.44] })];
  for (const s of [1, -1])
    Hd.push(
      part(ball(12, 10), EYE, { p: [0.34 * s, 0.12, 0.14], s: [0.12, 0.15, 0.14] }),
      part(
        limb(
          [
            [0.16 * s, -0.12, 0.32],
            [0.34 * s, -0.16, 0.62],
            [0.08 * s, -0.18, 0.84],
          ],
          0.08,
          0.03,
          4,
          6,
        ),
        '#4a1204',
      ),
      part(
        limb(
          [
            [0.14 * s, 0.28, 0.28],
            [0.52 * s, 0.86, 0.5],
            [0.74 * s, 0.62, 1.25],
          ],
          0.045,
          0.03,
          5,
          6,
        ),
        c2,
      ),
    );
  // มงกุฎหนามสีทอง
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 2.6;
    Hd.push(
      part(new THREE.ConeGeometry(0.05, 0.3 + 0.14 * Math.cos(a), 7), gold, {
        p: [Math.sin(a) * 0.3, 0.42, -0.06 - Math.cos(a) * 0.16 + 0.1],
        r: [-0.25, 0, -Math.sin(a) * 0.5],
      }),
    );
  }
  qHead.add(shadowed(new THREE.Mesh(mergeGeometries(Hd), m)));
  qHead.position.set(0, 0.32, 0.98);
  qBody.add(qHead);
  queen.add(qBody);
  queen.scale.setScalar(3);
  queen.position.set(C.QUEEN[0], C.caveFloor(...C.QUEEN) + 2.5, C.QUEEN[1]);
  add(queen);
  // แท่นและพรมกลีบดอก
  const P = [],
    pet = leafGeo(
      1.7,
      0.7,
      6,
      (t) => Math.pow(Math.sin(Math.PI * (t * 0.88 + 0.06)), 0.6),
      (t, s) => 0.12 + 0.2 * t * t - 0.1 * s * s,
      0.06,
    );
  for (let i = 0; i < 150; i++) {
    const a = i * 2.39996,
      d = 2 + Math.sqrt(i) * 0.62,
      x = C.QUEEN[0] + Math.sin(a) * d,
      z = C.QUEEN[1] + 1 + Math.cos(a) * d * 1.1;
    if (C.spot(x, z).s > -1) continue;
    P.push(
      part(pet, ['#ffd9e8', '#f49ac0', '#fff1d8', '#d9a4ff'][i % 4], {
        p: [x, C.caveFloor(x, z) + 0.04 + (i % 5) * 0.03, z],
        r: [R(-0.15, 0.1), a + R(-0.6, 0.6), R(-0.15, 0.15)],
      }),
    );
  }
  const pm = std({ roughness: 0.6, side: THREE.DoubleSide });
  pm.colorNode = vertexColor();
  pm.emissiveNode = baked(vertexColor()).mul(0.5);
  add(shadowed(new THREE.Mesh(bake(mergeGeometries(P)), pm)));
}

/* ---------- แมลงช้าง ---------- */
export const lions = C.PITS.map((p) => {
  const g = new THREE.Group(),
    jaws = [],
    m = chitin({ roughness: 0.5 });
  g.add(
    shadowed(
      new THREE.Mesh(
        mergeGeometries([
          part(ball(18, 12), '#6e5a44', { p: [0, -0.2, -0.5], s: [0.85, 0.6, 0.9] }),
          part(ball(12, 8), '#8a745a', { p: [0, 0.05, 0.25], s: [0.5, 0.36, 0.42] }),
          ...[1, -1].map((s) => part(ball(8, 6), '#140c08', { p: [0.38 * s, 0.22, 0.42], s: 0.1 })),
        ]),
        m,
      ),
    ),
  );
  for (const s of [1, -1]) {
    const j = new THREE.Group();
    j.add(
      shadowed(
        new THREE.Mesh(
          mergeGeometries([
            part(
              limb(
                [
                  [0, 0, 0],
                  [0.55 * s, 0.1, 0.75],
                  [0.5 * s, 0.2, 1.45],
                  [0.05 * s, 0.25, 1.85],
                ],
                0.14,
                0.025,
                6,
                7,
              ),
              '#4a2a14',
            ),
            ...[0.7, 1.05].map((z) =>
              part(new THREE.ConeGeometry(0.05, 0.3, 6), '#4a2a14', { p: [0.42 * s, 0.14, z], r: [0, 0, 1.4 * s] }),
            ),
          ]),
          m,
        ),
      ),
    );
    j.position.set(0.22 * s, 0.1, 0.5);
    g.add(j);
    jaws.push([j, s]);
  }
  g.position.set(p.x, C.caveFloor(p.x, p.z), p.z);
  add(g);
  const base = g.position.y;
  let up = 0;
  return {
    g,
    update(brain, px, pz, dt, t) {
      const want = brain.state === 'awake' ? 1 : brain.state === 'busy' ? 0.7 : 0.12;
      up += (want - up) * (1 - Math.exp(-(brain.state === 'sleep' ? 1.5 : 9) * dt));
      g.position.y = base - 1.1 + up * 1.35;
      if (brain.state === 'awake') g.rotation.y = Math.atan2(px - p.x, pz - p.z);
      const snap =
        brain.state === 'awake' ? 0.35 + 0.35 * Math.sin(t * 16) : brain.state === 'busy' ? 0.1 * Math.sin(t * 9) - 0.12 : 0.1;
      for (const [j, s] of jaws) j.rotation.y = s * snap;
      g.rotation.x = -0.35 * up;
    },
  };
});
/** ทรายที่แมลงช้างสะบัด */
const GR = 60,
  grains = Array.from({ length: GR }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), t: 0 }));
const sandM = std({ roughness: 1 });
sandM.colorNode = color('#d8c092');
const grainMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 0), sandM, GR);
grainMesh.frustumCulled = false;
add(grainMesh);
let gi = 0;
export function fling(pit, n = 14) {
  for (let i = 0; i < n; i++) {
    const g = grains[gi++ % GR],
      a = R(6.283),
      v = R(3, 8);
    g.p.set(pit.x, C.caveFloor(pit.x, pit.z) + 0.8, pit.z);
    g.v.set(Math.sin(a) * v, R(8, 15), Math.cos(a) * v);
    g.t = 1.4;
  }
}

/* ---------- แสงจากปากรัง ---------- */
{
  const [x, z] = C.GATE_OUT,
    y = C.caveFloor(x, z),
    top = C.caveCeil(x, z),
    m = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
    tint = mix(color('#5f86c8').mul(0.5), color('#ffdf9e'), uDay);
  const soft = pow(
    max(dot(normalView, normalize(cameraPosition.sub(positionWorld)).transformDirection(cameraViewMatrix)).abs(), 0),
    2.2,
  );
  m.colorNode = tint
    .mul(soft)
    .mul(mix(0.12, 0.5, pow(uv().y, 1.4)))
    .mul(
      mx_noise_float(vec3(uv().x.mul(9), uv().y.mul(0.6), time.mul(0.12)))
        .mul(0.35)
        .add(0.8),
    );
  const cone = add(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 5.2, top - y + 1, 40, 1, true), m));
  cone.position.set(x, (y + top) / 2, z);
  const hole = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide });
  hole.colorNode = tint.mul(5);
  const disc = add(new THREE.Mesh(new THREE.CircleGeometry(2.3, 32).rotateX(Math.PI / 2), hole));
  disc.position.set(x, top - 0.25, z);
  // บันไดราก
  const L = [];
  for (const s of [-1, 1])
    L.push(
      part(
        limb(
          [
            [x + s * 0.9, y, z + 1],
            [x + s * 0.75, (y + top) / 2, z + 0.7],
            [x + s * 0.6, top + 1, z],
          ],
          0.16,
          0.12,
          8,
          6,
        ),
        '#8c6a45',
      ),
    );
  for (let i = 1; i < 11; i++)
    L.push(
      part(
        limb(
          [
            [x - 0.95, lerp(y, top, i / 11), z + 1 - i * 0.05],
            [x + 0.95, lerp(y, top, i / 11) + 0.1, z + 1 - i * 0.05],
          ],
          0.09,
          0.08,
          3,
          5,
        ),
        '#a5835a',
      ),
    );
  const lm = std({ roughness: 0.8 });
  lm.opacityNode = nearFade();
  lm.colorNode = vertexColor();
  lm.emissiveNode = baked(vertexColor());
  add(shadowed(new THREE.Mesh(bake(mergeGeometries(L)), lm)));
}

/* ---------- ลูกแก้วกาแล็กซี ---------- */
export const galaxy = new THREE.Group();
export const uMend = uniform(0);
{
  const p = positionGeometry,
    m = phy({ roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 2.4 }),
    sw = mx_fractal_noise_float(vec3(p.x.mul(1.6), p.y.mul(3).add(sin(p.x.mul(3).add(time.mul(0.3)))), p.z.mul(1.6)), 4)
      .mul(0.5)
      .add(0.5),
    star = smoothstep(0.8, 0.95, mx_noise_float(p.mul(16)).mul(0.5).add(0.5)),
    crack = smoothstep(0.03, 0.0, mx_noise_float(p.mul(2.3).add(4)).abs());
  m.colorNode = mix(color('#101a4a'), color('#5a4ad8'), sw);
  m.emissiveNode = mix(color('#1a2a9a'), color('#e07aff'), smoothstep(0.35, 0.8, sw))
    .mul(uMend.mul(1.6).add(0.3))
    .add(color('#fff').mul(star).mul(uMend.add(0.4)))
    .add(mix(color('#000'), color('#ffb040').mul(4), crack.mul(uMend)));
  galaxy.add(shadowed(new THREE.Mesh(ball(48, 32), m)));
  const h = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  h.colorNode = color('#b48cff')
    .mul(smoothstep(0.5, 0, length(uv().sub(0.5))).pow(2))
    .mul(uMend.mul(1.2));
  const s = new THREE.Sprite(h);
  s.scale.setScalar(7);
  galaxy.add(s);
  galaxy.visible = false;
  add(galaxy);
}
scene.add(cave);

/* ---------- เนินปากรังบนสวน ---------- */
{
  const [x, z] = ANTHILL,
    y = heightAt(x, z),
    L = [];
  for (let i = 0; i < 260; i++) {
    const a = i * 2.39996,
      d = 1.7 + Math.sqrt(i / 260) * 5.4,
      px = x + Math.sin(a) * d,
      pz = z + Math.cos(a) * d,
      s = R(0.1, 0.27);
    L.push(
      part(new THREE.IcosahedronGeometry(1, 1), ['#7a5030', '#93643c', '#6a4428'][i % 3], {
        p: [px, heightAt(px, pz) + s * 0.2, pz],
        s,
      }),
    );
  }
  const m = std({ roughness: 0.9 });
  m.colorNode = vertexColor();
  scene.add(shadowed(new THREE.Mesh(mergeGeometries(L), m)));
  const h = new THREE.MeshBasicNodeMaterial();
  h.colorNode = mix(color('#060302'), color('#3a1c08'), smoothstep(0.1, 0.5, length(uv().sub(0.5))));
  const o = new THREE.Mesh(new THREE.CircleGeometry(1.35, 28).rotateX(-Math.PI / 2), h);
  o.position.set(x, y + 0.5, z);
  scene.add(o);
}

const M = new THREE.Matrix4();
/** ความเคลื่อนไหวของรัง: ราชินีหายใจ อำพันลอย ทรายกระเด็น */
export function animateCave(dt, t, look) {
  qBody.position.y = Math.sin(t * 0.9) * 0.04;
  const a = clamp(Math.atan2(look.x - queen.position.x, look.z - queen.position.z), -0.8, 0.8);
  qHead.rotation.y += (a - qHead.rotation.y) * (1 - Math.exp(-3 * dt));
  qHead.rotation.x = 0.28 + Math.sin(t * 0.7) * 0.06;
  amber.rotation.y = t * 0.6;
  amber.children[0].position.y = Math.sin(t * 1.4) * 0.15;
  galaxy.rotation.y = t * 0.5;
  let busy = false;
  grains.forEach((g, i) => {
    if (g.t > 0) {
      g.t -= dt;
      g.v.y -= 30 * dt;
      g.p.addScaledVector(g.v, dt);
      busy = true;
    }
    M.makeTranslation(g.p.x, g.t > 0 ? g.p.y : -99, g.p.z);
    grainMesh.setMatrixAt(i, M);
  });
  grainMesh.visible = busy;
  if (busy) grainMesh.instanceMatrix.needsUpdate = true;
}
