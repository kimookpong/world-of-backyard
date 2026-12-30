/* ค่าที่ผู้เล่นตั้งเอง ใช้ร่วมกันทั้งหน้าโหลด หน้าแรก และหน้าพัก */
export type Quality = 'low' | 'mid' | 'high';
export interface Settings {
  volume: number;
  gentle: boolean;
  /** ความไวเมาส์ 1 = ปกติ */
  sense: number;
  /** กลับแกนตั้งของกล้อง */
  flip: boolean;
  /** ระดับภาพที่เลือกเอง ไม่มี = ใช้ค่าเริ่มต้น */
  gfx?: Quality;
}
const KEY = 'wob.settings',
  LEVELS: Quality[] = ['low', 'mid', 'high'];
export const DEFAULT_QUALITY: Quality = 'low';

const num = (v: unknown, a: number, b: number, or: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : or;
const level = (v: unknown) => LEVELS.find((q) => q === v);

export function parseSettings(raw: string | null): Settings {
  let o: Record<string, unknown> = {};
  try {
    const v = JSON.parse(raw || '{}');
    if (v && typeof v === 'object') o = v;
  } catch {
    /* ค่าเสียก็ใช้ค่าเริ่มต้น */
  }
  // รุ่นเก่าเก็บใน quality และบันทึก high ให้เองแม้แค่ปรับเสียง จึงไม่นับ high เก่าเป็นการเลือก
  const old = o.quality === 'high' ? undefined : level(o.quality),
    gfx = level(o.gfx) ?? old;
  return {
    volume: num(o.volume, 0, 1, 0.7),
    gentle: o.gentle === true,
    sense: num(o.sense, 0.3, 2.5, 1),
    flip: o.flip === true,
    ...(gfx && { gfx }),
  };
}

const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
export const settings = parseSettings(typeof localStorage === 'undefined' ? null : read());
export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* โหมดส่วนตัวบางเบราว์เซอร์ไม่ให้เก็บ ใช้ได้แค่รอบนี้ */
  }
}
/** ระดับภาพที่เกมรอบนี้ใช้อยู่ ?q= มาก่อน แล้วค่อยเป็นที่เลือกไว้ */
export const running: Quality =
  level(typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('q')) ??
  settings.gfx ??
  DEFAULT_QUALITY;
