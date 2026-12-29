import { describe, expect, it } from 'vitest';
import { Fighter, GUARD, HEAVY, QUICK, ROLL, inReach, type Intent } from '../src/game/combat';
import * as B from '../src/creatures/brains';
import { Signals } from '../src/game/signals';
import { LIMIT, LOOT, emptyBag, freshBody, takeLoot, tickBody } from '../src/game/survival';
import * as W from '../src/world/terrain';

const DT = 1 / 60;
const idle: Intent = { spear: true, umbrella: true, attack: false, guard: false, roll: false, grounded: true };
const hold = (f: Fighter, b: ReturnType<typeof freshBody>, sec: number, o: Partial<Intent> = {}) => {
  const out: string[] = [];
  for (let t = 0; t < sec - 1e-9; t += DT) out.push(...f.update({ ...idle, ...o }, b, DT));
  return out;
};

describe('ท่าของผู้เล่น', () => {
  it('แตะคือจิ้มเร็ว กดค้างแล้วปล่อยคือจิ้มแรง', () => {
    const f = new Fighter(),
      b = freshBody();
    hold(f, b, 0.1, { attack: true });
    hold(f, b, DT);
    expect(f.act).toBe('quick');
    expect(b.stamina).toBe(100 - QUICK.cost);
    expect(hold(f, b, 0.5)).toEqual(['strike']);
    hold(f, b, 0.7, { attack: true });
    hold(f, b, DT);
    expect(f.act).toBe('heavy');
    expect(b.stamina).toBe(100 - QUICK.cost - HEAVY.cost);
  });
  it('ไม่มีหอกหรือร่มก็ใช้ท่านั้นไม่ได้ แต่กลิ้งได้', () => {
    const f = new Fighter(),
      b = freshBody();
    hold(f, b, 0.2, { attack: true, spear: false });
    hold(f, b, 0.1, { spear: false, guard: true, umbrella: false });
    expect(f.act).toBe(null);
    expect(f.guarding).toBe(false);
    f.update({ ...idle, roll: true }, b, DT);
    expect(f.act).toBe('roll');
  });
  it('กลิ้งหลบได้ 0.3 วินาที หลังจากนั้นโดน', () => {
    const at = (sec: number) => {
      const f = new Fighter(),
        b = freshBody();
      f.update({ ...idle, roll: true }, b, DT);
      hold(f, b, sec);
      return f.receive(0, 0, b);
    };
    expect(ROLL.to - ROLL.from).toBeCloseTo(0.3);
    expect(at(0.1)).toBe('dodged');
    expect(at(0.3)).toBe('dodged');
    expect(at(0.42)).toBe('hit');
  });
  it('ร่มกันด้านหน้าเท่านั้น กางพอดีจังหวะไม่เสียแรง และเปิดปิดรัวไม่นับว่าพอดี', () => {
    const f = new Fighter(),
      b = freshBody();
    hold(f, b, 0.1, { guard: true });
    expect(f.receive(0, 0, b)).toBe('parried');
    expect(b.stamina).toBe(100);
    hold(f, b, 0.4, { guard: true });
    expect(f.receive(0.5, 0, b)).toBe('blocked');
    expect(b.stamina).toBe(100 - GUARD.cost);
    hold(f, b, 0.1);
    hold(f, b, 0.1, { guard: true });
    expect(f.receive(0, 0, b)).toBe('blocked');
    expect(f.receive(Math.PI, 0, b)).toBe('hit');
  });
  it('แรงหมดแล้วร่มหลุดมือ และโดนแล้วไม่โดนซ้ำทันที', () => {
    const f = new Fighter(),
      b = { ...freshBody(), stamina: 4 };
    hold(f, b, 0.5, { guard: true });
    expect(f.receive(0, 0, b)).toBe('broken');
    hold(f, b, 0.8);
    expect(f.receive(0, 0, b)).toBe('dodged');
    hold(f, b, 0.5);
    expect(f.receive(0, 0, b)).toBe('hit');
  });
  it('แรงไม่ฟื้นระหว่างออกท่า และแรงไม่พอก็ออกท่าไม่ได้', () => {
    const b = { ...freshBody(), stamina: 5 },
      f = new Fighter();
    hold(f, b, 0.05, { attack: true });
    expect(hold(f, b, 0.05)).toEqual(['tired']);
    tickBody(b, { night: 0, sheltered: false, lantern: false, wet: false, exert: 0, winded: true }, 1);
    expect(b.stamina).toBe(5);
  });
  it('จิ้มถึงเฉพาะตัวที่อยู่ข้างหน้า', () => {
    expect(inReach(0, 0, 0, { x: 0, z: 5, r: 2.2 }, QUICK.reach)).toBe(true);
    expect(inReach(0, 0, 0, { x: 0, z: 6, r: 2.2 }, QUICK.reach)).toBe(false);
    expect(inReach(0, 0, Math.PI, { x: 0, z: 5, r: 2.2 }, QUICK.reach)).toBe(false);
  });
});

/* ---------- จำลองการดวล ---------- */
interface View {
  f: Fighter;
  foe: B.Foe;
  d: number;
  t: number;
  stamina: number;
  /** วินาทีตั้งแต่ศัตรูเริ่มเผลอ */
  since: number;
}
type Bot = (v: View) => Partial<Intent> & { ax?: number; run?: boolean };
/** ผู้เล่นจำลองแบบง่าย: หันหาศัตรูเสมอ ax = มุมเดินเทียบกับทิศศัตรู */
function duel(kind: 'spider' | 'roller', bot: Bot, o: { light?: boolean; start?: number; max?: number } = {}) {
  const sig = new Signals(),
    f = new Fighter(),
    b = freshBody(),
    spider = new B.Spider(),
    roller = new B.Roller(),
    foe: B.Spider | B.Roller = kind === 'spider' ? spider : roller,
    a0 = o.start ?? 0,
    gap0 = 5 + a0 * 0.35; // ระยะเริ่มต่างกัน จังหวะจึงไม่ซ้ำ
  const p = { x: 6, z: kind === 'spider' ? -15 : 8, vx: 0, vz: 0, air: 0 };
  if (kind === 'spider') {
    spider.update(sig, { x: 60, z: 20, y: 0, speed: 0, sneaking: false, hidden: false, airborne: false }, 1, null, DT);
    foe.x = p.x + Math.sin(a0) * gap0;
    foe.z = p.z + Math.cos(a0) * gap0;
  } else {
    p.x = foe.x + Math.sin(a0) * gap0;
    p.z = foe.z + Math.cos(a0) * gap0;
  }
  let hits = 0,
    parries = 0,
    since = 0,
    dir = 0;
  for (let t = 0; t < (o.max ?? 60); t += DT) {
    const to = Math.atan2(foe.x - p.x, foe.z - p.z),
      d = Math.hypot(foe.x - p.x, foe.z - p.z);
    since = foe.open && foe.engaged ? since + DT : 0;
    const i = bot({ f, foe, d, t, stamina: b.stamina, since }),
      cues = f.update({ ...idle, grounded: p.air <= 0, ...i }, b, DT);
    if (cues.includes('roll')) dir = to + (i.ax ?? Math.PI);
    p.air -= DT;
    if (p.air <= 0) {
      const v = f.act === 'roll' ? ROLL.speed : i.ax === undefined ? 0 : (i.run ? 9.5 : 5.2) * f.pace,
        a = f.act === 'roll' ? dir : to + (i.ax ?? 0);
      p.vx = Math.sin(a) * v;
      p.vz = Math.cos(a) * v;
    }
    p.x += p.vx * DT;
    p.z += p.vz * DT;
    const gap = Math.hypot(foe.x - p.x, foe.z - p.z);
    if (gap < 1.9 && f.act !== 'roll') {
      p.x -= Math.sin(to) * (1.9 - gap);
      p.z -= Math.cos(to) * (1.9 - gap);
    }
    if (cues.includes('strike')) {
      const m = f.act === 'heavy' ? HEAVY : QUICK;
      if (inReach(p.x, p.z, to, foe, m.reach) && foe.struck(m.power, m === HEAVY, p.x, p.z) === 'beaten')
        return { won: true, t, hits, parries, hp: b.hp };
    }
    sig.light = o.light ? { x: p.x, z: p.z, r: 8, beam: false } : null;
    const me: B.Player = { x: p.x, z: p.z, y: 0, speed: 3, sneaking: false, hidden: false, airborne: false, armed: true };
    const e = kind === 'spider' ? spider.update(sig, me, 1, null, DT) : roller.update(me, 0, DT);
    if (e === 'bite' || e === 'bump') {
      const r = f.receive(Math.atan2(foe.x - p.x, foe.z - p.z), to, b);
      if (r === 'hit' || r === 'broken') {
        hits++;
        b.hp -= kind === 'spider' ? B.SPIDER.bite : B.ROLLER.bump;
        p.air = 0.47;
        p.vx = Math.sin(to) * -11;
        p.vz = Math.cos(to) * -11;
        if (b.hp <= 0) return { won: false, t, hits, parries, hp: 0 };
      } else if (r === 'parried') {
        parries++;
        if (foe.parried(GUARD.power, p.x, p.z) === 'beaten') return { won: true, t, hits, parries, hp: b.hp };
      } else foe.bounce(p.x, p.z, r === 'blocked');
    }
    tickBody(
      b,
      { night: 0, sheltered: false, lantern: false, wet: false, exert: i.run ? 1 : 0, winded: f.breath > 0 || f.guarding },
      DT,
    );
    b.food = b.water = b.warm = 100;
  }
  return { won: false, t: Infinity, hits, parries, hp: b.hp };
}
/** กดจิ้มรัวเดินหน้าอย่างเดียว */
const masher: Bot = ({ t, d }) => ({ attack: Math.floor(t / 0.06) % 2 === 0, ax: d > 4 ? 0 : undefined });
/** ชาร์จจิ้มแรงอย่างเดียว */
const charger: Bot = ({ f, d }) => ({ attack: f.charge < 0.62, ax: d > 5 ? 0 : undefined });
/** คนเล่นพอใช้ได้: เห็นง้างแล้วรอ 0.25 วินาทีค่อยกลิ้งข้าง สวนตอนมันเผลอ */
const dodger: Bot = ({ f, foe, d, t, since }) => {
  const late = foe.windup > 0.72 || foe.speed > 14;
  if (late && f.act === null && d < 11) return { roll: foe.windup > 0.72 && foe.windup < 0.98, ax: Math.PI / 2, run: true };
  if (since > 0.2) return d > 4.6 ? { ax: 0, run: true } : { attack: Math.floor(t / 0.06) % 2 === 0 };
  return { ax: d < 5 ? Math.PI : undefined };
};
/** กางร่มค้างไว้จึงแค่กันได้ แล้วสวน */
const turtle: Bot = ({ foe, d, t, since }) =>
  since > 0.2 ? (d > 4.6 ? { ax: 0, run: true } : { attack: Math.floor(t / 0.06) % 2 === 0 }) : { guard: true };
/** กางร่มตอนมันพุ่งออกมาแล้ว */
const master: Bot = ({ foe, d, t, since }) =>
  since > 0.1
    ? d > 4.6
      ? { ax: 0, run: true }
      : { attack: Math.floor(t / 0.06) % 2 === 0 }
    : { guard: foe.speed > 14 && d < 7 };
const STARTS = [0, 0.9, 1.8, 2.7, 3.6, 4.5, 5.4];

describe('ดวลกับแมงมุม', () => {
  it('คนที่หลบเป็นชนะใน 8 ถึง 25 วินาที', () => {
    for (const start of STARTS) {
      const r = duel('spider', dodger, { start });
      expect(r.won, `เริ่มที่ ${start}`).toBe(true);
      expect(r.t).toBeGreaterThan(7);
      expect(r.t).toBeLessThan(25);
      expect(r.hits).toBeLessThanOrEqual(2);
    }
  });
  it('กดรัวหรือชาร์จอย่างเดียวแพ้', () => {
    for (const start of STARTS) {
      expect(duel('spider', masher, { start }).won, `รัว ${start}`).toBe(false);
      expect(duel('spider', charger, { start }).won, `ชาร์จ ${start}`).toBe(false);
    }
  });
  it('ใช้ร่มก็ชนะได้ และกางพอดีจังหวะเร็วกว่า', () => {
    const slow = duel('spider', turtle),
      fast = duel('spider', master);
    expect(slow.won).toBe(true);
    expect(fast.won).toBe(true);
    expect(fast.parries).toBeGreaterThan(0);
    expect(fast.t).toBeLessThan(slow.t);
  });
  it('มีโคมแล้วไม่จิ้มก่อน มันไม่เข้ามา ถ้าจิ้มแล้วโกรธ แสงแค่ทำให้ช้าลง', () => {
    expect(duel('spider', () => ({}), { light: true }).hits).toBe(0);
    expect(duel('spider', masher, { light: true }).hits).toBeGreaterThan(0);
  });
  it('หนีได้ แล้วใจสู้ของมันฟื้น', () => {
    const s = new B.Spider(),
      sig = new Signals(),
      far: B.Player = { x: 60, z: 20, y: 0, speed: 0, sneaking: false, hidden: false, airborne: false };
    s.update(sig, far, 1, null, DT);
    s.update(sig, far, 1, null, DT);
    s.struck(60, false, s.x + 3, s.z);
    expect(s.engaged).toBe(true);
    for (let t = 0; t < 20; t += DT) s.update(sig, far, 1, null, DT);
    expect(s.state).toBe('prowl');
    expect(s.morale).toBe(s.max);
  });
  it('ง้างให้เห็นอย่างน้อย 0.6 วินาที โหมดเดินเล่นนานกว่า', () => {
    expect(B.SPIDER.windup).toBeGreaterThanOrEqual(0.6);
    expect(B.ROLLER.windup).toBeGreaterThanOrEqual(0.6);
  });
});

describe('ซ้อมกับกระสุนพระอินทร์', () => {
  it('หลบแล้วสวนชนะ กดรัวตอนมันม้วนไม่ได้ผล', () => {
    for (const start of STARTS) {
      const r = duel('roller', dodger, { start });
      expect(r.won, `เริ่มที่ ${start}`).toBe(true);
      expect(r.t).toBeLessThan(20);
    }
    const s = new B.Roller();
    s.state = 'windup';
    expect(s.struck(QUICK.power, false, 0, 0)).toBe('glance');
    expect(s.morale).toBe(s.max);
  });
  it('ยังไม่มีของพอสู้ มันแค่ม้วนตัว ไม่ชน', () => {
    const s = new B.Roller(),
      p: B.Player = { x: s.x + 3, z: s.z, y: 0, speed: 0, sneaking: false, hidden: false, airborne: false };
    for (let t = 0; t < 20; t += DT) expect(s.update(p, 0, DT)).toBe(null);
    expect(s.state).toBe('ball');
  });
  it('บ้านของมันเป็นพื้นแห้งโล่งฝั่งใต้', () => {
    const [x, z] = W.ROLLER_HOME;
    expect(W.openness(x, z)).toBeLessThan(0.3);
    expect(W.isNorth(x, z)).toBe(false);
    expect(W.waterDepth(x, z)).toBe(0);
  });
});

it('ของที่ทิ้งไว้ใส่ได้เท่าที่เป้มีที่', () => {
  const bag = emptyBag();
  expect(takeLoot(bag, 'spider')).toEqual(['fiber', 'fiber', 'thorn']);
  expect(bag.fiber).toBe(LOOT.spider.fiber);
  expect(takeLoot({ ...LIMIT }, 'spider')).toEqual([]);
});
