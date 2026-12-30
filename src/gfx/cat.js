/* เจ้าส้ม: ผิวชิ้นเดียวทั้งตัวปั้นใน tools/cat (Blender) ท่าทางมาจาก catpose.js
   ท่านั่ง หมอบ และย่อง มีทรงที่ปั้นเฉพาะเป็น morph ขนเป็น shell texturing ที่นอนไปตามแนวขนจริง */
import * as THREE from 'three/webgpu';
import {
  attribute,
  color,
  dot,
  float,
  instanceIndex,
  length,
  max,
  mix,
  mx_noise_float,
  normalLocal,
  normalView,
  normalize,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  pow,
  sRGBTransferEOTF,
  smoothstep,
  tangentLocal,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, heightAt, lerp, makeRandom, sstep } from '../world/terrain';
import { NOFX, QS, U, backlit, camera, fades, limb, phy, scene, shadowed, std } from './stage.js';
import { whiteM } from './giants.js';
import { withUrl } from '../core/assets';
import { unpack } from './rig.js';
import { BONES, POSES, V, solve, still } from './catpose.js';
import modelUrl from '../assets/cat/cat.mesh?url';
import tuftUrl from '../assets/cat/tufts.mesh?url';
import colorUrl from '../assets/cat/cat-color.webp';

export { POSES };
const [{ head: H, take }, tufts, colors] = await Promise.all([
  unpack(modelUrl),
  unpack(tuftUrl),
  withUrl(colorUrl, (u) => new THREE.TextureLoader().loadAsync(u)),
]);
colors.colorSpace = THREE.SRGBColorSpace;
colors.anisotropy = 4;

/* ---------- รูปทรง ---------- */
const geo = new THREE.InstancedBufferGeometry(),
  noseGeo = new THREE.BufferGeometry();
{
  const n = H.verts,
    [nv, ni] = H.nose;
  for (const k of ['position', 'normal', 'color'])
    noseGeo.setAttribute(k, new THREE.BufferAttribute(take(Float32Array, nv * 3), 3));
  const p = take(Uint16Array, n * 4),
    fix = H.fixes.map(() => take(Int16Array, n * 4)),
    uvs = take(Uint16Array, n * 2),
    nor = take(Int8Array, n * 4),
    comb = take(Int8Array, n * 4),
    fixN = H.fixes.map(() => take(Int8Array, n * 4)),
    si = take(Uint8Array, n * 4),
    sw = take(Uint8Array, n * 4),
    idx = take(Uint16Array, H.index);
  noseGeo.setIndex(new THREE.BufferAttribute(take(Uint16Array, ni), 1));
  const spread = (src, size, f) => {
    const o = new Float32Array(n * size);
    for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) o[i * size + k] = f(src[i * 4 + k], k);
    return new THREE.BufferAttribute(o, size);
  };
  geo.setAttribute(
    'position',
    spread(p, 3, (v, k) => H.lo[k] + (v / 65535) * H.ext),
  );
  geo.setAttribute(
    'normal',
    spread(nor, 3, (v) => v / 127),
  );
  // แนวขนใช้ช่อง tangent เพราะ three หมุนตามกระดูกให้เอง
  geo.setAttribute(
    'tangent',
    spread(comb, 4, (v, k) => (k === 3 ? 1 : v / 127)),
  );
  const len = new Float32Array(n);
  for (let i = 0; i < n; i++) len[i] = (p[i * 4 + 3] / 65535) * H.furMax;
  geo.setAttribute('fur', new THREE.BufferAttribute(len, 1));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2, true));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = fix.map((a) => spread(a, 3, (v) => (v / 32767) * H.far));
  geo.morphAttributes.normal = fixN.map((a) => spread(a, 3, (v) => v / 63));
}

/* ---------- ขน ---------- */
/** แผ่นเส้นขนต่อกันได้ทุกด้าน: แดง = ความสูงของเส้น เขียว = สีสุ่มต่อเส้น น้ำเงิน = ปอยขนก้อนใหญ่ */
const strands = (() => {
  const N = 256,
    C = 64,
    K = 48,
    r = makeRandom(31),
    pts = Array.from({ length: C * C }, () => [r(), r(), 0.45 + 0.55 * r(), r()]),
    lump = Array.from({ length: K * K }, () => r()),
    d = new Uint8Array(N * N * 4),
    at = (i, j) => lump[(((j % K) + K) % K) * K + (((i % K) + K) % K)];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = (x / N) * C,
        v = (y / N) * C,
        i = Math.floor(u),
        j = Math.floor(v);
      let best = 0,
        tint = 0;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const q = pts[((j + b + C) % C) * C + ((i + a + C) % C)],
            h = q[2] * (1 - Math.hypot(i + a + q[0] - u, j + b + q[1] - v) / 0.95);
          if (h > best) {
            best = h;
            tint = q[3];
          }
        }
      const s = (x / N) * K,
        t = (y / N) * K,
        a = Math.floor(s),
        b = Math.floor(t),
        fs = sstep(s - a, 0, 1),
        ft = sstep(t - b, 0, 1);
      d.set(
        [
          Math.min(1, best * 1.25) * 255,
          tint * 255,
          lerp(lerp(at(a, b), at(a + 1, b), fs), lerp(at(a, b + 1), at(a + 1, b + 1), fs), ft) * 255,
          255,
        ],
        (y * N + x) * 4,
      );
    }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
})();
const root = new THREE.Group();
scene.add(root);
const shells = NOFX.has('fur') ? 2 : Math.max(4, Math.round(9 * QS.shells)),
  /** ชั้นขนที่วาดจริง ไกลแล้วใช้น้อยลง */
  uShells = uniform(shells),
  uCollar = uniform(0),
  /** 1 = ขี่อยู่บนหัว ห้ามโปร่งแสง */
  uWhole = uniform(0);
geo.instanceCount = shells;
const furM = std({ roughness: 0.78 });
{
  const t = varying(float(instanceIndex).div(uShells.sub(1))),
    C = H.collar,
    off = positionGeometry.sub(vec3(...C.at)),
    // ขนใต้ปลอกคอราบลง
    band = smoothstep(1.5, 0.75, dot(off, vec3(...C.axis)).abs())
      .mul(smoothstep(9.5, 8.5, length(off)))
      .mul(uCollar),
    len = attribute('fur', 'float').mul(band.mul(0.88).oneMinus());
  furM.positionNode = positionLocal
    .add(normalize(normalLocal).mul(t.mul(len).mul(0.62)))
    .add(tangentLocal.xyz.mul(pow(t, 1.5).mul(len).mul(0.95)))
    .sub(vec3(0, t.mul(t).mul(len).mul(0.12), 0));
  const hair = texture(strands, uv().mul(H.unit / 0.155 / 64)),
    lump = texture(strands, uv().mul(H.unit / 1.15 / 48)).b,
    high = hair.r.mul(0.72).add(lump.mul(0.5));
  fades(furM, () => t.greaterThan(0.01).and(high.lessThan(t.mul(0.86).add(0.1))), uWhole);
  const c = texture(colors, uv()).rgb;
  furM.colorNode = c
    // ขนยาวโคนเข้ม ขนสั้นที่หน้าและอุ้งเท้าไม่ต้อง
    .mul(mix(mix(0.94, 0.72, smoothstep(0.15, 0.9, varying(attribute('fur', 'float')))), 1.1, pow(t, 0.8)))
    .mul(mix(0.9, 1.1, hair.g))
    .mul(mix(0.9, 1.08, lump));
  const rim = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 2);
  furM.emissiveNode = c.mul(U.sunC).mul(U.sunI).mul(backlit(1.3)).mul(rim).mul(t).mul(0.2);
}
const bones = BONES.map((b) => {
    const o = new THREE.Bone();
    o.position.copy(b.a);
    root.add(o);
    return o;
  }),
  BONE = Object.fromEntries(BONES.map((b, i) => [b.n, bones[i]])),
  body = new THREE.SkinnedMesh(geo, furM);
root.add(body);
root.updateMatrixWorld(true);
const skeleton = new THREE.Skeleton(bones);
body.bind(skeleton);
body.boundingSphere = new THREE.Sphere(V(0, 18, -4), 46);
body.receiveShadow = true;
// เงาใช้ผิวชั้นเดียว ไม่ต้องวาดขนทุกชั้นซ้ำ
{
  const g = new THREE.BufferGeometry(),
    m = std({ colorWrite: false, depthWrite: false });
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(geo.index);
  g.morphAttributes = geo.morphAttributes;
  g.morphTargetsRelative = true;
  m.positionNode = positionLocal.add(normalize(normalLocal).mul(attribute('fur', 'float').mul(0.45)));
  const o = new THREE.SkinnedMesh(g, m);
  o.bind(skeleton);
  o.boundingSphere = body.boundingSphere;
  o.castShadow = true;
  o.morphTargetInfluences = body.morphTargetInfluences;
  root.add(o);
}

/* ---------- ปอยขนปั้น ---------- */
{
  const { head: T, take } = tufts,
    n = T.verts,
    g = new THREE.BufferGeometry(),
    pos = take(Uint16Array, n * 4),
    fix = H.fixes.map(() => take(Int16Array, n * 4)),
    nor = take(Int8Array, n * 4),
    fixN = H.fixes.map(() => take(Int8Array, n * 4)),
    tint = take(Uint8Array, n * 4),
    vec3s = (src, f) => {
      const o = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = f(src[i * 4 + k], k);
      return new THREE.BufferAttribute(o, 3);
    };
  g.setAttribute(
    'position',
    vec3s(pos, (v, k) => T.lo[k] + (v / 65535) * T.ext),
  );
  g.setAttribute(
    'normal',
    vec3s(nor, (v) => v / 127),
  );
  g.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, n * 4), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, n * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(take(Uint16Array, T.index), 1));
  g.morphTargetsRelative = true;
  g.morphAttributes.position = fix.map((a) => vec3s(a, (v) => (v / 32767) * T.far));
  g.morphAttributes.normal = fixN.map((a) => vec3s(a, (v) => v / 63));
  const m = std({ roughness: 0.8 }),
    c = sRGBTransferEOTF(varying(attribute('tint', 'vec4')).rgb);
  m.colorNode = c;
  fades(m, null, uWhole);
  const rim = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 2);
  m.emissiveNode = c.mul(U.sunC).mul(U.sunI).mul(backlit(1.3)).mul(rim).mul(0.16);
  const o = new THREE.SkinnedMesh(g, m);
  o.bind(skeleton);
  o.boundingSphere = body.boundingSphere;
  o.morphTargetInfluences = body.morphTargetInfluences;
  // ไม่ทอดเงาใส่กันเอง เงาแข็งระหว่างปอยทำให้ขนดูเป็นเกล็ด เงาบนพื้นมาจากตัวทอดเงาด้านบน
  o.receiveShadow = true;
  body.tufts = o;
  // ปอยรอบคออยู่ท้ายแถว ซ่อนเมื่อสวมปลอกคอ
  body.ruff = (worn) => g.setDrawRange(0, worn ? T.bare : T.index);
  body.ruff(false);
  root.add(o);
}

/* ---------- หน้า ---------- */
const head = BONE.head,
  [EX, EY, EZ, ER] = H.eye;
const eyeM = phy({ roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 0.55 });
{
  const p = positionGeometry,
    r = length(p.xy),
    wide = mix(0.47, 0.64, U.night),
    pupil = smoothstep(1.06, 0.94, length(vec2(p.x.div(wide), p.y.div(mix(0.56, 0.68, U.night))))),
    a = normalize(p.xy.add(0.0001)),
    ray = mx_noise_float(vec3(a.mul(7), r.mul(1.2)))
      .mul(0.5)
      .add(0.5),
    iris = mix(mix(color('#f5c93a'), color('#dba024'), smoothstep(0.3, 0.6, r)), color('#80500e'), smoothstep(0.55, 0.86, r))
      .mul(mix(0.78, 1.18, ray))
      // หนังตาบนทอดเงาลงบนลูกตา
      .mul(mix(1.12, 0.5, smoothstep(-0.1, 0.75, p.y))),
    edge = smoothstep(0.76, 0.88, r),
    glint = smoothstep(0.13, 0.09, length(normalView.xy.sub(vec2(-0.3, 0.34)))).add(
      smoothstep(0.075, 0.045, length(normalView.xy.sub(vec2(0.26, -0.3)))).mul(0.45),
    );
  eyeM.colorNode = mix(mix(iris, color('#1c1407'), edge), color('#070504'), pupil);
  eyeM.emissiveNode = iris
    .mul(pupil.oneMinus())
    .mul(edge.oneMinus())
    .mul(mix(0.1, 0.8, U.night))
    .add(glint.mul(mix(1.1, 0.5, U.night)));
}
const lidM = std({ roughness: 0.85 });
{
  const y = positionGeometry.y;
  lidM.colorNode = mix(
    color('#4a2413'),
    mix(color('#e8aa60'), color('#de9840'), smoothstep(0.2, 0.7, y)).mul(
      mx_noise_float(positionGeometry.mul(14)).mul(0.1).add(1),
    ),
    smoothstep(0.13, 0.24, y),
  );
}
const lids = [1, -1].map((s) => {
  const e = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 26), eyeM);
  e.scale.setScalar(ER);
  e.position.set(EX * s, EY, EZ);
  e.rotation.y = 0.16 * s;
  const l = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, 6.283, 0, Math.PI / 2), lidM);
  l.scale.setScalar(ER * 1.1);
  l.position.copy(e.position);
  l.rotation.order = 'YXZ';
  l.rotation.y = 0.16 * s;
  l.rotation.z = -0.09 * s;
  l.receiveShadow = true;
  head.add(e, l);
  l.eye = e;
  // หนังตาล่างยกขึ้นมาบรรจบตอนหลับ
  const u = new THREE.Mesh(l.geometry, lidM);
  u.scale.setScalar(ER * 1.07);
  u.position.copy(e.position);
  u.rotation.order = 'YXZ';
  u.rotation.y = 0.16 * s;
  u.receiveShadow = true;
  head.add(u);
  l.under = u;
  return l;
});
{
  const m = phy({ roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3 });
  m.colorNode = vertexColor();
  head.add(shadowed(new THREE.Mesh(noseGeo, m), false));
  const L = [],
    r = makeRandom(9);
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 2; j++) {
        // หนวดงอกจากจุดบนแก้ม โค้งลงเล็กน้อย
        const x = 1.35 + 0.42 * i,
          y = -1.65 - 0.42 * j,
          z = 7.0 - 0.28 * i,
          far = 7.2 + i * 1.3 + r() * 1.2,
          up = (0.16 - 0.24 * j + (r() - 0.5) * 0.1) * far;
        L.push(
          limb(
            [
              [x * s, y, z],
              [(x + far * 0.5) * s, y + up * 0.62 + 0.35, z + 0.35],
              [(x + far) * s, y + up * 0.8 - 0.75, z - 1.3],
            ],
            0.026,
            0.005,
            6,
            4,
          ),
        );
      }
    for (let i = 0; i < 2; i++)
      L.push(
        limb(
          [
            [(2.1 + i * 0.6) * s, 2.75, 5.1],
            [(2.9 + i * 1.1) * s, 5.0, 6.3],
            [(3.9 + i * 1.6) * s, 6.6, 6.0],
          ],
          0.02,
          0.004,
          5,
          4,
        ),
      );
  }
  head.add(new THREE.Mesh(mergeGeometries(L), whiteM));
}

/* ---------- ปลอกคอและกระดิ่ง โผล่เมื่อจบบท ติดกับกระดูกคอ ---------- */
const collar = new THREE.Group(),
  bell = new THREE.Group();
{
  const { at, axis, r } = H.collar,
    red = phy({ roughness: 0.55, clearcoat: 0.25, side: THREE.DoubleSide }),
    gold = phy({ roughness: 0.2, metalness: 1, envMapIntensity: 1.7 }),
    dark = std({ roughness: 0.9 }),
    A = V(...axis),
    F = V(0, -axis[2], axis[1]),
    N = 80,
    pos = [],
    vs = [],
    idx = [],
    // หน้าตัดสายหนังมน กว้าง 1.5 หนา 0.42
    cut = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return [
        Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5 * 0.75,
        Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7 * 0.21,
      ];
    });
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2,
      q = (i / N) * r.length,
      k = Math.floor(q),
      R = lerp(r[k], r[(k + 1) % r.length], q - k) + 0.32,
      out = V(Math.sin(a), 0, 0).addScaledVector(F, Math.cos(a));
    cut.forEach(([w, h], j) => {
      const v = out
        .clone()
        .multiplyScalar(R + h)
        .addScaledVector(A, w);
      pos.push(v.x, v.y, v.z);
      vs.push(w, h);
      const b = (j + 1) % 12,
        n = ((i + 1) % N) * 12;
      idx.push(i * 12 + j, n + j, i * 12 + b, i * 12 + b, n + j, n + b);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(vs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // ตะเข็บสองแนว
  red.colorNode = mix(color('#b8231b'), color('#f3c9a0'), smoothstep(0.05, 0.03, uv().x.abs().sub(0.55).abs()).mul(0.6));
  gold.colorNode = color('#eebb47');
  dark.colorNode = color('#2a1606');
  const ball = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1.25, 32, 24), gold)),
    ridge = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.1, 8, 40).rotateX(Math.PI / 2), gold),
    loop = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 8, 20), gold),
    slot = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 1.3, 4, 10).rotateZ(Math.PI / 2), dark),
    hole = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), dark);
  loop.position.y = 1.45;
  slot.position.set(0, -0.62, 1.03);
  hole.position.set(0, -0.62, 1.05);
  bell.add(ball, ridge, loop, slot, hole);
  bell.position.copy(F).multiplyScalar(r[0] + 1.15);
  collar.add(shadowed(new THREE.Mesh(g, red)), bell);
  collar.position.set(...at).sub(BONES.find((b) => b.n === 'neck').a);
  collar.visible = false;
  BONE.neck.add(collar);
}

/* ---------- การขยับ ---------- */
const cur = { ...POSES.sit },
  mo = still(),
  hang = new THREE.Quaternion();
export const cat = {
  root,
  head,
  collar,
  pos: V(),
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
  /** ขี่อยู่บนหัว */
  ridden: false,
  flick: [0, 0],
  /** ตำแหน่งปลายจมูกในโลก */
  nose(o = V()) {
    return head.localToWorld(o.set(0, -1, 7.8));
  },
  /** จุดนั่งบนหัวแมว */
  crown(o = V()) {
    return head.localToWorld(o.set(0, 7.15, -0.3));
  },
  /** ก้อนทึบของตัวแมวในโลก กล้องใช้หลบ [x, y, z, รัศมี] */
  blocks() {
    return [
      [BONE.hips, 8.6],
      [BONE.chest, 8],
      [head, 8.6],
    ].map(([b, r]) => {
      const p = b.getWorldPosition(V());
      return [p.x, p.y, p.z, r];
    });
  },
  update(dt, t) {
    const k = 1 - Math.exp(-3.4 * dt),
      target = POSES[this.pose];
    for (const key in cur) cur[key] = lerp(cur[key], target[key], k);
    const moving = sstep(this.speed, 0.3, 3),
      crouch = sstep(cur.cy, 17, 12);
    this.gait += (this.speed * dt) / lerp(21, 15.5, crouch);
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      // ระดับและความชันของพื้นใต้ตัว
      ground = (x, z) => heightAt(this.pos.x + x * c + z * s, this.pos.z - x * s + z * c),
      mean = (ground(4, 8) + ground(-4, 8) + ground(5, -10) + ground(-5, -10)) / 4;
    this.pos.y = lerp(this.pos.y, mean, 1 - Math.exp(-7 * dt));
    root.position.copy(this.pos);
    root.rotation.y = this.yaw;
    const ry = this.pos.y;
    this.look(dt, crouch);
    // หูกระดิกเป็นครั้งคราว ลู่เมื่อหงุดหงิดหรือย่อง
    this.flick = this.flick.map((v) => (v > 0 ? v - dt * 4 : Math.random() < dt * 0.12 ? 1 : 0));
    Object.assign(mo, {
      t,
      gait: this.gait,
      moving,
      headYaw: this.headYaw,
      headPitch: this.headPitch,
      headRoll: Math.sin(t * 0.35) * 0.05,
      tailMood: this.tailMood,
      breathe: Math.sin(t * (this.pose === 'loaf' ? 0.9 : 1.3)) * 0.14,
      ears: this.flick.map((v) => Math.sin(Math.max(0, v) * Math.PI) * 0.6 + this.tailMood * 0.35 + crouch * 0.1),
      ground: (x, z) => ground(x, z) - ry,
    });
    const at = solve(cur, mo);
    for (const n in at) {
      BONE[n].position.copy(at[n].p);
      BONE[n].quaternion.copy(at[n].q);
    }
    H.fixes.forEach((n, i) => (body.morphTargetInfluences[i] = cur[{ sit: 'fixSit', loaf: 'fixLoaf', stalk: 'fixLow' }[n]]));
    const far = camera.position.distanceTo(this.pos);
    geo.instanceCount = uShells.value = far < 75 ? shells : far < 150 ? Math.ceil(shells * 0.6) : Math.ceil(shells * 0.4);
    for (const o of [body, body.tufts]) if (o.userData.twin) o.userData.twin.visible = far < 60 && !this.ridden;
    uCollar.value = collar.visible ? 1 : 0;
    body.ruff(collar.visible);
    uWhole.value = lerp(uWhole.value, this.ridden ? 1 : 0, 1 - Math.exp(-6 * dt));
    // ท่าย่องคอหนาขึ้น ขยายสายตาม
    collar.scale.setScalar(1.03 + cur.fixLow * 0.07);
    // กระดิ่งห้อยลงตามแรงโน้มถ่วง แกว่งตามก้าว
    bell.quaternion.copy(hang.copy(BONE.neck.quaternion).invert());
    bell.rotateX(Math.sin(this.gait * Math.PI * 4) * 0.25 * moving);
  },
  look(dt, crouch) {
    // วัดจากที่ตั้งหัวตามท่า ไม่ใช่หัวที่หันไปแล้ว ไม่งั้นผลของเฟรมก่อนย้อนมาพลิกทิศจนหน้าสั่น
    const dx = this.lookAt.x - this.pos.x - Math.sin(this.yaw) * cur.ez,
      dz = this.lookAt.z - this.pos.z - Math.cos(this.yaw) * cur.ez,
      flat = Math.hypot(dx, dz),
      face = Math.atan2(dx, dz) - this.yaw,
      near = Math.atan2(Math.sin(face), Math.cos(face)),
      // เป้าอยู่หลังตรงๆ ให้หันข้างเดิมต่อ เป้าอยู่ใต้หัวพอดีให้มองตรง
      rel = (Math.abs(near) > 2.6 && near * this.headYaw < 0 ? -near : near) * sstep(flat, 1.5, 7),
      k = 1 - Math.exp(-3 * dt),
      tilt = -Math.atan2(this.lookAt.y - this.pos.y - cur.ey, flat),
      asleep = this.pose === 'loaf';
    this.headYaw = lerp(this.headYaw, asleep ? 0.3 : clamp(rel, -1.05, 1.05), k);
    this.headPitch = lerp(this.headPitch, asleep ? 0.3 : clamp(tilt, -0.35, 0.42), k);
    this.blink -= dt;
    const dur = this.slow > 0 ? 1.9 : 0.34;
    if (this.blink < -dur) {
      this.blink = 2.5 + Math.random() * 4;
      this.slow = 0;
    }
    const b = this.blink < 0 ? Math.sin(Math.min(1, -this.blink / dur) * Math.PI) : 0;
    this.closed = lerp(this.closed, Math.max(cur.lid * 0.96, b), 1 - Math.exp(-16 * dt));
    lids.forEach((l) => (l.rotation.x = lerp(-0.72, 0.26, this.closed)));
    lids.forEach((l) => (l.under.rotation.x = Math.PI + lerp(1.15, 0.2, this.closed)));
    // หลับแล้วลูกตายุบลงใต้ขน ไม่นูนเป็นลูก
    lids.forEach((l) => {
      l.position.z = l.under.position.z = l.eye.position.z = EZ - 0.4 * this.closed;
    });
    // ลูกตามองตามส่วนที่หัวหันไปไม่ถึง
    const gx = clamp(tilt - this.headPitch, -0.3, 0.3) * 0.8,
      gy = clamp(rel - this.headYaw, -0.35, 0.35) * 0.8;
    lids.forEach((l, i) => l.eye.rotation.set(asleep ? 0 : gx, 0.16 * (i ? -1 : 1) + (asleep ? 0 : gy), 0));
  },
  blinkSlow() {
    this.slow = 1;
    this.blink = 0;
  },
};
