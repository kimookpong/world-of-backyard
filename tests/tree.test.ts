import { afterEach, describe, expect, it } from 'vitest';
import * as B from '../src/creatures/tree';
import type { Player } from '../src/creatures/brains';
import { Signals } from '../src/game/signals';
import { currentGoal, freshFlags, nextMark, type Flags, type Where } from '../src/game/story';
import { emptyBag } from '../src/game/survival';
import { freshSave, parseSave } from '../src/core/save';
import { World } from '../src/world/colliders';
import * as T from '../src/world/tree';
import * as W from '../src/world/terrain';

const DT = 1 / 60;
const me = (x: number, z: number, o: Partial<Player> = {}): Player => ({
  x,
  z,
  y: W.heightAt(x, z),
  speed: 0,
  sneaking: false,
  hidden: false,
  airborne: false,
  ...o,
});
afterEach(() => void (T.sag.lift = 0));

/** ร่อนด้วยกฎเดียวกับ moveFoot คืนจุดที่แตะพื้น */
function glide(from: W.XZ, stops: W.XZ[], t0 = 0, wind = 1) {
  const p = { x: from[0], y: T.treeFloor(...from), z: from[1] },
    v = { x: 0, y: 12.5, z: 0 };
  let i = 0;
  for (let t = t0; t < t0 + 45; t += DT) {
    const q = stops[i],
      d = Math.hypot(q[0] - p.x, q[1] - p.z) || 1;
    // วนรอในลำลมจนสูงพอค่อยไปต่อ
    const f = T.liftForce(p.x, p.y, p.z, t) * wind,
      next = stops[i + 1];
    if (next && d < 2.5 && p.y > T.treeFloor(...next) + 5) i++;
    const go = d > 1 ? 8 : 0;
    v.x += (((q[0] - p.x) / d) * go - v.x) * (1 - Math.exp(-2 * DT));
    v.z += (((q[1] - p.z) / d) * go - v.z) * (1 - Math.exp(-2 * DT));
    if (v.y < 0 || f > 0) v.y += ((f > 0.05 ? -4.6 + 14.6 * f : -4.6) - v.y) * (1 - Math.exp(-4 * DT));
    else v.y -= 30 * DT;
    p.x += v.x * DT;
    p.y += v.y * DT;
    p.z += v.z * DT;
    if (t - t0 > 0.4 && v.y <= 0) {
      const g = T.treeGround(p.x, p.z, p.y + 0.3, 0.9);
      if (g && p.y <= g.y)
        return T.placeName(p.x, p.z) + (Math.hypot(p.x - stops.at(-1)![0], p.z - stops.at(-1)![1]) < 18 ? '' : ' ผิดที่');
    }
    if (p.y < T.ABYSS) return 'ตก';
  }
  return 'ลอยค้าง';
}

describe('ผังต้นมะม่วง', () => {
  it('จุดสำคัญทุกจุดยืนได้ และอยู่ห่างขอบ', () => {
    T.sag.lift = T.LIFT;
    for (const p of [
      T.GATE,
      T.EXIT,
      T.WEAVER,
      T.BED,
      T.PANICLE,
      T.FEAST,
      T.CICADA,
      T.PASSED,
      T.VEIL,
      T.DAWN_SPOT,
      ...T.NOTES,
      ...T.RESTS.map((r) => r.at),
    ]) {
      const l = T.ledges(...p);
      expect(l.length, `${p}`).toBeGreaterThan(0);
      expect(Math.max(...l.map((e) => e.edge)), `${p}`).toBeGreaterThan(1.2);
    }
    expect(T.FRUITS.every((f) => T.ledges(f.x, f.z).length > 0)).toBe(true);
  });
  it('เดินตามทางหลักได้ไม่มีขั้นสูง ยกเว้นช่วงลมสี่ช่วง', () => {
    T.sag.lift = T.LIFT;
    let gaps = 0,
      off = false,
      y = T.treeFloor(...T.PATH[0]);
    for (let i = 1; i < T.PATH.length; i++)
      for (let k = 1; k <= 8; k++) {
        const x = W.lerp(T.PATH[i - 1][0], T.PATH[i][0], k / 8),
          z = W.lerp(T.PATH[i - 1][1], T.PATH[i][1], k / 8),
          h = T.treeFloor(x, z);
        if (h === T.ABYSS) {
          if (!off) gaps++;
          off = true;
          continue;
        }
        if (!off) expect(Math.abs(h - y), `ขั้นที่ ${(x + 600).toFixed(0)},${z.toFixed(0)}`).toBeLessThan(0.85);
        off = false;
        y = h;
      }
    expect(gaps).toBe(4);
  });
  it('กิ่งที่ยังถูกถ่วงอยู่ขึ้นรังไม่ได้ ปลดครบแล้วขึ้นได้', () => {
    const tip = T.LIMBS[0].pts.at(-1)!,
      nest = T.plaza('nest').y;
    expect(nest - T.treeFloor(tip[0] - 2, tip[1])).toBeGreaterThan(6);
    const f = new B.Fruits();
    for (let i = 0; i < 3; i++) {
      expect(nest - T.treeFloor(tip[0] - 2, tip[1])).toBeGreaterThan(3);
      const at = T.FRUITS[i];
      expect(f.hit(at.x, at.z, 2, 20)).toBe('hit');
      expect(f.hit(at.x, at.z, 2, 20)).toBe(i);
      for (let t = 0; t < 4; t += DT) f.update(DT);
    }
    expect(f.left).toBe(0);
    expect(nest - T.treeFloor(tip[0] - 2, tip[1])).toBeLessThan(1.6);
    expect(f.hit(T.FRUITS[0].x, T.FRUITS[0].z, 2, 20)).toBeNull();
  });
  it('ร่อนข้ามช่องลมได้ทุกช่วง แต่ร่อนโดยไม่ใช้ลมไปไม่ถึง', () => {
    const c = (i: number): W.XZ => [T.DRAFTS[i].x, T.DRAFTS[i].z],
      s = T.spotOf;
    const at = (x: number, z: number): W.XZ => [x - 600, z];
    expect(glide(at(90, 39), [c(0), s('bloom')])).toBe('กิ่งช่อดอก');
    expect(glide(at(-78, 5), [c(1), s('leaf1')])).toBe('ใบลอย');
    expect(glide(at(-82, -35), [c(2), s('leaf2')], 0.2)).toBe('ใบลอย');
    expect(glide(at(-63, -67), [c(3), s('arena')])).toBe('ลานใบอ่อน');
    expect(glide(at(90, 39), [s('bloom')], 0, 0)).toBe('ตก');
    expect(glide(at(-63, -67), [s('arena')], 0, 0)).toBe('ตก');
  });
  it('ลมช่วงที่สามพักเป็นจังหวะ', () => {
    const d = T.DRAFTS[2];
    expect(T.gust(d, 2)).toBe(1);
    expect(T.gust(d, 5.5)).toBe(0);
    expect(T.liftForce(d.x, d.y0 + 5, d.z, 2)).toBeGreaterThan(0.9);
    expect(T.liftForce(d.x + d.r + 1, d.y0 + 5, d.z, 2)).toBe(0);
  });
  it('อยู่ใต้กิ่งแล้วไม่ถูกดูดขึ้นไปบนกิ่ง และย่องไม่ตกขอบ', () => {
    const w = new World(),
      [x, z] = T.spotOf('arena');
    expect(w.ground(x, z, 60).y).toBe(T.ABYSS);
    expect(w.ground(x, z, 80).kind).toBe('leaf');
    w.tree.hold = true;
    const p = { x: T.spotOf('song')[0], y: 52, z: T.spotOf('song')[1] };
    for (let i = 0; i < 400; i++) {
      const prev = { x: p.x, z: p.z };
      p.x -= 0.06;
      p.z += 0.02;
      w.resolve(p, prev);
    }
    expect(T.ledges(p.x, p.z).length).toBeGreaterThan(0);
  });
  it('ใบอ่อนปิดทางขึ้นยอดจนกว่าผู้เฝ้าจะยอม', () => {
    const walk = (veil: boolean) => {
      const w = new World();
      w.tree.veil = veil;
      const p = { x: T.spotOf('arena')[0], y: 79, z: T.spotOf('arena')[1] };
      for (let i = 0; i < 900; i++) {
        const prev = { x: p.x, z: p.z },
          { via } = T.treeRoute([p.x, p.z], T.DAWN_SPOT),
          d = Math.hypot(via[0] - p.x, via[1] - p.z) || 1;
        p.x += ((via[0] - p.x) / d) * 0.09;
        p.z += ((via[1] - p.z) / d) * 0.09;
        w.resolve(p, prev);
        p.y = Math.max(79, T.treeFloor(p.x, p.z));
      }
      return Math.hypot(p.x - T.DAWN_SPOT[0], p.z - T.DAWN_SPOT[1]);
    };
    expect(walk(false)).toBeLessThan(2);
    expect(walk(true)).toBeGreaterThan(40);
  });
  it('ต้นไม้ไม่กระทบสวน และโคนต้นเดินไปถึง', () => {
    const [x, z] = T.spotOf('nest');
    expect(W.waterDepth(x, z)).toBe(0);
    expect(W.isNorth(x, z)).toBe(false);
    expect(W.openness(x, z)).toBe(0);
    expect(T.ROOTS[0]).toBeLessThan(W.BOUNDS.x1);
    expect(Math.hypot(T.ROOTS[0] - T.MANGO[0], T.ROOTS[1] - T.MANGO[1])).toBeGreaterThan(T.MANGO_R);
    expect(W.waterDepth(...T.ROOTS)).toBe(0);
  });
});

describe('ตะขาบ', () => {
  const step = (c: B.Centipede, s: Signals, p: Player, sec: number, each?: () => void) => {
    const ev: string[] = [];
    for (let t = 0; t < sec; t += DT) {
      each?.();
      const e = c.update(s, p, DT);
      if (e) ev.push(e);
      s.endFrame();
    }
    return ev;
  };
  const hole = T.spotOf('hollow');
  it('ย่องผ่านแล้วไม่ตื่น เดินธรรมดาแล้วตื่น', () => {
    const c = new B.Centipede(),
      s = new Signals(),
      p = me(hole[0] + 10, hole[1] + 4, { sneaking: true, speed: 2.5 });
    expect(step(c, s, p, 8)).toEqual([]);
    expect(c.state).toBe('sleep');
    expect(step(c, s, p, 1, () => s.shake(p.x, p.z, 14))).toContain('notice');
  });
  it('ปากรวดแล้วไปหาเสียง ไม่ใช่ไปหาเรา และเงียบแล้วกลับไปขด', () => {
    const c = new B.Centipede(),
      s = new Signals(),
      p = me(hole[0] + 12, hole[1], { sneaking: true });
    s.shake(hole[0] - 9, hole[1] + 5, 24);
    step(c, s, p, 4);
    expect(c.x).toBeLessThan(hole[0]);
    step(c, s, p, 9);
    expect(c.state).toBe('sleep');
  });
  it('ง้างก่อนกัดเสมอ หลบแล้วมีช่องสวน และลำตัวต่อกันไม่ขาด', () => {
    const c = new B.Centipede(),
      s = new Signals(),
      p = me(hole[0] + 4, hole[1] + 8);
    let wind = -1,
      t = 0,
      gap = 9;
    const bites: number[] = [];
    for (; t < 40; t += DT) {
      if (c.state === 'sleep' || c.state === 'hunt') s.shake(p.x, p.z, 14);
      const e = c.update(s, p, DT);
      s.endFrame();
      if (e === 'windup') wind = t;
      if (e === 'bite') {
        gap = Math.min(gap, t - wind);
        bites.push(t);
        c.bounce();
      }
      for (let i = 1; i < B.PEDE.segments; i++) {
        const a = c.segment(i - 1),
          b = c.segment(i);
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(B.PEDE.gap + 0.05);
      }
      expect(Math.hypot(c.x - hole[0], c.z - hole[1])).toBeLessThan(T.plaza('hollow').r);
    }
    expect(bites.length).toBeGreaterThan(3);
    expect(gap).toBeGreaterThan(0.6);
  });
  it('ตีตอนเผลอแพ้ใน 8 ครั้ง ตีตอนวิ่งแทบไม่เข้า', () => {
    const c = new B.Centipede();
    c.state = 'circle';
    expect(c.struck(14, false, c.x + 2, c.z)).toBe('glance');
    let n = 1;
    const gone = () => (c.state as string) === 'leave';
    for (; !gone() && n < 30; n++) {
      c.state = 'recover';
      c.struck(14, false, c.x + 2, c.z);
    }
    expect(n).toBeLessThan(10);
  });
});

describe('ตั๊กแตนตำข้าว', () => {
  const yard = T.spotOf('arena');
  const run = (m: B.Mantis, p: Player, sec: number, each?: (e: string | null) => void) => {
    const ev: string[] = [];
    for (let t = 0; t < sec; t += DT) {
      const e = m.update(p, DT);
      each?.(e);
      if (e) ev.push(e);
    }
    return ev;
  };
  it('ยืนนิ่งจนมันยอม ไม่ต้องสู้เลย', () => {
    const m = new B.Mantis(),
      ev = run(m, me(yard[0] - 4, yard[1]), 16);
    expect(ev[0]).toBe('greet');
    expect(ev.filter((e) => e === 'feint')).toHaveLength(2);
    expect(ev).toContain('respect');
    expect(ev).not.toContain('slash');
    expect(m.state).toBe('friend');
  });
  it('วิ่งใส่แล้วมันสู้ ฟันสองจังหวะโดยเว้นให้ตั้งตัว', () => {
    const m = new B.Mantis(),
      p = me(yard[0] - 4, yard[1], { speed: 8 });
    let t = 0,
      wind = 0;
    const cuts: number[] = [];
    run(m, p, 14, (e) => {
      t += DT;
      if (e === 'windup') wind = t;
      if (e === 'slash') {
        expect(t - wind).toBeGreaterThan(0.6);
        cuts.push(t);
        m.bounce(p.x, p.z, false);
      }
    });
    expect(cuts.length).toBeGreaterThan(3);
    // จังหวะที่สองตามมาหลังจังหวะแรก แต่ไม่เร็วจนกันไม่ทัน
    expect(Math.min(...cuts.slice(1).map((c, i) => c - cuts[i]))).toBeGreaterThan(0.45);
  });
  it('ฟันโดนเราแล้วไม่เปิดช่อง ต้องหลบหรือกันถึงจะได้สวน', () => {
    const open = (dodge: (cut: number) => boolean) => {
      const m = new B.Mantis(),
        p = me(yard[0] - 4, yard[1], { speed: 8 });
      let cut = 0,
        free = 0;
      run(m, p, 20, (e) => {
        if ((e === 'slash' || e === 'slam') && dodge(cut++)) m.bounce(p.x, p.z, false);
        if (m.open) free += DT;
      });
      return free;
    };
    expect(open(() => false)).toBe(0);
    // โดนดาบแรกแล้วดาบสองพลาดเพราะเรายังกระพริบอยู่ ไม่นับเป็นการหลบ
    expect(open((i) => i % 2 === 1)).toBe(0);
    expect(open(() => true)).toBeGreaterThan(3);
  });
  it('กางร่มพอดีห้าครั้งก็ชนะ และแพ้แล้วคำนับ ไม่หนี', () => {
    const m = new B.Mantis();
    m.greeted = true;
    m.state = 'slash';
    let n = 0;
    while ((m.state as string) !== 'bow' && n < 20) {
      m.parried(40, yard[0], yard[1]);
      n++;
    }
    expect(n).toBe(5);
    expect(m.struck(30, true, 0, 0)).toBe('glance');
  });
  it('เราออกจากลานแล้วมันกลับไปยืนที่เดิม', () => {
    const m = new B.Mantis();
    run(m, me(yard[0] - 4, yard[1], { speed: 8 }), 5);
    expect(m.engaged).toBe(true);
    m.morale = 40;
    run(m, me(yard[0] - 60, yard[1]), 1);
    expect(m.morale).toBe(m.max);
    expect(m.engaged).toBe(false);
  });
});

describe('เรื่องบทที่ 3', () => {
  const two = { done: true, nest: true, cloaked: true, queen: true, honey: true, glow: true, amber: true, repaired: true };
  const flags = (o: Partial<Flags>): Flags => ({ ...freshFlags(), ...two, ...o });
  const at = ([x, z]: W.XZ, o: Partial<Where> = {}): Where => ({
    x,
    z,
    bag: emptyBag(),
    nectar: 0,
    ants: [0, 0],
    antsFollowing: false,
    rhino: [0, 0],
    rhinoBusy: false,
    elder: [0, 0],
    taken: () => false,
    ...o,
  });
  it('เป้าหมายเรียงกันจนจบ และลูกศรชี้ไปข้างหน้าเสมอ', () => {
    const f = flags({}),
      seen: string[] = [];
    for (let i = 0; i < 12; i++) {
      const g = currentGoal(f);
      if (!g) break;
      seen.push(g.id);
      const aloft = f.climb,
        m = nextMark(f, at(aloft ? T.GATE : W.SPAWN, { aloft, stalks: T.FRUITS.map((q): W.XZ => [q.x, q.z]) }))!;
      expect(m, g.id).toBeTruthy();
      if (aloft) expect(T.isTree(m.at[0]) && T.isTree(m.via![0])).toBe(true);
      const k =
        ({ climb: 'climb', fruit: 'freed', rise: 'arena', dawn: 'home' } as Record<string, keyof Flags>)[g.id] ??
        (g.id as keyof Flags);
      f[k] = true;
    }
    expect(seen).toEqual(['climb', 'fruit', 'weave', 'wind', 'hollow', 'rise', 'mantis', 'dawn']);
    expect(nextMark(f, at(W.SPAWN))).toBeNull();
    expect(nextMark(f, at(T.GATE, { aloft: true }))!.name).toBe('ทางลงสวน');
  });
  it('เซฟเก่าที่จบบทที่ 2 เปิดแล้วเริ่มบทที่ 3 ได้ทันที', () => {
    const old = freshSave() as unknown as Record<string, unknown>;
    old.flags = two;
    delete old.mangoes;
    delete old.notes;
    const s = parseSave(JSON.stringify(old))!;
    expect(s.mangoes).toEqual([]);
    expect(s.notes).toEqual([]);
    expect(currentGoal(s.flags)!.id).toBe('climb');
  });
});
