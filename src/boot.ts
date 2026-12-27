import '@fontsource/mali/500.css';
import '@fontsource/mali/600.css';
import '@fontsource/mali/700.css';
import './ui/style.css';

// โหลดตัวเกมแยกก้อน หน้าชื่อเกมจึงขึ้นทันที
import('./main.js').catch((e) => {
  console.error(e);
  const p = document.querySelector('#title p');
  if (p) p.textContent = 'เปิดเกมไม่สำเร็จ เบราว์เซอร์นี้อาจไม่มี WebGPU หรือ WebGL2 ลองอัปเดต Chrome, Edge หรือ Safari แล้วโหลดใหม่';
  document.getElementById('load')?.remove();
});
