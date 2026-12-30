import { isCave, resolveCave } from './cave';
import { ABYSS, MANGO, MANGO_R, isTree, resolveTree, treeGround } from './tree';
import { BRIDGE, MUSHROOMS, POT, ROCKS, WATER_Y, capRadius, capTop, fromPot, heightAt, toPot } from './terrain';

export interface Pushable {
  x: number;
  z: number;
  r: number;
  down: boolean;
}
export interface Body {
  x: number;
  y: number;
  z: number;
}

export type Surface = 'soil' | 'cap' | 'rock' | 'bridge' | 'bark' | 'leaf';
/** สิ่งที่ยืนหรือชนได้ในโลก */
export class World {
  bridgeOpen = false;
  shards: Pushable[] = [];
  /** สัตว์ที่ขวางทาง อัปเดตทุกเฟรม */
  movers: { x: number; z: number; r: number }[] = [];
  /** บนต้นมะม่วง: ใบอ่อนยังหุบปิดทาง และกำลังย่องจึงไม่ก้าวพ้นขอบ */
  tree = { veil: false, hold: false };

  /** ระดับพื้นสะพานมดที่ตำแหน่ง z */
  deck(z: number) {
    const t = (z - BRIDGE.z1) / (BRIDGE.z0 - BRIDGE.z1);
    return Math.max(WATER_Y + 1.35, heightAt(BRIDGE.x, BRIDGE.z1) * (1 - t) + heightAt(BRIDGE.x, BRIDGE.z0) * t + 0.25);
  }

  /** พื้นผิวสูงสุดที่เท้าระดับ y ยืนได้ และชนิดของมัน */
  ground(x: number, z: number, y: number): { y: number; kind: Surface; main?: boolean } {
    if (isTree(x)) {
      const l = treeGround(x, z, y);
      return l ? { y: l.y, kind: l.leaf ? 'leaf' : 'bark', main: l.main } : { y: ABYSS, kind: 'soil' };
    }
    let best: { y: number; kind: Surface } = { y: heightAt(x, z), kind: 'soil' };
    if (isCave(x)) return best;
    if (this.bridgeOpen && Math.abs(x - BRIDGE.x) < BRIDGE.half && z < BRIDGE.z0 && z > BRIDGE.z1) {
      const top = this.deck(z);
      if (top > best.y) best = { y: top, kind: 'bridge' };
    }
    for (const m of MUSHROOMS) {
      const d = Math.hypot(x - m.x, z - m.z),
        r = capRadius(m);
      if (d > r) continue;
      const top = capTop(m) - (d / r) ** 2 * 0.75 * m.s * m.h;
      if (top <= y + 0.8 && top > best.y) best = { y: top, kind: 'cap' };
    }
    for (const k of ROCKS) {
      const d = Math.hypot(x - k.x, z - k.z);
      if (d > k.r) continue;
      const top = k.top - (d / k.r) ** 2 * k.r * 0.35;
      if (top <= y + 0.8 && top > best.y) best = { y: top, kind: 'rock' };
    }
    return best;
  }

  /** ดันตัวผู้เล่นออกจากสิ่งกีดขวาง */
  resolve(p: Body, prev: { x: number; z: number }) {
    if (isCave(p.x)) return resolveCave(p);
    if (isTree(p.x)) {
      for (const m of this.movers) shove(p, m);
      return resolveTree(p, prev, this.tree);
    }
    const push = (x: number, z: number, r: number) => {
      const a = p.x - x,
        b = p.z - z,
        l = Math.hypot(a, b) || 0.01;
      if (l < r) {
        p.x = x + (a / l) * r;
        p.z = z + (b / l) * r;
      }
    };
    push(...MANGO, MANGO_R);
    for (const m of MUSHROOMS) if (p.y < capTop(m) - m.s) push(m.x, m.z, 0.2 * m.s + 0.3);
    for (const k of ROCKS) if (p.y < k.top - 0.75) push(k.x, k.z, k.r + 0.25);
    for (const s of this.shards) if (!s.down && p.y < heightAt(s.x, s.z) + 8) push(s.x, s.z, s.r + 0.35);
    for (const m of this.movers) if (p.y < heightAt(m.x, m.z) + m.r * 1.6) push(m.x, m.z, m.r);
    this.potWalls(p, prev);
  }

  /** ผนังกระถาง: เข้าออกได้ทางปาก และทางรอยแตกด้านบนเมื่อบินอยู่ */
  private potWalls(p: Body, prev: { x: number; z: number }) {
    const a = toPot(p.x, p.z),
      b = toPot(prev.x, prev.z),
      dy = p.y - (heightAt(p.x, p.z) + POT.axisY);
    if (a.u < -3 || a.u > POT.length || Math.abs(a.v) > 18 || dy > 13) return;
    const radius = 13.6,
      half = Math.sqrt(Math.max(1, radius * radius - Math.min(dy, 0) ** 2)) - 1;
    const inside = Math.abs(b.v) < half + 0.5 && b.u > 0.5;
    let { u, v } = a;
    if (inside) {
      v = Math.max(-half, Math.min(half, v));
      u = Math.max(2.4, u);
    } else if (Math.abs(v) < half + 2.4 && dy < 11) {
      if (b.u >= POT.length) return;
      if (b.u < 0.5) u = Math.min(u, -1.5);
      else v = Math.sign(b.v || 1) * (half + 2.4);
    } else return;
    [p.x, p.z] = fromPot(u, v);
  }
}

const shove = (p: Body, m: { x: number; z: number; r: number }) => {
  const a = p.x - m.x,
    b = p.z - m.z,
    l = Math.hypot(a, b) || 0.01;
  if (l < m.r && p.y < heightAt(m.x, m.z) + m.r * 1.6) {
    p.x = m.x + (a / l) * m.r;
    p.z = m.z + (b / l) * m.r;
  }
};
export const insidePot = (x: number, z: number) => {
  const { u, v } = toPot(x, z);
  return u > 0 && u < POT.length && Math.abs(v) < 12;
};
