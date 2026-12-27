import * as THREE from 'three/webgpu';
import {
  vec3,
  float,
  mix,
  smoothstep,
  sin,
  cos,
  pow,
  length,
  max,
  uv,
  time,
  hash,
  varying,
  instanceIndex,
  color,
} from 'three/tsl';
import { scene, U, uCam, backlit } from './stage.js';

/* ---------- ละอองเกสร + หิ่งห้อย ---------- */
{
  const mk = (n, box, sz, node, op) => {
    const m = new THREE.SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const i = instanceIndex,
      r = (k) => hash(i.add(k * 3571));
    const c = vec3(uCam.x, 0, uCam.z);
    const base = vec3(r(1), r(2), r(3)).mul(box);
    const drift = vec3(
      sin(time.mul(0.23).add(r(4).mul(40)))
        .mul(3)
        .add(time.mul(0.5)),
      sin(time.mul(0.31).add(r(5).mul(40))).mul(1.6),
      cos(time.mul(0.19).add(r(6).mul(40))).mul(3),
    );
    const q = base.add(drift).sub(vec3(c.x, 0, c.z));
    m.positionNode = vec3(q.x.mod(box.x), q.y, q.z.mod(box.z))
      .sub(vec3(box.x.mul ? box.x.mul(0.5) : box.x / 2, 0, box.z.mul ? box.z.mul(0.5) : box.z / 2))
      .add(vec3(c.x, -2, c.z));
    m.scaleNode = r(7)
      .mul(sz)
      .add(sz * 0.35);
    const d = length(uv().sub(0.5));
    m.colorNode = node(r).mul(smoothstep(0.5, 0.0, d).pow(2));
    m.opacityNode = op(r);
    const s = new THREE.Sprite(m);
    s.count = n;
    s.frustumCulled = false;
    scene.add(s);
  };
  mk(
    420,
    vec3(74, 22, 74),
    0.11,
    (r) => U.glow.mul(2.6).mul(backlit(1.4).add(0.12)),
    (r) => float(1).sub(U.night.mul(0.8)),
  );
  mk(
    260,
    vec3(70, 15, 70),
    0.95,
    (r) => mix(color('#d6ff3c'), color('#ffd84a'), varying(r(8))).mul(8),
    (r) => varying(pow(max(sin(time.mul(r(9).mul(0.9).add(0.5)).add(r(10).mul(30))), 0), 3)).mul(U.night),
  );
}
