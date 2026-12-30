import '@fontsource/mali/500.css';
import '@fontsource/mali/600.css';
import '@fontsource/mali/700.css';
import './ui/style.css';
import back from './assets/loading/back.webp';
import catMesh from './assets/cat/cat.mesh?url';
import tufts from './assets/cat/tufts.mesh?url';
import catColor from './assets/cat/cat-color.webp';
import heroMesh from './assets/hero/hero.mesh?url';
import heroColor from './assets/hero/hero-color.webp';
import heroRelief from './assets/hero/hero-relief.webp';
import { prefetch } from './core/assets';
import { report } from './core/loading';
import { openLoading } from './ui/loading';
import { openSettings } from './ui/settings';

const root = document.getElementById('loading')!,
  view = openLoading(root);
root.querySelector('.back')!.innerHTML = `<img src="${back}" alt="" />`;

// ตั้งค่าได้ตั้งแต่ยังโหลดไม่เสร็จ ระบบเสียงเริ่มเมื่อผู้เล่นขยับแถบเสียงครั้งแรก
document.querySelectorAll<HTMLElement>('[data-setup]').forEach((b) => {
  b.onclick = () =>
    openSettings(async (v, settled) => {
      if (!settled) return;
      const { setVolume, sfx, startAudio } = await import('./core/audio');
      startAudio(v);
      setVolume(v);
      sfx.marble();
    });
});

// ภาพหน้าโหลดมาก่อน แล้วไฟล์เกมทุกก้อนดึงพร้อมกัน
view.drawn
  .then(() => {
    prefetch(
      [
        [heroMesh, 940],
        [heroColor, 580],
        [heroRelief, 566],
        [catMesh, 575],
        [tufts, 616],
        [catColor, 104],
      ],
      (v) => report('files', v),
    );
    return import('./main.js');
  })
  .then(
    () => view.finish(),
    (e) => {
      console.error(e);
      view.fail('เปิดเกมไม่สำเร็จ เบราว์เซอร์นี้อาจไม่มี WebGPU หรือ WebGL2 ลองอัปเดต Chrome, Edge หรือ Safari แล้วโหลดใหม่');
    },
  );
