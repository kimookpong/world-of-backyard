/* ตัวเอก: เด็กใส่หมวกฟางหูแมว แว่นกลม เสื้อกั๊ก และรองเท้าบูต
   รูปทรงและลายผ้าปั้นด้วยสคริปต์ใน tools/hero (Blender) แล้วส่งออกมาเป็น assets/hero */
import * as THREE from 'three/webgpu';
import {
  attribute,
  color,
  float,
  mix,
  normalMap,
  normalView,
  positionViewDirection,
  smoothstep,
  texture,
  uv,
  vec3,
  vertexColor,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, backlit, ball, leafGeo, limb, part, phy, scene, shadowed, std } from './stage.js';
import { createRig, readModel } from './rig.js';
import modelUrl from '../assets/hero/hero.bin?url';
import colorUrl from '../assets/hero/hero-color.webp';
import reliefUrl from '../assets/hero/hero-relief.webp';

const load = new THREE.TextureLoader(),
  [model, colorMap, relief] = await Promise.all([
    fetch(modelUrl)
      .then((r) => r.arrayBuffer())
      .then(readModel),
    load.loadAsync(colorUrl),
    load.loadAsync(reliefUrl),
  ]);
colorMap.colorSpace = THREE.SRGBColorSpace;
for (const t of [colorMap, relief]) t.anisotropy = 8;

const g = new THREE.Group(),
  body = new THREE.Group();
g.add(body);
const rig = createRig(body, model.head),
  B = rig.bones,
  THIGH = rig.thigh,
  SHIN = rig.shin;
const m = std({ roughness: 0.8 });
m.colorNode = vertexColor();
const SIDES = [
  ['L', 1],
  ['R', -1],
];

/* ผิวทั้งตัวใช้วัสดุเดียว ภาพสีมีเงาซอกอบไว้แล้ว ภาพ relief เก็บแนวผิว (แดง เขียว) กับความด้าน (น้ำเงิน) */
const cloth = std({});
{
  const c = texture(colorMap, uv()),
    r = texture(relief, uv()),
    n = r.xy.mul(2).sub(1),
    soft = attribute('soft', 'float'),
    rim = float(1).sub(normalView.dot(positionViewDirection).clamp()).pow(3);
  cloth.colorNode = c.rgb;
  cloth.roughnessNode = r.b;
  cloth.normalNode = normalMap(vec3(r.xy, n.dot(n).oneMinus().max(0.05).sqrt().mul(0.5).add(0.5)));
  // ผิวเนื้อและผมเรืองแดงอุ่นที่ขอบเมื่อแดดส่องจากหลัง ผ้ามีขุยบางๆ รับแสงที่ขอบ
  cloth.emissiveNode = c.rgb.mul(
    mix(vec3(0.05), vec3(1, 0.42, 0.26).mul(rim.mul(0.35).add(0.05)), soft).add(
      U.sunC.mul(U.sunI).mul(backlit(1.4)).mul(rim).mul(0.05),
    ),
  );
}
/** ช่องแต่งตัวที่สวมอยู่: เปลี่ยนชุดคือเลือกช่องใหม่แล้วสร้างรูปทรงใหม่ครั้งเดียว */
const WORN = ['skin', 'face', 'hair', 'torso', 'back', 'legs', 'feet', 'hat'],
  flesh = shadowed(rig.skin(model.pick(WORN), cloth)),
  smile = rig.skin(model.pick(['smile']), cloth),
  open = rig.skin(model.pick(['open']), cloth);

/* ของในมือ */
const lantern = new THREE.Group();
{
  const glass = phy({ roughness: 0.05, transparent: true, opacity: 0.35, envMapIntensity: 1.6, depthWrite: false }),
    glow = new THREE.MeshBasicNodeMaterial();
  glass.colorNode = color('#fff0c0');
  glow.colorNode = color('#ffc24a').mul(7);
  const wire = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.014, 6, 18), m);
  wire.geometry = part(wire.geometry, '#4a3420');
  wire.position.y = 0.02;
  const jar = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), glass),
    fly = new THREE.Mesh(ball(10, 8).scale(0.055, 0.05, 0.08), glow);
  jar.position.y = fly.position.y = -0.22;
  lantern.add(wire, jar, fly);
  lantern.position.set(0.02, -0.09, 0);
  B.handR.add(lantern);
  lantern.visible = false;
}
const spear = shadowed(
  new THREE.Mesh(
    mergeGeometries([
      part(
        limb(
          [
            [0, -0.9, 0],
            [0.02, 0.2, 0],
            [0, 1.3, 0],
          ],
          0.035,
          0.028,
          5,
          6,
        ),
        '#7a5a34',
      ),
      part(new THREE.ConeGeometry(0.075, 0.5, 8), '#b8472e', { p: [0, 1.52, 0] }),
    ]),
    m,
  ),
);
spear.position.set(-0.025, -0.095, 0);
B.handL.add(spear);
spear.visible = false;

const petalM = std({ side: THREE.DoubleSide, roughness: 0.5 });
petalM.colorNode = mix(color('#f5a11c'), color('#fff6e6'), smoothstep(0.05, 0.4, uv().y));
petalM.emissiveNode = petalM.colorNode.mul(U.sunC).mul(U.sunI).mul(backlit(1.5)).mul(0.05);
const glider = shadowed(
  new THREE.Mesh(
    leafGeo(
      3.4,
      1.5,
      14,
      (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.94 + 0.03, 0.75)), 0.7),
      (t, s) => 0.35 - 0.55 * s * s - (t - 0.5) ** 2,
      0,
    )
      .rotateY(Math.PI / 2)
      .translate(-1.7, 0, 0),
    petalM,
  ),
);
glider.position.set(0, 2.45, 0);
for (const s of [1, -1])
  glider.add(
    new THREE.Mesh(
      part(
        limb(
          [
            [0.64 * s, -1.06, 0.03],
            [0.7 * s, -0.55, 0.02],
            [0.76 * s, 0.12, 0],
          ],
          0.011,
          0.008,
          6,
          5,
        ),
        '#7a5a34',
      ),
      m,
    ),
  );
glider.visible = false;
body.add(glider);
scene.add(g);

/* ---------- ท่าทาง ----------
   มุมแกน x: ขาและแขนบวก = ไปข้างหลัง, เข่าบวก = งอ, ศอกลบ = งอ, อกและหัวบวก = ก้ม
   ทุกท่าเขียนเป็นมุมเป้าหมาย แล้วไหลเข้าหากันเองเมื่อเปลี่ยนท่า */
const JOINTS = Object.keys(B).filter((n) => n !== 'hat'),
  aim = Object.fromEntries(JOINTS.map((n) => [n, [0, 0, 0]]));
const set = (n, x, y = 0, z = 0) => {
  const a = aim[n];
  a[0] = x;
  a[1] = y;
  a[2] = z;
};
const arm = (n, x, z, elbow) => {
  const out = z + 0.17; // ชายเสื้อกั๊กบานกว่าไหล่
  set('arm' + n, x, 0, n === 'L' ? out : -out);
  set('fore' + n, elbow);
  set('hand' + n, elbow * 0.12);
};
/** ขาหนึ่งข้าง flat = เท้าขนานพื้นแค่ไหน (0 = ห้อยตามแข้ง) */
const leg = (n, x, z, knee, flat = 1) => {
  set('leg' + n, x, 0, n === 'L' ? z : -z);
  set('shin' + n, knee);
  set('foot' + n, -(x + knee) * flat);
};
/** ระยะจากสะโพกถึงข้อเท้าในแนวดิ่ง */
const reach = (n) => {
  const a = aim['leg' + n][0];
  return THIGH * Math.cos(a) + SHIN * Math.cos(a + aim['shin' + n][0]);
};
const clamp01 = (v) => Math.min(1, Math.max(0, v));

const POSE = {
  ground(t, speed, gait, sneak) {
    const a = clamp01(speed / 5),
      run = clamp01((speed - 6) / 4),
      s = Math.sin(gait),
      c = Math.cos(gait),
      still = 1 - a;
    for (const [n, k] of SIDES) {
      const w = s * k, // บวก = ขาข้างนี้อยู่หลัง
        lift = Math.max(0, -c * k); // ช่วงยกเท้าก้าวไปข้างหน้า
      if (sneak) {
        leg(n, -0.72 + w * 0.5 * a, 0.1, 1.25 + lift * 0.45 * a, 1);
        arm(n, -0.55 - w * 0.25 * a, 0.22, -1.25);
      } else {
        leg(
          n,
          w * (0.62 + run * 0.28) * a - lift * (0.25 + run * 0.35) * a,
          0,
          0.05 + a * (0.12 + lift * (0.95 + run * 0.6)),
          1 - (lift * 0.55 + Math.max(0, w) * 0.45) * a,
        );
        arm(n, -w * (0.62 + run * 0.35) * a, 0.15 + run * 0.06, -0.16 - a * 0.3 - run * 0.95);
      }
    }
    const lean = sneak ? 0.55 : a * 0.08 + run * 0.16;
    set('chest', lean + Math.sin(t * 2) * 0.015 * still, s * a * (0.1 + run * 0.1));
    set('hips', 0, -s * a * 0.08);
    set('neck', -lean * 0.55, 0);
    // ยืนนิ่งแล้วค่อยๆ มองซ้ายขวา
    set('head', -lean * 0.3 + Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.43) * Math.sin(t * 0.19) * 0.5 * still - s * a * 0.05);
    // เท้าที่ยืนอยู่ต้องแตะพื้น สะโพกจึงขึ้นลงตามขาเอง
    return [Math.max(reach('L'), reach('R')) - THIGH - SHIN + Math.abs(c) * run * 0.05, 0];
  },
  air() {
    leg('L', -0.85, 0.08, 1.15, 0.3);
    leg('R', 0.25, 0.08, 0.55, 0.2);
    arm('L', -1.5, 0.95, -0.35);
    arm('R', -1.5, 0.95, -0.35);
    set('chest', 0.08);
    set('head', 0.12);
    return [0, 0];
  },
  glide(t, speed, gait) {
    const s = Math.sin(t * 1.9) * 0.12;
    leg('L', 0.45 + s, 0.05, 0.4, 0);
    leg('R', 0.25 - s, 0.05, 0.75, 0);
    arm('L', -0.15, 1.75, -0.1);
    arm('R', -0.15, 1.75, -0.1);
    set('chest', -0.06);
    set('head', 0.2);
    return [0, 0.18];
  },
  ride(t) {
    leg('L', -1.35, 0.55, 0.85, 0.4);
    leg('R', -1.35, 0.55, 0.85, 0.4);
    arm('L', -0.75, 0.2, -0.55);
    arm('R', -0.75, 0.2, -0.55);
    set('chest', 0.12 + Math.sin(t * 2) * 0.015);
    set('head', -0.1, Math.sin(t * 0.4) * 0.25);
    return [-0.5, 0];
  },
  spring() {
    leg('L', -1.35, 0.35, 1.5, 0.3);
    leg('R', -1.0, 0.35, 1.3, 0.3);
    arm('L', -1.75, 0.0, -0.45);
    arm('R', -1.5, 0.0, -0.6);
    set('chest', 0.1);
    set('head', -0.15);
    return [0, 0.2];
  },
  faint() {
    leg('L', 0.05, 0.16, 0.12, 0);
    leg('R', -0.35, 0.12, 0.7, 0.2);
    arm('L', 0.1, 0.95, -0.3);
    arm('R', -0.2, 1.1, -0.9);
    set('chest', 0);
    set('head', 0.1, 0.35);
    return [-0.42, -1.45];
  },
};
POSE.sit = POSE.ride;

export const hero = {
  g,
  body,
  bones: B,
  flesh,
  lantern,
  spear,
  glider,
  gait: 0,
  /** นับถอยหลัง 1 ถึง 0 ของท่าจิ้มและท่าปา */
  poke: 0,
  toss: 0,
  /** mode: ground | air | glide | ride | spring | faint | sit */
  animate(dt, t, mode, speed, o = {}) {
    const k = 1 - Math.exp(-14 * dt),
      k2 = 1 - Math.exp(-32 * dt);
    this.gait += speed * dt * 2.7;
    this.poke = Math.max(0, this.poke - dt * 3.2);
    this.toss = Math.max(0, this.toss - dt * 2.8);
    glider.visible = mode === 'glide';
    for (const n of JOINTS) set(n, 0);
    const [y, tilt] = POSE[mode](t, speed, this.gait, o.sneak);
    const free = mode === 'ground' || mode === 'air';
    spear.visible &&= free; // ร่อน ขี่ หรือปีนอยู่ เก็บหอกไว้ก่อน ไม่ให้แทงหมวก
    if (free && lantern.visible) arm('R', -0.75, 0.16, -0.75);
    if (free && spear.visible) arm('L', -0.35, 0.2, -0.75);
    const e = Math.sin(this.poke * Math.PI);
    if (this.poke > 0) {
      arm('L', -0.55 - e * 0.95, 0.06, -1.5 + e * 1.4);
      aim.chest[0] += e * 0.12;
      aim.chest[1] -= e * 0.4;
      aim.head[1] += e * 0.3;
    }
    if (this.toss > 0) {
      // ง้างเหนือหัวแล้วเหวี่ยงลง
      const u = 1 - this.toss;
      arm('R', u < 0.35 ? -2.3 : -2.3 + ((u - 0.35) / 0.65) * 1.9, u < 0.35 ? 0.7 : 0.2, u < 0.35 ? -1.1 : -0.2);
      aim.chest[1] += u < 0.35 ? -0.35 : 0.3;
    }
    for (const n of JOINTS) {
      const r = B[n].rotation,
        a = aim[n],
        q = (this.poke > 0 && /L$|chest/.test(n)) || (this.toss > 0 && /R$|chest/.test(n)) ? k2 : k;
      r.x += (a[0] - r.x) * q;
      r.y += (a[1] - r.y) * q;
      r.z += (a[2] - r.z) * q;
    }
    body.position.y += (y - body.position.y) * k;
    body.rotation.x += (tilt - body.rotation.x) * k;
    B.hat.rotation.z = Math.sin(t * 1.7) * 0.015 + Math.sin(this.gait) * Math.min(1, speed / 5) * 0.045;
    // ของในมือชี้ตามโลก ไม่ใช่ตามแขน: หอกชี้หน้า โคมห้อยดิ่ง
    const lean = (n) =>
      body.rotation.x + B.chest.rotation.x + B['arm' + n].rotation.x + B['fore' + n].rotation.x + B['hand' + n].rotation.x;
    spear.rotation.x = 1.15 + e * 0.42 - lean('L');
    // ยิ้มตาหยีเมื่อสบายใจ ลืมตาเมื่อเดิน ย่อง หรือหนี และกะพริบเป็นระยะ
    const calm =
      mode === 'faint' || mode === 'sit' || mode === 'ride' || mode === 'glide' || (mode === 'ground' && speed < 0.6 && !o.sneak);
    smile.visible = calm || t % 3.7 < 0.13;
    open.visible = !smile.visible;
    lantern.rotation.x = -lean('R') + Math.sin(this.gait) * 0.12;
  },
};
