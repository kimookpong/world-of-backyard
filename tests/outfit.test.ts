import { describe, expect, it } from 'vitest';
import { parseSave, freshSave } from '../src/core/save';
import * as O from '../src/game/outfit';
import { emptyBag, freshBody, LIMIT, tickBody } from '../src/game/survival';
import { Bird, Lady } from '../src/creatures/brains';
import * as W from '../src/world/terrain';
import { Signals } from '../src/game/signals';

describe('ชุดแต่งตัว', () => {
  it('มีสี่ช่อง ช่องละสามชิ้น และชุดเริ่มต้นไม่มีผลใดๆ', () => {
    for (const s of O.SLOTS) expect(O.itemsOf(s)).toHaveLength(3);
    expect(O.effects(O.BASIC)).toEqual(O.PLAIN);
  });
  it('ทุกชิ้นที่ไม่ใช่ชุดเริ่มต้นบอกวิธีได้มา และของที่เย็บได้ไม่เกินความจุเป้', () => {
    for (const i of Object.keys(O.ITEMS) as O.ItemId[]) {
      const it = O.item(i);
      if (!Object.values(O.BASIC).includes(i)) expect(it.how).not.toBe('');
      for (const [k, n] of Object.entries(it.make ?? {})) expect(n).toBeLessThanOrEqual(LIMIT[k as keyof typeof LIMIT]);
    }
    for (const d of Object.values(O.DYES))
      for (const [k, n] of Object.entries(d.make)) expect(n).toBeLessThanOrEqual(LIMIT[k as keyof typeof LIMIT]);
  });
  it('ลุคที่โชว์ไม่เปลี่ยนความสามารถ', () => {
    const o = O.freshOutfit();
    o.owned.push('jewel', 'leaf');
    O.put(o, 'jewel');
    O.put(o, 'leaf', true);
    expect(o.show.top).toBe('leaf');
    expect(O.effects(o.wear).pain).toBe(0.7);
    expect(O.effects(o.wear).cover).toBe(O.PLAIN.cover);
  });
  it('ใส่ของที่ยังไม่มีไม่ได้', () => {
    const o = O.freshOutfit();
    expect(O.put(o, 'silk')).toBe(false);
    expect(o.wear).toEqual(O.BASIC);
  });
  it('เย็บและผสมสีใช้ของจริง ทำซ้ำไม่ได้', () => {
    const o = O.freshOutfit(),
      bag = { ...emptyBag(), petal: 4, resin: 1, berry: 2 };
    expect(O.sew(o, bag, 'plumeria')).toBe(true);
    expect(bag.petal).toBe(1);
    expect(O.sew(o, { ...bag, petal: 4, resin: 3 }, 'plumeria')).toBe(false);
    expect(O.mix(o, bag, 'berry')).toBe(true);
    expect(O.mix(o, bag, 'berry')).toBe(false);
    expect(O.sew(o, { ...LIMIT }, 'silk')).toBe(false);
  });
  it('รองเท้าแตะต้องหาให้ครบสองข้าง และรางวัลเนื้อเรื่องให้ย้อนหลังได้', () => {
    const o = O.freshOutfit(),
      no = { glow: false, repaired: false };
    o.picked.push('sandalL');
    expect(O.rewards(o, no, 4)).toEqual([]);
    o.picked.push('sandalR');
    expect(O.rewards(o, { glow: true, repaired: true }, 5)).toEqual(['glowcap', 'silk', 'wings', 'sandals']);
    o.owned.push('glowcap');
    expect(O.rewards(o, { glow: true, repaired: false }, 0)).toEqual(['sandals']);
  });
});

describe('ผลของชุดในโลก', () => {
  it('ผ้าคลุมหนาวช้าลงครึ่งหนึ่ง เสื้อใบไม้หนาวเร็วขึ้น', () => {
    const lost = (i: O.ItemId) => {
      const o = O.freshOutfit(),
        b = freshBody();
      o.owned.push(i);
      O.put(o, i);
      tickBody(b, { night: 1, sheltered: false, lantern: false, wet: false, exert: 0, cold: O.effects(o.wear).chill }, 10);
      return 100 - b.warm;
    };
    expect(lost('silk')).toBeCloseTo(lost('vest') / 2);
    expect(lost('leaf')).toBeGreaterThan(lost('vest'));
  });
  it('หมวกลีลาวดี: เต่าทองไว้ใจเร็วขึ้น แต่นกเห็นเร็วขึ้น', () => {
    const calm = (trust: number) => {
      const l = new Lady(),
        me = { x: l.x + 2, z: l.z, y: 0, speed: 0, sneaking: true, hidden: false, airborne: false, trust };
      let t = 0;
      while (l.state !== 'friend' && t < 20) (l.update(new Signals(), me, 0.1), (t += 0.1));
      return t;
    };
    expect(calm(2)).toBeLessThan(calm(1) * 0.6);
    const spotted = (birdEye: number) => {
      const b = new Bird(),
        me = { x: 0, z: -4, y: 0, speed: 3, sneaking: false, hidden: false, airborne: false, birdEye };
      b.cool = 0;
      let t = 0;
      while (b.state === 'ground' && t < 60) (b.update(me, 0, false, 0.1), (t += 0.1));
      return t;
    };
    expect(spotted(1.4)).toBeLessThan(spotted(1));
  });
  it('หมวกเรืองแสงซ่อนยากขึ้นเฉพาะกลางคืน', () => {
    const e = O.effects({ ...O.BASIC, head: 'glowcap' });
    expect(O.coverNeed(e, 1)).toBeGreaterThan(O.coverNeed(e, 0));
    expect(O.coverNeed(O.PLAIN, 1)).toBe(0.6);
  });
});

describe('ของแต่งตัวที่ซ่อนในสวน', () => {
  it('อยู่บนพื้นแห้งที่เดินถึง ไม่จมหญ้าสูง และไม่แย่งปุ่ม E กับวัสดุ', () => {
    for (const k of W.KEEPSAKES) {
      expect(W.waterDepth(k.x, k.z), k.id).toBe(0);
      expect(W.openness(k.x, k.z), k.id).toBeLessThan(0.3);
      for (const r of W.ROCKS) expect(Math.hypot(r.x - k.x, r.z - k.z), k.id).toBeGreaterThan(r.r + 1);
      for (const r of W.RESOURCES) expect(Math.hypot(r.x - k.x, r.z - k.z), k.id).toBeGreaterThan(2.8);
    }
  });
});

describe('เซฟ', () => {
  it('เซฟรุ่นก่อนที่ไม่มีชุดยังโหลดได้ และได้ชุดเริ่มต้น', () => {
    const { outfit: _, ...old } = { ...freshSave(), days: 7 };
    const s = parseSave(JSON.stringify(old))!;
    expect(s.days).toBe(7);
    expect(s.outfit).toEqual(O.freshOutfit());
  });
  it('ไปกลับแล้วเหมือนเดิม', () => {
    const s = freshSave();
    s.outfit.owned.push('moss');
    O.put(s.outfit, 'moss');
    s.outfit.dyes.push('plum');
    s.outfit.dye.feet = 'plum';
    s.outfit.self = { skin: 3, hair: 1, style: 2 };
    expect(parseSave(JSON.stringify(s))!.outfit).toEqual(s.outfit);
  });
  it('ของแปลกปลอมถูกทิ้ง ไม่ทำให้เกมพัง', () => {
    const o = O.cleanOutfit({
      owned: ['constructor', 'leaf'],
      wear: { head: 'leaf', top: 'silk' },
      dye: { head: 'x' },
      self: { skin: 99, hair: -1, style: 1 },
    } as unknown as O.Outfit);
    expect(o.owned).not.toContain('constructor');
    expect(o.wear).toEqual(O.BASIC);
    expect(o.dye).toEqual({});
    expect(o.self).toEqual({ skin: 0, hair: 0, style: 1 });
  });
});
