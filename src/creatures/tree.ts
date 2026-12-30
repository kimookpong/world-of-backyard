/** สมองของสัตว์บนต้นมะม่วง: ตะขาบในโพรงไม้ ตั๊กแตนตำข้าวผู้เฝ้ายอด และมะม่วงที่ถ่วงกิ่ง */
import { FRUITS, LIFT, STALK_HP, VEIL, plaza, sag } from '../world/tree';
import { clamp, type XZ } from '../world/noise';
import type { Light, Signals } from '../game/signals';
import { Foe, type Player, type Struck } from './brains';

const dist = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);

/* ---------- มะม่วงสุกสามลูก ---------- */
export class Fruits {
  hp = FRUITS.map(() => STALK_HP);
  /** เพิ่งโดน ใช้กับภาพ */
  shake = FRUITS.map(() => 0);
  get left() {
    return this.hp.filter((h) => h > 0).length;
  }
  load(cut: number[]) {
    this.hp = FRUITS.map((_, i) => (cut.includes(i) ? 0 : STALK_HP));
    sag.lift = this.goal;
  }
  private get goal() {
    return (LIFT * (FRUITS.length - this.left)) / FRUITS.length;
  }
  /** จิ้มหรือปาโดนขั้ว คืนลูกที่หลุด, 'hit' เมื่อยังไม่หลุด หรือ null เมื่อไม่โดนอะไร */
  hit(x: number, z: number, reach: number, power: number): number | 'hit' | null {
    let best = -1,
      bd = reach;
    FRUITS.forEach((f, i) => {
      const d = Math.hypot(f.x - x, f.z - z);
      if (this.hp[i] > 0 && d < bd) [best, bd] = [i, d];
    });
    if (best < 0) return null;
    this.shake[best] = 1;
    this.hp[best] = Math.max(0, this.hp[best] - power);
    return this.hp[best] === 0 ? best : 'hit';
  }
  /** กิ่งค่อยๆ ดีดกลับ */
  update(dt: number) {
    sag.lift += (this.goal - sag.lift) * (1 - Math.exp(-2.6 * dt));
    this.shake = this.shake.map((s) => Math.max(0, s - dt * 2));
  }
}

/* ---------- ตะขาบ: เกือบตาบอด ฟังแรงสั่น ต้องตีหัว ---------- */
export const PEDE = { windup: 0.85, lunge: 0.36, speed: 25, open: 1.35, stagger: 1.9, bite: 13, segments: 17, gap: 1.05 };
export type PedeState = 'sleep' | 'listen' | 'hunt' | 'circle' | 'windup' | 'lunge' | 'recover' | 'stagger' | 'leave' | 'gone';
const HOLE = plaza('hollow');
const COIL: XZ = [HOLE.x + 2, HOLE.z - 1];
export class Centipede extends Foe {
  readonly r = 1.6;
  readonly max = 110;
  morale = 110;
  state: PedeState = 'sleep';
  heard: XZ = [...COIL];
  /** ทางที่หัวเดินผ่าน ลำตัวตามรอยนี้ */
  trail: XZ[] = [];
  private span = 1;
  private wait = 0;
  private side = 1;
  private quiet = 0;
  private foiled = false;
  private a = 0;
  constructor() {
    super(...COIL);
    this.curl();
  }
  /** ขดเป็นก้นหอยตอนหลับ */
  private curl() {
    [this.x, this.z] = [COIL[0], COIL[1] + 5.4];
    this.yaw = Math.PI / 2;
    this.trail = Array.from({ length: PEDE.segments * 4 }, (_, i) => {
      const a = i * 0.26 * (1 + i * 0.006),
        r = 5.4 - i * 0.052;
      return [COIL[0] - Math.sin(a) * r, COIL[1] + Math.cos(a) * r];
    });
  }
  get engaged() {
    return ['circle', 'windup', 'lunge', 'recover', 'stagger'].includes(this.state);
  }
  get open() {
    return this.state === 'recover' || this.state === 'stagger' || this.state === 'sleep';
  }
  get windup() {
    return this.state === 'windup' ? Math.min(1, this.t / this.span) : 0;
  }
  get awake() {
    return !['sleep', 'leave', 'gone'].includes(this.state);
  }
  private set(s: PedeState) {
    this.state = s;
    this.t = 0;
  }
  /** ตำแหน่งปล้องที่ i ตามรอยหัว */
  segment(i: number): XZ {
    const want = (i + 1) * PEDE.gap;
    let far = 0,
      p: XZ = [this.x, this.z];
    for (const q of this.trail) {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (far + l >= want && l > 1e-6) {
        const k = (want - far) / l;
        return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
      }
      far += l;
      p = q;
    }
    return p;
  }
  /** จิ้มโดนลำตัวแทนหัว */
  onBody(x: number, z: number, reach: number) {
    for (let i = 2; i < PEDE.segments; i++) {
      const s = this.segment(i);
      if (Math.hypot(s[0] - x, s[1] - z) < reach) return true;
    }
    return false;
  }
  private follow() {
    const h = this.trail[0];
    if (h && Math.hypot(h[0] - this.x, h[1] - this.z) < 0.3) return;
    this.trail.unshift([this.x, this.z]);
    if (this.trail.length > 90) this.trail.pop();
  }
  private pen() {
    const d = dist(this, HOLE.x, HOLE.z),
      R = HOLE.r - 1.6;
    if (d > R) {
      this.x = HOLE.x + ((this.x - HOLE.x) / d) * R;
      this.z = HOLE.z + ((this.z - HOLE.z) / d) * R;
    }
  }
  struck(power: number, heavy: boolean, px: number, pz: number): Struck {
    const open = this.open;
    this.morale -= power * (open ? 1 : heavy ? 0.4 : 0.22);
    this.quiet = 0;
    this.heard = [px, pz];
    if (this.morale <= 0) {
      this.set('leave');
      return 'beaten';
    }
    if (heavy) this.push(px, pz, 1.2);
    if (!this.engaged) this.circle();
    return open ? 'hit' : 'glance';
  }
  bounce() {
    this.foiled = true;
  }
  parried(power: number, px: number, pz: number): Struck {
    this.set('stagger');
    const r = this.struck(power, true, px, pz);
    if (r !== 'beaten') this.set('stagger');
    return r;
  }
  /** กลับไปขดหลับเหมือนเดิม */
  calm() {
    if (this.state === 'gone') return;
    this.morale = this.max;
    this.set('sleep');
    this.curl();
  }
  update(sig: Signals, p: Player, dt: number): 'bite' | 'notice' | 'windup' | 'gone' | null {
    this.t += dt;
    if (this.state === 'gone') return null;
    if (this.state === 'leave') {
      // มุดลงซอกเปลือกไม้ข้างลำต้น
      this.go(HOLE.x - 2, HOLE.z + HOLE.r - 1.5, 13, dt, 6, 1);
      this.follow();
      if (this.t > 3.2) {
        this.set('gone');
        return 'gone';
      }
      return null;
    }
    const d = dist(this, p.x, p.z),
      inside = Math.hypot(p.x - HOLE.x, p.z - HOLE.z) < HOLE.r + 1.5 && !p.airborne,
      { power, from } = sig.feel(this.x, this.z, this.state === 'sleep' ? 1.15 : 1.9);
    this.quiet += dt;
    if (power > 0.06 && from) {
      this.heard = [from.x, from.z];
      this.quiet = 0;
      if (this.state === 'sleep') {
        this.set('listen');
        return 'notice';
      }
    }
    switch (this.state) {
      case 'sleep':
        this.speed = 0;
        return null;
      case 'listen':
        this.face(...this.heard, dt, 3);
        if (this.t > 1.1) this.set('hunt');
        return null;
      case 'hunt': {
        // แตะตัวแล้วรู้ทันที แม้ย่องอยู่
        if (inside && d < (p.sneaking ? 3 : 6.5)) {
          this.circle();
          return null;
        }
        this.go(...this.heard, 6.2, dt, 4.5, 1.5);
        this.pen();
        this.follow();
        if (this.quiet > 6) this.calm();
        return null;
      }
      case 'lunge':
        this.dash(PEDE.speed, dt);
        this.pen();
        this.follow();
        if (!this.landed && d < 2.7) {
          this.landed = true;
          return p.airborne ? null : 'bite';
        }
        if (this.t > PEDE.lunge) this.foiled || !this.landed ? this.set('recover') : this.circle();
        return null;
      case 'recover':
      case 'stagger':
        this.speed *= Math.exp(-9 * dt);
        if (this.t > (this.state === 'recover' ? PEDE.open : PEDE.stagger)) this.circle();
        return null;
      case 'windup': {
        this.speed *= Math.exp(-9 * dt);
        const left = this.span - this.t;
        if (left > 0.18) this.face(p.x, p.z, dt, 4.5);
        if (left <= 0) {
          this.aim = this.yaw;
          this.landed = this.foiled = false;
          this.set('lunge');
        }
        return null;
      }
    }
    // circle: วิ่งวนล้อมเรา ลำตัวจึงกลายเป็นวง
    if (!inside) {
      this.heard = [p.x, p.z];
      this.set('hunt');
      return null;
    }
    this.a += this.side * dt * 1.25;
    const x = p.x + Math.sin(this.a) * 6,
      z = p.z + Math.cos(this.a) * 6;
    this.go(x, z, 9.5, dt, 6, 0.6);
    this.pen();
    this.follow();
    if (this.t > this.wait && d < 9) {
      this.set('windup');
      this.span = PEDE.windup * (p.ease ?? 1) * (dazzled(sig.light, this) ? 1.35 : 1);
      return 'windup';
    }
    return null;
  }
  private circle() {
    this.set('circle');
    this.side = this.beat(-1, 1) > 0 ? 1 : -1;
    this.wait = this.beat(1.1, 1.9);
    this.a = Math.atan2(this.x - this.heard[0], this.z - this.heard[1]);
  }
}
const dazzled = (l: Light | null, b: { x: number; z: number }) => l !== null && Math.hypot(l.x - b.x, l.z - b.z) < l.r + 3;

/* ---------- ตั๊กแตนตำข้าว: เห็นเฉพาะสิ่งที่ขยับ ---------- */
export const MANTIS = {
  windup: 0.78,
  slash: 0.2,
  gap: 0.46,
  open: 1.35,
  stagger: 1.9,
  cut: 9,
  slam: 13,
  /** ยืนนิ่งนานเท่านี้ มันจะยอมรับโดยไม่ต้องสู้ */
  calm: 9,
  crouch: 0.85,
  air: 0.5,
};
export type MantisState =
  | 'pray'
  | 'greet'
  | 'watch'
  | 'circle'
  | 'windup'
  | 'slash'
  | 'gap'
  | 'recover'
  | 'stagger'
  | 'crouch'
  | 'leap'
  | 'bow'
  | 'friend';
export type MantisEvent = 'greet' | 'feint' | 'rouse' | 'windup' | 'swing' | 'slash' | 'slam' | 'respect';
const YARD = plaza('arena');
const POST: XZ = [YARD.x + 9, YARD.z - 3];
export class Mantis extends Foe {
  readonly r = 2.3;
  readonly max = 170;
  morale = 170;
  state: MantisState = 'pray';
  /** ความนิ่งของเราที่มันเห็น 0..1 */
  still = 0;
  /** ความสูงตอนกระโดด */
  y = 0;
  /** แขนข้างที่กำลังฟัน */
  arm: 1 | -1 = 1;
  greeted = false;
  private stir = 0;
  private feints = 0;
  private span = 1;
  private wait = 0;
  private side = 1;
  private cuts = 0;
  private foiled = false;
  private touched = false;
  /** ท่านี้ถูกหลบหรือกันไว้ */
  private missed = false;
  /** ชุดนี้ฟันโดนเราไปแล้ว จึงไม่เสียหลัก แม้ดาบต่อมาจะพลาด */
  private scored = false;
  private leapt = 0;
  private from: XZ = [...POST];
  private to: XZ = [...POST];
  constructor() {
    super(...POST);
    this.yaw = Math.atan2(YARD.x - 14 - POST[0], YARD.z + 8 - POST[1]);
  }
  get engaged() {
    return ['circle', 'windup', 'slash', 'gap', 'recover', 'stagger', 'crouch', 'leap'].includes(this.state);
  }
  get open() {
    return this.state === 'recover' || this.state === 'stagger';
  }
  get windup() {
    return this.state === 'windup' || this.state === 'crouch' ? Math.min(1, this.t / this.span) : 0;
  }
  /** ความคืบหน้าของท่าปัจจุบัน ใช้กับภาพ */
  get u() {
    const s = this.state;
    return s === 'slash'
      ? this.t / MANTIS.slash
      : s === 'gap'
        ? this.t / MANTIS.gap
        : s === 'leap'
          ? this.t / MANTIS.air
          : this.t;
  }
  /** ยอมให้ผ่านแล้ว */
  yield() {
    this.set('friend');
    [this.x, this.z] = [VEIL[0] - 9, VEIL[1] + 9];
  }
  private set(s: MantisState) {
    this.state = s;
    this.t = 0;
  }
  /** แพ้หรือถอยออกไป: กลับไปยืนที่เดิม */
  reset() {
    if (this.state === 'friend' || this.state === 'bow') return;
    this.morale = this.max;
    this.still = this.stir = this.feints = this.y = 0;
    [this.x, this.z] = POST;
    this.set(this.greeted ? 'watch' : 'pray');
  }
  struck(power: number, heavy: boolean, px: number, pz: number): Struck {
    if (this.state === 'bow' || this.state === 'friend') return 'glance';
    const open = this.open;
    this.greeted = true;
    this.morale -= power * (open ? 1 : heavy ? 0.3 : 0.12);
    if (this.morale <= 0) {
      this.y = 0;
      this.set('bow');
      return 'beaten';
    }
    if (heavy && open) this.push(px, pz, 1);
    if (!this.engaged) this.circle();
    return open ? 'hit' : 'glance';
  }
  bounce(_x: number, _z: number, blocked: boolean) {
    this.foiled = this.missed = true;
    if (this.state === 'recover') this.scored = false;
    if (blocked) this.touched = true;
  }
  parried(power: number, px: number, pz: number): Struck {
    this.y = 0;
    this.set('stagger');
    const r = this.struck(power, true, px, pz);
    if (r !== 'beaten') this.set('stagger');
    return r;
  }
  private pen() {
    const d = dist(this, YARD.x, YARD.z),
      R = YARD.r - 2.6;
    if (d > R) {
      this.x = YARD.x + ((this.x - YARD.x) / d) * R;
      this.z = YARD.z + ((this.z - YARD.z) / d) * R;
    }
  }
  update(p: Player, dt: number): MantisEvent | null {
    this.t += dt;
    const d = dist(this, p.x, p.z),
      away = Math.hypot(p.x - YARD.x, p.z - YARD.z),
      here = away < YARD.r + 1 && Math.abs(p.y - YARD.y) < 6;
    switch (this.state) {
      case 'friend':
        this.speed = 0;
        this.face(p.x, p.z, dt, 1.2);
        return null;
      case 'bow':
        this.speed = 0;
        this.face(p.x, p.z, dt, 4);
        if (this.t > 2.6) this.set('friend');
        return null;
      case 'pray':
        this.speed = 0;
        if (!here || away > YARD.r - 2.5) return null;
        this.greeted = true;
        this.set('greet');
        return 'greet';
      case 'greet':
        this.face(p.x, p.z, dt, 2);
        if (this.t > 0.6) this.set('watch');
        return null;
    }
    if (!here && (away > YARD.r + 9 || p.y < YARD.y - 12)) {
      if (this.engaged || this.still > 0) this.reset();
      return null;
    }
    if (this.state === 'watch') {
      this.face(p.x, p.z, dt, 2.4);
      // ใบอ่อนไหวตามลม มันโยกตาม แล้วเขยิบเข้ามาดู
      if (d > 5.2) this.go(p.x, p.z, 1.6, dt, 2, 5);
      this.pen();
      if (!here) {
        this.still = Math.max(0, this.still - dt * 0.2);
        return null;
      }
      const moving = p.speed > 0.5;
      this.stir = moving ? this.stir + dt * (p.sneaking ? 0.3 : p.speed > 6 ? 2 : 0.8) : Math.max(0, this.stir - dt * 0.6);
      this.still = clamp(this.still + (moving ? -dt * 0.35 : dt / MANTIS.calm), 0, 1);
      if (this.stir > 1.6) {
        this.circle();
        return 'rouse';
      }
      if (this.still >= 1) {
        this.set('bow');
        return 'respect';
      }
      if (this.still > [0.34, 0.68, 9][this.feints]) {
        this.feints++;
        return 'feint';
      }
      return null;
    }
    const wild = this.morale < this.max * 0.55;
    // ทุบโดนเต็มๆ ลุกขึ้นตั้งหลักได้ทันที
    if (this.state === 'recover' && this.scored) this.circle();
    switch (this.state) {
      case 'windup': {
        this.speed *= Math.exp(-8 * dt);
        const left = this.span - this.t;
        if (left > 0.14) this.face(p.x, p.z, dt, 6);
        if (left <= 0) return this.swing();
        return null;
      }
      case 'slash':
        this.dash(d > 2.8 ? 15 : 3, dt);
        this.pen();
        if (!this.landed && this.t > MANTIS.slash * 0.45 && d < 4.6) {
          this.landed = true;
          return 'slash';
        }
        if (this.t > MANTIS.slash) {
          if (!this.landed) this.foiled = true;
          else if (!this.missed) this.scored = true;
          this.cuts--;
          this.set(this.cuts > 0 ? 'gap' : 'recover');
          if (this.cuts <= 0 && (!this.foiled || this.scored)) this.circle();
        }
        return null;
      case 'gap':
        this.speed *= Math.exp(-8 * dt);
        this.face(p.x, p.z, dt, 5);
        if (this.t > MANTIS.gap * (p.ease ?? 1)) return this.swing();
        return null;
      case 'recover':
      case 'stagger':
        this.speed *= Math.exp(-9 * dt);
        if (this.t > (this.state === 'recover' ? MANTIS.open + (this.touched ? 0.3 : 0) : MANTIS.stagger)) this.circle();
        return null;
      case 'crouch':
        this.speed = 0;
        this.face(p.x, p.z, dt, 5);
        if (this.t > this.span) {
          this.from = [this.x, this.z];
          const k = Math.max(0, d - 1.4) / (d || 1);
          this.to = [this.x + (p.x - this.x) * k, this.z + (p.z - this.z) * k];
          this.set('leap');
        }
        return null;
      case 'leap': {
        const k = Math.min(1, this.t / MANTIS.air);
        this.x = this.from[0] + (this.to[0] - this.from[0]) * k;
        this.z = this.from[1] + (this.to[1] - this.from[1]) * k;
        this.y = Math.sin(k * Math.PI) * 5.5;
        this.pen();
        if (k >= 1) {
          this.y = 0;
          this.foiled = true;
          this.set('recover');
          this.scored = dist(this, p.x, p.z) < 4.4;
          return this.scored ? 'slam' : 'swing';
        }
        return null;
      }
    }
    // circle: ก้าวข้างโยกตัว หาจังหวะ
    this.face(p.x, p.z, dt, 5);
    const back = Math.atan2(this.x - p.x, this.z - p.z),
      gap = 6.2 - d;
    this.strafe(back + this.side * (gap > 0 ? 1.2 : 1.95), Math.min(6, 2.4 + Math.abs(gap) * 1.5), dt);
    this.pen();
    if (this.t > this.wait && d < 9) {
      this.leapt++;
      if (wild && this.leapt % 3 === 0) {
        this.set('crouch');
        this.span = MANTIS.crouch * (p.ease ?? 1);
      } else {
        this.set('windup');
        this.span = MANTIS.windup * (p.ease ?? 1);
        this.cuts = wild ? 3 : 2;
        this.foiled = this.touched = this.scored = false;
      }
      return 'windup';
    }
    return null;
  }
  private swing(): 'swing' {
    this.aim = this.yaw;
    this.landed = this.missed = false;
    this.arm = this.arm === 1 ? -1 : 1;
    this.set('slash');
    return 'swing';
  }
  private circle() {
    this.set('circle');
    this.side = this.beat(-1, 1) > 0 ? 1 : -1;
    this.wait = this.beat(0.7, 1.3);
  }
}
