// เขียนตำแหน่งกระดูกของทุกท่าให้สคริปต์ปั้นใช้  node tools/cat/poses.mjs ปลายทาง.json
import { writeFileSync } from 'fs';
import { Matrix4, Vector3 } from 'three';
import { BONES, POSES, solve, still } from '../../src/gfx/catpose.js';

const one = new Vector3(1, 1, 1),
  // bind = ท่าที่ผูกกระดูก ผิวต้องปั้นจากท่านี้ ไม่ใช่ท่ายืน ซึ่งหางยกอยู่
  poses = {
    bind: BONES.map(() => [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
    ]),
  };
for (const [n, c] of Object.entries(POSES)) {
  const s = solve(c, still());
  // แถวของเมทริกซ์ 3x4: จุดในท่ายืน -> จุดในท่านี้
  poses[n] = BONES.map((b) => {
    const e = new Matrix4()
      .compose(s[b.n].p, s[b.n].q, one)
      .multiply(new Matrix4().makeTranslation(b.a.clone().negate()))
      .transpose().elements;
    return [e.slice(0, 4), e.slice(4, 8), e.slice(8, 12)];
  });
}
writeFileSync(
  process.argv[2],
  JSON.stringify({ bones: BONES.map((b) => ({ n: b.n, a: b.a.toArray(), b: (b.b ?? b.a).toArray() })), poses }),
);
const s = solve(POSES.sit, still());
console.log(
  Object.entries(s)
    .map(([k, v]) => k + ' ' + v.p.toArray().map((x) => x.toFixed(1)))
    .join('\n'),
);
