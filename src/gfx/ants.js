import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mix, smoothstep, sin, uv, hash, varying, instanceIndex, color } from 'three/tsl';
import { scene, U, backlit, std, shadowed, NORMAL, QT, E, P, S, nearFade, part, ball, limb, chitin, leafGeo } from './stage.js';
import { EYE } from './insects.js';

// 7) มดแดงขนใบไม้: InstancedMesh ทั้งขบวน
export const ANT_N = 46;
const antM = chitin({ roughness: 0.3 });
antM.opacityNode = nearFade();
export const ANT = (() => {
  const c = '#b5400f',
    G = [
      part(ball(16, 12), '#8f2c0a', { p: [0, 0.12, -0.98], s: [0.36, 0.36, 0.56] }),
      part(ball(10, 8), c, { p: [0, 0.02, -0.38], s: [0.11, 0.17, 0.13] }),
      part(ball(14, 10), c, { p: [0, 0.06, 0.12], s: [0.2, 0.21, 0.44] }),
      part(ball(16, 12), '#c94c14', { p: [0, 0.12, 0.82], s: [0.34, 0.29, 0.36] }),
    ];
  for (const s of [1, -1])
    G.push(
      part(ball(8, 6), EYE, { p: [0.25 * s, 0.2, 0.92], s: [0.08, 0.09, 0.09] }),
      part(
        limb(
          [
            [0.14 * s, 0.02, 1.1],
            [0.24 * s, 0, 1.35],
            [0.05 * s, -0.02, 1.5],
          ],
          0.055,
          0.025,
          4,
          5,
        ),
        '#5c1a06',
      ),
      part(
        limb(
          [
            [0.12 * s, 0.25, 1.08],
            [0.45 * s, 0.6, 1.3],
            [0.62 * s, 0.35, 1.95],
          ],
          0.032,
          0.024,
          4,
          5,
        ),
        c,
      ),
    );
  const body = new THREE.InstancedMesh(mergeGeometries(G), antM, ANT_N),
    leg = new THREE.InstancedMesh(
      part(
        limb(
          [
            [0, 0, 0],
            [0.42, 0.34, 0],
            [0.9, -0.42, 0],
            [1.12, -0.52, 0],
          ],
          0.052,
          0.024,
          3,
          5,
        ),
        '#9a330c',
      ),
      antM,
      ANT_N * 6,
    );
  const lm = std({ side: THREE.DoubleSide, roughness: 0.5 });
  lm.opacityNode = nearFade();
  const lu = uv().x.sub(0.5).abs(),
    lv = smoothstep(0.72, 1, sin(uv().y.mul(44).sub(lu.mul(24)))).max(smoothstep(0.035, 0.0, lu));
  lm.colorNode = mix(color('#4d7a18'), color('#93b534'), varying(hash(instanceIndex))).mul(mix(1, 1.45, lv));
  lm.emissiveNode = U.trans
    .mul(U.transI)
    .mul(backlit(1.8))
    .mul(mix(0.24, 0.08, lv));
  const load = new THREE.InstancedMesh(
    leafGeo(
      1.75,
      0.5,
      16,
      (t) => Math.pow(Math.sin(Math.PI * Math.pow(t * 0.94 + 0.03, 0.8)), 0.8),
      (t, s) => 0.3 * Math.sin(t * 3.2) + 0.08 * s,
      0.42,
    ),
    lm,
    ANT_N,
  );
  for (const m of [body, leg, load]) {
    m.frustumCulled = false;
    scene.add(shadowed(m));
  }
  return { body, leg, load };
})();

const mA = new THREE.Matrix4(),
  mB = new THREE.Matrix4(),
  n = new THREE.Vector3();
/** วางมดตัวที่ i: ขยับขาตาม gait, carry = ขนาดใบไม้ที่คาบ */
export function setAnt(i, x, y, z, yaw, gait, carry = 0, scale = 1.18, roll = 0) {
  NORMAL(x, z, n);
  const pitch = roll ? 0 : Math.atan2(n.x * Math.sin(yaw) + n.z * Math.cos(yaw), n.y);
  mA.compose(
    P.set(x, y + (0.62 * scale) / 1.18 + Math.sin(gait * 2) * 0.015, z),
    QT.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')),
    S.setScalar(scale),
  );
  ANT.body.setMatrixAt(i, mA);
  for (let k = 0; k < 6; k++) {
    const sd = k & 1 ? -1 : 1,
      j = k >> 1,
      ph = gait + ((j + (k & 1)) % 2) * Math.PI,
      by = [-0.65, 0.05, 0.75][j] + Math.sin(ph) * 0.32;
    mB.compose(
      P.set(0.13 * sd, 0.02, 0.36 - j * 0.27),
      QT.setFromEuler(E.set(0, sd > 0 ? by : Math.PI - by, Math.max(0, Math.cos(ph)) * 0.32, 'YXZ')),
      S.setScalar(1),
    );
    ANT.leg.setMatrixAt(i * 6 + k, mB.premultiply(mA));
  }
  mB.compose(P.set(0, 0.55, 1.35), QT.setFromEuler(E.set(-1.0, Math.PI, 0.5 * Math.sin(i * 9), 'YXZ')), S.setScalar(carry));
  ANT.load.setMatrixAt(i, mB.premultiply(mA));
}
export function flushAnts() {
  for (const k in ANT) ANT[k].instanceMatrix.needsUpdate = true;
}
