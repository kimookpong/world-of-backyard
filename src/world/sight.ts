/* กล้องหลบตัวสัตว์ใหญ่ ไม่ให้มุดเข้าไปในขน เป็นคณิตล้วน ทดสอบได้ */
export type Block = readonly [x: number, y: number, z: number, r: number];
type P3 = { x: number; y: number; z: number };

/** กล้องห้ามเข้าใกล้ตัวละครเกินนี้ */
export const NEAREST = 2.4;
const PAD = 0.7;

/** ระยะจากจุดมอง f ไปทางมุม yaw/pitch ก่อนชนก้อนแรก ไม่เกิน far พร้อมก้อนที่ชน */
export function reach(f: P3, yaw: number, pitch: number, far: number, blocks: readonly Block[]) {
  const c = Math.cos(pitch),
    dx = Math.sin(yaw) * c,
    dy = Math.sin(pitch),
    dz = Math.cos(yaw) * c;
  let d = far,
    hit: Block | null = null;
  for (const b of blocks) {
    const ox = b[0] - f.x,
      oy = b[1] - f.y,
      oz = b[2] - f.z,
      gap = Math.hypot(ox, oy, oz),
      // ยืนชิดตัวสัตว์: ถือว่าผิวอยู่ถัดจากเราไปนิดเดียว
      r = Math.min(b[3] + PAD, gap - 0.2);
    if (r <= 0) continue;
    const along = ox * dx + oy * dy + oz * dz,
      side = gap * gap - along * along;
    if (along <= 0 || side >= r * r) continue;
    const at = along - Math.sqrt(r * r - side);
    if (at < d) {
      d = Math.max(0, at);
      hit = b;
    }
  }
  return { d, hit };
}

/** มุมและระยะกล้องที่ไม่ชนตัวสัตว์: เงยขึ้นข้ามก่อน ถ้าไม่พ้นค่อยขยับเข้าใกล้
    turn คือทางที่ควรหมุนหนี (0 = ไม่ติดอะไร) */
export function clearSight(f: P3, yaw: number, pitch: number, dist: number, blocks: readonly Block[]) {
  const first = reach(f, yaw, pitch, dist, blocks);
  if (!first.hit) return { pitch, dist, turn: 0 };
  let best = { pitch, d: first.d };
  for (let p = pitch + 0.1; p <= 1.2; p += 0.1) {
    const { d } = reach(f, yaw, p, dist, blocks);
    // เงยมากต้องคุ้ม จึงหักคะแนนตามมุมที่เงย
    if (d - (p - pitch) * dist * 0.35 > best.d - (best.pitch - pitch) * dist * 0.35) best = { pitch: p, d };
  }
  const b = first.hit,
    side = Math.sin(yaw) * (b[2] - f.z) - Math.cos(yaw) * (b[0] - f.x);
  return { pitch: best.pitch, dist: Math.max(Math.min(NEAREST, dist), best.d), turn: side >= 0 ? 1 : -1 };
}
