import { describe, expect, it } from 'vitest';
import * as N from '../src/creatures/nest';
import type { Player } from '../src/creatures/brains';
import { Signals } from '../src/game/signals';
import { freshFlags, nextMark, type Where } from '../src/game/story';
import { emptyBag } from '../src/game/survival';
import { freshSave, parseSave } from '../src/core/save';
import * as C from '../src/world/cave';
import * as W from '../src/world/terrain';

const me = (x: number, z: number, o: Partial<Player> = {}): Player => ({
  x,
  z,
  y: 0,
  speed: 0,
  sneaking: false,
  hidden: false,
  airborne: false,
  ...o,
});
const until = (sec: number, f: (dt: number) => unknown) => {
  for (let t = 0; t < sec; t += 1 / 30) if (f(1 / 30)) return t;
  return Infinity;
};
/** เดินตามลูกศรนำทางจนถึง ใช้ผนังจริง */
const walk = (from: W.XZ, to: W.XZ, visit?: (p: { x: number; z: number }) => void) => {
  const p = { x: from[0], z: from[1] };
  for (let i = 0; i < 4000; i++) {
    if (Math.hypot(p.x - to[0], p.z - to[1]) < 1.5) return i * 0.15;
    const { via } = C.route([p.x, p.z], to),
      d = Math.hypot(via[0] - p.x, via[1] - p.z) || 1;
    p.x += ((via[0] - p.x) / d) * 0.15;
    p.z += ((via[1] - p.z) / d) * 0.15;
    C.resolveCave(p);
    visit?.(p);
  }
  return Infinity;
};

describe('รูปทรงรัง', () => {
  it('ทุกจุดสำคัญยืนได้และเพดานสูงพอ', () => {
    for (const [x, z] of [
      C.GATE_IN,
      C.GATE_OUT,
      C.GREETER,
      C.QUEEN_TALK,
      C.PORTER_HOME,
      C.PORTER_GOAL,
      ...C.HONEY,
      C.LAMP_CAP,
      ...C.BUDS,
      C.AMBER,
    ]) {
      expect(C.inCave(x, z), `${x},${z}`).toBe(true);
      expect(C.caveCeil(x, z) - C.caveFloor(x, z)).toBeGreaterThan(4);
    }
  });
  it('เดินตามลูกศรถึงทุกห้องจากปากรัง ไม่ติดผนัง และพื้นไม่ชันจนกระโดด', () => {
    for (const to of [C.QUEEN_TALK, C.PORTER_HOME, C.LAMP_CAP, C.AMBER, C.HONEY[1]]) {
      let last = C.caveFloor(...C.GATE_IN),
        step = 0;
      const d = walk(C.GATE_IN, to, (p) => {
        const h = C.caveFloor(p.x, p.z);
        step = Math.max(step, Math.abs(h - last));
        last = h;
      });
      expect(d, `${to}`).toBeLessThan(260);
      expect(step).toBeLessThan(0.45);
    }
  });
  it('รังไม่กระทบแผนที่สวน', () => {
    expect(W.waterDepth(...C.QUEEN)).toBe(0);
    expect(W.isNorth(...C.QUEEN)).toBe(false);
    expect(W.openness(...C.QUEEN)).toBe(0);
    expect(W.RESOURCES.every((r) => Math.hypot(r.x - W.ANTHILL[0], r.z - W.ANTHILL[1]) > 7)).toBe(true);
  });
});

describe('มดยาม', () => {
  const g = () => new N.Guard([C.HONEY[2], C.PORTER_GOAL]);
  it('มีกลิ่นรังแล้วเดินผ่านได้ ไม่มีแล้วโดนหาม', () => {
    const a = g();
    expect(until(20, (d) => a.update(me(a.x + 4, a.z), true, 2, d))).toBe(Infinity);
    const b = g(),
      p = me(b.x + 4, b.z);
    const t = until(20, (d) => b.update(p, false, 2, d) === 'caught');
    expect(t).toBeGreaterThan(2);
    expect(t).toBeLessThan(5);
  });
  it('วิ่งหนีทัน และเลิกตามเอง', () => {
    const a = g(),
      p = me(a.x + 5, a.z);
    until(3, (d) => (a.update(p, false, 2, d), a.state === 'chase'));
    const caught = until(12, (d) => ((p.x += 9.5 * d), a.update(p, false, 2, d) === 'caught'));
    expect(caught).toBe(Infinity);
    expect(a.state).toBe('patrol');
  });
  it('วิ่งแล้วกลิ่นจางเร็วขึ้น', () => {
    expect(N.fadeCloak(50, 1, 1)).toBeLessThan(N.fadeCloak(50, 0, 1));
    expect(N.fadeCloak(0.1, 0, 1)).toBe(0);
  });
});

describe('แมลงช้าง', () => {
  const pit = C.PITS[0];
  it('ย่องผ่านขอบหลุมไม่ตื่น เดินปกติตื่น', () => {
    const a = new N.Antlion(pit),
      s = new Signals();
    expect(a.update(s, me(pit.x + 3, pit.z), 0.03)).toBeNull();
    s.shake(pit.x + 5, pit.z, 5);
    expect(a.update(s, me(pit.x + 5, pit.z), 0.03)).toBe('awake');
  });
  it('กรวดลงหลุมแล้วมันไม่สนเราพักหนึ่ง', () => {
    const a = new N.Antlion(pit),
      s = new Signals();
    s.shake(pit.x + 1, pit.z, 24);
    expect(a.update(s, me(0, 0), 0.03)).toBe('fed');
    s.endFrame();
    s.shake(pit.x + 3, pit.z, 14);
    expect(until(8, (d) => a.update(s, me(pit.x, pit.z), d))).toBe(Infinity);
  });
  it('ตกก้นหลุมตอนมันตื่นโดนกัดครั้งเดียว และเดินปีนออกจากหลุมที่หลับอยู่ได้', () => {
    const a = new N.Antlion(pit),
      s = new Signals();
    s.shake(pit.x, pit.z, 5);
    a.update(s, me(pit.x + 4, pit.z), 0.03);
    expect(a.update(s, me(pit.x + 1, pit.z), 0.03)).toBe('bite');
    expect(a.update(s, me(pit.x + 1, pit.z), 0.03)).toBeNull();
    const v = new N.Antlion(pit).pull({ x: pit.x + 2, z: pit.z }, true);
    expect(Math.hypot(...v)).toBeLessThan(2.5);
  });
  it('มีช่องเดินระหว่างหลุมโดยไม่ต้องลงหลุมเลย', () => {
    // flood fill จากทางเข้าฝั่งห้องน้ำผึ้งไปอุโมงค์ห้องอำพัน
    const free = (x: number, z: number) => C.inCave(x, z) && C.PITS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r),
      seen = new Set<string>(),
      q: W.XZ[] = [[Math.round(C.chamber('sand').x - 1), -18]];
    let ok = false;
    while (q.length && !ok) {
      const [x, z] = q.pop()!,
        k = `${x},${z}`;
      if (seen.has(k) || !free(x, z)) continue;
      seen.add(k);
      ok = z < -56;
      for (const [a, b] of [
        [0.5, 0],
        [-0.5, 0],
        [0, 0.5],
        [0, -0.5],
      ])
        q.push([x + a, z + b]);
    }
    expect(ok).toBe(true);
  });
});

describe('งานของราชินี', () => {
  it('ลากกลิ่นรอบเดียวพอพามดขนน้ำผึ้งไปถึง', () => {
    const s = new Signals(),
      p = new N.Porters();
    let left = 80;
    walk(C.PORTER_HOME, C.PORTER_GOAL, (q) => left > 0 && s.smear(q.x, q.z) && left--);
    expect(left).toBeGreaterThan(5);
    expect(until(60, (d) => p.update(s, d) === 'done')).toBeLessThan(30);
  });
  it('ดอกเห็ดต้องบานพร้อมกัน และหุบถ้าช้า', () => {
    const g = new N.Garden(),
      L = (i: number) => ({ x: C.BUDS[i][0], z: C.BUDS[i][1], r: 5, beam: true });
    until(2, (d) => (g.update(L(0), d), false));
    expect(g.open[0]).toBeGreaterThan(0);
    until(N.BLOOM_TIME + 5, (d) => (g.update(null, d), false));
    expect(g.open[0]).toBe(0);
    let ev: unknown = null;
    for (const i of [0, 1, 2]) until(2, (d) => ((ev = g.update(L(i), d) ?? ev), ev === 'bloom'));
    expect(ev).toBe('bloom');
  });
  it('ลูกศรพาไปทีละขั้น', () => {
    const base: Where = {
        x: C.GATE_IN[0],
        z: C.GATE_IN[1],
        bag: emptyBag(),
        nectar: 0,
        ants: [0, 0],
        antsFollowing: false,
        rhino: [0, 0],
        rhinoBusy: false,
        elder: [0, 0],
        taken: () => false,
        under: true,
        cloak: 0,
      },
      f = { ...freshFlags(), done: true, nest: true };
    expect(nextMark({ ...f, nest: false }, { ...base, under: false, x: 0, z: 0 })!.at).toEqual(W.ANTHILL);
    expect(nextMark(f, base)!.name).toBe('กองรังไหม');
    const q = nextMark({ ...f, cloaked: true }, { ...base, cloak: 60 })!;
    expect(q.name).toBe('ราชินีมด');
    expect(q.d).toBeGreaterThan(90);
    expect(C.route(C.GATE_IN, C.AMBER).via).not.toEqual(C.AMBER);
    const h = { ...f, cloaked: true, queen: true };
    expect(nextMark(h, { ...base, cloak: 60 })!.name).toBe('น้ำผึ้ง');
    expect(nextMark({ ...h, honey: true }, { ...base, cloak: 60 })!.name).toBe('เห็ดโคม');
  });
  it('เซฟจากบทที่ 1 เปิดต่อได้', () => {
    const old = JSON.parse(JSON.stringify(freshSave()));
    delete old.cloak;
    delete old.flags.queen;
    const s = parseSave(JSON.stringify(old))!;
    expect(s.cloak).toBe(0);
    expect(s.flags.queen).toBe(false);
  });
});
