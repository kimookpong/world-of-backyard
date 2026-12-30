/* แบบฟอร์มตั้งค่า ใช้หน้าเดียวกันทั้งก่อนเล่นและตอนพัก */
import { running, saveSettings, settings, type Quality } from '../core/settings';

const LOOKS: [Quality, string, string][] = [
  ['low', 'ลื่นที่สุด', 'เหมาะกับทุกเครื่อง'],
  ['mid', 'กลาง', 'หญ้าแน่นขึ้น ขอบเนียน'],
  ['high', 'สวยที่สุด', 'หญ้าเต็มสวน เงาคมชัด'],
];
export const KEYS: [string, string][] = [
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
export const keyList = () => `<div class="keys">${KEYS.map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('')}</div>`;

const percent = (v: number) => `${Math.round(v * 100)}%`;
export const settingsHtml = () => {
  const s = settings,
    now = s.gfx ?? running;
  return `<fieldset class="looks"><legend>ภาพ</legend>${LOOKS.map(
    ([v, t, d]) =>
      `<label><input type="radio" name="gfx" value="${v}" ${v === now ? 'checked' : ''} /><b>${t}</b><small>${d}</small></label>`,
  ).join('')}</fieldset>
  <p class="later" role="status"></p>
  <label class="dial"><span>เสียง</span><input type="range" name="volume" min="0" max="1" step="0.05" value="${s.volume}" /><output>${percent(s.volume)}</output></label>
  <label class="dial"><span>ความไวเมาส์</span><input type="range" name="sense" min="0.3" max="2.5" step="0.1" value="${s.sense}" /><output>${percent(s.sense)}</output></label>
  <label class="tick"><input type="checkbox" name="flip" ${s.flip ? 'checked' : ''} /><span>กลับแกนกล้องขึ้นลง</span></label>
  <label class="tick"><input type="checkbox" name="gentle" ${s.gentle ? 'checked' : ''} /><span>โหมดเดินเล่น <small>เจ็บครึ่งเดียว ศัตรูง้างท่านานขึ้น</small></span></label>
  ${document.fullscreenEnabled ? `<label class="tick"><input type="checkbox" name="full" ${document.fullscreenElement ? 'checked' : ''} /><span>เต็มจอ</span></label>` : ''}`;
};

/** ผูกปุ่มทั้งหมดในกล่อง d เสียงเปลี่ยนทันที ส่วนภาพรอปิดกล่องก่อน */
export function wireSettings(d: HTMLElement, onVolume?: (v: number, settled: boolean) => void) {
  const note = d.querySelector<HTMLElement>('.later')!;
  const tell = () => {
    note.textContent = settings.gfx && settings.gfx !== running ? 'ภาพแบบใหม่จะเริ่มใช้ตอนปิดหน้านี้ สวนจะโหลดใหม่ครู่เดียว' : '';
  };
  tell();
  const on = (settled: boolean) => (e: Event) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'gfx') settings.gfx = t.value as Quality;
    else if (t.name === 'volume' || t.name === 'sense') {
      settings[t.name] = +t.value;
      t.parentElement!.querySelector('output')!.textContent = percent(+t.value);
      if (t.name === 'volume') onVolume?.(settings.volume, settled);
    } else if (t.name === 'flip' || t.name === 'gentle') settings[t.name] = t.checked;
    else if (t.name === 'full' && settled) {
      const done = t.checked ? document.documentElement.requestFullscreen() : document.exitFullscreen();
      done.catch(() => (t.checked = !!document.fullscreenElement));
    } else return;
    saveSettings();
    tell();
  };
  const box = d.querySelector<HTMLElement>('.settings') ?? d;
  box.oninput = on(false);
  box.onchange = on(true);
}
/** เลือกระดับภาพไว้ต่างจากที่ใช้อยู่ ต้องโหลดสวนใหม่ */
export const needsReload = () => !!settings.gfx && settings.gfx !== running;
export function reload() {
  const u = new URL(location.href);
  u.searchParams.delete('q');
  location.replace(u);
}

export function openSettings(onVolume?: (v: number, settled: boolean) => void) {
  const d = document.getElementById('setup') as HTMLDialogElement;
  d.innerHTML = `<h2>ตั้งค่า</h2><div class="settings">${settingsHtml()}</div><details><summary>ปุ่มที่ใช้ในเกม</summary>${keyList()}</details><div class="foot"><button data-a="go">เสร็จแล้ว</button></div>`;
  wireSettings(d, onVolume);
  d.querySelector<HTMLButtonElement>('[data-a=go]')!.onclick = () => d.close();
  d.onclose = () => needsReload() && reload();
  d.showModal();
}
