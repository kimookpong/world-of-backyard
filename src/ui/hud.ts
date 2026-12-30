import { LIMIT, RECIPES, canCraft, type Bag, type Body, type Craft } from '../game/survival';
import { MARBLE_TOTAL, type Goal } from '../game/story';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const NAMES: Record<keyof Bag, string> = {
  berry: 'ลูกไม้',
  dew: 'น้ำค้าง',
  fiber: 'ฟาง',
  thorn: 'หนาม',
  resin: 'ยางไม้',
  petal: 'กลีบดอก',
  leaf: 'ใบไม้',
};
export const TOOLS: Record<Craft, [string, string]> = {
  camp: ['ที่พักใบไม้', 'อุ่น ปลอดภัยจากแมงมุม และนอนข้ามคืนได้ สร้างใหม่ที่ไหนก็ได้'],
  lantern: ['โคมหิ่งห้อย', 'กันแมงมุม ช่วยคลายหนาว ฉายลำแสงล่อด้วงและแมวตอนกลางคืน'],
  spear: ['หอกหนาม', 'จิ้มให้ศัตรูใจเสียจนถอย กดค้างเพื่อจิ้มแรง'],
  glider: ['ร่มกลีบดอก', 'กดค้าง Space กลางอากาศเพื่อร่อน กด Z ค้างเพื่อกางกันข้างหน้า'],
};
export const SPECIES: Record<string, [string, string, string]> = {
  lady: ['เต่าทอง', 'Coccinellidae', 'ขี้ตกใจ เดินเข้าหาเบาๆ แล้วยืนนิ่ง มันจะยอมให้ขี่'],
  ant: ['มดแดง', 'Oecophylla smaragdina', 'เดินตามกลิ่นของกันและกัน และต่อตัวเป็นสะพานได้'],
  rhino: ['ด้วงกว่าง', 'Xylotrupes gideon', 'แรงเยอะที่สุดในสวน ชอบของหวาน กลางคืนชอบเข้าหาแสง'],
  jewel: ['แมลงทับ', 'Sternocera aequisignata', 'ปีกเหลือบเปลี่ยนสีตามมุมที่มอง'],
  snail: ['หอยทาก', 'Achatina fulica', 'ปู่หอย ผู้เฝ้าประตูอาณาจักรจิ๋ว'],
  butterfly: ['ผีเสื้อหนอนใบรัก', 'Danaus chrysippus', 'บินวนอยู่เหนือดอกที่กำลังบาน'],
  bee: ['ผึ้ง', 'Apis cerana', 'เต้นบอกทิศของน้ำหวานให้เพื่อนในรัง'],
  dragonfly: ['แมลงปอบ้าน', 'Crocothemis servilia', 'เร็วที่สุดบนฟ้าของสวนนี้'],
  firefly: ['หิ่งห้อย', 'Lampyridae', 'ออกมาเฉพาะกลางคืน'],
  spider: ['แมงมุมหมาป่า', 'Lycosidae', 'ไม่ชักใยแต่ไล่ล่า ฟังแรงสั่นจากเท้า และไม่ชอบแสง'],
  roller: ['กระสุนพระอินทร์', 'Sphaerotheriida', 'ม้วนตัวเป็นลูกกลมเมื่อตกใจ ตัวนี้ชอบกลิ้งชวนประลองตอนกลางวัน'],
  cat: ['ส้ม', 'Felis catus', 'แมวของเราเอง ไม่จำหน้าคนตัวจิ๋ว แต่จำเสียงกระดิ่งของตัวเองได้แม่น'],
  mouse: ['หนูหริ่ง', 'Mus musculus', 'ขี้ตกใจ ย่องเข้าหาแล้วยื่นลูกไม้ให้ มันจะเปิดโพรงลัดให้ใช้'],
  honeypot: ['มดโอ่งน้ำผึ้ง', 'Myrmecocystus', 'ห้อยตัวจากเพดาน เก็บน้ำผึ้งไว้ในท้องให้ทั้งรัง'],
  queen: ['ราชินีมด', 'Oecophylla smaragdina', 'แม่ของมดทั้งรัง จำกลิ่นของทุกคนที่เคยผ่านมาได้'],
  antlion: ['แมลงช้าง', 'Myrmeleontidae', 'ตัวอ่อนขุดหลุมทรายดักเหยื่อ ฟังแรงสั่นที่ขอบหลุม'],
  bird: ['นกกางเขนบ้าน', 'Copsychus saularis', 'ล่าเหยื่อกลางแจ้งตอนกลางวัน เห็นเงาวนให้รีบหลบ'],
};

/** รูปถ่ายของสัตว์แต่ละชนิด เรียงตาม ORDER ใน tools/ui/paper.py */
const SHOTS = Object.keys(SPECIES);
const photo = (id: string) => {
  const i = SHOTS.indexOf(id);
  return `<span class="photo" aria-hidden="true"><i style="background-position:${((i % 6) / 5) * 100}% ${(Math.floor(i / 6) / 2) * 100}%"></i></span>`;
};
/** คนพูดคือสัตว์ชนิดไหน */
const FACES: Record<string, string> = { ปู่หอย: 'snail', มดน้อย: 'ant', ราชินีมด: 'queen', ส้ม: 'cat' };

export function setGoal(g: Goal | null, done: boolean) {
  const html = g ? `${g.text}<small>${g.hint}</small>` : done ? 'เดินเล่นในสวนกับส้ม<small>กด E ใกล้ส้มเพื่อขึ้นขี่</small>' : '';
  if ($('goal').innerHTML !== html) $('goal').innerHTML = html;
}
let hasMark = false;
/** ลูกศรและระยะไปยังจุดหมาย turn = มุมตามเข็มนาฬิกาจากทิศที่กล้องมอง */
export function setMark(m: { name: string; d: number; turn: number } | null) {
  hasMark = m !== null;
  $('mark').hidden = !m;
  if (!m) return;
  $('arrow').style.transform = `rotate(${m.turn}rad)`;
  const t = `${m.name} ${Math.round(m.d)} ซม.`;
  if ($('markText').textContent !== t) $('markText').textContent = t;
}
const BARS: [keyof Body, string, string][] = [
  ['hp', 'หัวใจ', '--berry'],
  ['food', 'อิ่ม', '--grain'],
  ['water', 'น้ำ', '--dew'],
  ['warm', 'ไออุ่น', '--warm'],
  ['stamina', 'แรง', '--paper'],
];
$('body').innerHTML = BARS.map(
  ([k, n, c]) => `<span>${n}</span><div class="bar" data-k="${k}"><i style="background:var(${c})"></i></div>`,
).join('');
const bars = BARS.map(([k]) => [k, document.querySelector<HTMLElement>(`[data-k=${k}]`)!] as const);

export interface HudState {
  body: Body;
  bag: Bag;
  tools: Craft[];
  nectar: number;
  cloak: number;
  /** ชื่อห้องเมื่ออยู่ในรังมด */
  place: string | null;
  clock: number;
  days: number;
  night: number;
  fly: number | null;
  lit: boolean;
  fighting: boolean;
}
let slots = '';
export function drawHud(s: HudState) {
  for (const [k, el] of bars) {
    (el.firstElementChild as HTMLElement).style.width = `${s.body[k]}%`;
    el.classList.toggle('low', k !== 'stamina' && s.body[k] < 25);
  }
  const L = [`<kbd>1</kbd> กินลูกไม้ ${s.bag.berry}`, `<kbd>2</kbd> ดื่มน้ำค้าง ${s.bag.dew}`];
  if (hasMark) L.push('<kbd>H</kbd> ฟังสวน หาทาง');
  if (s.nectar > 0) L.push(`<kbd>Q</kbd> ลากกลิ่น ${Math.ceil(s.nectar)}`);
  if (s.tools.includes('lantern')) L.push(`<kbd>F</kbd> โคม${s.lit ? 'เปิดอยู่ <kbd>V</kbd> ฉายแสง' : ''}`);
  if (s.tools.includes('spear')) L.push('<kbd>X</kbd> จิ้มหอก ค้างไว้จิ้มแรง');
  if (s.fighting) L.push('<kbd>Shift</kbd> แตะเพื่อกลิ้งหลบ');
  if (s.fighting && s.tools.includes('glider')) L.push('<kbd>Z</kbd> ค้างเพื่อกางร่มกัน');
  L.push('<kbd>G</kbd> ปากรวด', '<kbd>M</kbd> แผนที่', '<kbd>Tab</kbd> เป้และประดิษฐ์', '<kbd>Esc</kbd> พักและดูปุ่ม');
  if (s.place && s.cloak > 0) L.unshift(`<b class="${s.cloak < 18 ? 'low' : ''}">กลิ่นรัง ${Math.ceil(s.cloak)}%</b>`);
  if (s.fly !== null) L.unshift(`แรงบิน ${Math.max(0, Math.round(s.fly * 100))}%`);
  const h = L.map((x) => `<span>${x}</span>`).join('');
  if (h !== slots) $('slots').innerHTML = slots = h;
  $('day').textContent =
    `วันที่ ${s.days}\n${s.place ? s.place : s.clock < 0.5 ? 'กลางวัน' : s.night < 0.5 && s.clock < 0.9 ? 'ใกล้ค่ำ' : s.clock > 0.92 ? 'ใกล้เช้า' : 'กลางคืน'}`;
}
export const setPrompt = (t: string) => {
  if ($('prompt').textContent !== t) $('prompt').innerHTML = t && t.startsWith('!') ? t.slice(1) : t && `<kbd>E</kbd> ${t}`;
};
let threatText = '';
export const setThreat = (t: string) => {
  if (t !== threatText) $('threat').textContent = threatText = t;
};
let foeKey = '';
/** เกจใจสู้ลอยเหนือหัวศัตรู */
export function setFoe(
  f: { name: string; morale: number; windup: number; open: boolean; x: number; y: number } | null,
  note: string,
) {
  const el = $('foe');
  if (el.hidden !== !f) el.hidden = !f;
  if (!f) return;
  const x = Math.min(innerWidth - 110, Math.max(110, f.x)),
    y = Math.min(innerHeight * 0.7, Math.max(128, f.y));
  el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  const key = `${f.name}|${note}|${f.morale.toFixed(3)}|${f.windup > 0}|${f.open}`;
  if (key === foeKey) return;
  foeKey = key;
  $('foeName').textContent = f.name;
  $('foeNote').textContent = note;
  $('foeBar').style.width = `${f.morale * 100}%`;
  el.classList.toggle('wind', f.windup > 0);
  el.classList.toggle('open', f.open);
}
let toastT = 0;
export function toast(t: string) {
  $('toast').textContent = t;
  $('toast').classList.add('on');
  clearTimeout(toastT);
  toastT = window.setTimeout(() => $('toast').classList.remove('on'), 3200);
}
let cardT = 0;
export function showCard(id: string) {
  const [n, l, d] = SPECIES[id];
  $('card').innerHTML = `${photo(id)}<div><h2>${n}</h2><i>${l}</i></div><p>${d}</p>`;
  $('card').classList.add('on');
  clearTimeout(cardT);
  cardT = window.setTimeout(() => $('card').classList.remove('on'), 6000);
}

/* ---------- บทพูด ---------- */
let lines: string[] = [],
  who = '',
  after: (() => void) | null = null,
  shownAt = 0;
export const talking = () => lines.length > 0;
function line() {
  const face = FACES[who];
  $('talk').classList.toggle('faced', !!face);
  $('talk').innerHTML =
    `${face ? photo(face) : ''}${who ? `<b>${who}</b>` : ''}<span class="say">${lines[0]}</span>` +
    `<small><kbd>E</kbd> ${lines.length > 1 ? 'ฟังต่อ' : 'ปิด'}</small>`;
  shownAt = performance.now();
}
export function talk(name: string, text: string[], done?: () => void) {
  lines = [...text];
  who = name;
  after = done ?? null;
  $('talk').hidden = false;
  line();
}
export function nextLine() {
  if (!lines.length || performance.now() - shownAt < 220) return;
  lines.shift();
  if (lines.length) return line();
  $('talk').hidden = true;
  const f = after;
  after = null;
  f?.();
}
$('talk').onclick = () => {
  nextLine();
  $('talk').blur();
};

/* ---------- เป้ ---------- */
export function openBag(bag: Bag, tools: Craft[], onCraft: (c: Craft) => void, onDress: () => void) {
  const d = $<HTMLDialogElement>('bag');
  const draw = () => {
    d.innerHTML = `<h2>เป้</h2><div class="items">${(Object.keys(NAMES) as (keyof Bag)[]).map((k) => `<span>${NAMES[k]} <b>${bag[k]}/${LIMIT[k]}</b></span>`).join('')}</div><h3>ประดิษฐ์</h3>${(
      Object.keys(RECIPES) as Craft[]
    )
      .map((c) => {
        const own = c !== 'camp' && tools.includes(c),
          need = Object.entries(RECIPES[c])
            .map(([k, n]) => `<span class="${bag[k as keyof Bag] < (n ?? 0) ? 'miss' : ''}">${NAMES[k as keyof Bag]} ${n}</span>`)
            .join(' + ');
        return `<div class="recipe"><div>${TOOLS[c][0]}<small>${TOOLS[c][1]}</small><small>${need}</small></div><button data-c="${c}" ${own || !canCraft(bag, c) ? 'disabled' : ''}>${own ? 'มีแล้ว' : c === 'camp' ? 'สร้างตรงนี้' : 'ทำ'}</button></div>`;
      })
      .join('')}<div class="foot"><button data-dress>แต่งตัว</button><button class="quiet" data-x>ปิด</button></div>`;
  };
  draw();
  d.onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (b?.dataset.c) {
      onCraft(b.dataset.c as Craft);
      if (d.open) draw();
    }
    if (b?.hasAttribute('data-x')) d.close();
    if (b?.hasAttribute('data-dress')) {
      d.close();
      onDress();
    }
  };
  d.showModal();
}

/* ---------- พัก ---------- */
const KEYS: [string, string][] = [
  ['W A S D', 'เดิน'],
  ['เมาส์', 'หันกล้อง ล้อเมาส์ซูม'],
  ['Shift', 'ค้าง: วิ่ง (เสียงดัง) แตะ: กลิ้งหลบ'],
  ['T', 'กลิ้งหลบ (ใช้แทนการแตะ Shift)'],
  ['C', 'ย่อง / บินลง'],
  ['Space', 'กระโดด / บินขึ้น / ร่อน'],
  ['E', 'เก็บ คุย ปีน ขี่'],
  ['Q', 'ค้างไว้เพื่อลากกลิ่น'],
  ['F', 'เปิดปิดโคม'],
  ['V', 'ค้างไว้เพื่อฉายแสงไกล'],
  ['G', 'ปากรวดล่อความสนใจ'],
  ['คลิก / X', 'จิ้มหอก ค้างแล้วปล่อยคือจิ้มแรง'],
  ['Z', 'ค้างไว้เพื่อกางร่มกัน'],
  ['R', 'ผิวปากเรียกเต่าทอง'],
  ['H', 'ฟังสวน ให้เกสรลอยนำทาง'],
  ['1 2', 'กิน ดื่ม'],
  ['M', 'แผนที่ใหญ่'],
  ['Tab', 'เป้ ประดิษฐ์ และแต่งตัว'],
];
export function openPause(o: {
  found: string[];
  marbles: number;
  quality: string;
  volume: number;
  gentle: boolean;
  onGentle(v: boolean): void;
  onQuality(q: string): void;
  onVolume(v: number): void;
  onReset(): void;
}) {
  const d = $<HTMLDialogElement>('pause'),
    all = Object.keys(SPECIES);
  d.innerHTML = `<h2>พัก</h2><div class="keys">${KEYS.map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('')}</div>
    <h3>สมุดบันทึก ${o.found.length}/${all.length} ชนิด, ลูกแก้ว ${o.marbles}/${MARBLE_TOTAL}</h3><div class="album">${all.map((k) => (o.found.includes(k) ? `<figure>${photo(k)}<figcaption>${SPECIES[k][0]}</figcaption></figure>` : `<figure class="lack"><span class="photo"></span><figcaption>ยังไม่เจอ</figcaption></figure>`)).join('')}</div>
    <h3>ตั้งค่า</h3><label>ความละเอียดภาพ <select>${[
      ['low', 'ลื่นที่สุด'],
      ['mid', 'กลาง'],
      ['high', 'สวยที่สุด'],
    ]
      .map(([v, t]) => `<option value="${v}" ${v === o.quality ? 'selected' : ''}>${t}</option>`)
      .join('')}</select></label><label>เสียง <input type="range" min="0" max="1" step="0.05" value="${o.volume}" /></label>
    <label><input type="checkbox" ${o.gentle ? 'checked' : ''} /> โหมดเดินเล่น: เจ็บครึ่งเดียว ศัตรูง้างท่านานขึ้น</label>
    <div class="foot"><button data-a="go">เล่นต่อ</button><button class="quiet" data-a="reset">เริ่มใหม่ตั้งแต่ต้น</button></div>`;
  d.querySelector('select')!.onchange = (e) => o.onQuality((e.target as HTMLSelectElement).value);
  d.querySelector<HTMLInputElement>('input[type=range]')!.oninput = (e) => o.onVolume(+(e.target as HTMLInputElement).value);
  d.querySelector<HTMLInputElement>('input[type=checkbox]')!.onchange = (e) => o.onGentle((e.target as HTMLInputElement).checked);
  d.onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (b?.dataset.a === 'go') d.close();
    if (b?.dataset.a === 'reset') {
      if (b.dataset.sure) o.onReset();
      b.dataset.sure = '1';
      b.textContent = 'กดอีกครั้งเพื่อลบเซฟ';
    }
  };
  d.showModal();
}
export function openEnd(o: { chapter?: number; days: number; marbles: number; found: number }, close: () => void) {
  const d = $<HTMLDialogElement>('end');
  const two = o.chapter === 2;
  d.innerHTML = `<h2>${two ? 'จบบทที่ 2: รังใต้ราก' : 'จบบทที่ 1: กระดิ่งของส้ม'}</h2><p>เอาตัวรอดมา ${o.days} วัน เจอเพื่อนบ้านตัวจิ๋ว ${o.found} ชนิด เก็บลูกแก้วคืนได้ ${o.marbles}/${MARBLE_TOTAL} ลูก</p><p>${two ? 'บทต่อไป: ปีนยอดมะม่วงไปรับแสงแรกของเช้า ที่ที่ปู่เคยใช้กลับบ้าน' : 'บทที่ 2 เริ่มแล้ว: ขี่ส้มข้ามไปที่เนินปากรังมดฝั่งใต้ เพื่อหาราชินีที่ซ่อมลูกแก้วได้'}</p><div class="foot"><button>เล่นในสวนต่อ</button></div>`;
  d.onclose = close;
  d.querySelector('button')!.onclick = () => d.close();
  d.showModal();
}
export const anyDialog = () => document.querySelector('dialog[open]') !== null;
export const fade = (on: boolean) => $('fade').classList.toggle('on', on);
