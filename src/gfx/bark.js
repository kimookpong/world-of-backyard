/* เปลือกต้นมะม่วง ใช้ทั้งโคนต้นในสวนและกิ่งในบทที่ 3 */
import * as THREE from 'three/webgpu';
import { color, mix, mx_noise_float, normalMap, normalWorld, positionWorld, smoothstep, texture, uv, vec2 } from 'three/tsl';
import { h2, lerp } from '../world/noise';
import { fades, std } from './stage.js';

/** แผ่นเปลือกยาวตามกิ่ง คั่นด้วยร่องลึก ต่อขอบได้ คืนเส้นตั้งฉากในช่อง rgb และความสูงในช่อง a */
const barkT = (() => {
  const N = 512,
    H = new Float32Array(N * N),
    mod = (a, p) => ((a % p) + p) % p;
  const pv = (x, y, px, py, s) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      f = x - i,
      g = y - j,
      u = f * f * (3 - 2 * f),
      v = g * g * (3 - 2 * g),
      q = (a, b) => h2(mod(a, px) + s, mod(b, py) + s * 3);
    return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), v);
  };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N,
        wx = u * 9 + (pv(u * 5, v * 7, 5, 7, 3) - 0.5) * 1.5,
        wy = v * 7 + (pv(u * 6, v * 5, 6, 5, 8) - 0.5) * 1.1,
        i = Math.floor(wx),
        j = Math.floor(wy);
      let a = 9,
        b = 9,
        id = 0;
      for (let dx = -1; dx < 2; dx++)
        for (let dy = -1; dy < 2; dy++) {
          const px = mod(i + dx, 9),
            py = mod(j + dy, 7),
            d = Math.hypot(i + dx + h2(px + 1, py + 5) - wx, (j + dy + h2(px + 11, py + 2) - wy) * 0.8);
          if (d < a) [b, a, id] = [a, d, h2(px + 4, py + 9)];
          else if (d < b) b = d;
        }
      const edge = Math.min(1, (b - a) * 3.4),
        grain = pv(u * 58, v * 9, 58, 9, 20) * 0.6 + pv(u * 26, v * 5, 26, 5, 31) * 0.4;
      H[y * N + x] = edge ** 0.45 * (0.46 + 0.2 * id) + grain * 0.42;
    }
  const at = (x, y) => H[mod(y, N) * N + mod(x, N)],
    D = new Uint8Array(N * N * 4),
    n = new THREE.Vector3();
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      n.set((at(x - 1, y) - at(x + 1, y)) * 4.5, (at(x, y - 1) - at(x, y + 1)) * 4.5, 1).normalize();
      D.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128, Math.min(255, at(x, y) * 245)], (y * N + x) * 4);
    }
  const t = new THREE.DataTexture(D, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
})();
/** uv เป็นหน่วยเซนติเมตร: u รอบกิ่ง v ตามความยาว ร่องเปลือกจึงวิ่งตามกิ่งเสมอ */
export function barkMat(size = 1) {
  const m = std({ roughness: 0.88 }),
    q = uv().mul(vec2(0.105 / size, 0.036 / size)),
    t = texture(barkT, q),
    h = t.a,
    big = mx_noise_float(positionWorld.mul(0.09)).mul(0.5).add(0.5),
    mid = mx_noise_float(positionWorld.mul(0.34)).mul(0.5).add(0.5),
    up = smoothstep(0.35, 0.95, normalWorld.y),
    wood = mix(
      mix(color('#38261a'), color('#8d6c4c'), smoothstep(0.1, 0.75, h)),
      color('#c4a27c'),
      smoothstep(0.7, 1, h).mul(mid),
    ),
    lichen = smoothstep(0.62, 0.74, mid.mul(0.75).add(h.mul(0.25))),
    moss = smoothstep(0.52, 0.74, big.mul(0.62).add(mid.mul(0.3)).add(up.mul(0.14)));
  m.colorNode = mix(
    mix(wood, color('#a9b596').mul(h.mul(0.6).add(0.45)), lichen.mul(0.5)),
    mix(color('#4a6418'), color('#93ad3e'), h.mul(0.6).add(mid.mul(0.4))),
    moss.mul(up).mul(0.78),
  );
  m.normalNode = normalMap(t.rgb, vec2(0.8, 0.8));
  return fades(m);
}
/** สร้างผิวจากตารางจุด rows × cols แล้วคำนวณเส้นตั้งฉากให้รอยต่อเรียบ at(i, j) = [x, y, z, u, v, lift] */
export function sheet(rows, cols, at) {
  const n = (rows + 1) * (cols + 1),
    P = new Float32Array(n * 3),
    UV = new Float32Array(n * 2),
    L = new Float32Array(n),
    I = [];
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const k = i * (cols + 1) + j,
        [x, y, z, u, v, l = 0] = at(i, j);
      P.set([x, y, z], k * 3);
      UV.set([u, v], k * 2);
      L[k] = l;
      if (i < rows && j < cols) {
        const c = k + cols + 1;
        I.push(k, c, k + 1, k + 1, c, c + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('lift', new THREE.BufferAttribute(L, 1));
  g.setIndex(I);
  g.computeVertexNormals();
  // จุดแรกกับจุดสุดท้ายของแถวที่ครบวงเป็นจุดเดียวกัน
  const N = g.attributes.normal,
    a = new THREE.Vector3(),
    b = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    const p = i * (cols + 1),
      q = p + cols;
    if (Math.hypot(P[p * 3] - P[q * 3], P[p * 3 + 1] - P[q * 3 + 1], P[p * 3 + 2] - P[q * 3 + 2]) > 0.01) continue;
    a.fromBufferAttribute(N, p).add(b.fromBufferAttribute(N, q)).normalize();
    N.setXYZ(p, a.x, a.y, a.z);
    N.setXYZ(q, a.x, a.y, a.z);
  }
  return g;
}
