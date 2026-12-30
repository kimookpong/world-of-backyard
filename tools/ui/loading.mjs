/* ถ่ายโมเดลจริงในเกมเป็นภาพโปร่งสำหรับหน้าโหลด แล้วให้ tools/ui/loading.py ตัดและรวมเป็น webp
   เปิด npm run dev ไว้ก่อน แล้วรัน
     PUPPETEER=<ที่อยู่ของ puppeteer-core> node tools/ui/loading.mjs <โฟลเดอร์ปลายทาง> [ชื่อชุด,ชื่อชุด]
   ความโปร่งหาจากการถ่ายสองครั้ง บนพื้นดำกับพื้นขาว ขอบจึงเนียนเท่าของจริง */
import { mkdirSync } from 'node:fs';
const { default: puppeteer } = await import(process.env.PUPPETEER || 'puppeteer-core');
const [, , out, only] = process.argv,
  want = (n) => !only || only.split(',').includes(n);
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--hide-scrollbars'],
  }),
  page = await browser.newPage();
page.on('pageerror', (e) => console.log('ผิดพลาด', e.message));
await page.setViewport({ width: 1600, height: 900 });
await page.goto((process.env.URL || 'http://127.0.0.1:5847/') + '?debug=1&q=high', { waitUntil: 'domcontentloaded' });
await page.waitForFunction("!document.getElementById('start').disabled", { timeout: 60000 });
const js = (s) => page.evaluate(s),
  wait = (s) => new Promise((r) => setTimeout(r, s * 1000)),
  size = (width, height) => page.setViewport({ width, height }).then(() => wait(0.15));

await js(`(async () => {
  const G = __game, seen = performance.getEntriesByType('resource').map((r) => r.name),
    use = (n) => import(seen.filter((u) => u.includes('/gfx/' + n)).pop());
  const [stage, ants, insects, props, things] = await Promise.all(['stage.js', 'ants.js', 'insects.js', 'props.js', 'things.js'].map(use));
  G.renderer.setAnimationLoop(null);
  document.querySelectorAll('body > :not(canvas)').forEach((e) => (e.style.display = 'none'));
  const S = stage.scene, cam = stage.camera, V = cam.position.constructor;
  let T = 40;
  const all = [];
  const shown = (o) => !o || (o.visible && shown(o.parent));
  S.traverse((o) => (o.isMesh || o.isSprite || o.isPoints || o.isLine) && all.push([o, shown(o)]));
  window.K = {
    G, S, cam, V, stage, ants, insects, props, things, all,
    tick(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) G.step(dt, (T += dt)); },
    /** เหลือให้เห็นเฉพาะที่ keep บอก */
    solo(keep) {
      S.fogNode = null;
      for (const [o, v] of all) o.visible = !!(v && keep(o));
      for (const [o] of all) if (o.visible) for (let p = o.parent; p; p = p.parent) p.visible = true;
    },
    under: (r) => (o) => { for (let p = o; p; p = p.parent) if (p === r) return true; return false; },
    look(from, to, fov = 20, near = 0.1, far = 900) {
      Object.assign(cam, { fov, near, far, aspect: innerWidth / innerHeight });
      this.aim = to; cam.position.set(...from); cam.lookAt(new V(...to)); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      stage.uPlayer.value.set(0, -500, 0); stage.uCam.value.copy(cam.position);
    },
    /** ย้ายแดดมาส่องจากด้านหน้า ตัวละครจะได้ไม่มืด */
    lit(x, y, z) {
      const d = new V(x, y, z).normalize(), s = stage.sun;
      stage.U.sun.value.copy(d); s.target.position.set(...this.aim); s.position.copy(s.target.position).addScaledVector(d, 150);
      s.target.updateMatrixWorld(); s.updateMatrixWorld();
    },
    shoot(bg) { S.background = bg === null ? null : stage.C(bg); G.renderer.render(S, cam); },
  };
})()`);
const snap = async (name) => {
  for (const [k, c] of [
    ['k', '#000'],
    ['w', '#fff'],
  ]) {
    await js(`K.shoot('${c}')`);
    await page.screenshot({ path: `${out}/${name}_${k}.png` });
  }
  console.log(name);
};
// พื้นหลัง: ฉากหน้าเปิดเกม ไม่มีตัวละคร
if (want('back')) {
  await js(
    `K.insects.flies.concat(K.insects.lady, K.insects.snail).forEach((b) => (b.g.visible = false)); K.G.hero.g.visible = false; for (const k in K.ants.ANT) K.ants.ANT[k].visible = false; K.G.post.render()`,
  );
  await wait(0.3);
  await js('K.G.post.render()');
  await page.screenshot({ path: `${out}/back.png` });
  await js(`K.G.hero.g.visible = true; for (const k in K.ants.ANT) K.ants.ANT[k].visible = true`);
}
if (want('hero')) {
  await size(520, 680);
  await js(`K.tick(5); K.solo(K.under(K.G.hero.g)); 0`);
  const N = 16;
  for (let i = 0; i < N; i++) {
    await js(`(() => { const h = K.G.hero, dt = 1 / 120; h.g.position.set(0, 40, 0); h.g.rotation.set(0, 0, 0); h.lantern.visible = h.spear.visible = false;
      const g = 60 + (${i} / ${N}) * Math.PI * 2; for (let j = 0; j < 40; j++) { h.gait = g; h.animate(1e-9 + (j < 39 ? dt : 0), 50 + ${i} / ${N} * 2, 'ground', ${process.env.PACE || 3.2}, {}); h.gait = g; }
      const a = ${process.env.HA || 1.15}; K.look([Math.sin(a) * -14, 41.6, Math.cos(a) * 14], [0, 41.02, 0], 12.2); K.lit(0.95, 0.75, 0.75); })()`);
    await snap('hero' + i);
  }
}
if (want('ant')) {
  await size(560, 400);
  await js(`K.tick(1); K.solo((o) => Object.values(K.ants.ANT).includes(o)); 0`);
  const N = 12;
  for (let i = 0; i < N; i++) {
    await js(`(() => { for (let k = 0; k < 46; k++) K.ants.setAnt(k, 0, k ? -900 : 40, 3, 0, (${i} / ${N}) * Math.PI * 2, k ? 0 : 1); K.ants.flushAnts();
      const a = 1.2; K.look([Math.sin(a) * -20, 43.4, 3 + Math.cos(a) * 20], [0, 40.95, 3.35], 12); K.lit(0.9, 0.9, 0.55); })()`);
    await snap('ant' + i);
  }
}
if (want('cat')) {
  await size(1000, 900);
  await js(`(() => { const G = K.G, B = G.catB; B.update = () => null; B.x = 2; B.z = 28; B.yaw = 0; B.speed = 0; Object.defineProperty(B, 'pose', { configurable: true, get: () => 'sit' });
    B.state = 'sit'; for (let i = 0; i < 160; i++) { G.cat.blink = 3; K.tick(1); } K.solo(K.under(G.cat.root)); })()`);
  for (const [n, closed, yaw, pitch] of [
    ['0', 0, -0.32, 0.2],
    ['1', 0.55, -0.32, 0.2],
    ['2', 1, -0.32, 0.2],
  ]) {
    await js(`(() => { const c = K.G.cat; let t = 9; const real = c.look; c.look = function (dt) { this.headYaw = ${yaw}; this.headPitch = ${pitch}; const h = this.lookAt, y = this.yaw; h.set(this.pos.x + Math.sin(y + this.headYaw - 0.08) * 60, this.pos.y + 14, this.pos.z + Math.cos(y + this.headYaw - 0.08) * 60);
      this.blink = 3; real.call(this, 0, 0); this.closed = ${closed}; real.call(this, 0, 0); };
      c.update(0, t); c.look = real; const p = c.pos; K.look([p.x - 6, p.y + 30, p.z + 118], [p.x - 0.5, p.y + 24.2, p.z], 20.5); K.lit(-0.42, 0.34, 0.85); })()`);
    await snap('cat' + n);
  }
}
if (want('grass')) {
  await size(1600, 700);
  await js(`K.tick(1); K.solo((o) => o.isInstancedMesh && !o.geometry.morphAttributes.position && o.count > 200)`);
  for (const [i, x, z, near, far] of [
    [0, 40, -30, 19, 25],
    [1, -48, -92, 20, 25],
  ]) {
    await js(
      `(() => { const x = ${x}, z = ${z}, y = K.G.W.heightAt(x, z); K.look([x, y + 7, z + 26], [x, y + 7, z], 32, ${near}, ${far}); })()`,
    );
    await snap('grass' + i);
  }
}
if (want('fly')) {
  await size(620, 520);
  await js(`K.tick(1); K.solo(K.under(K.insects.flies[0].g)); 0`);
  for (let i = 0; i < 8; i++) {
    await js(`(() => { const b = K.insects.flies[0]; b.g.scale.setScalar(1); b.g.position.set(0, 40, 0); b.g.rotation.set(-0.3, 1.15, 0.1);
      b.wings.forEach((w) => (w.rotation.z = w.userData.s * (0.5 + 0.75 * Math.sin((${i} / 8) * Math.PI * 2)))); K.look([0, 47, 21], [0, 40.3, 0], 24); K.lit(0.2, 0.9, 0.8); })()`);
    await snap('fly' + i);
  }
}
await browser.close();
