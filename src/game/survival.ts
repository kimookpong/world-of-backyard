/** ระบบเอาตัวรอด: ค่าร่างกาย กลางวันกลางคืน เป้ และการประดิษฐ์ (ไม่พึ่งภาพ จึงทดสอบได้) */
import { clamp, sstep, type Material, type NodeKind } from '../world/terrain';

/* ---------- เวลา ---------- */
export const DAY = 600; // วินาทีต่อหนึ่งวันเต็ม
/** ความมืด 0..1 จากเวลา 0..1 (0 = เช้า, 0.6 = พลบค่ำ, 0.93 = รุ่งสาง) */
export const nightness = (clock: number) => sstep(clock, 0.56, 0.64) * (1 - sstep(clock, 0.92, 0.99));
export const DAWN = 0.0;

/* ---------- ร่างกาย ---------- */
export interface Body {
  hp: number;
  food: number;
  water: number;
  warm: number;
  stamina: number;
}
export const freshBody = (): Body => ({ hp: 100, food: 72, water: 68, warm: 100, stamina: 100 });

export interface Exposure {
  night: number;
  sheltered: boolean;
  lantern: boolean;
  wet: boolean;
  exert: number;
  /** ตัวคูณจากชุด: หนาวเร็วแค่ไหน และวิ่งเปลืองแรงแค่ไหน */
  cold?: number;
  tire?: number;
  /** เพิ่งออกท่าต่อสู้ แรงยังไม่ฟื้น */
  winded?: boolean;
}
/** หนึ่งก้าวเวลา: คืนรายการสิ่งที่กำลังทำร้ายเรา */
export function tickBody(b: Body, e: Exposure, dt: number): ('food' | 'water' | 'warm')[] {
  const work = 1 + e.exert * 0.6;
  b.food = Math.max(0, b.food - (dt * 100 * work) / 620);
  b.water = Math.max(0, b.water - (dt * 100 * work) / 460);
  const chill = e.sheltered ? 0 : (e.night * (e.lantern ? 0.3 : 0.62) + (e.wet ? 0.7 : 0)) * (e.cold ?? 1);
  const heat = e.sheltered ? 7 : (1 - e.night) * 2.4 * (e.wet ? 0 : 1);
  b.warm = clamp(b.warm + (heat - chill) * dt, 0, 100);
  const bad = (['food', 'water', 'warm'] as const).filter((k) => b[k] <= 0);
  if (bad.length) b.hp = Math.max(0, b.hp - bad.length * 1.1 * dt);
  // เลือดหมดแล้วต้องหมดสติ ห้ามฟื้นเองก่อนเกมตรวจ
  else if (b.hp > 0 && b.food > 35 && b.water > 35 && b.warm > 35) b.hp = Math.min(100, b.hp + (e.sheltered ? 3 : 0.9) * dt);
  const cap = 40 + 0.3 * (b.food + b.water);
  b.stamina = clamp(b.stamina + (e.exert > 0 ? -13 * e.exert * (e.tire ?? 1) : e.winded ? 0 : 24) * dt, 0, cap);
  return bad;
}

/* ---------- เป้ ---------- */
export type Bag = Record<Material | 'berry' | 'dew', number>;
/** ของที่ศัตรูทิ้งไว้ตอนถอย ใส่เท่าที่เป้ยังมีที่ คืนรายการที่ได้จริง */
export const LOOT = {
  spider: { fiber: 2, thorn: 1 },
  roller: { berry: 1, resin: 1 },
  pede: { thorn: 2, resin: 1 },
} satisfies Record<string, Partial<Bag>>;
export function takeLoot(bag: Bag, from: keyof typeof LOOT): (keyof Bag)[] {
  const got: (keyof Bag)[] = [];
  for (const [k, n] of Object.entries(LOOT[from]) as [keyof Bag, number][])
    for (let i = 0; i < n; i++) if (pickUp(bag, k)) got.push(k);
  return got;
}
export const LIMIT: Bag = { berry: 3, dew: 3, fiber: 5, thorn: 3, resin: 3, petal: 4, leaf: 5 };
export const emptyBag = (): Bag => ({ berry: 0, dew: 0, fiber: 0, thorn: 0, resin: 0, petal: 0, leaf: 0 });
export const RESPAWN = 170;

export function pickUp(bag: Bag, kind: NodeKind): boolean {
  if (bag[kind] >= LIMIT[kind]) return false;
  bag[kind]++;
  return true;
}
export function consume(b: Body, bag: Bag, kind: 'berry' | 'dew'): boolean {
  if (bag[kind] <= 0) return false;
  if (kind === 'berry') {
    if (b.food >= 96) return false;
    b.food = Math.min(100, b.food + 38);
    b.water = Math.min(100, b.water + 8);
  } else {
    if (b.water >= 96) return false;
    b.water = Math.min(100, b.water + 46);
  }
  bag[kind]--;
  return true;
}

/* ---------- ประดิษฐ์ ---------- */
export type Craft = 'camp' | 'lantern' | 'spear' | 'glider';
export const RECIPES: Record<Craft, Partial<Bag>> = {
  camp: { leaf: 3, fiber: 1 },
  lantern: { resin: 1, fiber: 1 },
  spear: { thorn: 1, fiber: 1 },
  glider: { petal: 2, fiber: 1 },
};
export const canCraft = (bag: Bag, c: Craft) => Object.entries(RECIPES[c]).every(([k, n]) => bag[k as keyof Bag] >= (n ?? 0));
export function craft(bag: Bag, c: Craft): boolean {
  if (!canCraft(bag, c)) return false;
  for (const [k, n] of Object.entries(RECIPES[c])) bag[k as keyof Bag] -= n ?? 0;
  return true;
}
/** หมดสติ: เสียวัสดุครึ่งหนึ่ง แต่ของที่ประดิษฐ์แล้วและเนื้อเรื่องไม่หาย */
export function faint(b: Body, bag: Bag) {
  for (const k of Object.keys(bag) as (keyof Bag)[]) bag[k] = Math.floor(bag[k] / 2);
  Object.assign(b, { hp: 60, food: Math.max(b.food, 45), water: Math.max(b.water, 45), warm: 80, stamina: 70 });
}
