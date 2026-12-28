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

/* ---------- แมงมุมหมาป่า: ภัยกลางคืนฝั่งใต้ ---------- */
export class Spider extends Mover {
  state: 'den' | 'prowl' | 'hunt' | 'flee' = 'den';
  heard: XZ = [...SPIDER_DEN];
  private cool = 0;
  private lost = 0;
  private a = 0;
  constructor() {
    super(...SPIDER_DEN);
  }
  scare() {
    this.state = 'flee';
    this.lost = 7;
  }
  update(sig: Signals, p: Player, night: number, camp: XZ | null, dt: number): 'bite' | 'notice' | null {
    this.cool -= dt;
    this.lost -= dt;
    const d = dist(this, p.x, p.z);
    if (this.state === 'flee' || (night < 0.45 && this.state !== 'den')) {
      const back = this.go(...SPIDER_DEN, 10, dt, 6, 2);
      if (back) this.state = 'den';
      else if (this.lost < 0 && night >= 0.45) this.state = 'prowl';
      return null;
    }
    if (this.state === 'den') {
      this.speed = 0;
      if (night > 0.7 && this.lost < 0) this.state = 'prowl';
      return null;
    }
    const safe = p.airborne || p.z < channelZ(p.x) || (camp !== null && Math.hypot(p.x - camp[0], p.z - camp[1]) < 8);
    const { power, from } = sig.feel(this.x, this.z, 1.6);
    const noticed = !safe && ((power > 0.05 && from) || (d < 7 && !p.hidden));
    let out: 'notice' | null = null;
    if (noticed) {
      if (this.state === 'prowl') out = 'notice';
      this.state = 'hunt';
      this.lost = 5;
      this.heard = from ? [from.x, from.z] : [p.x, p.z];
    }
    if (this.state === 'prowl') {
      this.a += dt * 0.07;
      const x = -14 + Math.sin(this.a * 2.3) * 40,
        z = -14 + Math.cos(this.a * 1.7) * 18;
      this.go(x, z, 3.4, dt, 3, 1);
      return out;
    }
    if (this.lost < 0 || safe) {
      this.state = 'prowl';
      return out;
    }
    // แสงกันแมงมุมไว้ห่างๆ แต่ไม่ทำให้มันเลิกตาม
    const L = sig.light,
      hold = L ? 7.5 : 0;
    if (L && dist(this, L.x, L.z) < hold) this.go(this.x * 2 - L.x, this.z * 2 - L.z, 6, dt, 7, 0);
    else this.go(this.heard[0], this.heard[1], L ? 4 : 7.2, dt, 5, L ? hold + 1 : 1.5);
    if (!L && d < 3.6 && this.cool < 0) {
      this.cool = 1.8;
      return 'bite';
    }
    return out;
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
