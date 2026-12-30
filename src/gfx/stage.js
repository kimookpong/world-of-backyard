import * as T from 'three/tsl';
import * as THREE from 'three/webgpu';
import {
  Fn,
  uniform,
  vec3,
  vec4,
  float,
  mix,
  smoothstep,
  sin,
  pow,
  dot,
  normalize,
  length,
  max,
  min,
  clamp,
  exp,
  time,
  hash,
  positionLocal,
  positionWorld,
  cameraPosition,
  cameraViewMatrix,
  mx_noise_float,
  mx_fractal_noise_float,
  fog,
  Discard,
  screenUV,
  positionView,
  perspectiveDepthToViewZ,
  vertexColor,
} from 'three/tsl';
import { heightAt as HEIGHT, lerp, makeRandom } from '../world/terrain';

const Q = new URLSearchParams(location.search);
let stored = null;
try {
  stored = JSON.parse(localStorage.getItem('wob.settings') || 'null');
} catch {
  /* ค่าเสียก็ใช้ค่าเริ่มต้น */
}
export const NOFX = new Set((Q.get('off') || '').split(',')); // ?off=shadow,dof,bloom,fur,grass ใช้วัดต้นทุนทีละอย่าง
export const quality = Q.get('q') || stored?.quality || (matchMedia('(pointer:coarse)').matches ? 'low' : 'high');
export const QS = {
  low: { grass: 0.45, shadow: 1024, dpr: 1, samples: 0, dof: false, shells: 0.5, grassShadow: false, range: 30 },
  mid: { grass: 0.7, shadow: 2048, dpr: 1.25, samples: 4, dof: true, shells: 0.75, grassShadow: true, range: 40 },
  high: { grass: 1, shadow: 4096, dpr: 1.5, samples: 4, dof: true, shells: 1, grassShadow: true, range: 46 },
}[quality] ?? { grass: 0.7, shadow: 2048, dpr: 1.25, samples: 4, dof: true, shells: 0.75, grassShadow: true, range: 40 };
export const R = makeRandom(7);
export const pick = (a) => a[Math.floor(R(a.length))];
export const NORMAL = (x, z, o = new THREE.Vector3()) => {
  const e = 0.6;
  return o.set(HEIGHT(x - e, z) - HEIGHT(x + e, z), 2 * e, HEIGHT(x, z - e) - HEIGHT(x, z + e)).normalize();
};
/* ---------- renderer ---------- */
export const renderer = new THREE.WebGPURenderer({
  antialias: QS.samples > 0,
  forceWebGL: Q.has('webgl'),
  powerPreference: 'high-performance',
});
await renderer.init();
renderer.setPixelRatio(Math.min(devicePixelRatio, QS.dpr));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !NOFX.has('shadow');
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
document.body.prepend(renderer.domElement);
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.25, 900);

/* ---------- แสงและบรรยากาศ: ทุกค่าขับด้วย preset ---------- */
export const C = (h) => new THREE.Color(h);
const PRE = {
  day: {
    sun: new THREE.Vector3(-0.4, 0.56, -0.8).normalize(),
    sunC: C('#ffd49a'),
    sunI: 8.6,
    top: C('#5d9fd0'),
    hor: C('#ffe2ac'),
    glow: C('#ffc46a'),
    gnd: C('#37461a'),
    fog: C('#e9c98a'),
    fogD: 0.004,
    trans: C('#c9e23a'),
    transI: 1.55,
    env: 0.62,
    exp: 1.12,
    night: 0,
  },
  night: {
    sun: new THREE.Vector3(0.38, 0.62, -0.68).normalize(),
    sunC: C('#8fb6ff'),
    sunI: 3.4,
    top: C('#0a1734'),
    hor: C('#27477a'),
    glow: C('#8fb4ee'),
    gnd: C('#0a1420'),
    fog: C('#1b3557'),
    fogD: 0.0085,
    trans: C('#4f9a9a'),
    transI: 0.34,
    env: 1.25,
    exp: 1.7,
    night: 1,
  },
};
export const U = {};
for (const [k, v] of Object.entries(PRE.day)) U[k] = uniform(v.clone ? v.clone() : v);
export const uPlayer = uniform(new THREE.Vector3()),
  uCam = uniform(new THREE.Vector3()),
  uCat = uniform(new THREE.Vector3(0, -99, 0)); // จุดที่กดหญ้าให้ล้ม
/** เวลาในวัน 0..1: 0.0 เย็น(แสงทอง) -> กลางคืน; night คือค่าความมืด */
export const setTime = (night) => {
  const e = night * night * (3 - 2 * night);
  applyPreset(e);
  scene.environment = ENV[night > 0.5 ? 1 : 0];
  const dip = 0.35 + 0.65 * Math.abs(night * 2 - 1);
  scene.environmentIntensity = U.env.value * dip;
  sun.color.copy(U.sunC.value);
  sun.intensity = U.sunI.value * dip;
};
export const applyPreset = (t) => {
  for (const k in U) {
    const a = PRE.day[k],
      b = PRE.night[k];
    if (a.isColor) U[k].value.copy(a).lerp(b, t);
    else if (a.isVector3) U[k].value.copy(a).lerp(b, t).normalize();
    else U[k].value = lerp(a, b, t);
  }
};

const skyNode = Fn(() => {
  const d = normalize(positionWorld.sub(cameraPosition)).toVar();
  const up = clamp(d.y, 0, 1);
  const s = max(dot(d, U.sun), 0);
  let c = mix(U.hor, U.top, pow(up, 0.55));
  const cl = smoothstep(0.05, 0.55, mx_fractal_noise_float(vec3(d.xz.div(d.y.add(0.22)).mul(1.1), 3), 4)).mul(
    smoothstep(0.02, 0.3, d.y),
  );
  c = mix(c, mix(U.hor, vec3(1), 0.45).mul(mix(1, 0.22, U.night)), cl.mul(0.55));
  c = c.add(
    U.glow.mul(
      pow(s, 6)
        .mul(0.55)
        .add(pow(s, 90).mul(2.2))
        .add(smoothstep(0.9994, 0.9998, s).mul(mix(30, 9, U.night))),
    ),
  );
  const star = smoothstep(0.985, 1, mx_noise_float(d.mul(150)).mul(0.5).add(0.72))
    .mul(U.night)
    .mul(up);
  return c.add(star.mul(1.4));
});
const skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false });
skyMat.colorNode = skyNode();
export const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 32), skyMat);
sky.frustumCulled = false;
scene.add(sky);

// environment map: ท้องฟ้าเดียวกัน + เงาใบหญ้ารอบตัว เพื่อให้กระดองแมลงสะท้อนเหมือนอยู่ในพงหญ้า
const envScene = new THREE.Scene();
const envMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false });
envMat.colorNode = Fn(() => {
  const d = normalize(positionWorld).toVar();
  const az = T.atan(d.z, d.x);
  const blades = smoothstep(
    -0.12,
    0.12,
    sin(az.mul(34))
      .mul(0.32)
      .add(sin(az.mul(13)).mul(0.2))
      .add(0.18)
      .sub(d.y),
  );
  const g = mix(U.gnd.mul(0.6), U.trans.mul(0.42).mul(U.transI), smoothstep(-0.1, 0.5, d.y).mul(max(dot(d, U.sun), 0).add(0.25)));
  return mix(skyNode(), g, blades);
})();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), envMat));
export const pmrem = new THREE.PMREMGenerator(renderer),
  ENV = [];
for (const t of [0, 1]) {
  applyPreset(t);
  ENV.push(pmrem.fromScene(envScene, 0.01, 0.1, 100).texture);
}
applyPreset(0);
scene.environment = ENV[0];

const fogAmt = Fn(() => {
  const d = length(positionWorld.sub(cameraPosition));
  const low = exp(max(positionWorld.y.sub(4), 0).mul(-0.012));
  return float(1).sub(exp(max(d.sub(7), 0).mul(U.fogD).mul(low).negate()));
})();
const fogCol = Fn(() => {
  const s = max(dot(normalize(positionWorld.sub(cameraPosition)), U.sun), 0);
  return U.fog.mul(0.52).add(U.glow.mul(pow(s, 5)).mul(0.55));
})();
scene.fogNode = fog(fogCol, fogAmt);

export const sun = new THREE.DirectionalLight('#fff', 7);
sun.castShadow = true;
sun.shadow.mapSize.set(QS.shadow, QS.shadow);
Object.assign(sun.shadow.camera, { left: -QS.range, right: QS.range, top: QS.range, bottom: -QS.range, near: 1, far: 260 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.09;
sun.shadow.radius = 2.2;
scene.add(sun, sun.target);
export const lamp = new THREE.PointLight('#ffb84a', 0, 26, 1.6);
scene.add(lamp); // ตะเกียงหิ่งห้อยของตัวเอกตอนกลางคืน

/* ---------- helper สำหรับวัสดุ ---------- */
export const lookDir = normalize(positionWorld.sub(cameraPosition));
export const backlit = (p) => pow(max(dot(lookDir, U.sun), 0), p); // แสงทะลุเมื่อมองย้อนแสง
export const std = (o) => new THREE.MeshStandardNodeMaterial(o),
  phy = (o) => new THREE.MeshPhysicalNodeMaterial(o);
export const shadowed = (m, c = true, r = true) => {
  m.castShadow = c;
  m.receiveShadow = r;
  return m;
};
/* ---------- ของที่บังกล้องหรือบังตัวเอก: โปร่งแสง ----------
   ภาพหลักเว้นส่วนที่บังไว้ แล้ววาดส่วนนั้นอีกชั้นด้วย "เงาแฝด" ที่เลเยอร์ GHOST
   ชั้นนั้นเก็บเฉพาะค่าที่ทึบที่สุดของแต่ละจุด (blend แบบ max) จึงไม่ต้องเรียงลำดับ และซ้อนกี่ใบก็ไม่ทึบขึ้น */
const GHOST = 1,
  SOLID = 0.9, // เกินค่านี้ภาพหลักวาดเอง ช่วง 0.9 ถึง 1 วาดซ้อนกันทั้งสองชั้นเพื่อไม่ให้เห็นรอยต่อ
  VEIL = 0.13; // ความทึบที่เหลือไว้ตรงหน้าตัวเอก ให้ยังรู้ว่ามีอะไรบัง
/** 1 = ทึบ 0 = หายไป */
export const clearness = Fn(() => {
  const v = positionWorld.sub(uCam),
    axis = uPlayer.add(vec3(0, 1.1, 0)).sub(uCam),
    L = length(axis),
    a = axis.div(L),
    t = dot(v, a),
    rad = length(v.sub(a.mul(t)));
  const corridor = smoothstep(mix(0.7, 1.35, t.div(L)), mix(1.9, 3.3, t.div(L)), rad)
    .max(smoothstep(L.sub(0.9), L.sub(0.1), t))
    .max(smoothstep(0.2, -0.2, t));
  return min(smoothstep(1.2, 4.6, length(v)), mix(VEIL, 1, corridor));
});
/** ใช้เป็น opacityNode ของทุกอย่างที่ยอมให้มองทะลุเมื่อบังกล้อง */
export const nearFade = Fn(() => {
  Discard(clearness().lessThan(SOLID));
  return float(1);
});
const fading = new Map();
/** บอกว่าวัสดุนี้โปร่งแสงได้เมื่อบังกล้อง cut = เงื่อนไขทิ้งพิกเซลของวัสดุเอง keep = 1 คือห้ามโปร่ง */
export const fades = (m, cut = null, keep = null) => {
  const see = () => (keep ? clearness().max(keep) : clearness());
  fading.set(m, { cut, see });
  m.opacityNode =
    cut || keep
      ? Fn(() => {
          if (cut) Discard(cut());
          Discard(see().lessThan(SOLID));
          return float(1);
        })()
      : nearFade();
  return m;
};
/** กล้องของชั้นโปร่งแสง: มุมเดียวกับกล้องหลัก แต่มองไกลแค่ตัวเอก */
export const ghostCam = new THREE.PerspectiveCamera(46, 1, 0.25, 20);
ghostCam.layers.set(GHOST);
export function aimGhost() {
  ghostCam.position.copy(camera.position);
  ghostCam.quaternion.copy(camera.quaternion);
  ghostCam.fov = camera.fov;
  ghostCam.aspect = camera.aspect;
  ghostCam.far = Math.max(6, camera.position.distanceTo(uPlayer.value) + 2);
  ghostCam.updateProjectionMatrix();
}
/** สร้างเงาแฝดให้ทุกชิ้นที่โปร่งแสงได้ depth = ความลึกของภาพหลัก ใช้ตัดส่วนที่อยู่หลังของทึบ */
export function makeGhosts(depth) {
  const twins = new Map();
  const twin = (m) => {
    if (twins.has(m)) return twins.get(m);
    const g = m.clone(),
      { cut, see } = fading.get(m);
    g.opacityNode = Fn(() => {
      if (cut) Discard(cut());
      const k = see(),
        z = perspectiveDepthToViewZ(depth.sample(screenUV).x, cameraNearMain, cameraFarMain);
      Discard(
        k
          .lessThan(0.004)
          .or(k.greaterThanEqual(1))
          .or(positionView.z.lessThan(z.sub(0.05))),
      );
      return min(k.div(SOLID), 1);
    })();
    Object.assign(g, {
      transparent: true,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
    });
    twins.set(m, g);
    return g;
  };
  const list = [];
  scene.traverse((o) => {
    if (o.isLight) o.layers.enable(GHOST);
    if (o.isMesh && fading.has(o.material) && !o.userData.twin) list.push(o);
  });
  for (const o of list) {
    let t;
    if (o.isInstancedMesh) {
      t = new THREE.InstancedMesh(o.geometry, twin(o.material), 1);
      t.instanceMatrix = o.instanceMatrix;
      t.instanceColor = o.instanceColor;
      t.boundingSphere = o.boundingSphere;
      Object.defineProperty(t, 'count', { get: () => o.count, set() {} });
    } else if (o.isSkinnedMesh) {
      t = new THREE.SkinnedMesh(o.geometry, twin(o.material));
      t.bind(o.skeleton, o.bindMatrix);
      t.boundingSphere = o.boundingSphere;
      t.morphTargetInfluences = o.morphTargetInfluences;
    } else t = new THREE.Mesh(o.geometry, twin(o.material));
    t.frustumCulled = o.frustumCulled;
    t.receiveShadow = o.receiveShadow;
    t.layers.set(GHOST);
    o.userData.twin = t;
    o.add(t);
  }
  return list.length;
}
const cameraNearMain = float(camera.near),
  cameraFarMain = float(camera.far);
export const wind = (k) => {
  // k: น้ำหนักตามความสูง
  const p = positionLocal;
  const g = mx_noise_float(vec3(p.x.mul(0.035).add(time.mul(0.32)), p.z.mul(0.035), time.mul(0.16)));
  const s = sin(time.mul(1.9).add(p.x.mul(0.35)).add(p.z.mul(0.28)));
  return vec3(g.mul(2.7).add(s.mul(0.26)), 0, g.mul(1.5).add(s.mul(0.18))).mul(k);
};

/* ---------- instancing helper ---------- */
export const M = new THREE.Matrix4(),
  QT = new THREE.Quaternion(),
  E = new THREE.Euler(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);
export const compose = (x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) =>
  M.compose(P.set(x, y, z), QT.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));
export function inst(geo, mat, list, cast = true, recv = true) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((a, i) => m.setMatrixAt(i, a));
  m.computeBoundingSphere();
  scene.add(shadowed(m, cast, recv));
  return m;
}
export const LOD = [];
export function chunked(geoN, geoF, mat, list, size, cast, farD = 62) {
  // แบ่งช่องเพื่อ frustum culling + LOD
  const cells = new Map();
  for (const a of list) {
    const k = Math.floor(a.elements[12] / size) + ',' + Math.floor(a.elements[14] / size);
    (cells.get(k) || cells.set(k, []).get(k)).push(a);
  }
  for (const L of cells.values()) {
    const n = inst(geoN, mat, L, cast),
      f = inst(geoF, mat, L, false);
    const c = n.boundingSphere.center.clone();
    n.boundingSphere.radius += 4;
    f.boundingSphere.radius += 4;
    LOD.push(() => {
      const d = Math.hypot(c.x - camera.position.x, c.z - camera.position.z);
      n.visible = d < farD;
      f.visible = !n.visible;
    });
  }
}

/* ---------- geometry helper: ชิ้นส่วนลงสีแล้วรวม ---------- */
export function part(g, col, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  g = g.index ? g.toNonIndexed() : g.clone();
  if (typeof s === 'number') s = [s, s, s];
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')),
      new THREE.Vector3(...s),
    ),
  );
  const c = new THREE.Color(col),
    n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
export const ball = (a = 24, b = 16) => new THREE.SphereGeometry(1, a, b);
export function limb(points, r0, r1, seg = 6, rad = 6) {
  // ท่อเรียวตามเส้นโค้ง
  const c = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      false,
      'centripetal',
    ),
    g = new THREE.TubeGeometry(c, seg * (points.length - 1), 1, rad, false),
    p = g.attributes.position,
    n = seg * (points.length - 1),
    o = new THREE.Vector3(),
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / (rad + 1)) / n;
    c.getPointAt(Math.min(t, 1), o);
    v.fromBufferAttribute(p, i)
      .sub(o)
      .multiplyScalar(lerp(r0, r1, t))
      .add(o);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
export const chitin = (o = {}) => {
  const m = phy({ roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.3, ...o });
  m.colorNode = vertexColor();
  return m;
};

export function leafGeo(len, wid, seg, shape, curl, fold) {
  const g = new THREE.PlaneGeometry(1, 1, 6, seg),
    p = g.attributes.position,
    u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const s = u.getX(i) * 2 - 1,
      t = u.getY(i),
      w = shape(t) * wid;
    p.setXYZ(i, s * w, curl(t, s) + Math.abs(s) * w * fold, t * len);
  }
  g.computeVertexNormals();
  return g;
}
export const upView = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
