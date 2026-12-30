import { describe, expect, it } from 'vitest';
import { DEFAULT_QUALITY, parseSettings, running } from '../src/core/settings';
import { onProgress, progress, report } from '../src/core/loading';

describe('ค่าที่ผู้เล่นตั้ง', () => {
  it('ยังไม่เคยตั้งอะไร เริ่มที่ภาพลื่นที่สุด', () => {
    expect(DEFAULT_QUALITY).toBe('low');
    expect(running).toBe('low');
    expect(parseSettings(null)).toEqual({ volume: 0.7, gentle: false, sense: 1, flip: false });
  });
  it('ค่ารุ่นเก่า: high ที่เกมบันทึกให้เองไม่นับ แต่ระดับอื่นคือเลือกเอง', () => {
    expect(parseSettings('{"quality":"high","volume":0.4,"gentle":true}')).toEqual({
      volume: 0.4,
      gentle: true,
      sense: 1,
      flip: false,
    });
    expect(parseSettings('{"quality":"mid"}').gfx).toBe('mid');
    expect(parseSettings('{"quality":"high","gfx":"high"}').gfx).toBe('high');
  });
  it('ค่าเสียหรือเกินขอบเขตไม่ทำให้เกมพัง', () => {
    expect(parseSettings('{oops')).toEqual(parseSettings(null));
    expect(parseSettings('null')).toEqual(parseSettings(null));
    expect(parseSettings('{"volume":9,"sense":0,"gfx":"ultra","flip":"yes"}')).toEqual({
      volume: 1,
      gentle: false,
      sense: 0.3,
      flip: false,
    });
  });
});

describe('ความคืบหน้าการโหลด', () => {
  it('เดินหน้าอย่างเดียวและจบที่ 1 พอดี', () => {
    const seen: number[] = [];
    onProgress((v) => seen.push(v));
    report('files', 0.5);
    report('files', 0.2);
    report('shaders', NaN);
    for (const p of ['files', 'world', 'shaders', 'ready'] as const) report(p, 2);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen).toHaveLength(6);
    expect(progress()).toBeCloseTo(1);
  });
});
