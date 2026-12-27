/* ตัวเอก: เด็กใส่งอบของปู่ที่ใหญ่เกินตัว */
import * as THREE from 'three/webgpu';
import { color, mix, sin, smoothstep, uv, vertexColor } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, backlit, ball, leafGeo, limb, part, phy, scene, shadowed, std } from './stage.js';

const g = new THREE.Group(),
  body = new THREE.Group();
g.add(body);
const m = std({ roughness: 0.8 });
m.colorNode = vertexColor();
const put = (list, at) => {
  const q = shadowed(new THREE.Mesh(mergeGeometries(list), m));
  if (at) q.position.set(...at);
  body.add(q);
  return q;
};
const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 14);
const SKIN = '#e0a273',
  HAIR = '#2b1a12',
  SHIRT = '#f3e3bd',
  SHORT = '#35527d',
  STRIPE = '#c8452e';
put([
  part(capsule(0.23, 0.22), SHIRT, { p: [0, 0.86, 0], s: [1, 1, 0.84] }),
  part(new THREE.CylinderGeometry(0.236, 0.24, 0.07, 18), STRIPE, { p: [0, 0.93, 0], s: [1, 1, 0.85] }),
  part(new THREE.CylinderGeometry(0.238, 0.24, 0.06, 18), STRIPE, { p: [0, 0.79, 0], s: [1, 1, 0.85] }),
  part(capsule(0.225, 0.05), SHORT, { p: [0, 0.65, 0], s: [1.03, 0.8, 0.88] }),
  part(ball(22, 16), SKIN, { p: [0, 1.42, 0.02], s: [0.35, 0.34, 0.33] }),
  part(ball(20, 12), HAIR, { p: [0, 1.5, -0.05], s: [0.375, 0.33, 0.345] }),
  part(ball(8, 6), '#1a0f0a', { p: [0.13, 1.4, 0.325], s: [0.04, 0.055, 0.03] }),
  part(ball(8, 6), '#1a0f0a', { p: [-0.13, 1.4, 0.325], s: [0.04, 0.055, 0.03] }),
  part(ball(8, 6), '#e8836a', { p: [0.21, 1.32, 0.27], s: [0.06, 0.035, 0.02] }),
  part(ball(8, 6), '#e8836a', { p: [-0.21, 1.32, 0.27], s: [0.06, 0.035, 0.02] }),
  part(new THREE.TorusGeometry(0.29, 0.035, 6, 24), '#b8342a', { p: [0, 0.88, 0], r: [0, 0, 0.75], s: [1, 1.12, 0.95] }),
  part(capsule(0.15, 0.14), '#b8342a', { p: [-0.25, 0.68, -0.13], s: [0.7, 0.9, 1] }),
]);
const hm = std({ roughness: 0.72, side: THREE.DoubleSide });
{
  const u = uv(),
    weave = sin(u.x.mul(190))
      .mul(sin(u.y.mul(46)))
      .mul(0.5)
      .add(0.5);
  hm.colorNode = mix(color('#a87a34'), color('#ecca80'), weave).mul(mix(1, 0.6, smoothstep(0.93, 0.96, u.y)));
  hm.emissiveNode = color('#ffb850').mul(U.sunI).mul(backlit(1.6)).mul(0.03);
}
const profile = [
  [0, 0.46],
  [0.13, 0.45],
  [0.24, 0.38],
  [0.33, 0.23],
  [0.54, 0.09],
  [0.82, -0.07],
  [0.87, -0.11],
];
const hat = shadowed(
  new THREE.Mesh(
    new THREE.LatheGeometry(
      profile.map((a) => new THREE.Vector2(...a)),
      40,
    ),
    hm,
  ),
);
hat.position.set(0, 1.66, -0.02);
hat.rotation.x = -0.1;
body.add(hat);

// ลำดับ: ขาซ้าย แขนซ้าย ขาขวา แขนขวา (รองเท้าแตะเหลือข้างเดียว)
const limbs = [];
for (const s of [1, -1]) {
  limbs.push(
    put(
      [
        part(capsule(0.082, 0.36), SKIN, { p: [0, -0.24, 0] }),
        part(ball(12, 8), SKIN, { p: [0, -0.5, 0.06], s: [0.095, 0.07, 0.15] }),
        ...(s > 0 ? [part(ball(12, 6), '#2f8f6a', { p: [0, -0.55, 0.06], s: [0.12, 0.03, 0.19] })] : []),
      ],
      [0.12 * s, 0.6, 0],
    ),
  );
  const arm = put(
    [
      part(capsule(0.085, 0.08), SHIRT, { p: [0, -0.06, 0] }),
      part(capsule(0.06, 0.28), SKIN, { p: [0, -0.2, 0] }),
      part(ball(10, 8), SKIN, { p: [0, -0.41, 0], s: 0.075 }),
    ],
    [0.27 * s, 1.04, 0],
  );
  arm.rotation.z = 0.16 * s;
  limbs.push(arm);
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
  lantern.position.set(0, -0.46, 0.05);
  limbs[3].add(lantern);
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
spear.position.set(0, -0.42, 0.04);
spear.rotation.x = Math.PI / 2;
limbs[1].add(spear);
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
glider.position.set(0, 2.35, 0);
glider.visible = false;
body.add(glider);
scene.add(g);

export const hero = {
  g,
  body,
  limbs,
  lantern,
  spear,
  glider,
  hat,
  gait: 0,
  poke: 0,
  /** mode: ground | air | glide | ride | spring | faint | sit */
  animate(dt, t, mode, speed, o = {}) {
    const [legL, armL, legR, armR] = limbs,
      k = 1 - Math.exp(-14 * dt),
      to = (l, x, z) => {
        l.rotation.x += (x - l.rotation.x) * k;
        if (z !== undefined) l.rotation.z += (z - l.rotation.z) * k;
      };
    this.gait += speed * dt * 2.7;
    this.poke = Math.max(0, this.poke - dt * 3.2);
    const a = Math.min(1, speed / 5) * 0.85,
      s = Math.sin(this.gait);
    let y = 0,
      tilt = 0;
    glider.visible = mode === 'glide';
    if (mode === 'ground') {
      to(legL, s * a, 0);
      to(legR, -s * a, 0);
      to(armL, -s * a * 0.9, 0.16);
      to(armR, s * a * 0.9, -0.16);
      y = 0.05 + Math.abs(s) * 0.07 * a + Math.sin(t * 2) * 0.008;
      tilt = a * 0.12;
      if (o.sneak) {
        y -= 0.2;
        tilt = 0.42;
        to(legL, s * a - 0.5, 0.1);
        to(legR, -s * a - 0.5, -0.1);
      }
    } else if (mode === 'air') {
      to(legL, 0.45, 0.1);
      to(legR, -0.4, -0.1);
      to(armL, -2.0, 0.7);
      to(armR, -2.0, -0.7);
    } else if (mode === 'glide') {
      to(legL, 0.5 + s * 0.1, 0.05);
      to(legR, 0.3, -0.05);
      to(armL, -3.0, 0.25);
      to(armR, -3.0, -0.25);
      tilt = 0.18;
    } else if (mode === 'ride' || mode === 'sit') {
      to(legL, -1.35, 0.55);
      to(legR, -1.35, -0.55);
      to(armL, -1.0, 0.2);
      to(armR, -1.0, -0.2);
      y = -0.5;
      tilt = 0.08;
    } else if (mode === 'spring') {
      to(legL, -1.1, 0.35);
      to(legR, -0.7, -0.35);
      to(armL, -2.7, 0.1);
      to(armR, -2.5, -0.1);
      tilt = 0.2;
    } else if (mode === 'faint') {
      y = -0.42;
      tilt = -1.45;
      to(legL, 0.1, 0.15);
      to(legR, -0.1, -0.15);
      to(armL, 0.2, 0.9);
      to(armR, 0.2, -0.9);
    }
    if (lantern.visible && (mode === 'ground' || mode === 'air')) armR.rotation.x += (-1.35 - armR.rotation.x) * 0.6;
    if (this.poke > 0) armL.rotation.x = -1.5 - Math.sin(this.poke * Math.PI) * 0.5;
    else if (spear.visible && mode === 'ground') armL.rotation.x += (-0.35 - armL.rotation.x) * 0.5;
    spear.position.z = 0.04 + Math.sin(this.poke * Math.PI) * 0.7;
    body.position.y += (y - body.position.y) * k;
    body.rotation.x += (tilt - body.rotation.x) * k;
    hat.rotation.z = Math.sin(t * 1.7) * 0.015 + s * a * 0.05;
  },
};
