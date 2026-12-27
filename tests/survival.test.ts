import { describe, expect, it } from 'vitest';
import * as S from '../src/game/survival';
import { freshSave, parseSave } from '../src/core/save';
import { currentGoal, freshFlags, GOALS } from '../src/game/story';

const calm = { night: 0, sheltered: false, lantern: false, wet: false, exert: 0 };
const run = (b: S.Body, e: S.Exposure, sec: number) => {
  for (let i = 0; i < sec * 10; i++) S.tickBody(b, e, 0.1);
  return b;
};

describe('เอาตัวรอด', () => {
  it('ไม่กินไม่ดื่มเลยยังมีเวลาอย่างน้อย 4 นาทีก่อนเริ่มเสียเลือด', () => {
    expect(run(S.freshBody(), calm, 240).hp).toBe(100);
  });
  it('อดนานพอจะหมดสติ', () => {
    expect(run(S.freshBody(), calm, 900).hp).toBe(0);
  });
  it('โดนตีจนเลือดหมดตอนอิ่ม ต้องไม่ฟื้นเองก่อนหมดสติ', () => {
    const b = { ...S.freshBody(), food: 100, water: 100, hp: 0 };
    expect(run(b, calm, 2).hp).toBe(0);
    S.faint(b, S.emptyBag());
    expect(b.hp).toBeGreaterThan(0);
  });
  it('คืนหนึ่งนอกที่พักหนาวจนเจ็บ แต่ในที่พักปลอดภัย', () => {
    const full = () => ({ ...S.freshBody(), food: 100, water: 100 });
    expect(run(full(), { ...calm, night: 1 }, 175).warm).toBe(0);
    expect(run(full(), { ...calm, night: 1, lantern: true }, 175).warm).toBeGreaterThan(30);
    expect(run(full(), { ...calm, night: 1, sheltered: true }, 175).warm).toBe(100);
  });
  it('กลางคืนมืดจริงและเช้าสว่างจริง', () => {
    expect(S.nightness(0.1)).toBe(0);
    expect(S.nightness(0.75)).toBe(1);
    expect(S.nightness(0.999)).toBe(0);
  });
  it('ประดิษฐ์ได้เมื่อของครบเท่านั้น และของในเป้พอดีกับเพดาน', () => {
    for (const c of Object.keys(S.RECIPES) as S.Craft[]) {
      const bag = S.emptyBag();
      expect(S.craft(bag, c)).toBe(false);
      Object.assign(bag, S.RECIPES[c]);
      for (const k of Object.keys(bag) as (keyof S.Bag)[]) expect(bag[k]).toBeLessThanOrEqual(S.LIMIT[k]);
      expect(S.craft(bag, c)).toBe(true);
      expect(bag).toEqual(S.emptyBag());
    }
  });
  it('เป้เต็มแล้วเก็บเพิ่มไม่ได้ อิ่มแล้วไม่เปลืองของกิน', () => {
    const bag = S.emptyBag();
    for (let i = 0; i < 9; i++) S.pickUp(bag, 'berry');
    expect(bag.berry).toBe(S.LIMIT.berry);
    expect(S.consume({ ...S.freshBody(), food: 100 }, bag, 'berry')).toBe(false);
  });
});
describe('เซฟและเนื้อเรื่อง', () => {
  it('เซฟแล้วโหลดกลับได้เท่าเดิม', () => expect(parseSave(JSON.stringify(freshSave()))).toEqual(freshSave()));
  it('เซฟเสียหรือคนละรุ่นไม่ทำให้เกมพัง', () => {
    for (const r of [null, '', '{', '{}', 'null', '{"v":0}', '{"v":1,"pos":[null,1]}']) expect(parseSave(r)).toBeNull();
  });
  it('บินข้ามไปฝั่งเหนือเลย ภารกิจต้องไม่ค้าง', () => {
    expect(currentGoal({ ...freshFlags(), north: true })?.id).toBe('pot');
    expect(currentGoal(freshFlags())).toBe(GOALS[0]);
  });
});
