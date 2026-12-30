import { describe, expect, it } from 'vitest';
import { currentGoal, freshFlags, nextMark, type Flags, type Where } from '../src/game/story';
import { emptyBag } from '../src/game/survival';
import * as W from '../src/world/terrain';

const at = ([x, z]: W.XZ, o: Partial<Where> = {}): Where => ({
  x,
  z,
  bag: emptyBag(),
  nectar: 0,
  ants: [W.ANT_MILL.x, W.ANT_MILL.z],
  antsFollowing: false,
  rhino: W.RHINO_HOME,
  rhinoBusy: false,
  elder: [1.5, -21.5],
  taken: () => false,
  ...o,
});
const flags = (o: Partial<Flags>): Flags => ({ ...freshFlags(), ...o });

describe('นำทาง', () => {
  const south = { ate: true, drank: true, elder: true, camp: true };
  it('ชี้ของที่ยังขาดจริง และเก็บไปแล้วไม่ชี้ซ้ำ', () => {
    const a = nextMark(freshFlags(), at(W.SPAWN))!;
    expect(a.name).toBe('ลูกไม้');
    const id = W.RESOURCES.find((r) => r.x === a.at[0] && r.z === a.at[1])!.id;
    expect(nextMark(freshFlags(), at(W.SPAWN, { taken: (i) => i === id }))!.at).not.toEqual(a.at);
    expect(nextMark(flags({ ate: true }), at(W.SPAWN))!.name).toBe('น้ำค้าง');
  });
  it('ภารกิจมด: น้ำหวาน แล้วมดหลง แล้วขบวน', () => {
    const f = flags(south);
    expect(nextMark(f, at(W.SPAWN))!.name).toBe('ดอกน้ำหวาน');
    expect(nextMark(f, at(W.SPAWN, { nectar: 80 }))!.name).toBe('มดหลง');
    expect(nextMark(f, at([W.ANT_MILL.x + 4, W.ANT_MILL.z], { nectar: 80 }))!.name).toBe('ขบวนมด');
  });
  it('ฝั่งเหนือไม่ชี้ข้ามน้ำกลับไปฝั่งใต้', () => {
    const p: W.XZ = [W.BRIDGE.x, W.BRIDGE.z1 - 6],
      m = nextMark(flags({ north: true }), at(p))!;
    expect(W.isNorth(...m.at)).toBe(true);
    expect(nextMark(flags({ north: true }), at(p, { nectar: 80 }))!.name).toBe('ด้วงกว่าง');
    expect(nextMark(flags({ north: true }), at([W.RHINO_HOME[0] + 6, W.RHINO_HOME[1]], { nectar: 80 }))!.name).toBe('ปากกระถาง');
  });
  it('ย้อนกลับฝั่งใต้แล้วยังชี้ทางข้ามที่มีอยู่', () => {
    expect(nextMark(flags({ north: true, mouse: true }), at(W.SPAWN))!.name).toBe('โพรงหนู');
    expect(nextMark(flags({ north: true, mouse: true, antsHome: true }), at(W.SPAWN))!.name).toBe('สะพานมด');
  });
  it('จบบทที่ 2 แล้วชี้ต้นมะม่วง จบเรื่องแล้วไม่ชี้อะไร', () => {
    const f = flags({ done: true, nest: true, cloaked: true, queen: true, honey: true, glow: true, amber: true, repaired: true });
    expect(nextMark(f, at(W.SPAWN))!.name).toBe('ต้นมะม่วง');
    const end = {
      ...f,
      ...{ climb: true, freed: true, weave: true, wind: true, hollow: true, arena: true, mantis: true, home: true },
    };
    expect(nextMark(end, at(W.SPAWN))).toBeNull();
    expect(currentGoal(end)).toBeNull();
    expect(nextMark(f, at([600, -50], { under: true, cloak: 50 }))!.name).toBe('ทางขึ้นสวน');
  });
});
