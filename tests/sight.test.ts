import { describe, expect, it } from 'vitest';
import { NEAREST, clearSight, reach, type Block } from '../src/world/sight';

const f = { x: 0, y: 1.5, z: 0 },
  cat: Block[] = [[0, 8, 14, 8.6]];

describe('กล้องหลบตัวสัตว์', () => {
  it('ทางโล่งไม่เปลี่ยนอะไรเลย', () => {
    expect(clearSight(f, Math.PI, 0.2, 8, cat)).toEqual({ pitch: 0.2, dist: 8, turn: 0 });
  });
  it('มีแมวขวาง กล้องต้องอยู่นอกตัวแมวเสมอ', () => {
    for (let yaw = -3; yaw <= 3; yaw += 0.25)
      for (const pitch of [-0.3, 0, 0.3, 0.8, 1.2])
        for (const dist of [4, 8, 14, 20]) {
          const s = clearSight(f, yaw, pitch, dist, cat),
            c = Math.cos(s.pitch) * s.dist,
            gap = Math.hypot(Math.sin(yaw) * c, f.y + Math.sin(s.pitch) * s.dist - 8, Math.cos(yaw) * c - 14);
          expect(gap).toBeGreaterThan(8.6);
          expect(s.dist).toBeGreaterThanOrEqual(NEAREST);
          expect(s.pitch).toBeGreaterThanOrEqual(pitch);
        }
  });
  it('หมุนตามทางที่บอกแล้วพ้นจริง', () => {
    for (const yaw of [-0.3, -0.05, 0.05, 0.3]) {
      let y = yaw;
      const { turn } = clearSight(f, y, 0.2, 12, cat);
      for (let i = 0; i < 60; i++) y += turn * 0.02;
      expect(reach(f, y, 0.2, 12, cat).hit).toBeNull();
      expect(Math.sign(y)).toBe(Math.sign(yaw));
    }
  });
  it('ยืนชิดในระยะก้อนก็ไม่พัง และหันหลังให้แล้วโล่ง', () => {
    const near: Block[] = [[0, 8, 3, 8.6]];
    expect(clearSight(f, Math.PI, 0, 8, near).turn).toBe(0);
    expect(clearSight(f, 0, 0.2, 8, near).dist).toBeGreaterThanOrEqual(NEAREST);
  });
});
