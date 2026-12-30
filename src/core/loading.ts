/* ความคืบหน้าการโหลด: แต่ละช่วงมีน้ำหนักตามเวลาที่ใช้จริง หน้าโหลดมาฟังค่าไปวาด */
const WEIGHT = { files: 0.4, world: 0.22, shaders: 0.33, ready: 0.05 };
export type Part = keyof typeof WEIGHT;
const done: Record<Part, number> = { files: 0, world: 0, shaders: 0, ready: 0 };
let hear: (total: number) => void = () => {};

export const progress = () => (Object.keys(WEIGHT) as Part[]).reduce((a, k) => a + WEIGHT[k] * done[k], 0);
/** บอกว่าช่วงนี้ไปถึงไหนแล้ว ค่าไม่มีวันถอยหลัง */
export function report(part: Part, share: number) {
  const v = Math.min(1, Math.max(0, share));
  if (!(v > done[part])) return;
  done[part] = v;
  hear(progress());
}
export const onProgress = (f: (total: number) => void) => {
  hear = f;
  f(progress());
};
