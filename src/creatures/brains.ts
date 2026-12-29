/** สมองของสัตว์ในบทที่ 1 เป็น state machine ล้วนๆ รับสัญญาณ แล้วบอกว่าจะไปไหน ด้วยท่าใด */
import {
  ANT_CAMP,
  ANT_MILL,
  HOLES,
  NEST,
  openness,
  CAT_BED,
  CAT_SIT,
  PERCHES,
  POT,
  RHINO_HOME,
  ROCKS,
  ROLLER_HOME,
  SPIDER_DEN,
  channelZ,
  clamp,
  fromPot,
  toPot,
  type XZ,
} from '../world/terrain';
import { Tracker, type Signals } from '../game/signals';

export interface Player {
  x: number;
  z: number;
  y: number;
  speed: number;
  sneaking: boolean;
  hidden: boolean;
  /** ตัวคูณจากชุด */
  trust?: number;
  birdEye?: number;
  /** มีหอกหรือร่มแล้ว: กระสุนพระอินทร์จะชวนเล่นด้วยเมื่อเรามีของพอสู้ */
  armed?: boolean;
  /** ตัวคูณเวลาง้าง มากกว่า 1 ในโหมดเดินเล่น */
  ease?: number;
  airborne: boolean;
}
const dist = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);

export class Mover {
  yaw = 0;
  speed = 0;
  constructor(
    public x: number,
    public z: number,
  ) {}
  /** เดินไปหาเป้า หมุนตัวแบบมีรัศมีเลี้ยว คืน true เมื่อถึง */
  go(tx: number, tz: number, v: number, dt: number, turn = 3, reach = 1): boolean {
    const d = dist(this, tx, tz),
      want = Math.atan2(tx - this.x, tz - this.z),
      diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    const near = d < reach;
    if (!near) this.yaw += clamp(diff, -turn * dt, turn * dt);
    const goal = near ? 0 : v * Math.max(0.12, Math.cos(clamp(diff, -1.5, 1.5)));
    this.speed += (goal - this.speed) * (1 - Math.exp(-5 * dt));
    const s = Math.min(this.speed * dt, d);
    this.x += Math.sin(this.yaw) * s;
    this.z += Math.cos(this.yaw) * s;
    return near;
  }
  face(x: number, z: number, dt: number, turn = 1.5) {
    const want = Math.atan2(x - this.x, z - this.z),
      diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += clamp(diff, -turn * dt, turn * dt);
    this.speed *= Math.exp(-6 * dt);
  }
}

/* ---------- มดหลงทาง ---------- */
export class LostAnts extends Mover {
  state: 'mill' | 'follow' | 'home' = 'mill';
  track = new Tracker();
  constructor() {
    super(ANT_MILL.x, ANT_MILL.z);
  }
  update(sig: Signals, dt: number): 'home' | 'follow' | null {
    if (this.state === 'home') return null;
    if (dist(this, ...ANT_CAMP) < 5.5) {
      this.state = 'home';
      return 'home';
    }
    if (this.state === 'mill') {
      this.speed = 0;
      if (!this.track.join(sig.dots, this.x, this.z, ANT_MILL.r + 3)) return null;
      this.state = 'follow';
      return 'follow';
    }
    const t = this.track.target(sig.dots, this.x, this.z);
    if (t) this.go(t.x, t.z, 4.2, dt, 8, 0.3);
    else this.state = 'mill'; // เส้นขาด: เดินวนรอเส้นใหม่ตรงจุดนั้น
    return null;
  }
}

/* ---------- เต่าทอง ---------- */
export class Lady extends Mover {
  state: 'rest' | 'wary' | 'flee' | 'friend' = 'rest';
  perch = 0;
  trust = 0;
  constructor() {
    super(...PERCHES[0]);
  }
  update(sig: Signals, p: Player, dt: number): 'startled' | 'friend' | null {
    if (this.state === 'friend') return null;
    if (this.state === 'flee') {
      if (this.go(...PERCHES[this.perch], 13, dt, 6, 0.6)) this.state = 'rest';
      return null;
    }
    const d = dist(this, p.x, p.z),
      shake = sig.feel(this.x, this.z).power;
    if (shake > 0.32) {
      this.perch = (this.perch + 1) % PERCHES.length;
      this.trust *= 0.6;
      this.state = 'flee';
      return 'startled';
    }
    this.speed = 0;
    this.state = d < 11 ? 'wary' : 'rest';
    if (d < 5) {
      this.trust = Math.min(1, this.trust + (dt / 2.4) * (p.trust ?? 1));
      if (this.trust >= 1) {
        this.state = 'friend';
        return 'friend';
      }
    }
    return null;
  }
}

/* ---------- ด้วงกว่าง ---------- */
export interface Shard {
  x: number;
  z: number;
  down: boolean;
}
export class Rhino extends Mover {
  state: 'home' | 'follow' | 'light' | 'push' | 'eat' = 'home';
  track = new Tracker();
  private t = 0;
  private aim = -1;
  constructor() {
    super(...RHINO_HOME);
  }
  /** คืนหมายเลขเศษกระถางที่ดันล้มในเฟรมนี้ */
  update(sig: Signals, shards: Shard[], night: number, dt: number): number {
    this.t += dt;
    if (this.state === 'push') {
      const s = shards[this.aim];
      this.go(s.x, s.z, 5, dt, 4, 4.6);
      if (dist(this, s.x, s.z) < 5) {
        this.state = 'eat';
        this.t = 0;
        return this.aim;
      }
      return -1;
    }
    const i = shards.findIndex((s) => !s.down && dist(this, s.x, s.z) < 9);
    if (i >= 0 && this.state !== 'home') {
      this.aim = i;
      this.state = 'push';
      return -1;
    }
    if (this.state === 'eat') {
      this.speed *= Math.exp(-5 * dt);
      if (this.t > 5) this.state = 'home';
      return -1;
    }
    const L = sig.light;
    if (L && night > 0.5 && dist(this, L.x, L.z) < (L.beam ? 34 : 20)) {
      this.state = 'light';
      this.go(L.x, L.z, 4.2, dt, 2.4, L.beam ? 2 : 5.5);
      return -1;
    }
    if (this.state === 'light') this.state = 'home';
    if (this.state === 'follow') {
      const t = this.track.target(sig.dots, this.x, this.z, 1.6);
      if (t) this.go(t.x, t.z, 4.2, dt, 2.6, 0.4);
      else {
        this.state = 'eat'; // สุดเส้น หยุดหากลิ่นต่อสักพัก
        this.t = 0;
      }
      return -1;
    }
    if (this.track.join(sig.dots, this.x, this.z, 11)) {
      this.state = 'follow';
      return -1;
    }
    const a = this.t * 0.16;
    this.go(RHINO_HOME[0] + Math.sin(a) * 4.5, RHINO_HOME[1] + Math.cos(a * 1.3) * 4.5, 1.2, dt, 1.2, 0.5);
    return -1;
  }
}

/* ---------- คู่ต่อสู้: ใจสู้แทนเลือด ---------- */
export type Struck = 'hit' | 'glance' | 'beaten';
export abstract class Foe extends Mover {
  abstract readonly r: number;
  abstract readonly max: number;
  abstract morale: number;
  /** กำลังสู้กันอยู่ ใช้กับกล้องและเกจ */
  abstract get engaged(): boolean;
  /** เผลออยู่ โดนเต็มๆ */
  abstract get open(): boolean;
  /** ความคืบหน้าของท่าง้าง 0..1 */
  abstract get windup(): number;
  /** ถูกจิ้มจากจุด (px, pz) */
  abstract struck(power: number, heavy: boolean, px: number, pz: number): Struck;
  /** พุ่งใส่แล้วไม่เข้า */
  abstract bounce(px: number, pz: number, blocked: boolean): void;
  /** ร่มกางพอดีจังหวะ */
  abstract parried(power: number, px: number, pz: number): Struck;
  protected t = 0;
  /** ทิศที่พุ่งไป ล็อกไว้ก่อนออกตัว */
  protected aim = 0;
  protected landed = false;
  private n = 0;
  /** เวลารอที่ไม่ซ้ำเดิมแต่ทดสอบซ้ำได้ */
  protected beat(a: number, b: number) {
    this.n++;
    return a + (b - a) * ((this.n * 0.618) % 1);
  }
  protected push(px: number, pz: number, by: number) {
    const d = dist(this, px, pz) || 1;
    this.x += ((this.x - px) / d) * by;
    this.z += ((this.z - pz) / d) * by;
  }
  /** เดินโดยไม่หันหน้าตามทิศที่เดิน */
  protected strafe(a: number, v: number, dt: number) {
    this.x += Math.sin(a) * v * dt;
    this.z += Math.cos(a) * v * dt;
    this.speed = v;
  }
  protected dash(v: number, dt: number) {
    this.x += Math.sin(this.aim) * v * dt;
    this.z += Math.cos(this.aim) * v * dt;
    this.speed = v;
  }
}

/* ---------- แมงมุมหมาป่า: ภัยกลางคืนฝั่งใต้ ---------- */
export const SPIDER = { windup: 0.72, lunge: 0.32, speed: 27, open: 1.05, stagger: 1.7, bite: 16 };
export type SpiderState = 'den' | 'prowl' | 'hunt' | 'circle' | 'windup' | 'lunge' | 'recover' | 'stagger' | 'flee';
export class Spider extends Foe {
  readonly r = 2.2;
  readonly max = 100;
  morale = 100;
  state: SpiderState = 'den';
  heard: XZ = [...SPIDER_DEN];
  /** โดนจิ้มแล้วโกรธ แสงจึงกันไม่อยู่ ทำได้แค่ให้ลังเล */
  angry = false;
  private lost = 0;
  private a = 0;
  private wait = 0;
  private side = 1;
  private span = 1;
  private foiled = false;
  constructor() {
    super(...SPIDER_DEN);
  }
  get engaged() {
    return ['circle', 'windup', 'lunge', 'recover', 'stagger'].includes(this.state) || (this.state === 'hunt' && this.angry);
  }
  get open() {
    // เดินหากินอยู่ก็คือไม่ทันตั้งตัว
    return this.state === 'recover' || this.state === 'stagger' || this.state === 'prowl';
  }
  get windup() {
    return this.state === 'windup' ? Math.min(1, this.t / this.span) : 0;
  }
  private set(s: SpiderState) {
    this.state = s;
    this.t = 0;
  }
  private leave(rest: number) {
    this.set('flee');
    this.angry = false;
    this.lost = rest;
  }
  struck(power: number, heavy: boolean, px: number, pz: number): Struck {
    const open = this.open;
    this.morale -= power * (open ? 1 : heavy ? 0.35 : 0.2);
    this.angry = true;
    this.lost = 6;
    this.heard = [px, pz];
    if (this.morale <= 0) {
      this.leave(300); // คืนนี้ไม่ออกมาอีก
      return 'beaten';
    }
    if (heavy) this.push(px, pz, 1.6);
    if (this.state === 'prowl' || this.state === 'hunt') this.set('circle');
    return open ? 'hit' : 'glance';
  }
  /** โดนหลบหรือโดนร่มกัน */
  bounce(_x: number, _z: number, _blocked: boolean) {
    this.foiled = true;
  }
  parried(power: number, px: number, pz: number): Struck {
    this.set('stagger');
    const r = this.struck(power, true, px, pz);
    if (r !== 'beaten') this.set('stagger');
    return r;
  }
  update(sig: Signals, p: Player, night: number, camp: XZ | null, dt: number): 'bite' | 'notice' | 'windup' | null {
    this.t += dt;
    this.lost -= dt;
    const d = dist(this, p.x, p.z);
    if (this.state === 'flee' || (night < 0.45 && this.state !== 'den')) {
      if (this.state !== 'flee') this.leave(0);
      if (this.go(...SPIDER_DEN, 10, dt, 6, 2)) this.set('den');
      return null;
    }
    if (this.state === 'den') {
      this.speed = 0;
      this.morale = this.max;
      if (night > 0.7 && this.lost < 0) this.set('prowl');
      return null;
    }
    const safe = p.airborne || p.z < channelZ(p.x) || (camp !== null && Math.hypot(p.x - camp[0], p.z - camp[1]) < 8);
    const { power, from } = sig.feel(this.x, this.z, 1.6);
    const sees = d < (this.angry ? 13 : 7) && !p.hidden;
    let out: 'notice' | null = null;
    if (!safe && ((power > 0.05 && from) || sees)) {
      if (this.state === 'prowl') {
        out = 'notice';
        this.set('hunt');
      }
      this.lost = 5;
      this.heard = from && !sees ? [from.x, from.z] : [p.x, p.z];
    }
    if (this.state === 'prowl') {
      this.morale = Math.min(this.max, this.morale + 12 * dt);
      this.a += dt * 0.07;
      const x = -14 + Math.sin(this.a * 2.3) * 40,
        z = -14 + Math.cos(this.a * 1.7) * 18;
      this.go(x, z, 3.4, dt, 3, 1);
      return out;
    }
    // ท่าที่ออกไปแล้วต้องจบเอง
    if (this.state === 'lunge') {
      this.dash(SPIDER.speed, dt);
      if (!this.landed && dist(this, p.x, p.z) < 3.1) {
        this.landed = true;
        return safe ? null : 'bite';
      }
      // กัดโดนแล้วถอยไปตั้งหลัก พลาดหรือโดนกันจึงเผลอ
      if (this.t > SPIDER.lunge) this.foiled || !this.landed ? this.set('recover') : this.circle();
      return null;
    }
    if (this.state === 'recover' || this.state === 'stagger') {
      this.speed *= Math.exp(-9 * dt);
      if (this.t > (this.state === 'recover' ? SPIDER.open : SPIDER.stagger)) this.circle();
      return null;
    }
    if (this.lost < 0 || safe) {
      this.set('prowl');
      this.angry = false;
      return out;
    }
    const L = sig.light,
      lit = L !== null && !this.angry && dist(this, L.x, L.z) < 30;
    if (this.state === 'hunt') {
      if (lit) {
        // แสงกันแมงมุมไว้ห่างๆ แต่ไม่ทำให้มันเลิกตาม
        if (dist(this, L.x, L.z) < 7.5) this.go(this.x * 2 - L.x, this.z * 2 - L.z, 6, dt, 7, 0);
        else this.go(...this.heard, 4, dt, 5, 8.5);
        return out;
      }
      this.go(...this.heard, 7.2, dt, 5, 1.5);
      if (sees && d < 7.2) this.circle();
      return out;
    }
    if (this.state === 'windup') {
      this.speed *= Math.exp(-9 * dt);
      const left = this.span - this.t;
      if (left > 0.16) this.face(p.x, p.z, dt, 5);
      if (left <= 0) {
        this.aim = this.yaw;
        this.landed = this.foiled = false;
        this.set('lunge');
      }
      return null;
    }
    // circle: เดินเฉียงรอบตัวเรา ยกขาหน้าปัดหอก
    if (lit || d > 11) {
      this.set('hunt');
      return out;
    }
    this.face(p.x, p.z, dt, 5);
    const away = Math.atan2(this.x - p.x, this.z - p.z),
      gap = 6.4 - d;
    this.strafe(away + this.side * (gap > 0 ? 1.15 : 2.0), Math.min(6.5, 3 + Math.abs(gap) * 1.6), dt);
    if (this.t > this.wait && d < 8.5) {
      this.set('windup');
      this.span = SPIDER.windup * (p.ease ?? 1) * (L ? 1.3 : 1);
      return 'windup';
    }
    return out;
  }
  private circle() {
    this.set('circle');
    this.side = this.beat(-1, 1) > 0 ? 1 : -1;
    this.wait = this.beat(0.45, 0.85);
  }
}

/* ---------- กระสุนพระอินทร์: คู่ซ้อมกลางวัน ---------- */
export const ROLLER = { windup: 0.85, speed: 15.5, dash: 1.05, open: 2.1, stagger: 2.6, bump: 5, rest: 100 };
export type RollerState = 'graze' | 'ball' | 'windup' | 'roll' | 'dizzy' | 'leave' | 'gone';
export class Roller extends Foe {
  readonly r = 1.8;
  readonly max = 70;
  morale = 70;
  state: RollerState = 'graze';
  private wait = 0;
  private span = 1;
  private daze = 1;
  /** ยังเล่นอยู่กับเราไหม */
  private keen = 0;
  private spot: XZ = [...ROLLER_HOME];
  constructor() {
    super(...ROLLER_HOME);
  }
  get engaged() {
    return ['windup', 'roll', 'dizzy'].includes(this.state) || (this.keen > 0 && this.state === 'graze');
  }
  get open() {
    return this.state === 'dizzy' || (this.state === 'graze' && this.keen <= 0);
  }
  get windup() {
    return this.state === 'windup' ? Math.min(1, this.t / this.span) : 0;
  }
  /** ม้วนเป็นลูกกลมอยู่ */
  get curled() {
    return ['ball', 'windup', 'roll', 'leave'].includes(this.state);
  }
  private set(s: RollerState) {
    this.state = s;
    this.t = 0;
  }
  private stop(sec: number) {
    this.set('dizzy');
    this.daze = sec;
  }
  struck(power: number, heavy: boolean, px: number, pz: number): Struck {
    const open = this.open;
    this.morale -= power * (open ? 1 : heavy ? 0.25 : 0);
    this.keen = 8;
    if (this.morale <= 0) {
      this.aim = Math.atan2(this.x - px, this.z - pz);
      this.set('leave');
      this.keen = 0;
      return 'beaten';
    }
    if (heavy) this.push(px, pz, 1.4);
    return open ? 'hit' : 'glance';
  }
  parried(power: number, px: number, pz: number): Struck {
    this.stop(ROLLER.stagger);
    return this.struck(power, true, px, pz);
  }
  bounce(px: number, pz: number, blocked: boolean) {
    if (blocked) this.push(px, pz, 1.2);
    this.stop(ROLLER.open);
  }
  update(p: Player, night: number, dt: number): 'bump' | 'windup' | null {
    this.t += dt;
    this.keen -= dt;
    const d = dist(this, p.x, p.z),
      home = dist(this, ...ROLLER_HOME);
    switch (this.state) {
      case 'gone':
        if (this.t > ROLLER.rest && Math.hypot(p.x - ROLLER_HOME[0], p.z - ROLLER_HOME[1]) > 30) {
          [this.x, this.z] = ROLLER_HOME;
          this.morale = this.max;
          this.set('graze');
        }
        return null;
      case 'leave':
        this.dash(16, dt);
        if (this.t > 2.4) this.set('gone');
        return null;
      case 'roll': {
        this.dash(ROLLER.speed * Math.min(1, 0.35 + this.t * 3), dt);
        if (!this.landed && d < 2.5) {
          this.landed = true;
          this.stop(1.1);
          return 'bump';
        }
        // กลิ้งไปชนหินเองก็มึน
        const rock = ROCKS.find((k) => dist(this, k.x, k.z) < k.r + 1.3);
        if (rock) {
          this.push(rock.x, rock.z, 0.8);
          this.stop(ROLLER.stagger);
        } else if (this.t > ROLLER.dash) this.stop(ROLLER.open);
        return null;
      }
      case 'dizzy':
        this.speed *= Math.exp(-7 * dt);
        if (this.t > this.daze) {
          this.set('graze');
          this.wait = this.beat(0.5, 1);
          this.keen = 5;
        }
        return null;
      case 'windup': {
        this.speed = 0;
        const left = this.span - this.t;
        if (left > 0.2) this.face(p.x, p.z, dt, 4);
        if (left <= 0) {
          this.aim = this.yaw;
          this.landed = false;
          this.set('roll');
        }
        return null;
      }
      case 'ball':
        this.speed = 0;
        if (night < 0.5 && this.t > 1.2 && (d > 8 || (p.armed && night < 0.5))) this.set('graze');
        return null;
    }
    // graze: หากินช้าๆ รอบบ้าน
    if (this.keen <= 0) this.morale = Math.min(this.max, this.morale + 10 * dt);
    if (night > 0.6) {
      this.set('ball');
      return null;
    }
    const near = !p.airborne && home < 24;
    if (!p.armed) {
      if (near && d < 5) this.set('ball');
    } else if (near && this.t > this.wait && d < (this.keen > 0 ? 13 : 8) && (!p.hidden || this.keen > 0)) {
      this.set('windup');
      this.span = ROLLER.windup * (p.ease ?? 1);
      this.keen = 8;
      return 'windup';
    }
    if (this.keen > 0) {
      this.face(p.x, p.z, dt, 3);
      return null;
    }
    if (dist(this, ...this.spot) < 1.2 || home > 9) {
      const a = this.beat(0, 6.28),
        q = this.beat(0.5, 3.5);
      this.spot = [ROLLER_HOME[0] + Math.sin(a) * q, ROLLER_HOME[1] + Math.cos(a) * q];
    }
    this.go(...this.spot, 1.1, dt, 1.4, 0.8);
    return null;
  }
}

/* ---------- เจ้าส้ม ---------- */
export type CatState = 'sleep' | 'sit' | 'walk' | 'look' | 'play' | 'stalk' | 'pounce' | 'come' | 'peek' | 'friend';
export class Cat extends Mover {
  state: CatState = 'sleep';
  suspicion = 0;
  known: XZ = [...CAT_SIT];
  private t = 0;
  private dest: XZ = [...CAT_BED];
  constructor() {
    super(...CAT_BED);
    this.yaw = 0.8;
  }
  get pose(): 'stand' | 'stalk' | 'sit' | 'loaf' | 'peek' {
    return (
      {
        sleep: 'loaf',
        sit: 'sit',
        walk: 'stand',
        look: 'sit',
        play: 'stalk',
        stalk: 'stalk',
        pounce: 'stalk',
        come: 'stand',
        peek: 'peek',
        friend: 'sit',
      } as const
    )[this.state];
  }
  private set(s: CatState) {
    this.state = s;
    this.t = 0;
  }
  call() {
    this.set('come');
  }
  /** วางผู้เล่นคืนแล้วกลับไปนอน */
  reset() {
    this.suspicion = 0;
    this.set('sleep');
  }
  /** ไม่เดินทับกระถางและไม่ลงร่องน้ำ */
  private clear() {
    this.z = Math.min(this.z, channelZ(this.x) - 24);
    const { u, v } = toPot(this.x, this.z);
    if (u > -14 && u < POT.length + 14 && Math.abs(v) < 27) [this.x, this.z] = fromPot(u, (v < 0 ? -1 : 1) * 27);
  }
  private walk(to: XZ, v: number, dt: number, turn: number, reach: number) {
    const r = this.go(to[0], to[1], v, dt, turn, reach);
    this.clear();
    return r;
  }
  update(sig: Signals, p: Player, night: number, dt: number): 'caught' | 'alert' | 'arrived' | null {
    this.t += dt;
    if (this.state === 'friend') return null;
    if (this.state === 'peek') {
      this.speed *= Math.exp(-5 * dt);
      return null;
    }
    if (this.state === 'come') {
      const spot = fromPot(POT.length + 27, 0);
      if (this.go(spot[0], spot[1], 20, dt, 2.6, 3)) {
        this.face(...fromPot(8, 0), dt, 2.4);
        const want = Math.atan2(fromPot(8, 0)[0] - this.x, fromPot(8, 0)[1] - this.z);
        if (Math.cos(want - this.yaw) > 0.985) {
          this.set('peek');
          return 'arrived';
        }
      }
      return null;
    }
    const d = dist(this, p.x, p.z),
      drowsy = this.state === 'sleep' ? 0.5 : 1;
    const { power, from } = sig.feel(this.x, this.z, 2.6 * drowsy);
    const safe = p.hidden || p.z > channelZ(p.x);
    const seen = !safe && this.state !== 'sleep' && d < 48 && p.speed > 0.6 && !p.airborne;
    let rise = 0;
    if (power > 0 && from) {
      rise += power * 1.5;
      this.known = [from.x, from.z];
    }
    if (seen) {
      rise += (1 - d / 60) * (p.sneaking ? 0.16 : 0.5);
      this.known = [p.x, p.z];
    }
    this.suspicion = clamp(this.suspicion + (rise > 0 ? rise : -0.13) * dt, 0, 1);
    const beam = sig.light?.beam && night > 0.4 && dist(this, sig.light.x, sig.light.z) < 60 ? sig.light : null;
    if (beam && this.state !== 'pounce') {
      if (this.state !== 'play') this.set('play');
      this.suspicion = Math.min(this.suspicion, 0.3);
      this.walk([beam.x, beam.z], 11, dt, 3, 15);
      return null;
    }
    switch (this.state) {
      case 'play':
        this.set('look');
        break;
      case 'sleep':
        if (this.suspicion > 0.45) this.set('look');
        else if (this.t > (night > 0.5 ? 25 : 55)) {
          this.dest = [...CAT_SIT];
          this.set('walk');
        }
        this.speed = 0;
        break;
      case 'walk':
        if (this.suspicion > 0.4) this.set('look');
        else if (this.walk(this.dest, 9, dt, 1.6, 3)) this.set(this.dest[0] === CAT_BED[0] ? 'sleep' : 'sit');
        break;
      case 'sit':
        this.speed *= Math.exp(-5 * dt);
        if (this.suspicion > 0.35) this.set('look');
        else if (this.t > (night > 0.5 ? 60 : 38)) {
          this.dest = [...CAT_BED];
          this.set('walk');
        }
        break;
      case 'look':
        this.face(this.known[0], this.known[1], dt, 1.1);
        if (this.suspicion > 0.78) {
          this.set('stalk');
          return 'alert';
        }
        if (this.suspicion < 0.12 && this.t > 3) this.set('sit');
        break;
      case 'stalk':
        this.walk(this.known, 6.5, dt, 1.8, 14);
        if (this.suspicion < 0.25) this.set('look');
        else if (d < 24 && !safe && !p.airborne && this.t > 1.6) this.set('pounce');
        break;
      case 'pounce':
        if (safe && this.t < 0.5) this.set('look');
        else if (this.t > 0.5) {
          this.walk([p.x, p.z], 30, dt, 5, 11);
          if (dist(this, p.x, p.z) < 15 && !safe && !p.airborne) return 'caught';
          if (this.t > 1.8) {
            this.suspicion = 0.5;
            this.set('look');
          }
        }
        break;
    }
    return null;
  }
}

/* ---------- นกกางเขนบ้าน: ภัยกลางวันฝั่งใต้ ---------- */
export class Bird extends Mover {
  state: 'ground' | 'circle' | 'dive' | 'return' = 'ground';
  /** ความสูงเหนือพื้น */
  y = 0;
  exposure = 0;
  cool = 110;
  private t = 0;
  constructor() {
    super(...NEST);
  }
  private set(s: Bird['state']) {
    this.state = s;
    this.t = 0;
  }
  /** วัดเวลาที่ผู้เล่นอยู่กลางแจ้ง ก่อนโฉบจะมีเงาวนเตือนห้าวินาทีเสมอ */
  update(p: Player, night: number, sheltered: boolean, dt: number): 'shadow' | 'miss' | 'caught' | null {
    this.t += dt;
    this.cool -= dt;
    const covered = p.hidden || sheltered || p.airborne || p.z < channelZ(p.x),
      open = !covered && openness(p.x, p.z) < 0.45;
    if (this.state === 'ground') {
      this.y = Math.max(0, this.y - 12 * dt);
      this.exposure = clamp(this.exposure + (open ? dt * (p.birdEye ?? 1) : -dt), 0, 20);
      if (this.cool < 0 && this.exposure > 12 && night < 0.3) {
        this.set('circle');
        return 'shadow';
      }
      return null;
    }
    if (this.state === 'circle') {
      const a = this.t * 1.5,
        r = 20 - this.t;
      this.y += (14 - this.y) * (1 - Math.exp(-2 * dt));
      this.go(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 46, dt, 7, 0.5);
      if (this.t > 5) {
        if (covered) return this.leave('miss');
        this.set('dive');
      }
      return null;
    }
    if (this.state === 'dive') {
      this.y = Math.max(1, this.y - 21 * dt);
      this.go(p.x, p.z, 40, dt, 9, 0.8);
      if (covered) return this.leave('miss');
      if (this.y <= 2 && dist(this, p.x, p.z) < 5) return this.leave('caught');
      if (this.t > 2.5) return this.leave('miss');
      return null;
    }
    const far = dist(this, ...NEST);
    this.y += ((far > 14 ? 20 : 0) - this.y) * (1 - Math.exp(-1.6 * dt));
    if (this.go(...NEST, 30, dt, 4, 2)) this.set('ground');
    return null;
  }
  private leave(e: 'miss' | 'caught') {
    this.set('return');
    this.exposure = 0;
    this.cool = 170;
    return e;
  }
}

/* ---------- หนูหริ่ง: แลกลูกไม้กับทางลัด ---------- */
export class Mouse extends Mover {
  state: 'forage' | 'freeze' | 'bolt' | 'hidden' | 'friend' = 'forage';
  private t = 0;
  private spot: XZ = [HOLES.south[0] - 5, HOLES.south[1] + 3];
  constructor() {
    super(HOLES.south[0] - 5, HOLES.south[1] + 3);
  }
  feed() {
    this.state = 'friend';
    this.t = 0;
  }
  update(sig: Signals, p: Player, dt: number): 'startled' | null {
    this.t += dt;
    if (this.state === 'bolt') {
      if (this.go(...HOLES.south, 21, dt, 9, 1)) {
        this.state = 'hidden';
        this.t = 0;
      }
      return null;
    }
    if (this.state === 'hidden') {
      this.speed = 0;
      if (this.t > 7) this.state = 'forage';
      return null;
    }
    const d = dist(this, p.x, p.z);
    if (this.state !== 'friend') {
      if (sig.feel(this.x, this.z, 1.2).power > 0.3) {
        this.state = 'bolt';
        return 'startled';
      }
      if (d < 13) {
        this.state = 'freeze';
        this.face(p.x, p.z, dt, 2);
        return null;
      }
      this.state = 'forage';
    }
    if (this.t > 3.5) {
      this.t = 0;
      const a = Math.random() * 6.283,
        r = 2 + Math.random() * 5;
      this.spot = [HOLES.south[0] - 3 + Math.sin(a) * r, HOLES.south[1] + 2 + Math.cos(a) * r];
    }
    this.go(...this.spot, 6, dt, 5, 1);
    return null;
  }
}
