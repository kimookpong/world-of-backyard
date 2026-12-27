/** สมองของสัตว์ในรังมด ใช้สัญญาณสามอย่างชุดเดียวกับในสวน */
import { BUDS, PITS, PORTER_GOAL, PORTER_HOME, resolveCave, type Pit } from '../world/cave';
import type { XZ } from '../world/noise';
import { Tracker, type Light, type Signals } from '../game/signals';
import { Mover, type Player } from './brains';

const dist = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);

/** กลิ่นรังที่ติดตัวเรา: วิ่งแล้วเหงื่อออก กลิ่นจางเร็ว */
export const CLOAK_FULL = 100;
export const fadeCloak = (left: number, exert: number, dt: number) => Math.max(0, left - dt * (exert > 0 ? 2 : 0.7));

/* ---------- มดขนน้ำผึ้ง: รอเส้นกลิ่นไปหาราชินี ---------- */
export class Porters extends Mover {
  state: 'wait' | 'follow' | 'done' = 'wait';
  track = new Tracker();
  constructor() {
    super(...PORTER_HOME);
  }
  update(sig: Signals, dt: number): 'follow' | 'done' | null {
    if (this.state === 'done') return null;
    if (dist(this, ...PORTER_GOAL) < 6) {
      this.state = 'done';
      return 'done';
    }
    if (this.state === 'wait') {
      this.speed = 0;
      if (!this.track.join(sig.dots, this.x, this.z, 6)) return null;
      this.state = 'follow';
      return 'follow';
    }
    const t = this.track.target(sig.dots, this.x, this.z);
    if (t) this.go(t.x, t.z, 4.6, dt, 8, 0.3);
    else this.state = 'wait';
    return null;
  }
}

/* ---------- มดยาม: จำกันด้วยกลิ่น ไม่ใช่ด้วยตา ---------- */
export class Guard extends Mover {
  state: 'patrol' | 'check' | 'chase' = 'patrol';
  doubt = 0;
  private i = 0;
  constructor(public path: XZ[]) {
    super(...path[0]);
  }
  reset() {
    this.state = 'patrol';
    this.doubt = 0;
  }
  /** patience = วินาทีที่ยอมดมก่อนไล่ */
  update(p: Player, cloaked: boolean, patience: number, dt: number): 'alert' | 'caught' | null {
    const d = dist(this, p.x, p.z);
    if (cloaked || p.hidden) {
      this.doubt = Math.max(0, this.doubt - dt);
      if (this.state !== 'patrol' && this.doubt < 0.5) this.state = 'patrol';
    }
    if (this.state === 'patrol') {
      if (!cloaked && !p.hidden && d < 9) {
        this.state = 'check';
        return 'alert';
      }
      if (this.go(...this.path[this.i], 3, dt, 3, 1)) this.i = (this.i + 1) % this.path.length;
      return null;
    }
    if (this.state === 'check') {
      this.face(p.x, p.z, dt, 5);
      this.doubt += dt / patience;
      if (d > 13) this.reset();
      else if (this.doubt >= 1) this.state = 'chase';
      return null;
    }
    this.go(p.x, p.z, 7.4, dt, 7, 0.5);
    resolveCave(this);
    if (Math.min(...this.path.map((q) => dist(this, ...q))) > 20 || d > 18) this.reset();
    return d < 2.6 ? 'caught' : null;
  }
}

/* ---------- แมลงช้าง: ฟังแรงสั่นที่ขอบหลุม ---------- */
export class Antlion {
  state: 'sleep' | 'awake' | 'busy' = 'sleep';
  t = 0;
  constructor(public pit: Pit) {}
  update(sig: Signals, p: Player, dt: number): 'awake' | 'fed' | 'bite' | null {
    this.t -= dt;
    if (this.state !== 'sleep' && this.t <= 0) this.state = 'sleep';
    const { x, z, r } = this.pit;
    if (this.state !== 'busy')
      for (const s of sig.shakes) {
        const d = Math.hypot(s.x - x, s.z - z);
        if (s.r > 20) {
          // กรวดที่ตกลงในหลุม: งับไปแล้วเคี้ยวอยู่พักใหญ่
          if (d > r + 0.6) continue;
          this.state = 'busy';
          this.t = 11;
          return 'fed';
        }
        if (d < r + Math.min(4, s.r * 0.3)) {
          const was = this.state;
          this.state = 'awake';
          this.t = 3;
          if (was === 'sleep') return 'awake';
        }
      }
    if (this.state === 'awake' && !p.airborne && Math.hypot(p.x - x, p.z - z) < 1.5) {
      this.state = 'busy';
      this.t = 5;
      return 'bite';
    }
    return null;
  }
  /** ความเร็วที่ทรายไหลพาเราลงก้นหลุม */
  pull(p: { x: number; z: number }, sneaking: boolean): XZ {
    const dx = this.pit.x - p.x,
      dz = this.pit.z - p.z,
      d = Math.hypot(dx, dz);
    if (d > this.pit.r || d < 0.2) return [0, 0];
    const v = this.state === 'awake' ? 4.2 : sneaking ? 0.5 : 1.6;
    return [(dx / d) * v, (dz / d) * v];
  }
}
export const antlions = () => PITS.map((p) => new Antlion(p));

/* ---------- สวนเห็ด: ต้องสว่างพร้อมกันสามดอก ---------- */
export const BLOOM_TIME = 30;
export class Garden {
  charge = BUDS.map(() => 0);
  open = BUDS.map(() => 0);
  done = false;
  finish() {
    this.done = true;
    this.charge.fill(1);
  }
  update(light: Light | null, dt: number): 'bud' | 'bloom' | null {
    if (this.done) return null;
    let ev: 'bud' | null = null;
    BUDS.forEach(([x, z], i) => {
      const lit = light && Math.hypot(light.x - x, light.z - z) < (light.beam ? light.r + 0.5 : 5);
      this.open[i] = Math.max(0, this.open[i] - dt);
      this.charge[i] = clamp01(this.charge[i] + dt * (lit ? 1 / 1.6 : this.open[i] > 0 ? 0 : -0.35));
      if (this.charge[i] >= 1) {
        if (this.open[i] === 0) ev = 'bud';
        if (lit || this.open[i] === 0) this.open[i] = BLOOM_TIME;
      }
      if (this.open[i] === 0 && this.charge[i] >= 1) this.charge[i] = 0.99;
    });
    if (this.open.every((o) => o > 0)) {
      this.finish();
      return 'bloom';
    }
    return ev;
  }
}
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
