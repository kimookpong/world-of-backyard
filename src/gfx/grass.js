import * as THREE from 'three/webgpu';
import {
  Fn,
  mix,
  smoothstep,
  sin,
  abs,
  normalize,
  length,
  uv,
  hash,
  varying,
  instanceIndex,
  positionLocal,
  normalView,
  color,
} from 'three/tsl';
import { heightAt as HEIGHT, lerp, sstep, vn, openness, pathX, WATER_Y, toPot, POT } from '../world/terrain';
import { QS, U, uPlayer, uCam, uCat, backlit, std, nearFade, wind, R, compose, chunked, upView, NOFX } from './stage.js';

/* ---------- หญ้า ---------- */
function bladeGeo(seg, fold) {
  const pos = [],
    uvs = [],
    idx = [],
    cols = fold ? 3 : 2;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg,
      w = 0.03 * Math.pow(1 - t, 0.62) * (1 + 0.35 * Math.sin(t * 2.6)),
      z = 0.34 * t * t + 0.08 * t * t * t,
      y = t * (1 - 0.1 * t * t);
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1);
      pos.push((u - 0.5) * 2 * w, y, z - (fold && c === 1 ? w * 0.55 : 0));
      uvs.push(u, t);
    }
  }
  for (let i = 0; i < seg; i++)
    for (let c = 0; c < cols - 1; c++) {
      const a = i * cols + c,
        b = a + 1,
        d = a + cols,
        e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function grassMat(tall) {
  const m = std({ side: THREE.DoubleSide, roughness: 0.5 });
  const t = uv().y,
    r = varying(hash(instanceIndex)),
    r2 = varying(hash(instanceIndex.add(7919)));
  m.positionNode = Fn(() => {
    const p = positionLocal.toVar(),
      k = t.mul(t);
    p.addAssign(wind(k.mul(tall ? 1 : 0.12)));
    if (tall)
      for (const [c, rad, f] of [
        [uPlayer, 3.4, 2.6],
        [uCam, 4.6, 3.6],
        [uCat, 15, 7],
      ]) {
        const d = p.xz.sub(c.xz),
          l = length(d).max(0.05),
          a = smoothstep(rad, 0.3, l)
            .mul(smoothstep(12, 5, c.y.sub(p.y)))
            .mul(k.mul(0.7).add(t.mul(0.3)))
            .mul(f);
        p.x.addAssign(d.x.div(l).mul(a));
        p.z.addAssign(d.y.div(l).mul(a));
        p.y.subAssign(a.mul(0.45));
      }
    return p;
  })();
  const rib = smoothstep(0.0, 0.12, abs(uv().x.sub(0.5))),
    vein = sin(uv().x.mul(48)).mul(0.06).add(1);
  const green = mix(
    mix(color('#24420e'), color('#4f8518'), smoothstep(0, 0.55, t)),
    mix(color('#86b02a'), color('#b7c548'), r2),
    smoothstep(0.45, 1, t),
  );
  const dry = mix(color('#6b4d1d'), color('#d8b768'), t);
  m.colorNode = mix(green.mul(mix(0.75, 1.2, r)), dry, smoothstep(0.93, 0.95, r).max(smoothstep(0.965, 1, t).mul(r2)))
    .mul(vein)
    .mul(mix(1.25, 1, rib))
    .mul(tall ? mix(0.22, 1, smoothstep(0, 0.5, t)) : 1);
  m.opacityNode = nearFade();
  m.normalNode = normalize(mix(normalView, upView, 0.42));
  m.emissiveNode = mix(U.trans, color('#e9c862'), smoothstep(0.93, 0.95, r))
    .mul(U.transI)
    .mul(backlit(2.2))
    .mul(smoothstep(0.08, 0.85, t))
    .mul(mix(0.35, 1, r2))
    .mul(rib.mul(0.45).add(0.55))
    .mul(vein)
    .mul(0.62);
  return m;
}
if (!NOFX.has('grass')) {
  const list = [],
    tries = Math.round(112000 * QS.grass);
  for (let i = 0; i < tries; i++) {
    const x = R(-135, 135),
      z = R(-190, 62);
    const o = openness(x, z);
    if (R() > o * (0.55 + 0.6 * vn(x * 0.12, z * 0.12))) continue;
    const far = Math.hypot(x, z + 40);
    if (far > 95 && R() < 0.45) continue;
    const h =
        (6.5 + 9.5 * Math.pow(R(), 1.3)) *
        lerp(0.42, 1, o) *
        (0.75 + 0.6 * vn(x * 0.045 + 9, z * 0.045)) *
        lerp(0.34, 1, z > 2 || z < -84 ? 1 : sstep(Math.abs(x - z * 0.085), 3.5, 9.5)),
      w = (4 + h * 0.65) * R(0.75, 1.35); // แนวสายตาเปิดจากจุดเริ่มไปหาแมว
    list.push(compose(x, HEIGHT(x, z) - 0.15, z, R(-0.16, 0.28), R(6.283), R(-0.18, 0.18), w, h, w).clone());
  }
  chunked(bladeGeo(7, true), bladeGeo(3, false), grassMat(true), list, 24, QS.grassShadow);
  // หญ้าอ่อนและมอสปูพื้น
  const low = [];
  for (let i = 0; i < 52000 * QS.grass; i++) {
    const x = R(-70, 70),
      z = R(-125, 28),
      o = openness(x, z),
      n = vn(x * 0.22 + 40, z * 0.22);
    if (n < 0.5 - 0.2 * o || R() > 0.9) continue;
    if (HEIGHT(x, z) < WATER_Y + 0.25) continue;
    {
      const q = toPot(x, z);
      if (q.u > 0 && q.u < POT.length && Math.abs(q.v) < 12) continue;
    }
    const edge = Math.abs(x - pathX(z));
    if (edge < 1.4) continue;
    const h = R(0.35, 1.5) * (0.5 + n);
    low.push(compose(x, HEIGHT(x, z) - 0.04, z, R(-0.5, 0.5), R(6.283), R(-0.4, 0.4), h * 1.9, h, h * 1.9).clone());
  }
  chunked(bladeGeo(3, false), bladeGeo(2, false), grassMat(false), low, 24, false, 40);
}
