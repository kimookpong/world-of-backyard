/* โครงกระดูกของตัวเอก และตัวอ่านโมเดลจาก tools/hero
   โมเดลปั้นในท่ากางแขน แต่มุม 0 ของกระดูกทุกชิ้นคือยืนตรงแขนแนบตัว */
import * as THREE from 'three/webgpu';

const PARENT = { hips: null, chest: 'hips', neck: 'chest', head: 'neck', hat: 'head' };
for (const s of 'LR')
  Object.assign(PARENT, {
    ['arm' + s]: 'chest',
    ['fore' + s]: 'arm' + s,
    ['hand' + s]: 'fore' + s,
    ['leg' + s]: 'hips',
    ['shin' + s]: 'leg' + s,
    ['foot' + s]: 'shin' + s,
  });

/** ไฟล์: ความยาวหัวเรื่อง, JSON, แล้วตามด้วยข้อมูลจุดเรียงกัน */
export function readModel(buf) {
  const len = new DataView(buf).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))),
    n = head.verts;
  let at = 4 + len;
  const take = (T, k) => {
    const a = new T(buf, at, k);
    at += a.byteLength;
    return a;
  };
  const p = take(Uint16Array, n * 4),
    q = take(Int8Array, n * 4),
    uv = take(Uint16Array, n * 2),
    si = take(Uint8Array, n * 4),
    sw = take(Uint8Array, n * 4),
    index = take(head.wide ? Uint32Array : Uint16Array, head.index),
    pos = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    soft = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = head.lo[k] + (p[i * 4 + k] / 65535) * head.ext;
      nor[i * 3 + k] = q[i * 4 + k] / 127;
    }
    soft[i] = q[i * 4 + 3] / 127;
  }
  const at3 = {
    position: new THREE.BufferAttribute(pos, 3),
    normal: new THREE.BufferAttribute(nor, 3),
    soft: new THREE.BufferAttribute(soft, 1),
    uv: new THREE.BufferAttribute(uv, 2, true),
    skinIndex: new THREE.BufferAttribute(si, 4),
    skinWeight: new THREE.BufferAttribute(sw, 4, true),
  };
  return {
    head,
    /** รูปทรงของช่องแต่งตัวที่เลือก ใช้ข้อมูลจุดชุดเดียวกันทั้งหมด */
    pick(slots) {
      const g = new THREE.BufferGeometry(),
        parts = slots.map((s) => index.subarray(head.groups[s][0], head.groups[s][0] + head.groups[s][1])),
        all = new index.constructor(parts.reduce((a, b) => a + b.length, 0));
      let o = 0;
      for (const a of parts) {
        all.set(a, o);
        o += a.length;
      }
      for (const k in at3) g.setAttribute(k, at3[k]);
      g.setIndex(new THREE.BufferAttribute(all, 1));
      return g;
    },
  };
}

export function createRig(parent, { bones: names, joints, splay }) {
  const bones = {},
    list = [],
    v = (n) => new THREE.Vector3(...joints[n]);
  for (const n of names) {
    const b = new THREE.Bone();
    b.name = n;
    bones[n] = b;
    list.push(b);
  }
  for (const n of names) {
    const up = PARENT[n],
      o = up ? v(n).sub(v(up)) : v(n);
    // ปลายแขนวัดในแกนของแขน ซึ่งตอนปั้นกางออกอยู่ splay
    if (/^(fore|hand)/.test(n)) o.set(0, -o.length(), 0);
    bones[n].position.copy(o);
    (up ? bones[up] : parent).add(bones[n]);
  }
  bones.armL.rotation.z = splay;
  bones.armR.rotation.z = -splay;
  parent.updateWorldMatrix(true, true);
  const skeleton = new THREE.Skeleton(list),
    same = new THREE.Matrix4();
  bones.armL.rotation.z = bones.armR.rotation.z = 0;
  return {
    bones,
    thigh: joints.legL[1] - joints.shinL[1],
    shin: joints.shinL[1] - joints.footL[1],
    skin(geo, mat) {
      const m = new THREE.SkinnedMesh(geo, mat);
      m.frustumCulled = false;
      parent.add(m);
      m.bind(skeleton, same);
      return m;
    },
  };
}
