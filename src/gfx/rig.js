/* โครงกระดูกของตัวเอก และตัวอ่านโมเดลจาก tools/hero
   โมเดลปั้นในท่ากางแขน แต่มุม 0 ของกระดูกทุกชิ้นคือยืนตรงแขนแนบตัว */
import * as THREE from 'three/webgpu';
import { grab } from '../core/assets';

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

// กระดูกเสริม: ชายผ้าคลุมสามข้อ และบานพับปีกสองข้าง
Object.assign(PARENT, { cape1: 'chest', cape2: 'cape1', cape3: 'cape2', wingL: 'chest', wingR: 'chest' });

/** ไฟล์บีบแบบ gzip ข้างในคือ ความยาวหัวเรื่อง, JSON, แล้วตามด้วยข้อมูลจุดเรียงกัน */
export async function unpack(url) {
  const zip = (await grab(url)).stream().pipeThrough(new DecompressionStream('gzip')),
    buf = await new Response(zip).arrayBuffer(),
    len = new DataView(buf).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  let at = 4 + len;
  const take = (T, k) => {
    const a = new T(buf, at, k);
    at += a.byteLength;
    return a;
  };
  return { head, take };
}
export async function readModel(url) {
  const { head, take } = await unpack(url),
    n = head.verts;
  const p = take(Uint16Array, n * 4),
    q = take(Int8Array, n * 4),
    uv = take(Uint16Array, n * 2),
    si = take(Uint8Array, n * 4),
    sw = take(Uint8Array, n * 4),
    index = take(head.wide ? Uint32Array : Uint16Array, head.index),
    pos = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    fabric = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = head.lo[k] + (p[i * 4 + k] / 65535) * head.ext;
      nor[i * 3 + k] = q[i * 4 + k] / 127;
    }
    // ช่องย้อมสี, ความนุ่มของผิว, ความเหลือบ, ความเรืองแสง
    const k = p[i * 4 + 3];
    fabric.set([k & 15, q[i * 4 + 3] / 127, (k >> 4) & 1, (k >> 5) & 1], i * 4);
  }
  const at3 = {
    position: new THREE.BufferAttribute(pos, 3),
    normal: new THREE.BufferAttribute(nor, 3),
    fabric: new THREE.BufferAttribute(fabric, 4),
    uv: new THREE.BufferAttribute(uv, 2, true),
    skinIndex: new THREE.BufferAttribute(si, 4),
    skinWeight: new THREE.BufferAttribute(sw, 4, true),
  };
  return {
    head,
    has: (slot) => slot in head.groups,
    /** รูปทรงของช่องแต่งตัวที่เลือก ใช้ข้อมูลจุดชุดเดียวกันทั้งหมด */
    pick(slots, keep) {
      const g = new THREE.BufferGeometry();
      for (const k in at3) g.setAttribute(k, at3[k]);
      const size = slots.reduce((a, s) => a + head.groups[s][1], 0);
      g.setIndex(new THREE.BufferAttribute(new index.constructor(keep ?? size), 1));
      this.fill(g, slots);
      return g;
    },
    /** เปลี่ยนช่องที่แสดงโดยเขียนทับรายการสามเหลี่ยมเดิม ไม่สร้างข้อมูลใหม่บนการ์ดจอ */
    fill(g, slots) {
      let o = 0;
      for (const s of slots) {
        const [from, n] = head.groups[s];
        g.index.array.set(index.subarray(from, from + n), o);
        o += n;
      }
      g.index.needsUpdate = true;
      g.setDrawRange(0, o);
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
