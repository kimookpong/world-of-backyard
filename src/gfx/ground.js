import * as T from 'three/tsl';
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  vec2,
  vec3,
  vec4,
  float,
  mix,
  smoothstep,
  normalize,
  length,
  time,
  positionWorld,
  cameraViewMatrix,
  mx_noise_float,
  mx_fractal_noise_float,
  color,
} from 'three/tsl';
import { heightAt as HEIGHT, clamp as clampN, lerp, h2, openness, PUDDLE, WATER_Y, channelZ } from '../world/terrain';
import { scene, std, phy, shadowed } from './stage.js';

/* ---------- พื้นดิน ---------- */
function soilTextures() {
  const N = 512,
    H = new Float32Array(N * N);
  const pv = (x, y, p, s) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    let f = x - i,
      g = y - j;
    f = f * f * (3 - 2 * f);
    g = g * g * (3 - 2 * g);
    const q = (a, b) => h2((((a % p) + p) % p) + s, (((b % p) + p) % p) + s * 3);
    return lerp(lerp(q(i, j), q(i + 1, j), f), lerp(q(i, j + 1), q(i + 1, j + 1), f), g);
  };
  const cell = (x, y, p, s) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    let m = 9;
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++) {
        const u = (((i + a) % p) + p) % p,
          v = (((j + b) % p) + p) % p;
        m = Math.min(m, Math.hypot(i + a + h2(u + s, v) - x, j + b + h2(u, v + s) - y));
      }
    return m;
  };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N;
      let h = 0,
        a = 0.5;
      for (let o = 0, p = 6; o < 5; o++, p *= 2, a *= 0.55) h += a * pv(u * p, v * p, p, o * 11);
      h += Math.max(0, 0.42 - cell(u * 26, v * 26, 26, 5)) * 0.75 + Math.max(0, 0.4 - cell(u * 60, v * 60, 60, 9)) * 0.4;
      H[y * N + x] = h;
    }
  const n = new Uint8Array(N * N * 4),
    c = new Uint8Array(N * N * 4),
    at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      const v = new THREE.Vector3((at(x - 1, y) - at(x + 1, y)) * 7, (at(x, y - 1) - at(x, y + 1)) * 7, 1).normalize();
      n[i] = v.x * 127 + 128;
      n[i + 1] = v.y * 127 + 128;
      n[i + 2] = v.z * 127 + 128;
      n[i + 3] = 255;
      const g = clampN(at(x, y) * 190, 0, 255);
      c[i] = c[i + 1] = c[i + 2] = g;
      c[i + 3] = 255;
    }
  return [n, c].map((d) => {
    const t = new THREE.DataTexture(d, N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  });
}
export const [soilN, soilH] = soilTextures();
{
  const g = new THREE.PlaneGeometry(420, 420, 420, 420).rotateX(-Math.PI / 2),
    p = g.attributes.position,
    m = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i) - 60;
    p.setXYZ(i, x, HEIGHT(x, z), z);
    m[i] = openness(x, z);
  }
  g.setAttribute('grassy', new THREE.BufferAttribute(m, 1));
  g.computeVertexNormals();
  const mat = std({ roughness: 0.94, normalMap: soilN, normalScale: new THREE.Vector2(1.25, 1.25) });
  const w = positionWorld.xz,
    hgt = T.texture(soilH, w.mul(0.11))
      .r.mul(0.6)
      .add(T.texture(soilH, w.mul(0.37).add(0.3)).r.mul(0.4));
  soilN.repeat.set(52, 52);
  const big = mx_fractal_noise_float(vec3(w.mul(0.05), 1), 3)
      .mul(0.5)
      .add(0.5),
    gr = T.attribute('grassy', 'float');
  const soil = mix(color('#3a2413'), color('#a87a46'), hgt.mul(0.9).add(big.mul(0.35)).sub(0.1));
  const moss = mix(color('#27370c'), color('#6d8a24'), hgt);
  const wet = smoothstep(PUDDLE.r * 1.45, PUDDLE.r * 0.95, length(w.sub(vec2(PUDDLE.x, PUDDLE.z)))).max(
    smoothstep(WATER_Y + 1.5, WATER_Y + 0.3, positionWorld.y)
      .mul(smoothstep(-26, -34, w.y))
      .mul(smoothstep(-66, -58, w.y)),
  );
  mat.colorNode = mix(soil, moss, smoothstep(0.42, 0.78, big.mul(0.6).add(gr.mul(0.42)).add(hgt.mul(0.2))))
    .mul(mix(1, 0.6, gr))
    .mul(mix(1, 0.45, wet));
  mat.roughnessNode = mix(float(0.94), float(0.28), wet);
  scene.add(shadowed(new THREE.Mesh(g, mat), false));
}

{
  // ผิวน้ำ: แอ่ง + ร่องน้ำที่ไหลไปทางตะวันตก
  const m = phy({ roughness: 0.03, metalness: 0, envMapIntensity: 1.7, transparent: true, opacity: 0.88 });
  const w = positionWorld.xz,
    flow = vec2(time.mul(0.9), 0);
  m.colorNode = color('#1a2a1c');
  const n1 = mx_noise_float(vec3(w.add(flow).mul(vec2(0.5, 0.95)), time.mul(0.3))).mul(0.05),
    n2 = mx_noise_float(vec3(w.add(flow).mul(0.8).add(40), time.mul(0.35))).mul(0.05);
  m.normalNode = normalize(cameraViewMatrix.mul(vec4(n1, 1, n2, 0)).xyz);
  const L = [new THREE.CircleGeometry(PUDDLE.r * 1.35, 48).rotateX(-Math.PI / 2).translate(PUDDLE.x, WATER_Y - 0.02, PUDDLE.z)],
    N = 120,
    rib = new THREE.PlaneGeometry(1, 1, N, 1),
    p = rib.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = lerp(-210, 210, p.getX(i) + 0.5);
    p.setXYZ(i, x, WATER_Y, channelZ(x) - p.getY(i) * 11);
  }
  rib.computeVertexNormals();
  L.push(rib);
  const me = new THREE.Mesh(mergeGeometries(L), m);
  me.receiveShadow = true;
  scene.add(me);
}
