/** กติกาต่อสู้ของผู้เล่น: สี่ท่า แรง และการรับแรงกระแทก (ไม่พึ่งภาพ จึงทดสอบได้)
 *  ไม่มีการฆ่า ศัตรูมีเกจใจสู้ หมดแล้วหนีและทิ้งของไว้ */
import type { Body } from './survival';

export const HOLD = 0.6; // กดค้างนานเท่านี้จึงเป็นจิ้มแรง
export const QUICK = { cost: 7, time: 0.38, hit: 0.13, power: 14, reach: 3.1 };
export const HEAVY = { cost: 18, time: 0.66, hit: 0.17, power: 32, reach: 4 };
export const ROLL = { cost: 20, time: 0.5, from: 0.03, to: 0.33, speed: 11.5 };
export const GUARD = { cost: 10, parry: 0.25, again: 0.5, power: 40 };
/** แรงไม่ฟื้นช่วงสั้นๆ หลังออกท่า กดรัวแล้วจึงหมดแรง */
const BREATH = 0.6;
/** หลังโดนจนเสียหลัก จะไม่โดนซ้ำทันที */
const MERCY = 1.1;

export type Act = 'quick' | 'heavy' | 'roll' | 'stun';
export type Impact = 'dodged' | 'parried' | 'blocked' | 'broken' | 'hit';
export type Cue = 'swing' | 'strike' | 'roll' | 'open' | 'tired';

export interface Intent {
  /** มีหอก และมีร่ม */
  spear: boolean;
  umbrella: boolean;
  /** กำลังกดปุ่มจิ้มค้างไว้ */
  attack: boolean;
  guard: boolean;
  /** แตะปุ่มกลิ้งในเฟรมนี้ */
  roll: boolean;
  grounded: boolean;
  /** ตัวคูณแรงของการกลิ้งจากชุด */
  dodge?: number;
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Fighter {
  act: Act | null = null;
  /** เวลาในท่าปัจจุบัน */
  t = 0;
  /** กดจิ้มค้างมานานเท่าไร */
  charge = 0;
  guarding = false;
  /** ร่มกางมานานเท่าไร */
  open = 0;
  /** เวลาที่เหลือก่อนแรงจะเริ่มฟื้น */
  breath = 0;
  mercy = 0;
  /** สลับซ้ายขวาทุกครั้งที่จิ้มเร็ว ใช้กับภาพ */
  combo = 0;
  private closed = 9;
  private held = false;
  private queue: 'quick' | 'heavy' | 'roll' | null = null;
  private queued = 0;
  private struck = false;

  get safe() {
    return (this.act === 'roll' && this.t >= ROLL.from && this.t < ROLL.to) || this.mercy > 0;
  }
  get busy() {
    return this.act !== null;
  }
  /** ความคืบหน้าของท่า 0..1 */
  get u() {
    return this.act === null ? 0 : Math.min(1, this.t / this.length(this.act));
  }
  /** ตัวคูณความเร็วเดิน */
  get pace() {
    if (this.act === 'stun') return 0;
    if (this.act === 'heavy') return 0.1;
    if (this.act === 'quick') return 0.35;
    if (this.guarding) return 0.42;
    return this.charge > 0.12 ? 0.5 : 1;
  }
  private stunned = 0.5;
  private length(a: Act) {
    return a === 'quick' ? QUICK.time : a === 'heavy' ? HEAVY.time : a === 'roll' ? ROLL.time : this.stunned;
  }
  private pay(b: Body, n: number) {
    b.stamina = Math.max(0, b.stamina - n);
    this.breath = BREATH;
  }
  private begin(a: Act) {
    this.act = a;
    this.t = 0;
    this.struck = false;
    this.charge = 0;
    this.shut();
  }
  private shut() {
    if (this.guarding) this.closed = 0;
    this.guarding = false;
    this.open = 0;
  }
  reset() {
    this.act = null;
    this.t = this.charge = this.breath = this.mercy = 0;
    this.queue = null;
    this.held = false;
    this.shut();
  }
  /** หนึ่งก้าวเวลา คืนเหตุการณ์ที่เกิดในเฟรมนี้ */
  update(i: Intent, b: Body, dt: number): Cue[] {
    const out: Cue[] = [];
    this.breath = Math.max(0, this.breath - dt);
    this.mercy = Math.max(0, this.mercy - dt);
    this.closed += dt;
    this.queued -= dt;
    if (this.queued < 0) this.queue = null;

    // ปุ่มจิ้ม: ปล่อยเร็วคือจิ้มเร็ว ค้างครบแล้วปล่อยคือจิ้มแรง
    const down = i.attack && i.spear;
    if (down && this.act === null && !this.guarding) this.charge += dt;
    if (!down && this.held) {
      this.ask(this.charge >= HOLD ? 'heavy' : 'quick');
      this.charge = 0;
    }
    this.held = down;
    if (i.roll) {
      this.ask('roll');
      this.charge = 0;
    }

    if (this.act !== null) {
      this.t += dt;
      const m = this.act === 'quick' ? QUICK : this.act === 'heavy' ? HEAVY : null;
      if (m && !this.struck && this.t >= m.hit) {
        this.struck = true;
        out.push('strike');
      }
      if (this.t >= this.length(this.act)) this.act = null;
    }
    if (this.act === null && this.queue) {
      const q = this.queue,
        cost = q === 'quick' ? QUICK.cost : q === 'heavy' ? HEAVY.cost : ROLL.cost * (i.dodge ?? 1);
      if (q !== 'quick' && !i.grounded) {
        // กลิ้งและจิ้มแรงต้องยืนบนพื้น รอจนถึงพื้นหรือจนคำสั่งหมดอายุ
      } else if (b.stamina < cost) {
        this.queue = null;
        out.push('tired');
      } else {
        this.queue = null;
        this.pay(b, cost);
        this.begin(q);
        if (q === 'quick') this.combo++;
        out.push(q === 'roll' ? 'roll' : 'swing');
      }
    }

    // ร่ม: กางได้เมื่อไม่ได้ออกท่าอื่น
    if (i.guard && i.umbrella && this.act === null && this.charge === 0) {
      if (!this.guarding) {
        this.guarding = true;
        // ปิดแล้วเปิดถี่ๆ ไม่นับว่ากางพอดีจังหวะ
        this.open = this.closed < GUARD.again ? GUARD.parry : 0;
        out.push('open');
      } else this.open += dt;
    } else this.shut();
    return out;
  }
  private ask(q: 'quick' | 'heavy' | 'roll') {
    this.queue = q;
    this.queued = 0.3;
  }
  /** ถูกโจมตีจากทิศ from (มุมจากเราไปหาศัตรู) ขณะหันหน้าไปทาง yaw */
  receive(from: number, yaw: number, b: Body): Impact {
    if (this.safe) return 'dodged';
    if (this.guarding && Math.abs(wrap(from - yaw)) < 1.35) {
      if (this.open < GUARD.parry) {
        this.breath = 0;
        return 'parried';
      }
      if (b.stamina >= GUARD.cost) {
        this.pay(b, GUARD.cost);
        return 'blocked';
      }
      this.stun(0.7);
      return 'broken';
    }
    this.stun(0.5);
    return 'hit';
  }
  stun(sec: number) {
    this.stunned = sec;
    this.begin('stun');
    this.queue = null;
    this.mercy = MERCY;
  }
}

/** จิ้มถึงไหม: วัดจากขอบตัวศัตรู และต้องอยู่ด้านหน้า */
export const inReach = (x: number, z: number, yaw: number, foe: { x: number; z: number; r: number }, reach: number) => {
  const dx = foe.x - x,
    dz = foe.z - z,
    d = Math.hypot(dx, dz);
  return d < reach + foe.r && (d < foe.r || Math.abs(wrap(Math.atan2(dx, dz) - yaw)) < 0.95);
};
