import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // ส่วนเสริมของ three อ้าง 'three' ให้ชี้มาที่ตัวเดียวกับ WebGPU เพื่อไม่ให้มีสองชุด
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  build: { target: 'esnext', chunkSizeWarningLimit: 2500 },
  // 4173 ชนกับงานอื่นในเครื่อง ใช้พอร์ตของเกมเองทั้งตอนพัฒนาและตอนพรีวิว
  server: { port: 5847, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5848, strictPort: true, host: '127.0.0.1' },
  test: { include: ['tests/**/*.test.ts'] },
});
