/** ชุดแต่งตัว: ของที่ใส่ให้ความสามารถ ลุคที่โชว์แยกจากกัน (ไม่พึ่งภาพ จึงทดสอบได้) */
import type { Flags } from './story';
import type { Bag } from './survival';

export const SLOTS = ['head', 'top', 'back', 'feet'] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_NAMES: Record<Slot, string> = { head: 'หัว', top: 'ตัว', back: 'หลัง', feet: 'เท้า' };

/** ตัวคูณทั้งหมดเริ่มที่ 1 */
export interface Effects {
  /** ความเร็วที่เต่าทองไว้ใจ */
  trust: number;
  /** นกสังเกตเห็นเร็วแค่ไหน */
  birdEye: number;
  /** หนาวเร็วแค่ไหน */
  chill: number;
  /** ความเจ็บที่ได้รับ */
  pain: number;
  /** รัศมีแรงสั่นของเท้า */
  noise: number;
  /** ความเร็วตกตอนร่อน */
  fall: number;
  /** แรงที่ใช้กลิ้งหลบ */
  dodge: number;
  /** ความเร็ววิ่ง */
  run: number;
  /** แรงที่ใช้ตอนวิ่ง */
  tire: number;
  /** หญ้าต้องทึบแค่ไหนจึงซ่อนได้ กลางวัน */
  cover: number;
  /** ความเรืองแสงของชุด 0 หรือ 1 */
  glow: number;
}
export const PLAIN: Effects = {
  trust: 1,
  birdEye: 1,
  chill: 1,
  pain: 1,
  noise: 1,
  fall: 1,
  dodge: 1,
  run: 1,
  tire: 1,
  cover: 0.6,
  glow: 0,
};

export interface Item {
  slot: Slot;
  name: string;
  gain: string;
  cost: string;
  /** วิธีได้มา แสดงตอนยังไม่มี */
  how: string;
  fx?: Partial<Effects>;
  make?: Partial<Bag>;
}
export const ITEMS = {
  straw: { slot: 'head', name: 'หมวกฟางหูแมวของปู่', gain: 'ใบเดียวในอาณาจักรที่ทุกตัวจำได้', cost: '', how: '' },
  plumeria: {
    slot: 'head',
    name: 'หมวกลีลาวดี',
    gain: 'เต่าทองไว้ใจเร็วขึ้นเท่าตัว',
    cost: 'นกมองเห็นง่ายขึ้น',
    how: 'เย็บจากกลีบดอกกับยางไม้',
    make: { petal: 3, resin: 1 },
    fx: { trust: 2, birdEye: 1.4 },
  },
  glowcap: {
    slot: 'head',
    name: 'หมวกเห็ดเรืองแสง',
    gain: 'ส่องสว่างรอบตัวตอนมืด ไม่ต้องใช้โคม',
    cost: 'กลางคืนต้องซ่อนในหญ้าที่ทึบกว่าเดิม',
    how: 'ปลุกสวนเห็ดในรังมดให้บานพร้อมกัน',
    fx: { glow: 1 },
  },
  vest: { slot: 'top', name: 'เสื้อไหมพรมกับเสื้อกั๊ก', gain: 'ชุดที่ใส่มาจากบ้าน', cost: '', how: '' },
  leaf: {
    slot: 'top',
    name: 'เสื้อใบไม้',
    gain: 'ซ่อนในหญ้าเตี้ยได้',
    cost: 'หนาวง่ายขึ้น',
    how: 'เย็บจากใบไม้กับฟาง',
    make: { leaf: 4, fiber: 2 },
    fx: { cover: 0.32, chill: 1.35 },
  },
  jewel: {
    slot: 'top',
    name: 'เกราะปีกแมลงทับ',
    gain: 'เจ็บน้อยลงเกือบหนึ่งในสาม',
    cost: 'เสียงเท้าดังขึ้น',
    how: 'คราบปีกที่ร่วงอยู่ฝั่งเหนือ ใกล้ที่แมลงทับชอบเกาะ',
    fx: { pain: 0.7, noise: 1.4 },
  },
  pouch: { slot: 'back', name: 'กระเป๋าคาดเอว', gain: 'ใบเก่ง ใส่ของได้ทุกอย่าง', cost: '', how: '' },
  silk: {
    slot: 'back',
    name: 'ผ้าคลุมไหมมด',
    gain: 'หนาวช้าลงครึ่งหนึ่ง',
    cost: 'กลิ้งหลบเหนื่อยขึ้น',
    how: 'ของขวัญจากราชินีมด เมื่อซ่อมลูกแก้วสำเร็จ',
    fx: { chill: 0.5, dodge: 1.3 },
  },
  wings: {
    slot: 'back',
    name: 'ปีกเต่าทองจำลอง',
    gain: 'ร่อนได้ไกลขึ้น',
    cost: 'วิ่งช้าลงเล็กน้อย',
    how: 'เก็บลูกแก้วคืนให้ครบห้าลูก',
    fx: { fall: 0.72, run: 0.93 },
  },
  boots: { slot: 'feet', name: 'บูตส้ม', gain: 'ลุยน้ำตื้นมาแล้วทุกแอ่ง', cost: '', how: '' },
  sandals: {
    slot: 'feet',
    name: 'รองเท้าแตะของปู่',
    gain: 'วิ่งแล้วเหนื่อยช้าลง',
    cost: '',
    how: 'ปู่ทำหล่นไว้ในสวนฝั่งใต้ ต้องหาให้ครบสองข้าง',
    fx: { tire: 0.65 },
  },
  moss: {
    slot: 'feet',
    name: 'รองเท้ามอส',
    gain: 'เสียงเท้าเบาลงเกือบครึ่ง',
    cost: 'วิ่งช้าลงเล็กน้อย',
    how: 'กอมอสนุ่มริมร่องน้ำ',
    fx: { noise: 0.6, run: 0.93 },
  },
} satisfies Record<string, Item>;
export type ItemId = keyof typeof ITEMS;
export const itemsOf = (s: Slot) => (Object.keys(ITEMS) as ItemId[]).filter((i) => ITEMS[i].slot === s);
export const item = (i: ItemId): Item => ITEMS[i];

export type Worn = Record<Slot, ItemId>;
export const BASIC: Worn = { head: 'straw', top: 'vest', back: 'pouch', feet: 'boots' };

/* ---------- สี ---------- */
export const DYES: Record<string, { name: string; hex: string; make: Partial<Bag> }> = {
  berry: { name: 'แดงลูกไม้', hex: '#b9303a', make: { berry: 2 } },
  sun: { name: 'เหลืองกลีบดอก', hex: '#f0b429', make: { petal: 2 } },
  leaf: { name: 'เขียวใบไม้', hex: '#5f8f3a', make: { leaf: 2 } },
  dew: { name: 'ฟ้าน้ำค้าง', hex: '#4f9ec4', make: { dew: 2, petal: 1 } },
  plum: { name: 'ม่วงเปลือกลูกไม้', hex: '#8a4f9e', make: { berry: 1, dew: 1 } },
  chalk: { name: 'ขาวฟาง', hex: '#efe6d2', make: { fiber: 2, resin: 1 } },
};
export const SKINS = ['#fbd3bd', '#f1c09c', '#dba077', '#bd7f55', '#925a3a', '#663d2a'];
export const HAIRS: [string, string][] = [
  ['#ec9a30', 'ทองส้ม'],
  ['#2b211f', 'ดำ'],
  ['#6b3f26', 'น้ำตาล'],
  ['#b34a26', 'แดงอิฐ'],
  ['#e6d3a6', 'ฟางอ่อน'],
  ['#5d7fa8', 'ฟ้าหม่น'],
];
export const STYLES: [string, string][] = [
  ['short', 'สั้นฟู'],
  ['braid', 'เปียสองข้าง'],
  ['long', 'ยาวถึงหลัง'],
];
export interface Self {
  skin: number;
  hair: number;
  style: number;
}

export interface Outfit {
  owned: ItemId[];
  wear: Worn;
  show: Worn;
  dyes: string[];
  dye: Partial<Record<Slot, string>>;
  self: Self;
  /** ของที่เก็บจากพื้นไปแล้ว */
  picked: string[];
}
export const freshOutfit = (): Outfit => ({
  owned: Object.values(BASIC),
  wear: { ...BASIC },
  show: { ...BASIC },
  dyes: [],
  dye: {},
  self: { skin: 0, hair: 0, style: 0 },
  picked: [],
});

/** เซฟเก่าหรือเซฟที่มีของแปลกปลอมต้องกลายเป็นชุดที่ใส่ได้จริงเสมอ */
export function cleanOutfit(o: Partial<Outfit> | undefined): Outfit {
  const f = freshOutfit();
  if (!o || typeof o !== 'object') return f;
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  f.owned = [...new Set([...f.owned, ...list(o.owned).filter((i): i is ItemId => Object.hasOwn(ITEMS, i))])];
  f.dyes = [...new Set(list(o.dyes).filter((d) => Object.hasOwn(DYES, d)))];
  f.picked = list(o.picked).filter((p) => typeof p === 'string');
  for (const s of SLOTS) {
    for (const k of ['wear', 'show'] as const) {
      const i = o[k]?.[s];
      if (i && f.owned.includes(i) && ITEMS[i].slot === s) f[k][s] = i;
    }
    const d = o.dye?.[s];
    if (d && f.dyes.includes(d)) f.dye[s] = d;
  }
  const n = (v: unknown, len: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < len ? (v as number) : 0);
  f.self = { skin: n(o.self?.skin, SKINS.length), hair: n(o.self?.hair, HAIRS.length), style: n(o.self?.style, STYLES.length) };
  return f;
}

/** ความสามารถรวมของสิ่งที่ใส่ ลุคที่โชว์ไม่มีผล */
export function effects(w: Worn): Effects {
  const e = { ...PLAIN };
  for (const s of SLOTS) {
    const fx = item(w[s]).fx ?? {};
    for (const [k, v] of Object.entries(fx) as [keyof Effects, number][])
      if (k === 'cover' || k === 'glow') e[k] = v;
      else e[k] *= v;
  }
  return e;
}
/** หญ้าต้องทึบแค่ไหนจึงซ่อนได้ หมวกเรืองแสงทำให้กลางคืนซ่อนยากขึ้น */
export const coverNeed = (e: Effects, night: number) => e.cover + (night > 0.5 ? e.glow * 0.2 : 0);

/* ---------- ได้มา ---------- */
/** ของรางวัลที่ควรมีแล้วแต่ยังไม่ได้รับ ใช้กับเซฟเก่าที่ผ่านเรื่องไปแล้วด้วย */
export function rewards(o: Outfit, f: Pick<Flags, 'glow' | 'repaired'>, marbles: number): ItemId[] {
  const due: [boolean, ItemId][] = [
    [f.glow, 'glowcap'],
    [f.repaired, 'silk'],
    [marbles >= 5, 'wings'],
    [o.picked.includes('sandalL') && o.picked.includes('sandalR'), 'sandals'],
    [o.picked.includes('moss'), 'moss'],
    [o.picked.includes('jewel'), 'jewel'],
  ];
  return due.filter(([ok, i]) => ok && !o.owned.includes(i)).map(([, i]) => i);
}
const enough = (bag: Bag, m: Partial<Bag>) => Object.entries(m).every(([k, n]) => bag[k as keyof Bag] >= n);
const spend = (bag: Bag, m: Partial<Bag>) => {
  for (const [k, n] of Object.entries(m)) bag[k as keyof Bag] -= n;
};
export const canSew = (o: Outfit, bag: Bag, i: ItemId) => {
  const m = item(i).make;
  return !!m && !o.owned.includes(i) && enough(bag, m);
};
export function sew(o: Outfit, bag: Bag, i: ItemId): boolean {
  if (!canSew(o, bag, i)) return false;
  spend(bag, item(i).make!);
  o.owned.push(i);
  return true;
}
export const canMix = (o: Outfit, bag: Bag, d: string) => !o.dyes.includes(d) && enough(bag, DYES[d].make);
export function mix(o: Outfit, bag: Bag, d: string): boolean {
  if (!canMix(o, bag, d)) return false;
  spend(bag, DYES[d].make);
  o.dyes.push(d);
  return true;
}
/** ใส่ทั้งความสามารถและหน้าตา หรือเอาแค่หน้าตา */
export function put(o: Outfit, i: ItemId, lookOnly = false): boolean {
  if (!o.owned.includes(i)) return false;
  const s = ITEMS[i].slot;
  o.show[s] = i;
  if (!lookOnly) o.wear[s] = i;
  return true;
}
