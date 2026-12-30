/** เนื้อเรื่อง บทที่ 1: กระดิ่งของส้ม บทที่ 2: รังใต้ราก และบทที่ 3: แสงแรกบนยอดมะม่วง */
import * as C from '../world/cave';
import * as T from '../world/tree';
import {
  ANTHILL,
  ANT_CAMP,
  BELL,
  BRIDGE,
  HOLES,
  MARBLES,
  NECTAR,
  POT,
  RESOURCES,
  fromPot,
  isNorth,
  type NodeKind,
  type XZ,
} from '../world/terrain';
import { RECIPES, type Bag } from './survival';

export interface Flags {
  ate: boolean;
  drank: boolean;
  elder: boolean;
  camp: boolean;
  antsHome: boolean;
  north: boolean;
  lady: boolean;
  shard: boolean;
  inPot: boolean;
  rang: boolean;
  done: boolean;
  mouse: boolean;
  feather: boolean;
  /* บทที่ 2 */
  nest: boolean;
  cloaked: boolean;
  queen: boolean;
  honey: boolean;
  glow: boolean;
  amber: boolean;
  repaired: boolean;
  /* บทที่ 3 */
  climb: boolean;
  freed: boolean;
  weave: boolean;
  wind: boolean;
  hollow: boolean;
  /** ไล่ตะขาบไปแล้ว ไม่ต้องสู้ก็ผ่านได้ */
  pede: boolean;
  arena: boolean;
  mantis: boolean;
  home: boolean;
}
export const freshFlags = (): Flags => ({
  ate: false,
  drank: false,
  elder: false,
  camp: false,
  antsHome: false,
  north: false,
  lady: false,
  shard: false,
  inPot: false,
  rang: false,
  done: false,
  mouse: false,
  feather: false,
  nest: false,
  cloaked: false,
  queen: false,
  honey: false,
  glow: false,
  amber: false,
  repaired: false,
  climb: false,
  freed: false,
  weave: false,
  wind: false,
  hollow: false,
  pede: false,
  arena: false,
  mantis: false,
  home: false,
});

export interface Goal {
  id: string;
  text: string;
  hint: string;
  done(f: Flags): boolean;
}
export const GOALS: Goal[] = [
  { id: 'eat', text: 'หาลูกไม้กินและน้ำค้างดื่ม', hint: 'เก็บด้วย E แล้วกด 1 กิน กด 2 ดื่ม', done: (f) => (f.ate && f.drank) || f.north },
  { id: 'elder', text: 'เดินลอดประตูธงใบไม้ ไปถามทางกับปู่หอย', hint: 'ปู่หอยตัวใหญ่อยู่เลยประตูไปนิดเดียว', done: (f) => f.elder || f.north },
  { id: 'camp', text: 'สร้างที่พักก่อนตะวันตกดิน', hint: 'ใบไม้ 3 ฟาง 1 แล้วเปิดเป้ด้วย Tab', done: (f) => f.camp || f.north },
  {
    id: 'ants',
    text: 'พามดหลงกลับขบวนที่ริมน้ำ',
    hint: 'เก็บน้ำหวาน แล้วกดค้าง Q เดินลากกลิ่นจากวงมดไปหาขบวน',
    done: (f) => f.antsHome || f.north,
  },
  { id: 'cross', text: 'ข้ามร่องน้ำไปฝั่งเหนือ', hint: 'เดินข้ามสะพานมด ขี่เต่าทอง ดีดตัวจากหญ้าสปริง หรือให้หนูพามุดโพรง', done: (f) => f.north },
  { id: 'pot', text: 'เข้าไปในกระถางแตก', hint: 'ลากกลิ่นล่อด้วงกว่างมาดันเศษกระถาง หรือบินลงทางรอยแตกข้างบน', done: (f) => f.inPot },
  { id: 'bell', text: 'สั่นกระดิ่งของส้ม', hint: 'กด E ที่กระดิ่ง', done: (f) => f.rang },
];
/** งานสามอย่างของราชินี ทำสลับกันได้ */
export const GOALS2: Goal[] = [
  { id: 'nest', text: 'ไปที่เนินปากรังมดฝั่งใต้', hint: 'ขี่ส้มข้ามร่องน้ำได้เลย กด E ข้างตัวมัน', done: (f) => f.nest },
  { id: 'cloak', text: 'หากลิ่นรังมาพรางตัว', hint: 'ถูตัวกับกองรังไหมในห้องอนุบาล ยามจะได้ไม่จับ', done: (f) => f.cloaked },
  { id: 'queen', text: 'เข้าเฝ้าราชินีมด', hint: 'อย่าวิ่ง เหงื่อออกแล้วกลิ่นรังจางเร็ว', done: (f) => f.queen },
  { id: 'honey', text: 'พามดขนน้ำผึ้งไปหาราชินี', hint: 'เก็บน้ำผึ้ง แล้วกดค้าง Q ลากกลิ่นจากมดขนน้ำผึ้งไปห้องราชินี', done: (f) => f.honey },
  { id: 'glow', text: 'ปลุกสวนเห็ดด้วยแสง', hint: 'เปิดโคม F แล้วค้าง V ส่องดอกตูมให้บานพร้อมกันสามดอก', done: (f) => f.glow },
  { id: 'amber', text: 'เอาอำพันอุ่นจากห้องทรายเก่า', hint: 'กด C ย่องผ่านหลุมแมลงช้าง หรือปากรวดลงหลุมให้มันงับก่อน', done: (f) => f.amber },
  { id: 'repair', text: 'กลับไปหาราชินี', hint: 'ของครบสามอย่างแล้ว', done: (f) => f.repaired },
];
export const GOALS3: Goal[] = [
  { id: 'climb', text: 'ไปที่โคนต้นมะม่วงฝั่งเหนือ', hint: 'ต้นใหญ่ชิดพุ่มไม้ด้านขวา ขี่ส้มไปได้เลย', done: (f) => f.climb },
  {
    id: 'fruit',
    text: 'ปลดมะม่วงสุกที่ถ่วงกิ่งไว้',
    hint: 'จิ้มขั้วด้วยหอก หรือกด G ปากรวดใส่ขั้ว ครบสามลูกกิ่งจะดีดขึ้น',
    done: (f) => f.freed,
  },
  { id: 'weave', text: 'ทักมดช่างเย็บในรังใบไม้', hint: 'เดินไปสุดกิ่งที่ดีดขึ้นมา', done: (f) => f.weave },
  {
    id: 'wind',
    text: 'ขี่ลมหอบไปกิ่งช่อดอก',
    hint: 'กระโดดออกไปหากลีบดอกที่ลอยขึ้น แล้วค้าง Space กางร่ม ลมจะยกตัวเรา',
    done: (f) => f.wind,
  },
  {
    id: 'hollow',
    text: 'ผ่านโพรงไม้เก่า',
    hint: 'ตะขาบฟังเสียงเท้า กด C ย่องผ่าน ปากรวดล่อ หรือสู้โดยตีที่หัว',
    done: (f) => f.hollow,
  },
  { id: 'rise', text: 'ขึ้นไปลานใบอ่อน', hint: 'ลมบางช่วงพัดเป็นจังหวะ รอให้กลีบดอกลอยก่อนค่อยกระโดด', done: (f) => f.arena },
  {
    id: 'mantis',
    text: 'ขอทางจากผู้เฝ้ายอดไม้',
    hint: 'ประลองด้วยหอกกับร่ม หรือยืนนิ่งๆ ให้มันดูจนพอใจ',
    done: (f) => f.mantis,
  },
  { id: 'dawn', text: 'ชูลูกแก้วรับแสงแรกบนยอดมะม่วง', hint: 'ไปให้ถึงยอด แล้วรอเช้า', done: (f) => f.home },
];
export const currentGoal = (f: Flags): Goal | null =>
  (f.repaired ? GOALS3 : f.done ? GOALS2 : GOALS).find((g) => !g.done(f)) ?? null;

export const INTRO = [
  'ลูกแก้วลายกาแล็กซีกลิ้งหายเข้าไปใต้กระถางหลังบ้าน เราเลยหมอบลงไปล้วงมัน',
  'มันสว่างวาบ แล้วหญ้าก็พุ่งสูงขึ้นรอบตัว สูงจนมองไม่เห็นหลังคาบ้าน',
  'หมวกฟางหูแมวที่ปู่สานให้ยังอยู่บนหัว แต่ตอนนี้เราสูงแค่สองเซนติเมตร',
];
export const ELDER = [
  'โอ้โห เด็กคนจริงๆ ด้วย ยินดีต้อนรับสู่อาณาจักรจิ๋วนะ หนู',
  'ลูกแก้วที่ทำให้หนูตัวเล็กตกอยู่ในกระถางแตก ฝั่งโน้นของร่องน้ำ ในถิ่นของยักษ์สีส้ม',
  'ยักษ์สีส้มเหรอ นั่นส้ม แมวของหนูเอง! มันจำหนูไม่ได้หรอก แต่มันจำเสียงกระดิ่งที่หล่นหายได้',
  'กลางวันเห็นเงาดำวนบนพื้นให้รีบหลบ นั่นนกกางเขน มันเห็นหนูเป็นหนอน',
  'ก่อนมืดหาที่พักให้ได้ล่ะ แมงมุมออกหากินตอนกลางคืน มันฟังเสียงเท้า และไม่ชอบแสง',
];
export const ENDING = [
  'กริ๊ง',
  'หน้าใหญ่สีส้มโผล่มาเต็มปากกระถาง จมูกเย็นๆ ดมหมวกของปู่',
  'ส้มกะพริบตาช้าๆ แบบที่ทำทุกคืนก่อนนอน มันจำเราได้แล้ว',
  'ลูกแก้วกาแล็กซียังอุ่นอยู่ในมือ แต่มีรอยร้าว ปู่หอยบอกว่าราชินีมดซ่อมมันได้',
];
export const GREET = (friend: boolean) => [
  friend ? 'เธอนี่เอง คนที่ลากกลิ่นพาพวกเรากลับบ้าน! ฉันมดน้อย อยู่ท้ายขบวนไง' : 'หยุดก่อน ตัวอะไรเดินสองขา... อ๋อ เด็กคนที่ปู่หอยเล่าให้ฟัง ฉันชื่อมดน้อย',
  'ข้างในมืดนะ มดเราไม่ใช้ตา เราจำกันด้วยกลิ่น ใครไม่มีกลิ่นรัง ยามจะหามออกมาทันที',
  'ไปถูตัวกับรังไหมในห้องอนุบาลสิ กลิ่นจะติดตัวไปพักหนึ่ง แล้วอย่าวิ่งล่ะ เหงื่อออกแล้วกลิ่นจาง',
];
export const QUEEN_ASK = [
  'หมวกใบนั้น... เข้ามาใกล้ๆ ให้ข้าดมหน่อย',
  'ยายของยายข้าเล่าต่อกันมา ว่าเคยมีเด็กผู้ชายใส่หมวกใบนี้หลงลงมาในรัง กลิ่นเดียวกันเลย',
  'เขาทิ้งลูกแก้วลายกาแล็กซีไว้ในสวน เผื่อวันหนึ่งหลานของเขาจะอยากรู้จักพวกเรา',
  'ปู่... ปู่เคยมาที่นี่',
  'รอยร้าวนั้นข้าซ่อมได้ แต่น้ำซึมลบเส้นทางกลิ่นไปหมด รังข้ากำลังหิวและมืด ช่วยข้าสามเรื่องก่อน',
  'พามดขนน้ำผึ้งมาหาข้า ปลุกสวนเห็ดด้วยแสง แล้วเอาอำพันอุ่นมาจากห้องทรายเก่า ระวังแมลงช้าง มันฟังเสียงเท้า',
];
export const QUEEN_WAIT = ['ข้ายังรอน้ำผึ้ง แสงเห็ด และอำพันอุ่นอยู่ ทำอันไหนก่อนก็ได้'];
export const REPAIR = [
  'อำพันอุดรอยร้าว ละอองเห็ดเติมแสง น้ำผึ้งหยดเดียวให้มันจำทางหวานๆ กลับบ้านได้',
  'ลูกแก้วหมุนช้าๆ ข้างในมีหลังคาบ้าน มีแสงไฟในครัว และมือใหญ่ๆ ของปู่กำลังสานหมวก',
  'มันจะพาเจ้ากลับได้ เมื่อได้แสงแรกของเช้า จากที่ที่มองเห็นบ้านทั้งหลัง',
  'ในสวนนี้มีที่เดียว ยอดต้นมะม่วง ปู่ของเจ้าก็กลับบ้านจากตรงนั้น',
];
/* ---------- บทที่ 3 ---------- */
export const WEAVERS = [
  'กิ่งดีดขึ้นมาแล้ว! พวกเราติดอยู่บนนี้สองวันเต็ม มะม่วงมันถ่วงทางลงหมด',
  'ฉันมดช่างเย็บ บ้านเราใช้ไหมเย็บใบไม้ต่อกัน นอนพักในนี้ได้ อุ่นและไม่มีใครขึ้นมากวน',
  'จะขึ้นยอดเหรอ ข้างหน้าไม่มีกิ่งต่อ มีแต่ลมหอบ เห็นกลีบดอกลอยขึ้นตรงไหน ตรงนั้นลมยกคนได้',
  'พ้นลมไปเป็นโพรงไม้เก่า มีตะขาบนอนขดอยู่ มันตาแทบบอด แต่หูดีมาก',
];
export const WEAVERS_AGAIN = ['ลมหอบไม่เคยหยุดหรอก แค่บางช่วงมันพักหายใจ รอให้กลีบดอกลอยก่อนแล้วค่อยกระโดดนะ'];
export const SINGER = [
  'ข้านอนอยู่ใต้ดินมาหลายปี เพื่อขึ้นมาร้องเพลงบนกิ่งนี้แค่ไม่กี่สัปดาห์ คุ้มมาก',
  'ลมข้างหน้าเหมือนเพลง มีจังหวะพัก อย่าโดดตอนมันเงียบ',
  'ผู้เฝ้ายอดไม้ไม่ได้ใจร้ายหรอก นางเห็นแต่สิ่งที่ขยับ ใครยืนนิ่งได้ นางก็นับถือ',
];
export const WARDEN = [
  'เด็กสองขา ใส่หมวกใบเดิม ข้าเฝ้ายอดไม้นี้ตามคำสั่งเสียของแม่ และแม่ของแม่',
  'จะรับแสงแรกได้ ใจต้องกล้าพอจะสู้ หรือไม่ก็นิ่งพอจะไม่สู้ เลือกเอา',
];
export const WARDEN_BEATEN = ['พอแล้ว เจ้าอ่านคมแขนข้าออกทุกจังหวะ ข้าขอคำนับ', 'ใบอ่อนจะเปิดทางให้ ขึ้นไปเถิด ก่อนฟ้าสาง'];
export const WARDEN_CALM = ['ไม่หนี ไม่สู้ ไม่แม้แต่กะพริบ เด็กผู้ชายคนนั้นก็ยืนแบบนี้เหมือนกัน', 'ใบอ่อนจะเปิดทางให้ ขึ้นไปเถิด ก่อนฟ้าสาง'];
export const WARDEN_AFTER = ['ลมบนยอดแรงนะ จับหมวกไว้ให้ดี'];
/** รอยสลักของปู่บนเปลือกไม้ */
export const CARVINGS = [
  'วันที่หนึ่ง ตัวเหลือนิดเดียว กลัวมาก แต่แมวยังไม่กินเรา',
  'วันที่ห้า ลมพาเราข้ามมาได้ ถ้าแม่รู้ต้องโดนตีแน่',
  'วันที่เก้า อย่าสู้กับตั๊กแตน แค่ยืนนิ่งๆ มันมองเห็นแต่สิ่งที่ขยับ',
  'วันสุดท้าย เห็นบ้านทั้งหลังเลย ถ้าใครตามมาเจอ บอกแม่ว่าผมไม่ร้องไห้',
];
export const DAWN = [
  'หลังคาบ้านอยู่ตรงนั้นเอง ใกล้กว่าที่คิด เห็นครบทุกหน้าต่าง',
  'แสงแรกแตะยอดมะม่วง แล้วแตะลูกแก้วในมือเรา',
  'กาแล็กซีข้างในหมุนช้าๆ ได้ยินเสียงคนฮัมเพลง เสียงเดียวกับตอนสานหมวก',
];
export const HOME = [
  'หญ้าหดลงมาอยู่แค่ข้อเท้า กระถางแตกใบเดิมเล็กพอจะอุ้มได้',
  'ส้มเดินมาถูขา มันจำเราได้ทั้งสองขนาด',
  '"กลับมาทันข้าวเช้าพอดี" ปู่พูดโดยไม่เงยหน้าจากหมวกที่กำลังสาน',
  'แล้วปู่ก็ยิ้ม "ตั๊กแตนตัวนั้น ยังยืนเฝ้าอยู่ไหม"',
];
export const MARBLE_TOTAL = MARBLES.length;

/* ---------- นำทาง ---------- */
export interface Where {
  x: number;
  z: number;
  bag: Bag;
  nectar: number;
  ants: XZ;
  antsFollowing: boolean;
  rhino: XZ;
  rhinoBusy: boolean;
  elder: XZ;
  taken(id: number): boolean;
  /** สภาพในรังมด */
  under?: boolean;
  cloak?: number;
  lantern?: boolean;
  porters?: XZ;
  portersFollowing?: boolean;
  buds?: XZ[];
  /** บนต้นมะม่วง: ขั้วที่ยังไม่หลุด และรอยสลักที่อ่านแล้ว */
  aloft?: boolean;
  stalks?: XZ[];
}
export interface Mark {
  at: XZ;
  name: string;
  /** จุดเลี้ยวถัดไปกับระยะเดินจริง เมื่อมีผนังกั้น */
  via?: XZ;
  d?: number;
}
/** จุดหมายถัดไปของภารกิจปัจจุบัน จากสิ่งที่ผู้เล่นมีอยู่จริงตอนนี้ */
export function nextMark(f: Flags, w: Where): Mark | null {
  if (w.aloft) {
    const at = treeMark(f, w);
    return { ...at, ...T.treeRoute([w.x, w.z], at.at) };
  }
  if (!f.done) return gardenMark(f, w);
  if (f.repaired) {
    if (w.under) return { name: 'ทางขึ้นสวน', at: C.GATE_OUT, ...C.route([w.x, w.z], C.GATE_OUT) };
    return f.home ? null : { at: T.ROOTS, name: 'ต้นมะม่วง' };
  }
  const m = nestMark(f, w);
  if (!m || !w.under) return m;
  return { ...m, ...C.route([w.x, w.z], m.at) };
}
function treeMark(f: Flags, w: Where): Mark {
  const near = (l: XZ[]) =>
    l.reduce((a, b) => (Math.hypot(a[0] - w.x, a[1] - w.z) <= Math.hypot(b[0] - w.x, b[1] - w.z) ? a : b));
  switch (currentGoal(f)?.id) {
    case 'fruit':
      return w.stalks?.length ? { at: near(w.stalks), name: 'ขั้วมะม่วง' } : { at: T.WEAVER, name: 'รังใบไม้' };
    case 'weave':
      return { at: T.WEAVER, name: 'มดช่างเย็บ' };
    case 'wind':
      return { at: T.spotOf('bloom'), name: 'กิ่งช่อดอก' };
    case 'hollow':
      return { at: T.PASSED, name: 'ทางออกโพรงไม้' };
    case 'rise':
      return { at: T.spotOf('arena'), name: 'ลานใบอ่อน' };
    case 'mantis':
      return { at: T.spotOf('arena'), name: 'ผู้เฝ้ายอดไม้' };
    case 'dawn':
      return { at: T.DAWN_SPOT, name: 'ยอดมะม่วง' };
  }
  return { at: T.EXIT, name: 'ทางลงสวน' };
}
function nestMark(f: Flags, w: Where): Mark | null {
  const g = currentGoal(f)?.id;
  if (!g) return w.under ? { at: C.GATE_OUT, name: 'ทางขึ้นสวน' } : null;
  const near = (l: XZ[]) =>
    l.reduce((a, b) => (Math.hypot(a[0] - w.x, a[1] - w.z) <= Math.hypot(b[0] - w.x, b[1] - w.z) ? a : b));
  if (!w.under) return { at: ANTHILL, name: 'ปากรังมด' };
  if (!w.cloak || g === 'cloak') return { at: C.COCOON, name: 'กองรังไหม' };
  if (g === 'queen' || g === 'repair') return { at: C.QUEEN_TALK, name: 'ราชินีมด' };
  if (g === 'honey') {
    const p = w.porters ?? C.PORTER_HOME,
      goal: Mark = { at: C.PORTER_GOAL, name: 'ห้องราชินี' };
    if (w.portersFollowing) return goal;
    if (w.nectar < 30) return { at: near(C.HONEY), name: 'น้ำผึ้ง' };
    return Math.hypot(p[0] - w.x, p[1] - w.z) > 6 ? { at: p, name: 'มดขนน้ำผึ้ง' } : goal;
  }
  if (g === 'glow') {
    if (!w.lantern) return { at: C.LAMP_CAP, name: 'เห็ดโคม' };
    return { at: near(w.buds?.length ? w.buds : C.BUDS), name: 'ดอกเห็ดตูม' };
  }
  return g === 'amber' ? { at: C.AMBER, name: 'อำพันอุ่น' } : null;
}
function gardenMark(f: Flags, w: Where): Mark | null {
  const north = isNorth(w.x, w.z),
    d = ([x, z]: XZ) => Math.hypot(x - w.x, z - w.z),
    nearest = (l: XZ[]) => l.reduce<XZ | null>((a, b) => (a && d(a) <= d(b) ? a : b), null);
  const item = (k: NodeKind, name: string): Mark | null => {
    const at = nearest(
      RESOURCES.filter((r) => r.kind === k && !w.taken(r.id) && isNorth(r.x, r.z) === north).map((r): XZ => [r.x, r.z]),
    );
    return at && { at, name };
  };
  const nectar = (): Mark | null => {
    const at = nearest(NECTAR.filter(([x, z]) => isNorth(x, z) === north));
    return at && { at, name: 'ดอกน้ำหวาน' };
  };
  switch (currentGoal(f)?.id) {
    case 'eat':
      if (!f.ate) return w.bag.berry ? null : item('berry', 'ลูกไม้');
      return w.bag.dew ? null : item('dew', 'น้ำค้าง');
    case 'elder':
      return { at: w.elder, name: 'ปู่หอย' };
    case 'camp':
      if (w.bag.leaf < (RECIPES.camp.leaf ?? 0)) return item('leaf', 'ใบไม้');
      return w.bag.fiber < (RECIPES.camp.fiber ?? 0) ? item('fiber', 'ฟาง') : null;
    case 'ants':
      if (w.antsFollowing) return { at: ANT_CAMP, name: 'ขบวนมด' };
      if (w.nectar < 25) return nectar();
      return d(w.ants) > 7 ? { at: w.ants, name: 'มดหลง' } : { at: ANT_CAMP, name: 'ขบวนมด' };
    case 'cross':
      if (f.antsHome) return { at: [BRIDGE.x, BRIDGE.z0], name: 'สะพานมด' };
      return f.mouse ? { at: HOLES.south, name: 'โพรงหนู' } : null;
    case 'pot': {
      const mouth = fromPot(POT.length + 7, 0);
      if (!north) {
        if (f.antsHome) return { at: [BRIDGE.x, BRIDGE.z0], name: 'สะพานมด' };
        return f.mouse ? { at: HOLES.south, name: 'โพรงหนู' } : null;
      }
      if (f.shard || w.rhinoBusy) return { at: mouth, name: 'ปากกระถาง' };
      if (w.nectar < 45) return nectar();
      return d(w.rhino) > 13 && d(mouth) > d(w.rhino) ? { at: w.rhino, name: 'ด้วงกว่าง' } : { at: mouth, name: 'ปากกระถาง' };
    }
    case 'bell':
      return { at: BELL, name: 'กระดิ่ง' };
  }
  return null;
}
