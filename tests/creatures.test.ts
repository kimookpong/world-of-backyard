import { describe, expect, it } from 'vitest';
import * as B from '../src/creatures/brains';
import { Signals } from '../src/game/signals';
import * as W from '../src/world/terrain';

const me = (x: number, z: number, o: Partial<B.Player> = {}): B.Player => ({
  x,
  z,
  y: 0,
  speed: 0,
  sneaking: false,
  hidden: false,
  airborne: false,
  ...o,
});
const line = (s: Signals, a: W.XZ, b: W.XZ) => {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
  for (let i = 0; i <= n; i++) s.smear(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n);
};
/** เดินเวลาไปจนกว่า f จะคืนค่าจริง คืนวินาทีที่ใช้ */
const until = (sec: number, f: (dt: number) => unknown) => {
  for (let t = 0; t < sec; t += 1 / 30) if (f(1 / 30)) return t;
  return Infinity;
};

describe('มดหลง', () => {
  it('ไม่มีกลิ่นก็วนอยู่ที่เดิม', () => {
    const a = new B.LostAnts(),
      s = new Signals();
    expect(until(60, (d) => a.update(s, d))).toBe(Infinity);
  });
  it.each([
    ['จากมดไปขบวน', false],
    ['จากขบวนมาหามด', true],
  ])('ลากกลิ่น%sแล้วกลับบ้านได้', (_, rev) => {
    const a = new B.LostAnts(),
      s = new Signals(),
      p: W.XZ[] = [[W.ANT_MILL.x, W.ANT_MILL.z], W.ANT_CAMP];
    if (rev) p.reverse();
    line(s, p[0], p[1]);
    expect(until(30, (d) => a.update(s, d) === 'home')).toBeLessThan(20);
  });
  it('เส้นขาดกลางทาง ต่อเส้นใหม่จากตรงนั้นได้', () => {
    const a = new B.LostAnts(),
      s = new Signals(),
      mid: W.XZ = [(W.ANT_MILL.x + W.ANT_CAMP[0]) / 2 - 8, W.ANT_MILL.z - 2];
    line(s, [W.ANT_MILL.x, W.ANT_MILL.z], mid);
    until(20, (d) => {
      a.update(s, d);
      return false;
    });
    expect(a.state).toBe('mill');
    s.dots.length = 0;
    line(s, [a.x, a.z], W.ANT_CAMP);
    expect(until(30, (d) => a.update(s, d) === 'home')).toBeLessThan(25);
  });
});
describe('เต่าทอง', () => {
  it('ย่องเข้าไปนิ่งๆ แล้วสนิท แต่วิ่งใส่แล้วบินหนี', () => {
    const s = new Signals(),
      a = new B.Lady();
    expect(until(10, (d) => a.update(s, me(a.x + 3, a.z), d) === 'friend')).toBeLessThan(4);
    const b = new B.Lady();
    s.shake(b.x + 4, b.z, 14);
    expect(b.update(s, me(b.x + 4, b.z), 0.03)).toBe('startled');
  });
});
describe('ด้วงกว่าง', () => {
  const shards = () => W.SHARDS.map(([x, z]) => ({ x, z, down: false }));
  it('ตามกลิ่นจากบ้านมาดันเศษกระถางล้ม ด้วยน้ำหวานไม่เกินหนึ่งดอก', () => {
    const s = new Signals(),
      r = new B.Rhino(),
      sh = shards(),
      end = W.fromPot(37, 0);
    line(s, W.RHINO_HOME, end);
    expect(s.dots.length).toBeLessThanOrEqual(80);
    expect(until(60, (d) => r.update(s, sh, 0, d) >= 0)).toBeLessThan(45);
  });
  it('กลางคืนตามแสงได้อีกวิธี', () => {
    const s = new Signals(),
      r = new B.Rhino(),
      sh = shards();
    expect(
      until(90, (d) => {
        const g = W.fromPot(33, 0),
          k = Math.hypot(g[0] - r.x, g[1] - r.z);
        s.light = {
          x: r.x + ((g[0] - r.x) / k) * Math.min(k, 12),
          z: r.z + ((g[1] - r.z) / k) * Math.min(k, 12),
          r: 6,
          beam: true,
        };
        return r.update(s, sh, 1, d) >= 0;
      }),
    ).toBeLessThan(60);
  });
});
describe('แมงมุม', () => {
  const awake = () => {
    const a = new B.Spider(),
      s = new Signals();
    until(2, (d) => {
      a.update(s, me(60, 20), 1, null, d);
      return false;
    });
    a.x = -10;
    a.z = -10;
    return { a, s };
  };
  it('กลางวันไม่ออกมา', () => {
    const a = new B.Spider(),
      s = new Signals();
    until(20, (d) => {
      s.shake(a.x + 3, a.z, 20);
      a.update(s, me(a.x + 3, a.z), 0, null, d);
      return false;
    });
    expect(a.state).toBe('den');
  });
  it('ตามเสียงเท้ามากัด แต่ในที่พักปลอดภัยและแสงกันไว้ได้', () => {
    const go = (camp: W.XZ | null, light: boolean) => {
      const { a, s } = awake();
      return until(12, (d) => {
        s.shakes = [{ x: 0, z: -10, r: 14 }];
        s.light = light ? { x: 0, z: -10, r: 8, beam: false } : null;
        return a.update(s, me(0, -10, { speed: 5 }), 1, camp, d) === 'bite';
      });
    };
    expect(go(null, false)).toBeLessThan(6);
    expect(go([0, -10], false)).toBe(Infinity);
    expect(go(null, true)).toBe(Infinity);
  });
});
describe('เจ้าส้ม', () => {
  const sitting = () => {
    const c = new B.Cat();
    c.state = 'sit';
    [c.x, c.z] = W.CAT_SIT;
    c.yaw = 0;
    return c;
  };
  it('วิ่งในที่โล่งต่อหน้าแมวแล้วโดนตะครุบ', () => {
    const c = sitting(),
      s = new Signals();
    expect(
      until(30, (d) => {
        s.shakes = [{ x: 6, z: -62, r: 14 }];
        return c.update(s, me(6, -62, { speed: 9 }), 0, d) === 'caught';
      }),
    ).toBeLessThan(15);
  });
  it('ย่องผ่านระยะไกลสักสิบวินาทีได้ และซ่อนอยู่ไม่โดนจับ', () => {
    const c = sitting(),
      s = new Signals();
    expect(until(8, (d) => c.update(s, me(18, -56, { speed: 2.4, sneaking: true }), 0, d) === 'alert')).toBe(Infinity);
    const h = sitting();
    expect(until(60, (d) => h.update(s, me(0, -66, { hidden: true, speed: 2 }), 0, d) === 'caught')).toBe(Infinity);
  });
  it('อยู่ฝั่งใต้ไม่โดนจับ', () => {
    const c = sitting(),
      s = new Signals();
    expect(
      until(60, (d) => {
        s.shakes = [{ x: 0, z: -30, r: 20 }];
        return c.update(s, me(0, -30, { speed: 9 }), 0, d) === 'caught';
      }),
    ).toBe(Infinity);
  });
  it('ได้ยินกระดิ่งแล้วมาถึงปากกระถางจากทุกที่ที่มันอาจอยู่', () => {
    for (const at of [W.CAT_BED, W.CAT_SIT, [40, -80] as W.XZ]) {
      const c = new B.Cat(),
        s = new Signals();
      [c.x, c.z] = at;
      c.call();
      expect(
        until(40, (d) => c.update(s, me(...W.BELL), 0, d) === 'arrived'),
        String(at),
      ).toBeLessThan(25);
    }
  });
  it('แสงล่อให้แมวตามไปแทนที่จะสนใจเรา', () => {
    const c = sitting(),
      s = new Signals();
    c.suspicion = 0.7;
    s.light = { x: -30, z: -90, r: 5, beam: true };
    until(3, (d) => {
      c.update(s, me(0, -60, { speed: 5 }), 1, d);
      return false;
    });
    expect(c.state).toBe('play');
  });
});
describe('นก', () => {
  const hunt = (o: Partial<B.Player>, sheltered = false, night = 0) => {
    const b = new B.Bird(),
      log: string[] = [];
    b.cool = 0;
    const t0 = until(60, (d) => {
      const e = b.update(me(0, -4, o), night, sheltered, d);
      if (e) log.push(e);
      return e === 'caught' || e === 'miss';
    });
    return { log, t0 };
  };
  it('เตือนด้วยเงาก่อนโฉบอย่างน้อยห้าวินาที', () => {
    const b = new B.Bird();
    b.cool = 0;
    until(60, (d) => b.update(me(0, -4), 0, false, d) === 'shadow');
    const t = until(20, (d) => b.update(me(0, -4), 0, false, d) === 'caught');
    expect(t).toBeGreaterThan(5);
    expect(t).toBeLessThan(9);
  });
  it('ซ่อน เข้าที่พัก หรือกลางคืน ไม่โดนล่า', () => {
    expect(hunt({ hidden: true }).log).toEqual([]);
    expect(hunt({}, true).log).toEqual([]);
    expect(hunt({}, false, 1).log).toEqual([]);
  });
  it('เห็นเงาแล้วหลบทัน และนกไม่กลับมากวนทันที', () => {
    const b = new B.Bird();
    b.cool = 0;
    until(60, (d) => b.update(me(0, -4), 0, false, d) === 'shadow');
    expect(until(12, (d) => b.update(me(0, -4, { hidden: true }), 0, false, d) === 'miss')).toBeLessThan(7);
    expect(until(120, (d) => b.update(me(0, -4), 0, false, d) !== null)).toBe(Infinity);
  });
  it('ช่วงแรกของเกมปลอดภัย', () => {
    const b = new B.Bird();
    expect(until(105, (d) => b.update(me(0, -4), 0, false, d) !== null)).toBe(Infinity);
  });
});
describe('หนู', () => {
  it('ย่องเข้าหาได้ แต่วิ่งใส่แล้วหนีลงโพรงและกลับออกมาเอง', () => {
    const m = new B.Mouse(),
      s = new Signals();
    until(5, (d) => {
      m.update(s, me(m.x + 5, m.z), d);
      return false;
    });
    expect(m.state).toBe('freeze');
    s.shake(m.x + 6, m.z, 14);
    expect(m.update(s, me(m.x + 6, m.z), 0.03)).toBe('startled');
    s.endFrame();
    expect(
      until(10, (d) => {
        m.update(s, me(60, 0), d);
        return m.state === 'hidden';
      }),
    ).toBeLessThan(4);
    expect(
      until(12, (d) => {
        m.update(s, me(60, 0), d);
        return m.state === 'forage';
      }),
    ).toBeLessThan(9);
  });
});
