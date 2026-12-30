/* หน้าโหลด: เด็กเดินบนเถาวัลย์ที่งอกตามความคืบหน้าจริง
   ทุกอย่างขยับด้วย transform กับ opacity ซึ่งการ์ดจอเดินต่อเองได้ ภาพจึงไม่ค้างตอนเกมสร้างสวน */
import './loading.css';
import hero from '../assets/loading/hero.webp';
import ant from '../assets/loading/ant.webp';
import fly from '../assets/loading/fly.webp';
import cat from '../assets/loading/cat.webp';
import lids from '../assets/loading/lids.webp';
import near from '../assets/loading/grass0.webp';
import mid from '../assets/loading/grass1.webp';
import vine from '../assets/loading/vine.webp';
import leaf from '../assets/ui/leaf.webp';
import { onProgress } from '../core/loading';

const TIPS = [
  'กด H เพื่อฟังสวน เกสรจะลอยนำทางไปที่ภารกิจ',
  'หญ้าสูงคือเพื่อน กด C ย่องแล้วซ่อนในนั้น ยักษ์จะมองไม่เห็น',
  'เต่าทองตกใจง่าย ย่องเข้าไปแล้วยืนนิ่งๆ ให้มันดม',
  'กด 1 กินลูกไม้ กด 2 ดื่มน้ำค้าง อย่าปล่อยให้หิวจนหมดแรง',
  'แตะ Shift เพื่อกลิ้งหลบ แต่ถ้าค้างไว้จะวิ่งเสียงดัง',
  'กด M เพื่อเปิดแผนที่ใหญ่ของสวน',
];
const STAGES: [number, string][] = [
  [0, 'กำลังปลุกเจ้าส้ม'],
  [0.4, 'กำลังปลูกหญ้า'],
  [0.62, 'กำลังแต้มแสงแดด'],
  [0.96, 'สวนพร้อมแล้ว'],
];
/** เด็กเริ่มและจบตรงไหนของจอ เป็นส่วนของความกว้าง */
const FROM = 0.13,
  TO = 0.84;
const LEAVES = Array.from({ length: 13 }, (_, i) => {
  const wob = Math.sin(i * 12.9898) * 43758.5453,
    r = wob - Math.floor(wob);
  return { x: 0.03 + i * 0.073 + r * 0.02, up: i % 2 === 0, turn: -28 - r * 34, size: 0.8 + r * 0.45 };
});

export function openLoading(root: HTMLElement) {
  const img = (src: string, cls = '') => `<img src="${src}" alt="" class="${cls}" draggable="false" />`,
    walker = (src: string, cls: string) => `<div class="walk ${cls}">${img(src)}</div>`;
  root.querySelector('.scene')!.innerHTML = `
    <div class="rays"><i></i><i></i><i></i></div>
    <div class="cat"><div class="rise"><div class="breathe">${img(cat)}<div class="lids">${img(lids)}</div></div></div></div>
    <div class="grass mid"><div>${img(mid)}${img(mid)}${img(mid)}</div></div>
    <div class="flight"><div class="hover">${walker(fly, 'fly')}</div></div>
    <div class="path">
      <div class="stem"><div>${img(vine)}</div></div>
      ${LEAVES.map((l) => `<div class="leaf ${l.up ? 'up' : ''}" style="left:${l.x * 100}%;--turn:${l.turn}deg;--size:${l.size}">${img(leaf)}</div>`).join('')}
      <div class="party">${walker(ant, 'ant a3')}${walker(ant, 'ant a2')}${walker(ant, 'ant a1')}${walker(hero, 'hero')}<div class="bud">${img(leaf)}${img(leaf)}</div></div>
    </div>
    <div class="grass near"><div>${img(near)}${img(near)}${img(near)}</div></div>
    <div class="motes">${'<i></i>'.repeat(9)}</div>`;
  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!,
    stem = $('.stem'),
    inner = $('.stem > div'),
    party = $('.party'),
    rise = $('.rise'),
    leaves = [...root.querySelectorAll<HTMLElement>('.leaf')],
    say = $('.stage'),
    num = $('.count'),
    tip = $('.tip');

  let real = 0,
    shown = 0,
    ended = false;
  /** สั่งให้ทุกชิ้นเลื่อนไปที่ p พร้อมกัน ใช้เวลาเท่ากัน จึงตรงกันตลอดทาง */
  const glide = (p: number, sec: number) => {
    const x = FROM + (TO - FROM) * p,
      ease = `transform ${sec}s cubic-bezier(.3,.55,.5,1)`;
    for (const e of [stem, inner, party]) e.style.transition = ease;
    rise.style.transition = `transform ${sec * 1.4}s cubic-bezier(.3,.6,.4,1)`;
    stem.style.transform = `translateX(${(x - 1) * 100}%)`;
    inner.style.transform = `translateX(${(1 - x) * 100}%)`;
    party.style.transform = `translateX(${x * 100}%)`;
    rise.style.transform = `translateY(${(1 - Math.min(1, p * 1.25)) * 62}%)`;
  };
  glide(0, 0);
  void party.offsetWidth;
  onProgress((v) => {
    real = v;
    // นำหน้าไปอีกนิดช้าๆ เผื่อช่วงที่เครื่องยุ่งจนรายงานไม่ได้
    if (!ended) glide(Math.min(0.97, v + 0.1), v ? 1.5 : 3);
  });
  let n = Math.floor(Math.random() * TIPS.length);
  tip.textContent = TIPS[n];
  const talk = setInterval(() => {
    tip.classList.add('swap');
    setTimeout(() => {
      tip.textContent = TIPS[(n = (n + 1) % TIPS.length)];
      tip.classList.remove('swap');
    }, 350);
  }, 5200);
  const watch = setInterval(() => {
    const at = new DOMMatrixReadOnly(getComputedStyle(party).transform).m41 / party.offsetWidth;
    shown = Math.max(shown, Math.min(1, (at - FROM) / (TO - FROM)));
    if (ended && shown > 0.995) shown = 1;
    leaves.forEach((l, i) => l.classList.toggle('open', LEAVES[i].x < FROM + (TO - FROM) * shown - 0.015));
    num.textContent = `${Math.round(shown * 100)}%`;
    say.textContent = STAGES.findLast(([a]) => (ended ? 1 : Math.min(real, 0.95)) >= a)![1];
  }, 90);
  const stop = () => (clearInterval(watch), clearInterval(talk));

  const art = Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))).then(() =>
    root.classList.add('drawn'),
  );

  return {
    /** ภาพของหน้าโหลดพร้อมแล้ว ค่อยเริ่มดึงไฟล์เกม เน็ตช้าก็ไม่รอนาน */
    drawn: Promise.race([art, new Promise((r) => setTimeout(r, 1500))]),
    /** โหลดครบ: เดินให้ถึงเจ้าส้ม แล้วแหวกหญ้าเข้าฉากจริง */
    async finish() {
      ended = true;
      root.classList.add('ready');
      const left = 1 - shown;
      glide(1, 0.35 + left * 0.9);
      await new Promise((r) => setTimeout(r, 450 + left * 900));
      document.body.classList.remove('loading');
      root.classList.add('open');
      setTimeout(() => {
        stop();
        root.remove();
      }, 1500);
    },
    fail(message: string) {
      ended = true;
      stop();
      root.classList.add('failed');
      say.textContent = message;
      num.textContent = '';
      tip.textContent = '';
    },
  };
}
