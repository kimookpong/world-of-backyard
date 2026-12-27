/** สัญญาณสามอย่างที่สัตว์ทุกตัวรับรู้ด้วยกฎเดียวกัน: กลิ่น แสง และแรงสั่น */
export interface Dot {
  id: number;
  x: number;
  z: number;
  age: number;
}
export interface Shake {
  x: number;
  z: number;
  r: number;
}
export interface Light {
  x: number;
  z: number;
  r: number;
  beam: boolean;
}

export const SCENT_GAP = 0.9,
  SCENT_LIFE = 260,
  SCENT_MAX = 160,
  NECTAR_FULL = 80,
  CHAIN = 3.2;

export class Signals {
  dots: Dot[] = [];
  /** แรงสั่นที่เกิดในเฟรมนี้ */
  shakes: Shake[] = [];
  light: Light | null = null;
  private next = 1;

  /** ป้ายกลิ่นตามทาง คืน true เมื่อวางหยดใหม่ */
  smear(x: number, z: number): boolean {
    const last = this.dots.at(-1);
    if (last && Math.hypot(last.x - x, last.z - z) < SCENT_GAP) return false;
    if (last && Math.hypot(last.x - x, last.z - z) > CHAIN) this.next += 5; // เส้นใหม่ ไม่ต่อกับเส้นเดิม
    this.dots.push({ id: this.next++, x, z, age: 0 });
    if (this.dots.length > SCENT_MAX) this.dots.shift();
    return true;
  }
  shake(x: number, z: number, r: number) {
    if (r > 0) this.shakes.push({ x, z, r });
  }
  /** ความแรงของแรงสั่นที่จุดหนึ่ง 0..1 พร้อมที่มา */
  feel(x: number, z: number, sense = 1): { power: number; from: Shake | null } {
    let power = 0,
      from: Shake | null = null;
    for (const s of this.shakes) {
      const p = 1 - Math.hypot(s.x - x, s.z - z) / (s.r * sense);
      if (p > power) [power, from] = [p, s];
    }
    return { power, from };
  }
  tick(dt: number) {
    for (const d of this.dots) d.age += dt;
    while (this.dots.length && this.dots[0].age > SCENT_LIFE) this.dots.shift();
  }
  endFrame() {
    this.shakes.length = 0;
  }
}

/** ผู้ตามกลิ่น: จับเส้นที่ใกล้ที่สุด แล้วเดินไปทางปลายที่ไกลกว่า */
export class Tracker {
  at = -1;
  dir: 1 | -1 = 1;
  /** หยดที่เดินผ่านแล้ว ไม่ย้อนกลับไปตามอีก */
  private seen = new Set<number>();
  private step(dots: Dot[], i: number, dir: 1 | -1) {
    const a = dots[i],
      b = dots[i + dir];
    return a && b && Math.abs(b.id - a.id) === 1 ? i + dir : -1;
  }
  private count(dots: Dot[], i: number, dir: 1 | -1) {
    let n = 0;
    while ((i = this.step(dots, i, dir)) >= 0) n++;
    return n;
  }
  join(dots: Dot[], x: number, z: number, sense: number): boolean {
    let best = -1,
      bd = sense;
    dots.forEach((d, i) => {
      const l = Math.hypot(d.x - x, d.z - z);
      if (l < bd && !this.seen.has(d.id)) [best, bd] = [i, l];
    });
    if (best < 0) return false;
    const fwd = this.count(dots, best, 1),
      back = this.count(dots, best, -1);
    if (Math.max(fwd, back) < 2) return false;
    this.dir = fwd >= back ? 1 : -1;
    this.at = dots[best].id;
    return true;
  }
  /** จุดถัดไปที่ต้องเดินไป หรือ null เมื่อสุดเส้น */
  target(dots: Dot[], x: number, z: number, reach = 0.8): Dot | null {
    let i = dots.findIndex((d) => d.id === this.at);
    if (i < 0) return this.stop();
    while (Math.hypot(dots[i].x - x, dots[i].z - z) < reach) {
      this.seen.add(dots[i].id);
      const n = this.step(dots, i, this.dir);
      if (n < 0) return this.stop();
      i = n;
    }
    this.at = dots[i].id;
    return dots[i];
  }
  private stop() {
    this.at = -1;
    return null;
  }
}
