import { describe, expect, it } from 'vitest';
import * as W from '../src/world/terrain';

describe('แผนที่บทที่ 1', () => {
  it('ความสูงเป็นตัวเลขจริงทุกจุดในเขตเล่น', () => {
    for (let x = W.BOUNDS.x0; x <= W.BOUNDS.x1; x += 5)
      for (let z = W.BOUNDS.z0; z <= W.BOUNDS.z1; z += 5) expect(Number.isFinite(W.heightAt(x, z)), `${x},${z}`).toBe(true);
  });
  it('ร่องน้ำลึกตลอดแนว จึงเดินข้ามไม่ได้ถ้าไม่มีสะพาน', () => {
    for (let x = W.BOUNDS.x0; x <= W.BOUNDS.x1; x += 1) expect(W.isDeepWater(x, W.channelZ(x)), `x=${x}`).toBe(true);
  });
  it('ของที่ต้องเดินไปเก็บไม่จมน้ำ', () => {
    const spots = [
      ...W.RESOURCES,
      ...W.MARBLES,
      ...W.SPRINGS,
      ...[...W.NECTAR, W.ANT_CAMP, W.NEST, W.HOLES.south, W.HOLES.north, W.RHINO_HOME, W.CAT_SIT, W.CAT_BED, W.SPAWN, W.BELL].map(
        ([x, z]) => ({ x, z }),
      ),
    ];
    for (const s of spots) expect(W.waterDepth(s.x, s.z), JSON.stringify(s)).toBe(0);
  });
  it('ฝั่งใต้มีอาหาร น้ำ และวัสดุครบพอสำหรับที่พักหลังแรก', () => {
    const n = (k: W.NodeKind) => W.RESOURCES.filter((r) => r.kind === k && !W.isNorth(r.x, r.z)).length;
    expect(n('berry')).toBeGreaterThanOrEqual(2);
    expect(n('dew')).toBeGreaterThanOrEqual(3);
    expect(n('leaf')).toBeGreaterThanOrEqual(3);
    expect(n('fiber')).toBeGreaterThanOrEqual(3);
    for (const k of ['petal', 'thorn', 'resin'] as const) expect(n(k), k).toBeGreaterThanOrEqual(1);
  });
  it('ของคนละชนิดที่กด E ได้ไม่ซ้อนกันจนกดผิด', () => {
    const it = [
      ...W.RESOURCES.map((r) => ['ของ', r.x, r.z] as const),
      ...W.NECTAR.map(([x, z]) => ['น้ำหวาน', x, z] as const),
      ...W.SPRINGS.map((s) => ['สปริง', s.x, s.z] as const),
    ];
    const bad: string[] = [];
    it.forEach((a, i) =>
      it.slice(i + 1).forEach((b) => a[0] !== b[0] && Math.hypot(a[1] - b[1], a[2] - b[2]) < 2.6 && bad.push(`${a} <-> ${b}`)),
    );
    expect(bad).toEqual([]);
  });
});
