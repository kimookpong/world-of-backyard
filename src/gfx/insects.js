import { FLOWERS } from './props.js';
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  vec2,
  vec3,
  float,
  mix,
  smoothstep,
  sin,
  abs,
  fract,
  pow,
  dot,
  length,
  max,
  uv,
  positionGeometry,
  normalView,
  mx_noise_float,
  mx_worley_noise_float,
  vertexColor,
  color,
  positionViewDirection,
} from 'three/tsl';
import { heightAt as HEIGHT, PERCHES, RHINO_HOME } from '../world/terrain';
import { scene, U, backlit, std, phy, shadowed, R, NORMAL, QT, P, UP, part, ball, limb, chitin, leafGeo } from './stage.js';

/* ---------- แมลง ---------- */
export const EYE = '#0a0705',
  legM = chitin({ roughness: 0.4 }),
  BUGS = [];
export const legSet = (out, up, down, th, col, hips) => {
  const g = part(
    limb(
      [
        [0, 0, 0],
        [out * 0.42, up, 0],
        [out * 0.86, -down * 0.78, 0],
        [out * 1.12, -down, 0.0],
      ],
      th,
      th * 0.38,
      3,
      6,
    ),
    col,
  );
  return hips.flatMap(([x, y, z, yaw], i) =>
    [1, -1].map((s) => {
      const m = shadowed(new THREE.Mesh(g, legM));
      m.position.set(x * s, y, z);
      m.userData = { base: s > 0 ? yaw : Math.PI - yaw, phase: ((i + (s > 0 ? 0 : 1)) % 2) * Math.PI, s };
      m.rotation.order = 'YXZ';
      m.rotation.y = m.userData.base;
      return m;
    }),
  );
};
export const antennae = (p, len, col, th = 0.04) =>
  [1, -1].map((s) =>
    part(
      limb(
        [
          [p[0] * s, p[1], p[2]],
          [p[0] * s + len * 0.35 * s, p[1] + len * 0.45, p[2] + len * 0.35],
          [p[0] * s + len * 0.6 * s, p[1] + len * 0.28, p[2] + len * 0.95],
        ],
        th,
        th * 0.7,
        4,
        5,
      ),
      col,
    ),
  );
const mA = new THREE.Matrix4();
export class Bug {
  constructor(o) {
    Object.assign(this, { yaw: 0, speed: 0, gait: 0, scale: 1, h: 1, wings: [], fly: 0, ...o });
    this.g = new THREE.Group();
    this.body = new THREE.Group();
    this.g.add(this.body);
    this.legs.forEach((l) => this.body.add(l));
    this.parts.forEach((p) => this.body.add(shadowed(p)));
    this.wings.forEach((w) => this.body.add(w));
    this.g.scale.setScalar(this.scale);
    this.pos = new THREE.Vector3(...(o.at || [0, 0, 0]));
    scene.add(this.g);
    BUGS.push(this);
    this.n = new THREE.Vector3(0, 1, 0);
  }
  place(dt, t) {
    const p = this.pos;
    if (!this.fly) {
      if (!this.fixedY) p.y = HEIGHT(p.x, p.z);
      NORMAL(p.x, p.z, this.n);
    } else this.n.lerp(UP, 0.1);
    const f = P.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).clone(),
      r = new THREE.Vector3().crossVectors(this.n, f).normalize();
    f.crossVectors(r, this.n);
    mA.makeBasis(r, this.n, f);
    this.g.quaternion.slerp(QT.setFromRotationMatrix(mA), 1 - Math.exp(-9 * dt));
    this.g.position.copy(p).addScaledVector(this.n, this.h * this.scale);
    this.gait += this.speed * dt * (3.4 / this.scale);
    const a = this.fly ? 0 : Math.min(1, this.speed * 0.6);
    this.legs.forEach((l) => {
      const q = this.gait + l.userData.phase;
      l.rotation.y = l.userData.base + Math.sin(q) * 0.34 * a * l.userData.s;
      l.rotation.z = Math.max(0, Math.cos(q)) * 0.3 * a + (this.fly ? 0.35 : 0) + Math.sin(t * 1.3 + l.userData.phase) * 0.01;
    });
    this.body.position.y = Math.abs(Math.sin(this.gait)) * 0.05 * a + Math.sin(t * 1.7 + this.yaw) * 0.012;
  }
}
export const wingMat = (() => {
  const m = phy({
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.34,
    roughness: 0.12,
    iridescence: 1,
    iridescenceIOR: 1.6,
    envMapIntensity: 1.6,
    depthWrite: false,
  });
  const v = smoothstep(0.35, 0.1, mx_worley_noise_float(vec3(uv().mul(vec2(7, 16)), 0)));
  m.colorNode = mix(color('#3a2f1c'), color('#fff3da'), v);
  m.opacityNode = mix(float(0.62), float(0.22), v);
  m.emissiveNode = U.glow.mul(backlit(2)).mul(0.5);
  return m;
})();
export const wing = (len, wid) => {
  const m = new THREE.Mesh(
    leafGeo(
      len,
      wid,
      14,
      (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.94 + 0.03, 1.25)), 0.6),
      (t, s) => 0.03 * Math.sin(t * 20) + 0.03 * s,
      0.03,
    ),
    wingMat,
  );
  m.rotation.order = 'YXZ';
  return m;
};

// 1) เต่าทอง: พาหนะตัวแรก
export const lady = (() => {
  const G = [
    part(ball(28, 18), '#120b08', { p: [0, -0.15, -0.1], s: [1.75, 0.7, 2.1] }),
    part(ball(28, 18), '#0f0a08', { p: [0, 0.28, 1.75], s: [1.32, 0.78, 0.85] }),
    part(ball(20, 14), '#0c0807', { p: [0, 0.05, 2.5], s: [0.72, 0.52, 0.5] }),
  ];
  for (const s of [1, -1])
    G.push(
      part(ball(14, 10), '#fff4dc', { p: [0.92 * s, 0.52, 2.02], s: [0.36, 0.34, 0.34] }),
      part(ball(12, 10), EYE, { p: [0.55 * s, 0.2, 2.72], s: [0.19, 0.2, 0.19] }),
      part(ball(10, 8), '#fff4dc', { p: [0.28 * s, 0.32, 2.84], s: [0.14, 0.1, 0.1] }),
    );
  G.push(...antennae([0.3, 0.15, 2.85], 0.85, '#5a3a1c', 0.05));
  const body = new THREE.Mesh(mergeGeometries(G), chitin()),
    em = phy({ roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.35, side: THREE.DoubleSide }),
    pg = positionGeometry,
    ax = abs(pg.x);
  let k = float(0);
  for (const [x, y, z, r] of [
    [0.95, 1.0, 0.75, 0.42],
    [1.12, 0.72, -0.7, 0.46],
    [0.55, 1.22, -0.35, 0.38],
    [0.55, 0.6, -1.62, 0.34],
    [0, 1.33, 1.2, 0.42],
  ])
    k = max(k, smoothstep(r, r * 0.86, length(vec3(ax, pg.y, pg.z).sub(vec3(x, y, z)))));
  em.colorNode = mix(mix(color('#c21405'), color('#ff4a10'), smoothstep(0.2, 1.5, pg.y)), color('#0d0706'), k);
  em.roughnessNode = mix(float(0.24), float(0.32), k);
  const el = [1, -1].map((s) => {
    const g = new THREE.SphereGeometry(1, 28, 22, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI, 0, Math.PI * 0.56);
    g.scale(1.98, 1.48, 2.28);
    const p = new THREE.Group(),
      m = shadowed(new THREE.Mesh(g, em));
    m.position.set(0, -0.12, -1.55);
    p.position.set(0, 0.12, 1.35);
    p.add(m);
    p.userData.s = s;
    return p;
  });
  const w = [1, -1].map((s) => {
    const m = wing(5.4, 1.25);
    m.position.set(0.5 * s, 0.85, 0.7);
    m.userData.s = s;
    m.visible = false;
    return m;
  });
  const b = new Bug({
    id: 'lady',
    parts: [body],
    wings: w,
    h: 1.12,
    scale: 1.22,
    at: [PERCHES[0][0], 0, PERCHES[0][1]],
    yaw: -0.62,
    legs: legSet(1.75, 0.42, 1.15, 0.13, '#150d09', [
      [1.05, -0.2, 1.2, -0.45],
      [1.25, -0.25, 0.1, 0.05],
      [1.05, -0.2, -1.0, 0.5],
    ]),
  });
  el.forEach((e) => b.body.add(e));
  b.el = el;
  b.open = 0;
  return b;
})();

// 2) ด้วงกว่าง, แมลงทับ
function beetle({ id, cols, horns, scale, at, yaw, mat, long = 1 }) {
  const [a, b2, c] = cols,
    G = [
      part(ball(30, 20), a, { p: [0, 0.05, -1.1], s: [1.62, 1.12, 2.35 * long] }),
      part(ball(28, 18), b2, { p: [0, 0.18, 1.35], s: [1.42, 0.98, 1.02] }),
      part(ball(18, 12), c, { p: [0, -0.12, 2.4], s: [0.62, 0.5, 0.6] }),
    ];
  for (const s of [1, -1]) G.push(part(ball(10, 8), EYE, { p: [0.52 * s, 0.02, 2.55], s: [0.17, 0.17, 0.17] }));
  G.push(...antennae([0.4, -0.1, 2.8], 0.7, c, 0.045));
  if (horns) {
    G.push(
      part(
        limb(
          [
            [0, 0.7, 1.6],
            [0, 1.5, 2.7],
            [0, 1.55, 3.9],
            [0, 1.1, 4.9],
          ],
          0.36,
          0.15,
          7,
          10,
        ),
        b2,
      ),
    );
    for (const s of [1, -1])
      G.push(
        part(
          limb(
            [
              [0, 1.2, 4.7],
              [0.18 * s, 1.0, 5.05],
              [0.42 * s, 0.72, 5.25],
            ],
            0.15,
            0.05,
            4,
            7,
          ),
          b2,
        ),
        part(
          limb(
            [
              [0, 0.35, 4.95],
              [0.2 * s, 0.6, 5.3],
              [0.42 * s, 0.95, 5.4],
            ],
            0.15,
            0.05,
            4,
            7,
          ),
          c,
        ),
      );
    G.push(
      part(
        limb(
          [
            [0, 0.1, 2.6],
            [0, -0.12, 3.7],
            [0, 0.0, 4.5],
            [0, 0.4, 5.0],
          ],
          0.27,
          0.14,
          7,
          10,
        ),
        c,
      ),
    );
  }
  return new Bug({
    id,
    parts: [new THREE.Mesh(mergeGeometries(G), mat)],
    h: 1.3,
    scale,
    at,
    yaw,
    legs: legSet(2.15, 0.55, 1.35, 0.17, c, [
      [0.95, -0.4, 1.5, -0.6],
      [1.1, -0.45, 0, 0.05],
      [0.95, -0.4, -1.5, 0.6],
    ]),
  });
}
const elytraShade = (m, c) => {
  const p = positionGeometry,
    e = smoothstep(0.35, 0.2, p.z);
  m.colorNode = c
    .mul(mix(1, smoothstep(0.0, 0.05, abs(p.x)).mul(0.85).add(0.15), e))
    .mul(mix(1, sin(p.x.mul(22)).mul(0.12).add(0.94), e));
  return m;
};
const rhinoM = phy({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.5 });
elytraShade(rhinoM, vertexColor());
const jewelM = phy({ roughness: 0.2, metalness: 0.85, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.1 });
{
  const f = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 1.6);
  elytraShade(
    jewelM,
    mix(
      mix(color('#0c9a4a'), color('#35d06a'), vertexColor().r),
      mix(color('#e0a020'), color('#d2401c'), smoothstep(0.55, 1, f)),
      smoothstep(0.15, 0.75, f),
    ).mul(vertexColor().g.mul(0.7).add(0.3)),
  );
}
export const rhino = beetle({
  id: 'rhino',
  cols: ['#6e2a10', '#4a1a0b', '#220c06'],
  horns: true,
  scale: 1.75,
  at: [RHINO_HOME[0], 0, RHINO_HOME[1]],
  yaw: 0.9,
  mat: rhinoM,
});
export const jewel = beetle({
  id: 'jewel',
  cols: ['#40ff40', '#c0ff40', '#404040'],
  horns: false,
  scale: 1.0,
  at: [40, 0, -60],
  yaw: 0.4,
  mat: jewelM,
  long: 1.28,
});

// 3) หอยทาก
export const snail = (() => {
  const m = phy({ roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const u = uv(),
    g0 = [];
  const N = 150,
    rad = 16,
    pos = [],
    uvs = [],
    idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N,
      a = t * Math.PI * 2 * 3.4,
      r = 0.14 * Math.exp(t * 2.95),
      q = r * 0.6,
      cx = (0.38 - 0.38 * t) * 2.6;
    for (let j = 0; j <= rad; j++) {
      const b = (j / rad) * 6.283,
        d = r + Math.cos(b) * q;
      pos.push(cx + Math.sin(b) * q * 1.05, Math.sin(a) * d, Math.cos(a) * d);
      uvs.push(t, j / rad);
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < rad; j++) {
      const a = i * (rad + 1) + j,
        b = a + rad + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  sg.setIndex(idx);
  sg.computeVertexNormals();
  m.side = THREE.DoubleSide;
  const st = sin(u.x.mul(210)).mul(0.5).add(0.5);
  m.colorNode = mix(
    mix(color('#8a4a1c'), color('#e3b06a'), st.mul(0.7)),
    color('#54250e'),
    smoothstep(0.09, 0.05, abs(u.y.sub(0.25))),
  );
  m.emissiveNode = color('#ff9a40').mul(U.sunC).mul(U.sunI).mul(backlit(1.6)).mul(0.02);
  const shell = new THREE.Mesh(sg, m);
  shell.position.set(-0.35, 2.7, -0.7);
  shell.rotation.set(0.45, 0, 0.16);
  shell.scale.setScalar(0.72);
  const bm = phy({ roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.25 });
  const n = mx_worley_noise_float(positionGeometry.mul(2.6));
  bm.colorNode = mix(color('#6d5638'), color('#cdb07c'), n);
  bm.emissiveNode = color('#ffb060').mul(U.sunC).mul(U.sunI).mul(backlit(1.6)).mul(0.03);
  const G = [
    limb(
      [
        [0, 0.12, -4.6],
        [0, 0.35, -2.6],
        [0, 0.7, 0],
        [0, 0.75, 2.4],
        [0, 1.25, 3.9],
        [0, 1.55, 4.6],
      ],
      0.12,
      0.62,
      8,
      14,
    ),
  ];
  const p = G[0].attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i),
      w = 1 + 1.15 * Math.exp(-Math.pow((z + 0.3) / 2.6, 2));
    p.setX(i, p.getX(i) * w * 1.35);
    if (p.getY(i) < 0.35) p.setY(i, Math.max(p.getY(i), 0.02));
  }
  G[0].computeVertexNormals();
  G.push(ball(18, 12).scale(0.72, 0.62, 0.7).translate(0, 1.55, 4.5));
  for (const s of [1, -1])
    G.push(
      limb(
        [
          [0.3 * s, 1.9, 4.7],
          [0.55 * s, 2.8, 5.2],
          [0.7 * s, 3.5, 5.5],
        ],
        0.13,
        0.08,
        5,
        7,
      ),
      ball(10, 8)
        .scale(0.16, 0.16, 0.16)
        .translate(0.7 * s, 3.55, 5.52),
      limb(
        [
          [0.25 * s, 1.4, 5.0],
          [0.4 * s, 1.3, 5.6],
        ],
        0.09,
        0.06,
        4,
        6,
      ),
    );
  return new Bug({
    id: 'snail',
    parts: [
      shell,
      new THREE.Mesh(
        mergeGeometries(
          G.map((g) => {
            g = g.index ? g.toNonIndexed() : g;
            return g;
          }),
        ),
        bm,
      ),
    ],
    legs: [],
    h: 0,
    scale: 1.25,
    at: [-44, 0, -26],
    yaw: 1.2,
  });
})();

// 4) ผีเสื้อหนอนใบรัก
const flyM = std({ side: THREE.DoubleSide, roughness: 0.55 });
{
  const p = uv(),
    n = mx_noise_float(vec3(p.mul(vec2(5, 3)), 2));
  const edge = smoothstep(0.74, 0.86, abs(p.x.sub(0.5)).mul(2).max(p.y).add(n.mul(0.06))),
    vein = smoothstep(0.12, 0.03, abs(fract(p.x.mul(5).add(0.5)).sub(0.5))).mul(0.8),
    dots = smoothstep(0.3, 0.2, mx_worley_noise_float(vec3(p.mul(vec2(9, 13)), 0))).mul(edge);
  const c = mix(mix(mix(color('#d9480a'), color('#ff9a1c'), p.y), color('#160a06'), max(edge, vein)), color('#fff6e4'), dots);
  flyM.colorNode = c;
  flyM.emissiveNode = c.mul(U.sunC).mul(U.sunI).mul(backlit(1.3).mul(0.1).add(0.01));
}
const flyW = (() => {
  const f = leafGeo(
      4.0,
      1.55,
      12,
      (t) => Math.pow(t, 0.55) * (1.15 - 0.55 * t * t) * 0.95,
      (t, s) => 0.12 * Math.sin(t * 3),
      0,
    ).rotateY(0.42),
    b = leafGeo(
      2.9,
      1.5,
      12,
      (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.85 + 0.08, 0.8)), 0.55),
      () => -0.04,
      0,
    ).rotateY(1.5);
  return mergeGeometries([f.rotateY(0.35), b.rotateY(0.35)]);
})();
export const flies = [0, 1, 2, 3].map((i) => {
  const G = [
    part(ball(12, 10), '#140b07', { p: [0, 0, 0.3], s: [0.24, 0.26, 0.6] }),
    part(ball(12, 10), '#1d110a', { p: [0, -0.06, -1], s: [0.17, 0.17, 1.05] }),
    part(ball(10, 8), '#140b07', { p: [0, 0.04, 1.0], s: [0.22, 0.2, 0.22] }),
    ...antennae([0.08, 0.1, 1.1], 1.3, '#140b07', 0.025),
  ];
  const w = [1, -1].map((s) => {
    const p = new THREE.Group(),
      m = shadowed(new THREE.Mesh(flyW, flyM));
    m.scale.x = 1;
    p.add(m);
    p.scale.x = s;
    p.userData.s = s;
    return p;
  });
  return new Bug({
    id: 'butterfly',
    parts: [new THREE.Mesh(mergeGeometries(G), legM)],
    wings: w,
    legs: [],
    h: 0,
    fly: 1,
    scale: R(0.95, 1.25),
    k: i,
    c: [
      [2, -19],
      [-14, -34],
      [20, -34],
      [5, -62],
    ][i],
  });
});

// 5) ผึ้ง
const beeM = std({ roughness: 0.75 });
{
  const z = positionGeometry.z;
  beeM.colorNode = vertexColor().mul(mix(1, mix(0.06, 1, smoothstep(-0.25, 0.25, sin(z.mul(8.5)))), smoothstep(-0.35, -0.5, z)));
  beeM.emissiveNode = color('#ffb030')
    .mul(U.sunI)
    .mul(backlit(1.4))
    .mul(pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 2))
    .mul(0.16);
}
export const bees = [0, 1, 2].map((i) => {
  const G = [
    part(ball(18, 14), '#f2a51a', { p: [0, -0.08, -1.15], s: [0.62, 0.6, 1.05] }),
    part(ball(18, 14), '#c98a2a', { p: [0, 0.05, 0.2], s: [0.62, 0.6, 0.62] }),
    part(ball(14, 12), '#2a1a0c', { p: [0, -0.05, 0.98], s: [0.42, 0.44, 0.32] }),
    ...antennae([0.12, 0.15, 1.25], 0.55, '#140b07', 0.035),
  ];
  for (const s of [1, -1])
    G.push(
      part(ball(10, 8), EYE, { p: [0.3 * s, 0.05, 1.04], s: [0.17, 0.27, 0.2] }),
      part(
        limb(
          [
            [0.3 * s, -0.4, 0],
            [0.6 * s, -0.8, -0.4],
            [0.45 * s, -1.2, -0.8],
          ],
          0.06,
          0.04,
          3,
          5,
        ),
        '#2a1a0c',
      ),
      part(
        limb(
          [
            [0.3 * s, -0.4, 0.3],
            [0.6 * s, -0.8, 0.3],
            [0.5 * s, -1.1, 0.1],
          ],
          0.06,
          0.04,
          3,
          5,
        ),
        '#2a1a0c',
      ),
    );
  const w = [1, -1].map((s) => {
    const m = wing(2, 0.42);
    m.position.set(0.2 * s, 0.5, 0.2);
    m.userData.s = s;
    return m;
  });
  return new Bug({
    id: 'bee',
    parts: [new THREE.Mesh(mergeGeometries(G), beeM)],
    wings: w,
    legs: [],
    h: 0,
    fly: 1,
    scale: 0.95,
    k: i,
    f: FLOWERS[[0, 2, 4][i]],
  });
});

// 6) แมลงปอเกาะปลายกิ่ง
export const dragon = (() => {
  const m = chitin({ roughness: 0.25, metalness: 0.25 }),
    G = [
      part(ball(18, 12), '#c0271a', { p: [0, 0.1, 0.6], s: [0.48, 0.55, 0.85] }),
      part(ball(16, 12), '#7a1510', { p: [0, 0.2, 1.75], s: [0.3, 0.3, 0.3] }),
    ];
  for (const s of [1, -1]) G.push(part(ball(16, 12), '#b8301a', { p: [0.27 * s, 0.3, 1.78], s: [0.33, 0.36, 0.33] }));
  for (let i = 0; i < 8; i++)
    G.push(
      part(ball(12, 10), i % 2 ? '#d8391f' : '#ef5a2a', {
        p: [0, 0.12 + 0.02 * i, -0.5 - i * 0.62],
        s: [0.19 - 0.008 * i, 0.19 - 0.008 * i, 0.4],
      }),
    );
  const w = [
    [1, 0.75, 1.42],
    [-1, 0.75, 1.42],
    [1, 0.2, 1.68],
    [-1, 0.2, 1.68],
  ].map(([s, z, a]) => {
    const q = wing(5, 0.56);
    q.position.set(0.15 * s, 0.5, z);
    q.userData = { s, a };
    q.rotation.y = s * a;
    return q;
  });
  return new Bug({
    id: 'dragonfly',
    parts: [new THREE.Mesh(mergeGeometries(G), m)],
    wings: w,
    h: 0.35,
    scale: 1.35,
    fly: 1,
    at: [20, HEIGHT(20, -30) + 9.2, -30],
    yaw: 2.6,
    legs: legSet(0.8, 0.1, 0.75, 0.06, '#1a0d08', [
      [0.2, -0.25, 1.1, -0.6],
      [0.22, -0.28, 0.7, 0.1],
      [0.2, -0.28, 0.3, 0.7],
    ]),
  });
})();
{
  const r = std({ roughness: 0.8 });
  r.colorNode = color('#6d5530');
  const x = 20,
    z = -30,
    y = HEIGHT(x, z);
  scene.add(
    shadowed(
      new THREE.Mesh(
        limb(
          [
            [x + 2.6, y - 1, z + 2],
            [x + 1.2, y + 4, z + 0.8],
            [x, y + 8.95, z],
          ],
          0.34,
          0.14,
          8,
          8,
        ),
        r,
      ),
    ),
  );
}
