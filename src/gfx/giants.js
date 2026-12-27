import * as T from 'three/tsl';
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  Fn,
  vec3,
  float,
  mix,
  smoothstep,
  abs,
  pow,
  dot,
  normalize,
  max,
  varying,
  instanceIndex,
  positionLocal,
  positionGeometry,
  normalView,
  mx_noise_float,
  Discard,
  vertexColor,
  color,
  positionViewDirection,
} from 'three/tsl';
import { clamp as clampN, lerp } from '../world/terrain';
import { QS, scene, U, backlit, std, phy, shadowed, M, part, ball, limb, leafGeo, NOFX } from './stage.js';
import { Bug } from './insects.js';

/* ---------- ยักษ์ประจำสวน: แมว หนู นก ----------
   รูปทรงมาจาก SDF (รวมก้อนแบบเนียน) -> surface nets, ขนใช้ shell texturing */
export function sdfMesh(prims, k, lo, hi, h) {
  const smin = (a, b) => {
    const q = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - q * q * k * 0.25;
  };
  const F = (x, y, z) => {
    const ax = Math.abs(x);
    let d = 1e3;
    for (const p of prims) {
      const X = p.m ? ax : x;
      let e;
      if (p.e) {
        const [a, b, c, r, s, t] = p.e,
          u = (X - a) / r,
          v = (y - b) / s,
          w = (z - c) / t;
        const l = Math.sqrt(u * u + v * v + w * w),
          g = Math.sqrt((u * u) / (r * r) + (v * v) / (s * s) + (w * w) / (t * t)) || 1e-6;
        e = (l * (l - 1)) / g;
      } else {
        const [a, b, c, a2, b2, c2, r0, r1] = p.c,
          dx = a2 - a,
          dy = b2 - b,
          dz = c2 - c,
          q = clampN(((X - a) * dx + (y - b) * dy + (z - c) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
        e = Math.hypot(X - a - dx * q, y - b - dy * q, z - c - dz * q) - lerp(r0, r1, q);
      }
      d = smin(d, e);
    }
    return d;
  };
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1),
    [A, B, Z] = n,
    V = new Float32Array(A * B * Z),
    id = (i, j, l) => i + A * (j + B * l);
  for (let l = 0; l < Z; l++)
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) V[id(i, j, l)] = F(lo[0] + i * h, lo[1] + j * h, lo[2] + l * h);
  const I = new Int32Array(A * B * Z).fill(-1),
    pos = [],
    idx = [];
  const ed = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  for (let l = 0; l < Z - 1; l++)
    for (let j = 0; j < B - 1; j++)
      for (let i = 0; i < A - 1; i++) {
        const v = [];
        let s = 0;
        for (let c = 0; c < 8; c++) {
          v[c] = V[id(i + (c & 1), j + ((c >> 1) & 1), l + (c >> 2))];
          if (v[c] < 0) s++;
        }
        if (s === 0 || s === 8) continue;
        let x = 0,
          y = 0,
          z = 0,
          m = 0;
        for (const [a, b] of ed)
          if (v[a] < 0 !== v[b] < 0) {
            const t = v[a] / (v[a] - v[b]);
            x += lerp(a & 1, b & 1, t);
            y += lerp((a >> 1) & 1, (b >> 1) & 1, t);
            z += lerp(a >> 2, b >> 2, t);
            m++;
          }
        I[id(i, j, l)] = pos.length / 3;
        pos.push(lo[0] + (i + x / m) * h, lo[1] + (j + y / m) * h, lo[2] + (l + z / m) * h);
      }
  const quad = (a, b, c, d, f) => (f ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c));
  for (let l = 1; l < Z - 1; l++)
    for (let j = 1; j < B - 1; j++)
      for (let i = 1; i < A - 1; i++) {
        const s = V[id(i, j, l)] < 0;
        if (s !== V[id(i + 1, j, l)] < 0) quad(I[id(i, j - 1, l - 1)], I[id(i, j, l - 1)], I[id(i, j, l)], I[id(i, j - 1, l)], s);
        if (s !== V[id(i, j + 1, l)] < 0) quad(I[id(i - 1, j, l - 1)], I[id(i - 1, j, l)], I[id(i, j, l)], I[id(i, j, l - 1)], s);
        if (s !== V[id(i, j, l + 1)] < 0) quad(I[id(i - 1, j - 1, l)], I[id(i, j - 1, l)], I[id(i, j, l)], I[id(i - 1, j, l)], s);
      }
  const g = new THREE.BufferGeometry(),
    nr = new Float32Array(pos.length),
    e = h * 0.6,
    v = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    v.set(F(x + e, y, z) - F(x - e, y, z), F(x, y + e, z) - F(x, y - e, z), F(x, y, z + e) - F(x, y, z - e))
      .normalize()
      .toArray(nr, i);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
  g.setIndex(idx);
  return g;
}
export function fur(geo, { len, dens, shells, col, rough = 0.72, sway = null, sheen = 0.5 }) {
  shells = NOFX.has('fur') ? 2 : Math.ceil(shells * QS.shells);
  const m = std({ roughness: rough }),
    t = varying(float(instanceIndex).div(shells - 1)),
    pg = positionGeometry;
  m.positionNode = Fn(() => {
    const p = positionLocal.add(normalize(T.normalGeometry).mul(t.mul(len))).toVar();
    p.y.subAssign(t.mul(t).mul(len * 0.45));
    if (sway) p.addAssign(sway());
    return p;
  })();
  m.opacityNode = Fn(() => {
    const n = mx_noise_float(pg.mul(dens)).mul(0.5).add(0.5);
    Discard(t.greaterThan(0.01).and(n.lessThan(t.mul(0.62).add(0.2))));
    return float(1);
  })();
  const c = col(pg);
  m.colorNode = c.mul(mix(0.5, 1.12, t));
  m.emissiveNode = c
    .mul(U.sunC)
    .mul(U.sunI)
    .mul(backlit(1.3))
    .mul(pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 2))
    .mul(t)
    .mul(sheen * 0.4);
  const k = new THREE.InstancedMesh(geo, m, shells);
  for (let i = 0; i < shells; i++) k.setMatrixAt(i, M.identity());
  k.frustumCulled = false;
  return shadowed(k);
}
export const whisk = (p, q, n, sp, len, mat) => {
  const L = [];
  for (const s of [1, -1])
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * sp;
      L.push(
        limb(
          [
            [p * s, q[0], q[1]],
            [(p + len * 0.55) * s, q[0] + a * len * 0.5 + len * 0.05, q[1] + len * 0.08],
            [(p + len) * s, q[0] + a * len - len * 0.08, q[1] - len * 0.12],
          ],
          len * 0.008,
          len * 0.002,
          4,
          4,
        ),
      );
    }
  return shadowed(new THREE.Mesh(mergeGeometries(L), mat), false);
};
export const whiteM = std({ roughness: 0.4 });
whiteM.colorNode = color('#fffaf0');
whiteM.emissiveNode = U.sunC.mul(U.sunI).mul(backlit(1.5)).mul(0.06);
export const pinkM = phy({ roughness: 0.42, clearcoat: 0.4 });
pinkM.colorNode = color('#e39a90');
pinkM.emissiveNode = color('#ff5a3a').mul(U.sunI).mul(backlit(1.6)).mul(0.022);
export const beadM = phy({ roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2 });
beadM.colorNode = color('#0a0606');

// หนูหริ่ง: ตัวยาว 8 ซม. = ช้างสำหรับตัวเอก
export const mouse = (() => {
  const geo = sdfMesh(
    [
      { e: [0, 2.7, -1.6, 2.25, 2.3, 3.3] },
      { e: [0, 2.3, 1.6, 1.65, 1.65, 2.1] },
      { e: [0, 2.75, 3.9, 1.3, 1.25, 1.6] },
      { c: [0, 2.5, 4.7, 0, 2.2, 6.1, 0.9, 0.36] },
    ],
    1.1,
    [-3.2, -0.3, -5.8],
    [3.2, 5.8, 7.2],
    0.24,
  );
  const f = fur(geo, {
    len: 0.42,
    dens: 11,
    shells: 11,
    sheen: 0.8,
    col: (p) =>
      mix(
        color('#e9dcc6'),
        mix(color('#7a5a3e'), color('#a9835a'), mx_noise_float(p.mul(3)).mul(0.5).add(0.5)),
        smoothstep(1.3, 2.5, p.y),
      ),
  });
  const G = [];
  for (const s of [1, -1])
    G.push(
      ball(20, 14)
        .scale(0.86, 0.92, 0.16)
        .rotateY(0.6 * s)
        .rotateX(-0.25)
        .translate(1.3 * s, 4.25, 3.0),
    );
  G.push(ball(10, 8).scale(0.2, 0.17, 0.16).translate(0, 2.25, 6.5));
  const pink = shadowed(new THREE.Mesh(mergeGeometries(G), pinkM));
  const eye = new THREE.Mesh(
      mergeGeometries(
        [1, -1].map((s) =>
          ball(14, 10)
            .scale(0.42, 0.45, 0.42)
            .translate(1.2 * s, 3.3, 4.95),
        ),
      ),
      beadM,
    ),
    tail = shadowed(
      new THREE.Mesh(
        limb(
          [
            [0, 1.8, -4.5],
            [0.4, 0.9, -6.6],
            [1.6, 0.5, -9],
            [0.8, 0.6, -11.8],
          ],
          0.3,
          0.07,
          8,
          8,
        ),
        pinkM,
      ),
    );
  const foot = limb(
      [
        [0, 0, 0],
        [0.1, -0.75, 0.25],
        [0.1, -1.15, 0.75],
      ],
      0.32,
      0.16,
      4,
      6,
    ),
    legs = [
      [1.3, 1.35, 2.4, 0],
      [-1.3, 1.35, 2.4, Math.PI],
      [1.7, 1.35, -2.6, Math.PI],
      [-1.7, 1.35, -2.6, 0],
    ].map(([x, y, z, p]) => {
      const l = shadowed(new THREE.Mesh(foot, pinkM));
      l.position.set(x, y, z);
      l.userData = { phase: p, s: 0.3 };
      l.rotation.order = 'YXZ';
      return l;
    });
  const b = new Bug({
    id: 'mouse',
    parts: [pink, eye, tail, whisk(0.55, [2.2, 6.0], 5, 0.9, 2.4, whiteM)],
    legs: [],
    h: 0,
    at: [-13, 0, -58],
    yaw: 1,
  });
  b.body.add(f);
  b.feet = legs;
  legs.forEach((l) => b.body.add(l));
  return b;
})();

// นกกางเขนบ้าน
export const bird = (() => {
  const g = new THREE.Group(),
    body = new THREE.Group(),
    head = new THREE.Group();
  g.add(body);
  body.add(head);
  head.position.set(0, 13.4, 3.2);
  const ink = (n) => mix(color('#0c0f18'), color('#26324e'), n),
    noise = (p) =>
      mx_noise_float(p.mul(vec3(1.6, 1.6, 0.7)))
        .mul(0.5)
        .add(0.5);
  const bg = sdfMesh(
    [{ c: [0, 9.1, -3, 0, 11.4, 2.2, 2.9, 3.0] }, { m: 1, e: [2.5, 9.7, -2.6, 1.0, 2.3, 5.2] }, { e: [0, 13, 3, 2.2, 2.2, 2.2] }],
    1.5,
    [-5, 4.5, -9.5],
    [5, 16.5, 7],
    0.32,
  );
  body.add(
    fur(bg, {
      len: 0.55,
      dens: 5.5,
      shells: 9,
      rough: 0.45,
      sheen: 0.25,
      col: (p) => {
        const belly = smoothstep(9.4, 8.3, p.y.sub(p.z.mul(0.12))),
          bar = smoothstep(2.35, 2.7, abs(p.x)).mul(smoothstep(0.55, 0.35, abs(p.y.sub(10.4).sub(p.z.mul(0.12)))));
        return mix(ink(noise(p)), color('#f6f3ea'), belly.max(bar));
      },
    }),
  );
  head.add(
    fur(
      sdfMesh(
        [{ e: [0, 1.2, 0.4, 2.25, 2.15, 2.4] }, { e: [0, 0.9, 2.2, 1.1, 1.0, 1.2] }],
        0.9,
        [-3.2, -1.8, -3],
        [3.2, 4.4, 4.4],
        0.3,
      ),
      { len: 0.42, dens: 6, shells: 9, rough: 0.45, sheen: 0.25, col: (p) => ink(noise(p)) },
    ),
  );
  const dk = phy({ roughness: 0.35, clearcoat: 0.6 });
  dk.colorNode = color('#14131a');
  const bk = [];
  bk.push(
    limb(
      [
        [0, 1.05, 2.7],
        [0, 1.05, 4.0],
        [0, 0.82, 5.4],
      ],
      0.55,
      0.05,
      5,
      8,
    ),
    limb(
      [
        [0, 0.72, 2.7],
        [0, 0.68, 3.8],
        [0, 0.72, 4.9],
      ],
      0.42,
      0.05,
      5,
      8,
    ),
  );
  head.add(
    shadowed(new THREE.Mesh(mergeGeometries(bk), dk)),
    new THREE.Mesh(
      mergeGeometries(
        [1, -1].map((s) =>
          ball(14, 10)
            .scale(0.36, 0.4, 0.4)
            .translate(1.62 * s, 1.65, 1.7),
        ),
      ),
      beadM,
    ),
  );
  const tm = std({ roughness: 0.45, side: THREE.DoubleSide });
  tm.colorNode = mix(color('#10131d'), color('#f4f1e8'), varying(vertexColor().r));
  const T1 = [];
  for (let i = -3; i <= 3; i++) {
    const q = part(
      leafGeo(
        11.5,
        0.62,
        8,
        (t) => 0.55 + 0.45 * Math.sin(t * 2.6),
        () => 0,
        0.1,
      )
        .rotateZ(0)
        .rotateX(-2.45 + Math.abs(i) * 0.03)
        .rotateY(i * 0.085),
      Math.abs(i) > 1 ? '#ffffff' : '#000000',
      { p: [i * 0.18, 9.6 - Math.abs(i) * 0.08, -5.6] },
    );
    T1.push(q);
  }
  const tail = shadowed(new THREE.Mesh(mergeGeometries(T1), tm));
  body.add(tail);
  // ปีกกาง ใช้เฉพาะตอนบิน
  const fan = [part(ball(14, 10), '#000000', { p: [2.6, 0, 0.2], s: [3.4, 0.7, 1.1] })];
  for (let i = 0; i < 11; i++) {
    const f = leafGeo(
      13.5 - i * 0.62,
      0.95,
      7,
      (t) => 0.5 + 0.5 * Math.sin(0.5 + t * 2.3),
      () => 0,
      0.12,
    );
    fan.push(part(f.rotateY(1.42 + i * 0.145), i > 6 ? '#ffffff' : '#000000', { p: [5.6 - i * 0.55, -0.04 * i, -0.12 * i] }));
  }
  const fanG = mergeGeometries(fan);
  const wings = [1, -1].map((s) => {
    const w = new THREE.Group(),
      m = shadowed(new THREE.Mesh(fanG, tm));
    m.scale.x = s;
    w.position.set(1.9 * s, 11, 0.6);
    w.userData.s = s;
    w.visible = false;
    w.add(m);
    body.add(w);
    return w;
  });
  const L = [];
  for (const s of [1, -1]) {
    L.push(
      limb(
        [
          [1.2 * s, 7, -0.6],
          [1.35 * s, 3.6, -1.2],
          [1.3 * s, 0.25, 0.2],
        ],
        0.32,
        0.2,
        5,
        7,
      ),
    );
    for (const a of [-0.5, 0, 0.5, 3.14])
      L.push(
        limb(
          [
            [1.3 * s, 0.25, 0.2],
            [1.3 * s + Math.sin(a) * 1.1, 0.3, 0.2 + Math.cos(a) * 1.2],
            [1.3 * s + Math.sin(a) * 1.9, 0.08, 0.2 + Math.cos(a) * 2],
          ],
          0.18,
          0.07,
          4,
          6,
        ),
      );
  }
  g.add(shadowed(new THREE.Mesh(mergeGeometries(L), dk)));
  scene.add(g);
  return {
    g,
    body,
    head,
    wings,
    pos: new THREE.Vector3(30, 0, -74),
    yaw: 0.4,
    hop: 1,
    from: new THREE.Vector3(),
    to: new THREE.Vector3(30, 0, -74),
    next: 2,
    peck: 0,
    hy: 0,
    ht: 0,
  };
})();
