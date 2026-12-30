import { emptyBag, freshBody, type Bag, type Body, type Craft } from '../game/survival';
import { freshFlags, type Flags } from '../game/story';
import { cleanOutfit, freshOutfit, type Outfit } from '../game/outfit';
import { SPAWN, type XZ } from '../world/terrain';

export const SAVE_KEY = 'wob.save',
  SAVE_VERSION = 1;
export interface Save {
  v: number;
  pos: XZ;
  clock: number;
  days: number;
  body: Body;
  bag: Bag;
  tools: Craft[];
  camp: { x: number; z: number; yaw: number } | null;
  nectar: number;
  /** กลิ่นรังมดที่เหลือบนตัว วินาที */
  cloak: number;
  marbles: number[];
  found: string[];
  flags: Flags;
  shards: number[];
  /** มะม่วงที่ปลดแล้ว และรอยสลักของปู่ที่อ่านแล้ว */
  mangoes: number[];
  notes: number[];
  outfit: Outfit;
}
export const freshSave = (): Save => ({
  v: SAVE_VERSION,
  pos: [...SPAWN],
  clock: 0.05,
  days: 1,
  body: freshBody(),
  bag: emptyBag(),
  tools: [],
  camp: null,
  nectar: 0,
  cloak: 0,
  marbles: [],
  found: [],
  flags: freshFlags(),
  shards: [],
  mangoes: [],
  notes: [],
  outfit: freshOutfit(),
});
/** เซฟที่เสียหรือคนละรุ่นจะถูกมองว่าไม่มี */
export function parseSave(raw: string | null): Save | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<Save>;
    if (s.v !== SAVE_VERSION || !Array.isArray(s.pos) || !s.pos.every(Number.isFinite)) return null;
    const f = freshSave();
    return {
      ...f,
      ...s,
      body: { ...f.body, ...s.body },
      bag: { ...f.bag, ...s.bag },
      flags: { ...f.flags, ...s.flags },
      outfit: cleanOutfit(s.outfit),
    } as Save;
  } catch {
    return null;
  }
}
