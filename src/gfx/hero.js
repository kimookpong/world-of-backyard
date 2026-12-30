/* ตัวเอก: เด็กใส่หมวกฟางหูแมว แว่นกลม เสื้อกั๊ก และรองเท้าบูต
   รูปทรงและลายผ้าปั้นด้วยสคริปต์ใน tools/hero (Blender) แล้วส่งออกมาเป็น assets/hero */
import * as THREE from 'three/webgpu';
import {
  attribute,
  color,
  dot,
  float,
  int,
  mix,
  normalMap,
  normalView,
  positionViewDirection,
  smoothstep,
  texture,
  uniform,
  uniformArray,
  uv,
  varying,
  vec3,
  vertexColor,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, backlit, ball, leafGeo, limb, part, phy, scene, shadowed, std } from './stage.js';
import { withUrl } from '../core/assets';
import { report } from '../core/loading';
import { createRig, readModel } from './rig.js';
import { BASIC, DYES, HAIRS, SKINS, SLOTS, STYLES } from '../game/outfit';
import modelUrl from '../assets/hero/hero.mesh?url';
import colorUrl from '../assets/hero/hero-color.webp';
import reliefUrl from '../assets/hero/hero-relief.webp';
import moreUrl from '../assets/hero/wardrobe.mesh?url';
import moreColorUrl from '../assets/hero/wardrobe-color.webp';
import moreReliefUrl from '../assets/hero/wardrobe-relief.webp';

const load = new THREE.TextureLoader();
async function fetchSet(mesh, colors, relief) {
  const set = await Promise.all([readModel(mesh), ...[colors, relief].map((f) => withUrl(f, (u) => load.loadAsync(u)))]);
  set[1].colorSpace = THREE.SRGBColorSpace;
  set[1].anisotropy = set[2].anisotropy = 8;
  return set;
}
const [model, colorMap, relief] = await fetchSet(modelUrl, colorUrl, reliefUrl);
report('world', 0.75);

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

/** ความสว่างของชิ้นที่เรืองแสง */
const uGlow = uniform(0.25);
const LUM = vec3(0.3, 0.59, 0.11);
/* ผิวทั้งตัวใช้วัสดุเดียว ภาพสีมีเงาซอกอบไว้แล้ว ภาพ relief เก็บแนวผิว (แดง เขียว) กับความด้าน (น้ำเงิน) */
function weave(colors, rel) {
  // แปดช่องย้อม: ink = สีเป้าหมาย กับวิธี (0 ผ้า, 1 ผิวและผม), base = สีเดิม กับความเข้มของการย้อม
  const blank = () => Array.from({ length: 8 }, () => new THREE.Vector4(1, 1, 1, 0)),
    ink = uniformArray(blank(), 'vec4'),
    base = uniformArray(blank(), 'vec4'),
    mat = std({}),
    c = texture(colors, uv()),
    r = texture(rel, uv()),
    n = r.xy.mul(2).sub(1),
    fabric = attribute('fabric', 'vec4'),
    a = varying(ink.element(int(fabric.x))),
    b = varying(base.element(int(fabric.x))),
    rim = float(1).sub(normalView.dot(positionViewDirection).clamp());
  // ผ้า: เก็บแค่ความสว่างของลาย แล้วใส่สีใหม่ ผิวกับผม: คูณเทียบสีเดิม แก้มจึงยังแดงและไรผมยังมีน้ำหนัก
  const cloth = a.rgb.mul(dot(c.rgb, LUM).div(dot(b.rgb, LUM))),
    flesh = c.rgb.mul(a.rgb).div(b.rgb),
    dyed = mix(c.rgb, mix(cloth, flesh, a.w), b.w),
    // ปีกแมลงทับ: เขียวเมื่อมองตรง ทองแดงเมื่อมองเฉียง
    skin = dyed.mul(mix(vec3(1), vec3(3.4, 1.5, 0.45), smoothstep(0.22, 0.72, rim).mul(fabric.z)));
  mat.colorNode = skin;
  mat.roughnessNode = r.b;
  mat.metalnessNode = fabric.z.mul(0.55);
  mat.normalNode = normalMap(vec3(r.xy, n.dot(n).oneMinus().max(0.05).sqrt().mul(0.5).add(0.5)));
  // ผิวเนื้อและผมเรืองแดงอุ่นที่ขอบเมื่อแดดส่องจากหลัง ผ้ามีขุยบางๆ รับแสงที่ขอบ
  const edge = rim.pow(3);
  mat.emissiveNode = skin
    .mul(
      mix(vec3(0.05), vec3(1, 0.42, 0.26).mul(edge.mul(0.35).add(0.05)), fabric.y).add(
        U.sunC.mul(U.sunI).mul(backlit(1.4)).mul(edge).mul(0.05),
      ),
    )
    .add(
      dyed
        .mul(smoothstep(0.45, 0.8, c.g))
        .mul(fabric.w)
        .mul(uGlow),
    );
  return { mat, ink: ink.array, base: base.array };
}
const cloth = weave(colorMap, relief),
  /** ส่วนที่มีเสมอ ที่เหลือเลือกตามชุด */
  ALWAYS = ['skin', 'face', 'hair', 'legs'],
  flesh = shadowed(rig.skin(model.pick([...ALWAYS, 'short', ...Object.values(BASIC)]), cloth.mat)),
  smile = rig.skin(model.pick(['smile']), cloth.mat),
  open = rig.skin(model.pick(['open']), cloth.mat);

/** หมวกของปู่ห้อยหลังเมื่อใส่ใบอื่น ราชินีจึงยังจำเราได้เสมอ */
const slung = new THREE.Group(),
  slungHat = shadowed(new THREE.Mesh(model.pick(['straw']), cloth.mat));
{
  const c = model.head.joints.hat;
  slungHat.position.set(-c[0], -c[1], -c[2]);
  const tip = new THREE.Group(),
    cord = new THREE.Mesh(part(new THREE.TorusGeometry(0.155, 0.011, 6, 24), '#7a4a2c'), m);
  tip.add(slungHat);
  tip.scale.setScalar(0.46); // เล็กกว่าจริง ไม่ให้บังของบนหลัง
  tip.rotation.x = -1.2;
  cord.rotation.x = Math.PI / 2 - 0.62;
  cord.position.set(0, -0.02, 0.24);
  slung.add(tip, cord);
  slung.visible = false;
  B.chest.add(slung);
}

/* ชุดเพิ่มเติมโหลดเบื้องหลัง ระหว่างรอใช้ชุดเดิมแทน */
let more = null,
  look = null,
  moreAsk = null;
const lin = (hex) => new THREE.Color(hex);
function paintSlots(set, tone, chosen) {
  const put = (i, piece, hex, natural) => {
    const t = tone[piece];
    if (!hex || !t) return void (set.base[i].w = 0);
    const c = lin(hex);
    set.ink[i].set(c.r, c.g, c.b, natural ? 1 : 0);
    set.base[i].set(...t, natural ? 1 : 0.92);
  };
  const PIECE = {
    straw: 'hat',
    plumeria: 'flower',
    glowcap: 'mush',
    vest: 'shirt',
    leaf: 'leaves',
    jewel: 'shell',
    pouch: 'pouch',
    silk: 'cape',
    wings: 'wings',
    boots: 'boots',
    sandals: 'sandal',
    moss: 'moss',
  };
  SLOTS.forEach((s, i) => put(i + 1, PIECE[chosen.show[s]], DYES[chosen.dye[s]]?.hex));
  const { skin, hair } = chosen.self;
  put(5, tone.head ? 'head' : 'arms', skin && SKINS[skin], true);
  put(6, tone.locks ? 'locks' : 'braid', hair && HAIRS[hair][0], true);
}
function wearNow() {
  const want = [STYLES[look.self.style][0], ...SLOTS.map((s) => look.show[s])],
    plain = ['short', ...SLOTS.map((s) => BASIC[s])],
    got = want.map((w, i) => (model.has(w) || more ? w : plain[i]));
  model.fill(flesh.geometry, [...ALWAYS, ...got.filter(model.has)]);
  paintSlots(cloth, model.head.tone, look);
  const spare = got.filter((w) => !model.has(w));
  if (more) {
    more.mesh.visible = spare.length > 0;
    if (spare.length) more.model.fill(more.mesh.geometry, spare);
    paintSlots(more.cloth, more.model.head.tone, look);
  }
  slung.visible = got[1] !== 'straw';
  // เว้นที่ให้ของบนหลัง
  slung.position.set(0, 0.45, { pouch: -0.34, silk: -0.34, wings: -0.4 }[got[3]] - (got[0] === 'long' ? 0.08 : 0));
}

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
const JOINTS = Object.keys(B).filter((n) => !/^(hat|cape|wing)/.test(n)),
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
/** ไม่ได้ต่อสู้อยู่ */
const REST = { act: null, u: 0, charge: 0, guard: false, open: 0, combo: 0, jolt: 0 };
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

const ease = (u, a, b) => {
  const v = clamp01((u - a) / (b - a));
  return v * v * (3 - 2 * v);
};
const mixN = (a, b, k) => a + (b - a) * k;
/** ท่าต่อสู้ทับท่าพื้นฐาน คืน [ความสูงสะโพก, เลื่อนไปข้างหน้า] หรือ null ถ้าไม่ได้ออกท่า */
function fightPose(f, t) {
  if (f.act === 'quick' || f.act === 'heavy') {
    const big = f.act === 'heavy' ? 1 : 0,
      k = big ? ease(f.u, 0.05, 0.26) * (1 - ease(f.u, 0.62, 1)) : ease(f.u, 0.08, 0.34) * (1 - ease(f.u, 0.55, 1)),
      s = f.combo % 2 ? 1 : -1; // สลับเท้าหน้าให้จิ้มรัวไม่ซ้ำท่า
    arm('L', mixN(0.45, -1.52, k), 0.05, mixN(-1.75, -0.04, k));
    arm('R', mixN(-0.75, big ? -1.05 : 0.55, k), 0.18, mixN(-1.3, big ? -0.75 : -0.7, k));
    set('chest', 0.1 + k * (0.18 + big * 0.24), mixN(0.42, -0.5 - big * 0.12, k));
    set('head', -0.12 - k * 0.18, mixN(-0.3, 0.42, k));
    const [a, b] = big || s > 0 ? ['L', 'R'] : ['R', 'L'];
    leg(a, -0.3 - k * (0.45 + big * 0.35), 0.06, 0.4 + k * (0.3 + big * 0.35), 1);
    leg(b, 0.2 + k * (0.35 + big * 0.4), 0.06, 0.3 + k * 0.1, 0.55);
    return [Math.max(reach('L'), reach('R')) - THIGH - SHIN, k * (0.35 + big * 0.55)];
  }
  if (f.charge > 0) {
    // ง้างหอกไว้ข้างหลัง ย่อตัว ครบแล้วสั่นเบาๆ
    const c = f.charge,
      q = c >= 1 ? Math.sin(t * 60) * 0.025 : 0;
    arm('L', mixN(-0.35, 0.75, c), 0.12, mixN(-0.75, -1.75, c) + q);
    arm('R', -0.95 * c - 0.2, 0.1, -1.1);
    set('chest', 0.12 + c * 0.12, 0.62 * c + q);
    set('head', -0.15, -0.5 * c);
    leg('L', -0.35 - c * 0.2, 0.1, 0.55 + c * 0.25, 1);
    leg('R', 0.15 + c * 0.2, 0.1, 0.5 + c * 0.2, 0.8);
    return [Math.max(reach('L'), reach('R')) - THIGH - SHIN, -0.12 * c];
  }
  if (f.guard) {
    arm('L', -0.5, 0.3, -0.95);
    arm('R', -0.5, 0.3, -0.95);
    aim.chest[0] += 0.22;
    aim.head[0] -= 0.12;
    leg('L', -0.45, 0.12, 0.7, 1);
    leg('R', 0.1, 0.12, 0.55, 0.9);
    return [Math.max(reach('L'), reach('R')) - THIGH - SHIN, 0];
  }
  if (f.act === 'stun') {
    arm('L', -0.9, 0.9, -0.5);
    arm('R', -0.6, 1.1, -0.6);
    set('chest', -0.32, Math.sin(t * 20) * 0.08);
    set('head', 0.25);
    leg('L', -0.4, 0.15, 0.5, 0.6);
    leg('R', 0.35, 0.15, 0.4, 0.6);
    return [Math.max(reach('L'), reach('R')) - THIGH - SHIN, -0.1];
  }
  return null;
}
const TUCK = 1.05; // จุดหมุนของตัวที่ขดอยู่ วัดจากเท้า
const tucked = () => {
  for (const [n] of SIDES) {
    leg(n, -1.95, 0.12, 2.1, 0);
    arm(n, -1.05, 0.1, -1.7);
  }
  set('chest', 0.75);
  set('neck', 0.35);
  set('head', 0.35);
};

export const hero = {
  g,
  body,
  bones: B,
  flesh,
  uGlow,
  /** เปลี่ยนชุดและสีตามเซฟ ถ้าของยังโหลดไม่เสร็จจะเปลี่ยนให้เองเมื่อเสร็จ */
  dress(outfit) {
    look = outfit;
    wearNow();
  },
  /** โหลดชุดเพิ่มเติม เรียกซ้ำได้ */
  loadWardrobe() {
    return (moreAsk ??= fetchSet(moreUrl, moreColorUrl, moreReliefUrl).then(([mo, c, r]) => {
      const set = weave(c, r),
        // เผื่อที่ให้ชุดที่ใหญ่ที่สุดของทุกช่อง
        room = Object.values(mo.head.groups).reduce((a, [, n]) => a + n, 0),
        mesh = shadowed(rig.skin(mo.pick([], room), set.mat));
      mo.fill(mesh.geometry, ['moss']);
      more = { model: mo, cloth: set, mesh };
      if (look) wearNow();
      return more;
    }));
  },
  /** ชิ้นเดียววางบนพื้น ใช้เป็นของให้เก็บ keep(x, fabric) เลือกเฉพาะสามเหลี่ยมที่ต้องการ */
  prop(id, keep) {
    const geo = more.model.pick([id]);
    if (keep) {
      const p = geo.attributes.position.array,
        k = geo.attributes.fabric.array,
        a = geo.index.array,
        some = [];
      for (let i = 0; i < a.length; i += 3)
        if (keep(p[a[i] * 3], k[a[i] * 4], k[a[i] * 4 + 2])) some.push(a[i], a[i + 1], a[i + 2]);
      geo.setIndex(some);
      geo.setDrawRange(0, some.length);
    }
    return shadowed(new THREE.Mesh(geo, more.cloth.mat));
  },
  lantern,
  spear,
  glider,
  gait: 0,
  /** นับถอยหลัง 1 ถึง 0 ของท่าปา */
  toss: 0,
  /** แรงกระแทกบนร่ม 1 ถึง 0 */
  jolt: 0,
  /** mode: ground | air | glide | ride | spring | faint | sit */
  animate(dt, t, mode, speed, o = {}) {
    const k = 1 - Math.exp(-14 * dt),
      k2 = 1 - Math.exp(-32 * dt);
    this.gait += speed * dt * 2.7;
    this.toss = Math.max(0, this.toss - dt * 2.8);
    this.jolt = Math.max(0, this.jolt - dt * 5);
    const f = o.fight ?? REST,
      roll = f.act === 'roll',
      guard = f.guard && (mode === 'ground' || mode === 'air');
    glider.visible = mode === 'glide' || guard;
    // กางเป็นโล่: โดมหันไปข้างหน้า ปลายเชือกอยู่ในมือ
    glider.position.set(0, guard ? 1.32 : 2.45, guard ? 1.18 : 0);
    glider.rotation.x = guard ? 1.22 - f.jolt * 0.35 : 0;
    glider.scale.setScalar(guard ? 0.35 + 0.45 * ease(f.open, 0, 0.1) : 1);
    for (const n of JOINTS) set(n, 0);
    let [y, tilt] = POSE[mode](t, speed, this.gait, o.sneak);
    const free = mode === 'ground' || mode === 'air';
    spear.visible &&= free; // ร่อน ขี่ หรือปีนอยู่ เก็บหอกไว้ก่อน ไม่ให้แทงหมวก
    if (o.pose) {
      // ท่าลองชุด: กางแขนเล็กน้อยให้เห็นเสื้อ เท้าแยก
      arm('L', -0.1, 0.36 + Math.sin(t * 1.6) * 0.03, -0.3);
      arm('R', -0.1, 0.36 + Math.sin(t * 1.6) * 0.03, -0.3);
      aim.legL[2] += 0.07;
      aim.legR[2] -= 0.07;
      aim.head[2] = Math.sin(t * 0.8) * 0.05;
    }
    if (free && lantern.visible) arm('R', -0.75, 0.16, -0.75);
    if (free && spear.visible) arm('L', -0.35, 0.2, -0.75);
    let ahead = 0,
      thrust = 0;
    const fight = free && !roll ? fightPose(f, t) : null;
    if (fight) {
      if (mode === 'ground') y = fight[0];
      ahead = fight[1];
      thrust = f.act === 'quick' || f.act === 'heavy' ? 1 : 0;
    }
    if (roll) tucked();
    if (guard || roll) spear.visible = false; // มือไม่ว่าง หรือด้ามจะปักพื้นตอนตีลังกา
    if (guard) lantern.visible = false;
    if (this.toss > 0) {
      // ง้างเหนือหัวแล้วเหวี่ยงลง
      const u = 1 - this.toss;
      arm('R', u < 0.35 ? -2.3 : -2.3 + ((u - 0.35) / 0.65) * 1.9, u < 0.35 ? 0.7 : 0.2, u < 0.35 ? -1.1 : -0.2);
      aim.chest[1] += u < 0.35 ? -0.35 : 0.3;
    }
    for (const n of JOINTS) {
      const r = B[n].rotation,
        a = aim[n],
        q = fight || roll || (this.toss > 0 && /R$|chest/.test(n)) ? k2 : k;
      r.x += (a[0] - r.x) * q;
      r.y += (a[1] - r.y) * q;
      r.z += (a[2] - r.z) * q;
    }
    if (roll) {
      // ม้วนหน้าหนึ่งรอบรอบกลางลำตัว
      const a = Math.PI * 2 * ease(f.u, 0, 0.92) + 0.0001,
        up = mixN(TUCK, 0.92, Math.sin(Math.PI * clamp01(f.u * 1.1)));
      body.rotation.x = a;
      body.position.y = up - TUCK * Math.cos(a);
      body.position.z = -TUCK * Math.sin(a);
    } else {
      if (body.rotation.x > Math.PI) body.rotation.x -= Math.PI * 2;
      body.position.y += (y - body.position.y) * (fight ? k2 : k);
      body.position.z += (ahead - body.position.z) * (fight ? k2 : k);
      body.rotation.x += (tilt - body.rotation.x) * k;
    }
    B.hat.rotation.z = Math.sin(t * 1.7) * 0.015 + Math.sin(this.gait) * Math.min(1, speed / 5) * 0.045;
    // ผ้าคลุมปลิวตามความเร็ว ข้อล่างตามหลังข้อบน ปีกเต่าทองกางตอนร่อน
    const up = mode === 'air' || mode === 'glide' ? 0.5 : mode === 'spring' ? 0.25 : 0,
      blow = mode === 'faint' ? 0 : mode === 'ride' || mode === 'sit' ? 0.3 : Math.min(0.42, speed * 0.05) + up;
    for (const [i, n] of ['cape1', 'cape2', 'cape3'].entries()) {
      const want = blow * [0.5, 0.75, 0.6][i] + Math.sin(t * (2.1 + speed * 0.7) - i * 1.1) * (0.015 + blow * 0.11);
      B[n].rotation.x += (want - B[n].rotation.x) * (1 - Math.exp(-(9 - i * 2.4) * dt));
    }
    const wide = mode === 'glide' ? 1 : mode === 'air' ? 0.35 : 0;
    for (const [n, s] of SIDES) {
      const w = B['wing' + n].rotation,
        q = 1 - Math.exp(-10 * dt);
      w.z += (s * wide * (1.05 + Math.sin(t * 34) * 0.05) - w.z) * q;
      w.x += (wide * 0.5 - w.x) * q;
    }
    slung.rotation.x = -Math.min(0, B.chest.rotation.x) + Math.sin(this.gait * 2) * Math.min(1, speed / 5) * 0.05 + blow * 0.12;
    // ของในมือชี้ตามโลก ไม่ใช่ตามแขน: หอกชี้หน้า โคมห้อยดิ่ง
    const lean = (n) =>
      body.rotation.x + B.chest.rotation.x + B['arm' + n].rotation.x + B['fore' + n].rotation.x + B['hand' + n].rotation.x;
    const aimed = thrust ? 1.5 : f.charge > 0 ? 1.42 : 1.15;
    spear.rotation.x = roll ? 0.4 : aimed - lean('L');
    // ยิ้มตาหยีเมื่อสบายใจ ลืมตาเมื่อเดิน ย่อง หรือหนี และกะพริบเป็นระยะ
    const calm =
      mode === 'faint' ||
      mode === 'sit' ||
      mode === 'ride' ||
      mode === 'glide' ||
      (mode === 'ground' && speed < 0.6 && !o.sneak && !o.alert && !f.act);
    smile.visible = calm || t % 3.7 < 0.13;
    open.visible = !smile.visible;
    lantern.rotation.x = -lean('R') + Math.sin(this.gait) * 0.12;
  },
};
