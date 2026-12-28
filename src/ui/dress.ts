/** หน้าต่างแต่งตัว: แผงข้างจอ ตัวละครจริงยืนอยู่ข้างๆ เห็นผลทันที */
import * as O from '../game/outfit';
import type { Bag } from '../game/survival';
import { NAMES } from './hud';
import icons from '../assets/hero/items.webp';

export type Tab = O.Slot | 'self';
/** ลำดับรูปในแผ่น items.webp */
const ICONS: O.ItemId[] = [
  'straw',
  'plumeria',
  'glowcap',
  'vest',
  'leaf',
  'jewel',
  'pouch',
  'silk',
  'wings',
  'boots',
  'sandals',
  'moss',
];
const recipe = (bag: Bag, m: Partial<Bag>) =>
  (Object.entries(m) as [keyof Bag, number][])
    .map(([k, n]) => `<span class="${bag[k] < n ? 'miss' : ''}">${NAMES[k]} ${bag[k]}/${n}</span>`)
    .join(' ');

export interface DressView {
  outfit: O.Outfit;
  bag: Bag;
  /** หน้าเปิดเกมให้ปรับแค่หน้าตา */
  selfOnly?: boolean;
  onChange(what: 'wear' | 'made'): void;
  onTab(t: Tab): void;
  /** ลากเมาส์นอกแผงเพื่อหมุนตัว */
  onTurn(dx: number): void;
  onClose(): void;
}

export function openDress(v: DressView) {
  const d = document.getElementById('dress') as HTMLDialogElement,
    o = v.outfit;
  let tab: Tab = v.selfOnly ? 'self' : 'head';

  const itemRow = (i: O.ItemId) => {
    const it = O.item(i),
      own = o.owned.includes(i),
      worn = o.wear[it.slot] === i,
      shown = o.show[it.slot] === i,
      n = ICONS.indexOf(i),
      state = worn && shown ? 'ใส่อยู่' : worn ? 'ใส่อยู่ แต่โชว์หน้าตาชิ้นอื่น' : shown ? 'โชว์แค่หน้าตา' : '',
      pic = `<i style="background-image:url(${icons});background-position:${((n % 4) / 3) * 100}% ${(Math.floor(n / 4) / 2) * 100}%"></i>`;
    if (!own)
      return `<div class="piece lack">${pic}<div><b>${it.name}</b><small>${it.gain}</small><small>${it.how}</small>${
        it.make ? `<small>${recipe(v.bag, it.make)}</small>` : ''
      }</div>${it.make ? `<button data-sew="${i}" ${O.canSew(o, v.bag, i) ? '' : 'disabled'}>เย็บ</button>` : ''}</div>`;
    return `<div class="piece ${worn || shown ? 'on' : ''}"><button class="pick" data-wear="${i}" aria-pressed="${worn && shown}">${pic}<span><b>${it.name}</b><small>${it.gain}${it.cost ? ` <em>${it.cost}</em>` : ''}</small>${state ? `<small class="state">${state}</small>` : ''}</span></button>${
      shown ? '' : `<button class="quiet" data-look="${i}">โชว์แค่หน้าตา</button>`
    }</div>`;
  };
  const dyes = (s: O.Slot) => {
    const now = o.dye[s] ?? '',
      next = Object.keys(O.DYES).filter((k) => !o.dyes.includes(k));
    return `<h3>สี</h3><div class="inks"><button class="ink plain" data-dye="" aria-pressed="${!now}" aria-label="สีเดิม">เดิม</button>${o.dyes
      .map(
        (k) =>
          `<button class="ink" data-dye="${k}" aria-pressed="${now === k}" aria-label="${O.DYES[k].name}" title="${O.DYES[k].name}" style="--c:${O.DYES[k].hex}"></button>`,
      )
      .join('')}</div>${
      next.length
        ? `<div class="mixes">${next
            .map(
              (k) =>
                `<div><i style="--c:${O.DYES[k].hex}"></i><span>${O.DYES[k].name}<small>${recipe(v.bag, O.DYES[k].make)}</small></span><button data-mix="${k}" ${O.canMix(o, v.bag, k) ? '' : 'disabled'}>ผสม</button></div>`,
            )
            .join('')}</div>`
        : ''
    }`;
  };
  const self = () => {
    const row = (key: keyof O.Self, list: [string, string][]) =>
      list
        .map(
          ([hex, name], n) =>
            `<button class="ink" data-self="${key}" data-n="${n}" aria-pressed="${o.self[key] === n}" aria-label="${name}" title="${name}" style="--c:${hex}"></button>`,
        )
        .join('');
    return `<h3>สีผิว</h3><div class="inks">${row(
      'skin',
      O.SKINS.map((h, n): [string, string] => [h, `สีผิว ${n + 1}`]),
    )}</div><h3>ทรงผม</h3><div class="inks">${O.STYLES.map(
      ([, name], n) =>
        `<button class="chip" data-self="style" data-n="${n}" aria-pressed="${o.self.style === n}">${name}</button>`,
    ).join('')}</div><h3>สีผม</h3><div class="inks">${row('hair', O.HAIRS)}</div>`;
  };
  const draw = () => {
    const tabs: [Tab, string][] = [...O.SLOTS.map((s): [Tab, string] => [s, O.SLOT_NAMES[s]]), ['self', 'ตัวเรา']],
      top = d.scrollTop,
      f = document.activeElement as HTMLElement | null,
      keep =
        f && d.contains(f)
          ? Object.entries(f.dataset)
              .map(([k, x]) => `[data-${k}="${x}"]`)
              .join('')
          : '';
    d.innerHTML = `${
      v.selfOnly
        ? '<h2>หน้าตาของเรา</h2>'
        : `<h2>แต่งตัว</h2><div class="tabs" role="tablist">${tabs
            .map(([t, n]) => `<button role="tab" data-tab="${t}" aria-selected="${t === tab}">${n}</button>`)
            .join('')}</div>`
    }${tab === 'self' ? self() : `<div class="pieces">${O.itemsOf(tab).map(itemRow).join('')}</div>${dyes(tab)}`}<div class="foot"><button data-x="">เสร็จแล้ว</button><small>ลากข้างนอกแผงเพื่อหมุนตัว</small></div>`;
    d.scrollTop = top;
    // วาดใหม่แล้วโฟกัสของคีย์บอร์ดต้องอยู่ที่เดิม
    if (keep) (d.querySelector(keep) as HTMLElement | null)?.focus();
  };
  d.onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    const s = b.dataset;
    if ('x' in s) return d.close();
    if (s.tab) {
      tab = s.tab as Tab;
      d.scrollTop = 0;
      v.onTab(tab);
    } else if (s.wear || s.look) {
      O.put(o, (s.wear ?? s.look) as O.ItemId, !s.wear);
      v.onChange('wear');
    } else if (s.sew) {
      if (!O.sew(o, v.bag, s.sew as O.ItemId)) return;
      O.put(o, s.sew as O.ItemId);
      v.onChange('made');
    } else if (s.mix) {
      if (!O.mix(o, v.bag, s.mix)) return;
      if (tab !== 'self') o.dye[tab] = s.mix;
      v.onChange('made');
    } else if (s.dye !== undefined && tab !== 'self') {
      if (s.dye) o.dye[tab] = s.dye;
      else delete o.dye[tab];
      v.onChange('wear');
    } else if (s.self) {
      o.self[s.self as keyof O.Self] = Number(s.n);
      v.onChange('wear');
    }
    draw();
  };
  let held = false;
  d.onpointerdown = (e) => {
    held = e.target === d && !inside(d, e);
    if (held) d.setPointerCapture(e.pointerId);
  };
  d.onpointermove = (e) => held && v.onTurn(e.movementX);
  d.onpointerup = d.onpointercancel = () => (held = false);
  d.onclose = v.onClose;
  draw();
  d.showModal();
  v.onTab(tab);
}
const inside = (d: HTMLElement, e: PointerEvent) => {
  const r = d.getBoundingClientRect();
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
};
