/* World of Backyard: ประกอบภาพ ตรรกะ และการควบคุมเข้าด้วยกัน */
import * as THREE from 'three/webgpu';
import * as W from './world/terrain';
import { World, insidePot } from './world/colliders';
import { clearSight } from './world/sight';
import { caveCeil, inCave, isCave } from './world/cave';
import { ABYSS, ROOTS, isTree, treeGround } from './world/tree';
import { cave } from './gfx/cave.js';
import { ANT } from './gfx/ants.js';
import { createNest } from './nest.js';
import { createTree } from './tree.js';
import { createFight } from './fight.js';
import { LOD, QS, U, camera, lamp, makeGhosts, renderer, scene, setTime, sky, sun, uCam, uCat, uPlayer } from './gfx/stage.js';
import './gfx/ground.js';
import './gfx/grass.js';
import { updateMimosa } from './gfx/props.js';
import { bees, dragon, flies, jewel, lady, rhino, snail } from './gfx/insects.js';
import { bird, mouse } from './gfx/giants.js';
import './gfx/particles.js';
import { cat } from './gfx/cat.js';
import { hero } from './gfx/hero.js';
import * as X from './gfx/things.js';
import { bits, roller, stars } from './gfx/foes.js';
import { post, ghostPass, scenePass, sceneDepth, uFocus, uHurt, uRange } from './gfx/post.js';
import { Bird, Cat, Lady, LostAnts, Mouse, Rhino, Spider } from './creatures/brains';
import {
  ELDER_AT,
  angTo,
  antPos,
  placeBird,
  placeLady,
  placeMouse,
  placeRhino,
  placeSpider,
  updateAmbient,
  updateAnts,
} from './creatures/ambient.js';
import { NECTAR_FULL, Signals } from './game/signals';
import * as S from './game/survival';
import { ELDER, ENDING, INTRO, currentGoal, nextMark } from './game/story';
import { settings } from './core/settings';
import { report } from './core/loading';
import { SAVE_KEY, freshSave, parseSave } from './core/save';
import { ambience, setVolume, sfx, startAudio } from './core/audio';
import * as ui from './ui/hud';
import * as O from './game/outfit';
import { openDress } from './ui/dress';
import { drawMini, openMap, prepareMaps } from './ui/map';

const { clamp, lerp, heightAt, potFloor } = W;
const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---------- สถานะ ---------- */
let st = freshSave();
let mode = 'title', // title | play | cut
  greet = 1;
let move = 'foot'; // foot | spring | lady | cat
const world = new World();
world.shards = W.SHARDS.map(([x, z]) => ({ x, z, r: 3.4, down: false }));
const sig = new Signals();
let ants = new LostAnts(),
  ladyB = new Lady(),
  rhinoB = new Rhino(),
  spiderB = new Spider(),
  catB = new Cat(),
  birdB = new Bird(),
  mouseB = new Mouse();
const pl = {
  p: V(0, 0, 0),
  v: V(),
  yaw: Math.PI,
  ground: true,
  air: 0,
  coyote: 0,
  stride: 0,
  wet: 0,
  sneak: false,
  spring: null,
  climb: 0,
  charge: 0,
  fall: 0,
  safe: V(),
  hurt: 0,
  grace: 0,
};
const cam = { yaw: 0.12, pitch: 0.2, dist: 7.8, auto: 0, room: 1, duel: 0, lift: 0, near: 1 };
/** ผลของชุดที่ใส่อยู่ คำนวณใหม่เมื่อเปลี่ยนชุด */
let fx = O.effects(O.BASIC);
/** หน้าต่างแต่งตัว: ช่องที่ดูอยู่ มุมที่ผู้เล่นหมุน และน้ำหนักการหันหน้าหากล้อง */
let dressing = null,
  turn = 0,
  gift = 0;
const respawn = new Map(); // id วัสดุ -> วินาทีที่เหลือ
let lit = false,
  fly = 1,
  tAbs = 0,
  night = -1,
  saveT = 0,
  pebble = null,
  bridgeSaid = false,
  cut = null,
  lastGoal = '',
  busy = false, // กำลังเตรียมฉากใหม่หลังจอมืด หยุดวาดไว้ก่อน
  mark = null,
  markName = '',
  sunI = 0;
const inPlay = () => mode === 'play' && !ui.talking() && !ui.anyDialog();

/* ---------- เซฟ ---------- */
function save() {
  if (mode === 'title' || st.flags.rang !== st.flags.done) return; // ไม่เซฟกลางฉากจบ
  const p = pl.safe;
  st.pos = [p.x, p.z];
  st.found = [...found];
  localStorage.setItem(SAVE_KEY, JSON.stringify(st));
}
function load(s) {
  st = s;
  aerie.load();
  pl.p.set(s.pos[0], heightAt(...s.pos) + 0.05, s.pos[1]);
  pl.safe.copy(pl.p);
  found.clear();
  s.found.forEach((f) => found.add(f));
  s.marbles.forEach((i) => (X.marbles[i].visible = false));
  s.shards.forEach((i) => topple(i, true));
  if (s.camp) placeCamp(s.camp);
  if (s.flags.antsHome) {
    ants.state = 'home';
    bridgeSaid = true;
  }
  if (s.flags.lady) ladyB.state = 'friend';
  if (s.flags.mouse) mouseB.feed();
  X.feather.visible = !s.flags.feather;
  if (s.flags.done) befriend();
  dressUp();
  nest.load();
}
addEventListener('pagehide', save);

/* ---------- เหตุการณ์ในโลก ---------- */
const found = new Set();
let cardWait = 0;
function discover(id) {
  if (found.has(id) || cardWait > 0) return;
  found.add(id);
  cardWait = 6.5;
  ui.showCard(id);
}
function topple(i, instant) {
  const s = X.shards[i];
  world.shards[i].down = true;
  s.falling = true;
  if (instant) s.fall = 1;
  if (!st.shards.includes(i)) st.shards.push(i);
}
function placeCamp(c) {
  st.camp = c;
  X.camp.position.set(c.x, heightAt(c.x, c.z) - 0.05, c.z);
  X.camp.rotation.y = c.yaw;
  X.camp.visible = true;
}
function befriend() {
  st.flags.done = true;
  X.bell.visible = false;
  cat.collar.visible = true;
  catB.state = 'friend';
}
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
/** prep = งานที่ต้องเสร็จก่อนจึงเปิดจอ เช่นโหลดฉากใหม่ */
async function blackout(fn, prep = null, then = 'play') {
  mode = 'cut';
  ui.fade(true);
  await wait(0.75);
  if (prep) {
    ui.fade(true, 'กำลังปีนขึ้นต้นมะม่วง…');
    try {
      await prep();
    } catch (e) {
      console.error(e);
      mode = 'play';
      ui.fade(false);
      return void ui.toast('โหลดต้นมะม่วงไม่สำเร็จ เช็กอินเทอร์เน็ตแล้วลองปีนอีกครั้ง');
    }
  }
  fn();
  pl.v.set(0, 0, 0);
  pl.fall = pl.hurt = 0;
  pl.grace = 5;
  fight.reset();
  await wait(0.5);
  ui.fade(false);
  mode = then;
  if (then === 'play') save();
}
function warp(x, z) {
  cam.snap = true;
  pl.p.set(x, heightAt(x, z), z);
  pl.safe.copy(pl.p);
  move = 'foot';
}
const homeSpot = () => (st.camp ? [st.camp.x + Math.sin(st.camp.yaw) * 1.2, st.camp.z + Math.cos(st.camp.yaw) * 1.2] : W.SPAWN);
function hurt(n) {
  st.body.hp = Math.max(0, st.body.hp - n * fx.pain * (settings.gentle ? 0.5 : 1));
  pl.hurt = 1;
  sfx.hurt();
}
function nextMorning() {
  if (st.clock > 0.03) st.days++;
  st.clock = 0.01;
}
function faint() {
  if (isTree(pl.p.x))
    return blackout(() => {
      S.faint(st.body, st.bag);
      nextMorning();
      aerie.faint();
      ui.toast('มดช่างเย็บช่วยกันแบกเรามาวางในที่อุ่น ของในเป้หล่นหายไปครึ่งหนึ่ง');
    });
  if (isCave(pl.p.x))
    return blackout(() => {
      S.faint(st.body, st.bag);
      nextMorning();
      warp(...nest.bed);
      nest.calm();
      ui.toast('มดพี่เลี้ยงหามเรามานอนในห้องอนุบาล ของในเป้หล่นหายไปครึ่งหนึ่ง');
    });
  blackout(() => {
    S.faint(st.body, st.bag);
    nextMorning();
    warp(...homeSpot());
    spiderB = new Spider();
    ui.toast(st.camp ? 'ตื่นขึ้นมาในที่พัก ของในเป้หล่นหายไปครึ่งหนึ่ง' : 'ตื่นขึ้นมาตรงที่เริ่มต้น ของในเป้หล่นหายไปครึ่งหนึ่ง');
  });
}
function caught() {
  sfx.purr();
  blackout(() => {
    warp(W.CAT_BED[0] + 17, W.CAT_BED[1] + 13);
    [catB.x, catB.z] = W.CAT_BED;
    catB.reset();
    st.body.hp = Math.max(8, st.body.hp - 8);
    ui.toast('ส้มคาบเรามาวางบนที่นอน แล้วหลับไป ค่อยๆ ย่องออกไปนะ');
  });
}
function snatched() {
  sfx.hurt();
  blackout(() => {
    warp(...W.NEST);
    st.body.hp = Math.max(8, st.body.hp - 8);
    ui.toast('นกคาบเรามาทิ้งไว้ในรัง ในรังมีขนนกตกอยู่');
  });
}
function tunnel(to) {
  sfx.land(0.3);
  blackout(() => {
    warp(to[0] + 3, to[1] + 2);
    ui.toast('มุดโพรงมาโผล่อีกฝั่ง');
  });
}
function feedMouse() {
  st.bag.berry--;
  mouseB.feed();
  st.flags.mouse = true;
  sfx.eat();
  sfx.goal();
  ui.toast('หนูกินลูกไม้หมดในคำเดียว แล้วเปิดโพรงลัดข้ามร่องน้ำให้ใช้');
  save();
}
function sleep() {
  sfx.craft();
  blackout(() => {
    nextMorning();
    st.body.food = Math.max(20, st.body.food - 16);
    st.body.water = Math.max(20, st.body.water - 18);
    st.body.warm = st.body.stamina = 100;
    st.body.hp = Math.min(100, st.body.hp + 45);
    warp(...homeSpot());
    ui.toast(`เช้าวันที่ ${st.days}`);
  });
}
function ringBell() {
  st.flags.rang = true;
  sfx.bell();
  X.showRing(...X.bell.position.toArray(), 40);
  if (move === 'lady') dismount(true);
  mode = 'cut';
  cut = { t: 0, next: 1.6, stage: 'wait' };
  document.body.classList.add('scene');
  catB.call();
}
function endScene() {
  ui.talk('', ENDING, () => {
    befriend();
    sfx.goal();
    cut = null;
    mode = 'play';
    document.body.classList.remove('scene');
    save();
    ui.openEnd({ days: st.days, marbles: st.marbles.length, found: found.size }, () => ui.toast('ส้มรออยู่หน้ากระถาง'));
  });
}

/* ---------- สิ่งที่กด E ได้ ---------- */
const PICK = {
  berry: 'เก็บลูกไม้',
  dew: 'เก็บน้ำค้าง',
  fiber: 'เก็บฟาง',
  thorn: 'หักหนาม',
  resin: 'แกะยางไม้',
  petal: 'เก็บกลีบดอก',
  leaf: 'เก็บใบไม้',
};
function interactable() {
  if (move === 'lady') return W.waterDepth(pl.p.x, pl.p.z) > 0.3 ? null : { text: 'ลงจากเต่าทอง', act: () => dismount() };
  if (move === 'cat') return { text: 'ลงจากหัวส้ม', act: () => dismount() };
  if (move === 'spring')
    return {
      text: '!<kbd>W</kbd> ปีน &nbsp;ค้าง <kbd>Space</kbd> แล้วปล่อยเพื่อดีดตัว &nbsp;<kbd>E</kbd> ลง',
      act: () => ((move = 'foot'), (pl.spring = null)),
    };
  const p = pl.p,
    c = [];
  const add = (x, y, z, r, text, act, bias = 0) => {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < r && Math.abs(y - p.y) < 4) c.push({ d: d + bias, text, act });
  };
  if (isCave(p.x)) {
    nest.interact(add);
    return c.sort((a, b) => a.d - b.d)[0] ?? null;
  }
  if (isTree(p.x)) {
    fight.pick(add);
    aerie.interact(add);
    return c.sort((a, b) => a.d - b.d)[0] ?? null;
  }
  if (st.flags.repaired) add(ROOTS[0], p.y, ROOTS[1], 7, 'ปีนขึ้นต้นมะม่วง', aerie.enter);
  if (st.flags.done) add(W.ANTHILL[0], p.y, W.ANTHILL[1], 7, 'ลงไปในรังมด', nest.enter);
  for (const r of W.RESOURCES) if (!respawn.has(r.id)) add(r.x, heightAt(r.x, r.z), r.z, 2.1, PICK[r.kind], () => gather(r));
  for (const [x, z] of W.NECTAR)
    if (st.nectar < NECTAR_FULL - 5)
      add(
        x,
        heightAt(x, z),
        z,
        2.4,
        'เก็บน้ำหวาน',
        () => ((st.nectar = NECTAR_FULL), sfx.drink(), ui.toast('กดค้าง Q แล้วเดินเพื่อลากกลิ่นน้ำหวาน')),
      );
  W.SPRINGS.forEach((s, i) =>
    add(
      s.x,
      heightAt(s.x, s.z),
      s.z,
      2,
      'ปีนหญ้าสปริง',
      () => ((move = 'spring'), (pl.spring = X.springs[i]), (pl.climb = 0.25), (pl.charge = 0)),
      0.8,
    ),
  );
  if (!st.flags.mouse && mouseB.state !== 'hidden' && mouseB.state !== 'bolt')
    st.bag.berry
      ? add(mouseB.x, p.y, mouseB.z, 7.5, 'ยื่นลูกไม้ให้หนู', feedMouse, 2)
      : add(mouseB.x, p.y, mouseB.z, 7.5, '!หนูดมเป้เรา มันคงอยากได้ลูกไม้', () => {}, 6);
  if (st.flags.mouse)
    for (const [a, b, n] of [
      [W.HOLES.south, W.HOLES.north, 'เหนือ'],
      [W.HOLES.north, W.HOLES.south, 'ใต้'],
    ])
      add(a[0], p.y, a[1], 3.8, `มุดโพรงหนูไปฝั่ง${n}`, () => tunnel(b), 1);
  if (!st.flags.feather)
    add(
      X.feather.position.x,
      p.y,
      X.feather.position.z,
      3,
      'เก็บขนนก',
      () => (
        (st.flags.feather = true),
        (X.feather.visible = false),
        sfx.marble(),
        ui.toast('ติดขนนกกับร่มกลีบดอกแล้ว จะร่อนได้ไกลขึ้น'),
        save()
      ),
    );
  fight.pick(add);
  if (!st.flags.rang) add(...X.bell.position.toArray(), 4, 'สั่นกระดิ่ง', ringBell, -2);
  add(
    ELDER_AT[0],
    p.y,
    ELDER_AT[1],
    6.2,
    'คุยกับปู่หอย',
    () => ui.talk('ปู่หอย', st.flags.elder ? [advice()] : ELDER, () => (st.flags.elder = true)),
    2,
  );
  if (ladyB.state === 'friend' && !ladyB.calling)
    add(lady.pos.x, lady.pos.y, lady.pos.z, 5.5, 'ขี่เต่าทอง', () => ((move = 'lady'), pl.v.set(0, 5, 0), sfx.jump()), 2);
  if (st.flags.done) add(cat.pos.x, p.y, cat.pos.z, 26, 'ขึ้นขี่หัวส้ม', () => ((move = 'cat'), sfx.purr()), 20);
  for (const k of keeps)
    if (!st.outfit.picked.includes(k.id))
      add(k.x, p.y, k.z, 2.8, k.text, () => {
        st.outfit.picked.push(k.id);
        k.o.visible = false;
        sfx.marble();
        ui.toast(k.got);
        save();
      });
  if (st.camp && st.clock <= 0.45) add(st.camp.x, p.y, st.camp.z, 4.5, 'แต่งตัว', openWardrobe, 4);
  if (st.camp && st.clock > 0.45) add(st.camp.x, p.y, st.camp.z, 4.5, 'นอนถึงเช้า', sleep, 1);
  return c.sort((a, b) => a.d - b.d)[0] ?? null;
}
function advice() {
  const f = st.flags;
  if (f.home) return 'กลับไปตัวโตแล้วยังอุตส่าห์แวะมา ปู่ของหนูก็ทำแบบนี้แหละ';
  if (f.repaired) return 'หนูเจอชื่อปู่ในรังมดแล้วสินะ แสงแรกของเช้าขึ้นถึงยอดมะม่วงก่อนใครเสมอ';
  if (st.tools.includes('spear') && !found.has('roller'))
    return 'ทำหอกแล้วรึ ลองไปซ้อมกับกระสุนพระอินทร์ท้ายสวนทางใต้สิ มันกลิ้งใส่เบาๆ พอมันมึนแล้วค่อยจิ้ม';
  if (f.done) return 'รอยร้าวแบบนั้น มีแต่ราชินีมดที่ซ่อมได้ ปากรังเป็นเนินดินทางตะวันออกของฝั่งเรานี่เอง';
  if (!f.camp) return 'ใบไม้สามใบกับฟางหนึ่งเส้น พับเป็นที่พักได้ แดดร่มเมื่อไหร่รีบเข้าไปนะ';
  if (!f.antsHome && !f.north) return 'มดทางตะวันตกเดินวนเป็นวงอยู่ เพราะกลิ่นนำทางของมันขาด ลากกลิ่นน้ำหวานพามันกลับไปที่ขบวนริมน้ำสิ';
  if (!f.lady) return 'อยากบินไหม เต่าทองตกใจง่าย ย่องเข้าไปแล้วยืนนิ่งๆ ให้มันดม';
  return 'ฝั่งโน้น หญ้าสูงคือเพื่อนของหนู ย่องแล้วซ่อนในนั้น ยักษ์จะมองไม่เห็น';
}
function gather(r) {
  if (!S.pickUp(st.bag, r.kind)) return void (sfx.nope(), ui.toast(`${ui.NAMES[r.kind]}เต็มเป้แล้ว`));
  sfx.pick();
  respawn.set(r.id, S.RESPAWN);
  X.resources[r.id].visible = false;
}
function dismount(silent) {
  if (move === 'cat') {
    warp(cat.pos.x + Math.cos(cat.yaw) * 14, cat.pos.z - Math.sin(cat.yaw) * 14);
    return;
  }
  move = 'foot';
  pl.p.copy(lady.pos).add(V(Math.cos(lady.yaw) * 3.2, 0.5, -Math.sin(lady.yaw) * 3.2));
  if (W.waterDepth(pl.p.x, pl.p.z) > 0.3) pl.p.copy(lady.pos);
  pl.ground = false;
  pl.v.set(0, 0, 0);
  [ladyB.x, ladyB.z, ladyB.yaw] = [lady.pos.x, lady.pos.z, lady.yaw];
  if (!silent) sfx.jump();
}
function use(kind) {
  if (!S.consume(st.body, st.bag, kind)) return void (sfx.nope(), ui.toast(st.bag[kind] ? 'ยังอิ่มอยู่' : `ไม่มี${ui.NAMES[kind]}ในเป้`));
  sfx[kind === 'berry' ? 'eat' : 'drink']();
  st.flags[kind === 'berry' ? 'ate' : 'drank'] = true;
}
function make(c) {
  if (c === 'camp') {
    const { x, z } = pl.p;
    if (
      move !== 'foot' ||
      !pl.ground ||
      insidePot(x, z) ||
      isCave(x) ||
      isTree(x) ||
      W.channelDist(x, z) < 8 ||
      W.waterDepth(x, z) > 0 ||
      Math.hypot(x - ELDER_AT[0], z - ELDER_AT[1]) < 7
    )
      return void (sfx.nope(), ui.toast('ตรงนี้สร้างที่พักไม่ได้ ลองหาพื้นเรียบแห้งๆ'));
  }
  if (!S.craft(st.bag, c)) return;
  sfx.craft();
  if (c === 'camp') {
    placeCamp({ x: pl.p.x, z: pl.p.z, yaw: cam.yaw });
    st.flags.camp = true;
    $('bag').close();
    ui.toast('ที่พักเสร็จแล้ว ข้างในอุ่นและปลอดภัย');
  } else st.tools.push(c);
  if (c === 'lantern') lit = true;
  if (c === 'spear') ui.toast('คลิกหรือ X เพื่อจิ้ม กดค้างเพื่อจิ้มแรง มีคู่ซ้อมอยู่ทางใต้ของที่เริ่มต้น');
  if (c === 'glider') ui.toast('กด Space ค้างกลางอากาศเพื่อร่อน กด Z ค้างเพื่อกางกันข้างหน้า');
  save();
}

/* ---------- ปุ่ม ---------- */
const keys = {};
let locked = false,
  beamBtn = false;
const el = renderer.domElement;
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey) return;
  const typing = e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement;
  if (e.code === 'Tab' && mode === 'play') {
    e.preventDefault();
    if ($('bag').open) return $('bag').close();
    if (inPlay()) openBag();
    return;
  }
  if (e.code === 'KeyM' && $('map').open) return $('map').close();
  if (typing || ui.anyDialog()) return;
  // Esc ต้องกันไว้ด้วย ไม่อย่างนั้นการกดครั้งเดียวจะเปิดแล้วปิดหน้าพักทันที
  if (e.code === 'Space' || e.code === 'Escape') e.preventDefault();
  if (ui.talking()) {
    if (!e.repeat && ['KeyE', 'Space', 'Enter'].includes(e.code)) {
      e.preventDefault();
      ui.nextLine();
    }
    return;
  }
  keys[e.code] = true;
  if (e.repeat || !inPlay()) return;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') fight.shiftDown(tAbs);
  const on = {
    KeyE: () => interactable()?.act(),
    Digit1: () => use('berry'),
    Digit2: () => use('dew'),
    KeyX: () => fight.attack(true),
    KeyT: fight.roll,
    KeyG: throwPebble,
    KeyM: () => (unlock(), openMap(mapState())),
    KeyC: () => move === 'foot' && (pl.sneak = !pl.sneak),
    KeyH: () => (mark ? X.guide() : ui.toast('ไม่ได้ยินอะไรเป็นพิเศษ')),
    KeyF: () => (st.tools.includes('lantern') ? (lit = !lit) : ui.toast('ยังไม่มีโคม ทำได้จากยางไม้กับฟาง')),
    KeyR: () =>
      ladyB.state === 'friend' &&
      move === 'foot' &&
      !isCave(pl.p.x) &&
      !isTree(pl.p.x) &&
      (sfx.whistle(), (ladyB.calling = true)),
    Space: () => (pl.jump = 0.12),
    Escape: openPause,
    KeyP: openPause,
  }[e.code];
  on?.();
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'KeyX') fight.attack(false);
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') fight.shiftUp(tAbs);
});
addEventListener('blur', () => {
  Object.keys(keys).forEach((k) => (keys[k] = false));
  fight.release();
});
document.addEventListener('pointerlockchange', () => {
  const was = locked;
  locked = document.pointerLockElement === el;
  if (!locked) fight.attack(false, true);
  if (was && !locked && inPlay()) openPause(); // Esc ปล่อยเมาส์ = พัก
});
const unlock = () => {
  locked = false;
  document.exitPointerLock?.();
};
function openBag() {
  unlock();
  ui.openBag(st.bag, st.tools, make, openWardrobe);
}
/** ใช้ชุดในเซฟกับตัวละครและกับกติกา */
function dressUp() {
  fx = O.effects(st.outfit.wear);
  hero.dress(st.outfit);
  for (const k of keeps) k.o.visible = !st.outfit.picked.includes(k.id);
}
function openWardrobe() {
  if (move !== 'foot' || !pl.ground) return void (sfx.nope(), ui.toast('ลงมายืนบนพื้นก่อน แล้วค่อยแต่งตัว'));
  unlock();
  startDress({ outfit: st.outfit, bag: st.bag, done: save });
}
function startDress({ outfit, bag, selfOnly, done }) {
  dressing = { slot: 'head', spin: 0, want: 0 };
  document.body.classList.add('dressing');
  openDress({
    outfit,
    bag,
    selfOnly,
    onChange(what) {
      what === 'made' ? sfx.craft() : sfx.pick();
      if (outfit === st.outfit) dressUp();
      else hero.dress(outfit);
    },
    onTab(t) {
      dressing.slot = t;
      dressing.want = t === 'back' ? Math.PI * 0.86 : t === 'self' ? 0 : -0.25;
    },
    onTurn: (dx) => (dressing.want += dx * 0.012),
    onClose() {
      dressing = null;
      document.body.classList.remove('dressing');
      done();
    },
  });
}
function openPause() {
  if (ui.anyDialog()) return;
  unlock();
  save();
  ui.openPause({
    found: [...found],
    marbles: st.marbles.length,
    onVolume: setVolume,
    onReload: save,
    onReset() {
      mode = 'title';
      localStorage.removeItem(SAVE_KEY);
      location.reload();
    },
  });
}
el.addEventListener('pointerdown', (e) => {
  if (mode === 'title') return;
  if (e.button === 2) beamBtn = true;
  else if (locked) fight.attack(true, true);
  else if (inPlay() && e.pointerType === 'mouse') el.requestPointerLock?.()?.catch?.(() => {});
  if (e.pointerType !== 'mouse') el.setPointerCapture(e.pointerId);
});
el.addEventListener('pointerup', (e) => (e.button === 2 ? (beamBtn = false) : fight.attack(false, true)));
el.addEventListener('contextmenu', (e) => e.preventDefault());
el.addEventListener('pointermove', (e) => {
  if (mode !== 'play' || (!locked && !e.buttons)) return;
  const k = (locked ? 0.0026 : 0.005) * settings.sense;
  cam.yaw -= clamp(e.movementX, -200, 200) * k;
  cam.pitch = clamp(cam.pitch + clamp(e.movementY, -200, 200) * k * (settings.flip ? -0.8 : 0.8), -0.35, 1.2);
  cam.auto = 2.2;
});
addEventListener('wheel', (e) => !ui.anyDialog() && (cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.001), 4, 20)), {
  passive: true,
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
const pebbleMesh = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.22, 1),
  new THREE.MeshStandardNodeMaterial({ color: '#8d877a' }),
);
pebbleMesh.visible = false;
scene.add(pebbleMesh);
function throwPebble() {
  if (pebble || move !== 'foot') return;
  const a = cam.yaw + Math.PI,
    up = 9 + clamp(0.35 - cam.pitch, 0, 0.7) * 12;
  pebble = { p: pl.p.clone().add(V(0, 1.6, 0)), v: V(Math.sin(a) * 19, up, Math.cos(a) * 19) };
  const pit = isCave(pl.p.x) ? nest.pitAhead(a) : isTree(pl.p.x) ? aerie.stalkAhead(a) : null;
  if (pit) {
    // เล็งก้นหลุมทรายหรือขั้วมะม่วงให้เอง: เวลาตกจากความสูงต่าง แล้วหารระยะ
    const dy = pit.y - pebble.p.y,
      T = (up + Math.sqrt(Math.max(1, up * up - 60 * dy))) / 30;
    pebble.v.set((pit.x - pebble.p.x) / T, up, (pit.z - pebble.p.z) / T);
  }
  pebbleMesh.visible = true;
  hero.toss = 1;
}

/* ---------- สามโลก: สวน รังมด และต้นมะม่วง แสดงทีละโลก ---------- */
const surface = new THREE.Group();
{
  const both = new Set([
    cave,
    sun,
    sun.target,
    lamp,
    sky,
    bits,
    stars,
    hero.g,
    pebbleMesh,
    X.scentMesh,
    ...X.rings.map((r) => r.o),
    ...Object.values(ANT),
  ]);
  for (const o of [...scene.children]) if (!both.has(o) && !o.isSprite) surface.add(o);
  scene.add(surface);
  cave.visible = false;
}
/* ของแต่งตัวที่ซ่อนในสวน ใช้รูปทรงชิ้นจริงจากชุด */
const keeps = W.KEEPSAKES.map((k) => ({ ...k, o: new THREE.Group() }));
for (const k of keeps) {
  k.o.position.set(k.x, heightAt(k.x, k.z), k.z);
  X.halo(k.o, 1.1, 5.5);
  surface.add(k.o);
}
function startCut(c) {
  mode = 'cut';
  cut = c;
  document.body.classList.add('scene');
}
function endCut() {
  mode = 'play';
  cut = null;
  cam.room = 0.5;
  document.body.classList.remove('scene');
  save();
}
const nest = createNest({
  st: () => st,
  pl,
  cam,
  sig,
  save,
  blackout,
  warp,
  hurt,
  light: (on) => (lit = on),
  found: () => found.size,
  startCut,
  endCut,
});

const fight = createFight({
  st: () => st,
  fx: () => fx,
  spider: () => spiderB,
  tree: () => aerie,
  onFoot: () => move === 'foot' && mode === 'play',
  scene,
  pl,
  cam,
  sig,
  keys,
  hurt,
});

/* ---------- ต้นมะม่วง: ภาพโหลดเมื่อปีนครั้งแรก ---------- */
const aerie = createTree({
  st: () => st,
  pl,
  cam,
  sig,
  keys,
  world,
  fight,
  cave,
  save,
  blackout,
  warp,
  light: (on) => (lit = on),
  found: () => found.size,
  startCut,
  endCut,
  rest() {
    nextMorning();
    st.body.food = Math.max(20, st.body.food - 16);
    st.body.water = Math.max(20, st.body.water - 18);
    st.body.warm = st.body.stamina = 100;
    st.body.hp = Math.min(100, st.body.hp + 45);
  },
  /** เตรียม shader ของต้นไม้ให้ครบก่อนเปิดจอ */
  async adopt(group) {
    for (const [i, m] of W.MARBLES.entries()) if (isTree(m.x)) group.add(X.marbles[i]);
    busy = true;
    await Promise.resolve();
    const was = [surface.visible, cave.visible];
    surface.visible = cave.visible = false;
    group.visible = true;
    makeGhosts(sceneDepth, group);
    setTime(Math.max(0, night));
    try {
      await compile(group);
    } finally {
      [surface.visible, cave.visible] = was;
      group.visible = false;
      night = -1;
      busy = false;
    }
    treeGroup = group;
  },
  /** กลับถึงบ้าน: ยืนตัวเท่าเดิมกลางสวนตอนเช้า */
  home() {
    nextMorning();
    warp(...W.SPAWN);
    hero.g.visible = false;
    catB.state = 'friend';
    [catB.x, catB.z, catB.yaw] = [9, -24, 0.15];
  },
  homeCam(c, pos, look) {
    const k = Math.min(1, c.t / 16);
    [catB.x, catB.z, catB.yaw, catB.speed] = [9, -24, -0.1, 0];
    // ยืนมองจากระดับสายตาคน แล้วค่อยๆ นั่งยองลงหาส้ม
    const s = k * k * (3 - 2 * k);
    pos.set(-6 + s * 9, 92 - s * 44, 52 - s * 14);
    look.set(4 + s * 4, 4 + s * 6, -34 + s * 6);
    U.fogD.value = 0.0012;
  },
  homeDone() {
    night = -1;
    hero.g.visible = true;
    warp(...W.SPAWN);
    pl.yaw = Math.PI;
    cam.yaw = 0.12;
  },
});
let treeGroup = null;

/* ---------- การเคลื่อนที่ ---------- */
const prev = V();
function input() {
  if (!inPlay()) return { mag: 0, dx: 0, dz: 0, ix: 0, iz: 0 };
  const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0),
    iz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const mag = Math.hypot(ix, iz),
    fx = -Math.sin(cam.yaw),
    fz = -Math.cos(cam.yaw);
  return { mag, ix, iz, dx: (fx * iz - fz * ix) / (mag || 1), dz: (fz * iz + fx * ix) / (mag || 1) };
}
const bound = (p) => {
  if (isCave(p.x) || isTree(p.x)) return;
  p.x = clamp(p.x, W.BOUNDS.x0, W.BOUNDS.x1);
  p.z = clamp(p.z, W.BOUNDS.z0, W.BOUNDS.z1);
};
function moveFoot(dt, inp) {
  const act = fight.control(dt, inp, inPlay());
  if (mode !== 'play') return 0;
  const p = pl.p,
    v = pl.v,
    run = act.pace === 1 && (keys.ShiftLeft || keys.ShiftRight) && !pl.sneak && st.body.stamina > 3 && inp.mag > 0,
    aloft = isTree(p.x),
    lift = aloft ? aerie.lift(p, tAbs) : 0,
    gliding = keys.Space && inPlay() && st.tools.includes('glider') && !pl.ground && (v.y < 0 || lift > 0);
  const depth = W.waterDepth(p.x, p.z),
    wade = pl.ground && depth > 0.15 ? 0.55 : 1,
    sp = (pl.sneak ? 2.5 : run ? 9.5 * fx.run : 5.2) * wade * act.pace;
  if (gliding) {
    v.x = lerp(v.x, inp.mag ? inp.dx * 8 : v.x, damp(2, dt));
    v.z = lerp(v.z, inp.mag ? inp.dz * 8 : v.z, damp(2, dt));
    const sink = (st.flags.feather ? -3.1 : -4.6) * fx.fall;
    v.y =
      lift > 0
        ? lerp(v.y, lerp(sink, 10, lift), damp(4, dt))
        : v.y > 0
          ? v.y - 30 * dt
          : Math.max(v.y - 9 * dt, lerp(v.y, sink, damp(5, dt)));
  } else {
    const k = damp(pl.ground ? 11 : 1.6, dt);
    if (pl.ground || inp.mag) {
      v.x = lerp(v.x, inp.dx * sp * (inp.mag ? 1 : 0), k);
      v.z = lerp(v.z, inp.dz * sp * (inp.mag ? 1 : 0), k);
    }
    if (act.dash && pl.ground) [v.x, v.z] = [act.dash[0] * wade, act.dash[1] * wade];
    v.y -= 30 * dt;
  }
  pl.coyote = pl.ground ? 0.1 : pl.coyote - dt;
  pl.jump = Math.max(0, (pl.jump ?? 0) - dt);
  if (pl.jump > 0 && pl.coyote > 0 && act.pace === 1) {
    v.y = 12.5;
    pl.ground = false;
    pl.coyote = pl.jump = 0;
    pl.sneak = false;
    sfx.jump();
  }
  prev.copy(p);
  p.addScaledVector(v, dt);
  bound(p);
  world.tree.hold = pl.sneak && pl.ground;
  world.resolve(p, prev);
  if (isCave(p.x)) {
    const top = caveCeil(p.x, p.z) - 2.2;
    if (p.y > top) {
      p.y = Math.max(top, heightAt(p.x, p.z));
      v.y = Math.min(0, v.y);
    }
  }
  const g = world.ground(p.x, p.z, Math.max(p.y, prev.y)),
    was = pl.ground;
  if (p.y <= g.y || (was && v.y <= 0 && p.y - g.y < 0.7)) {
    if (!was && v.y < -7) {
      const hit = clamp(-v.y / 30, 0, 1);
      sfx.land(hit);
      shake(p.x, p.z, 6 + hit * 12);
    }
    p.y = g.y;
    v.y = 0;
    pl.ground = true;
  } else pl.ground = false;
  if (inp.mag && !act.aim) pl.yaw = angTo(pl.yaw, Math.atan2(inp.dx, inp.dz), damp(11, dt));
  // เสียงฝีเท้า = แรงสั่น
  const speed = Math.hypot(v.x, v.z);
  if (pl.ground && speed > 0.8) {
    pl.stride += speed * dt;
    if (pl.stride > (run ? 2.6 : 1.7)) {
      pl.stride = 0;
      sfx.step(pl.sneak ? 0 : run ? 1 : 0.35);
      if (!pl.sneak) run ? shake(p.x, p.z, 14 * fx.noise, false) : sig.shake(p.x, p.z, 5 * fx.noise);
    }
  }
  if (aloft) {
    if (pl.ground && g.main) pl.safe.copy(p);
    else if (p.y < pl.safe.y - 32 || p.y < ABYSS + 8) aerie.fell();
    return run ? 1 : 0;
  }
  // น้ำ
  if (depth > 0 && p.y < W.WATER_Y) pl.wet = 8;
  if (g.kind === 'soil' && depth > 1.15 && p.y < W.WATER_Y - 0.6 && mode === 'play') {
    sfx.splash();
    blackout(() => {
      warp(pl.safe.x, pl.safe.z);
      st.body.hp = Math.max(5, st.body.hp - 8);
      st.body.warm = Math.max(10, st.body.warm - 30);
      ui.toast('น้ำพัดกลับขึ้นฝั่ง ลึกเกินกว่าจะเดินข้าม');
    });
  } else if (pl.ground && depth === 0 && g.kind !== 'bridge') pl.safe.copy(p);
  return run ? 1 : 0;
}
function shake(x, z, r, ring = true) {
  sig.shake(x, z, r);
  if (ring) X.showRing(x, heightAt(x, z), z, r);
}
function moveSpring(dt, inp) {
  const s = pl.spring;
  pl.climb = clamp(pl.climb + inp.iz * dt * 0.55, 0.12, 0.93);
  if (keys.Space && inPlay()) pl.charge = Math.min(1, pl.charge + dt * 1.3);
  else if (pl.charge > 0.12) {
    const c = pl.charge * lerp(0.45, 1, pl.climb),
      a = inp.mag ? Math.atan2(inp.dx, inp.dz) : cam.yaw + Math.PI;
    pl.v.set(Math.sin(a) * 15 * c, 10 + 17 * c, Math.cos(a) * 15 * c);
    pl.yaw = a;
    pl.charge = pl.coyote = pl.jump = 0;
    pl.ground = false;
    move = 'foot';
    pl.spring = null;
    s.target = 0.16;
    sfx.spring();
    return;
  } else pl.charge = 0;
  s.target = 0.16 + pl.climb * 0.2 + pl.charge * 0.4; // เกินนี้ปลายใบจะจมดิน
  s.point(pl.climb, pl.p);
  pl.p.y = Math.max(pl.p.y - 0.6, heightAt(pl.p.x, pl.p.z) + 0.3);
  pl.yaw = angTo(pl.yaw, cam.yaw + Math.PI, damp(6, dt));
}
const FLIGHT = () => 15 + st.marbles.length * 1.5;
function moveLady(dt, inp) {
  const g = Math.max(heightAt(lady.pos.x, lady.pos.z), W.waterDepth(lady.pos.x, lady.pos.z) > 0 ? W.WATER_Y : -99),
    run = keys.ShiftLeft || keys.ShiftRight,
    tired = fly <= 0,
    h = lady.pos.y - g;
  const sp = inp.mag ? (tired ? 7 : run ? 19 : 12) : 0,
    k = damp(2.6, dt),
    up = inPlay() ? (keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0) : 0;
  pl.v.x = lerp(pl.v.x, inp.dx * sp, k);
  pl.v.z = lerp(pl.v.z, inp.dz * sp, k);
  pl.v.y = lerp(pl.v.y, tired ? -5 : up * 9, k);
  lady.pos.addScaledVector(pl.v, dt);
  bound(lady.pos);
  if (lady.pos.y < g + 1.9) lady.pos.y = lerp(lady.pos.y, g + 1.9, damp(6, dt));
  lady.pos.y = Math.min(lady.pos.y, g + 42);
  // ผนังกระถาง
  const q = { x: lady.pos.x, y: lady.pos.y, z: lady.pos.z };
  world.resolve(q, prev);
  lady.pos.set(q.x, q.y, q.z);
  prev.copy(lady.pos);
  if (inp.mag) lady.yaw = angTo(lady.yaw, Math.atan2(inp.dx, inp.dz), damp(4, dt));
  // บินต่ำเรี่ยพื้นคือการพัก
  const low = h < 3.2;
  fly = clamp(fly + (low ? 0.3 : -(run ? 1.35 : 1) / FLIGHT()) * dt, 0, 1);
  if (low && tired) fly = 0.03;
  pl.p.copy(lady.pos);
  pl.yaw = lady.yaw;
}
function moveCat(dt, inp) {
  const v = inp.mag ? (keys.ShiftLeft || keys.ShiftRight ? 30 : 15) : 0;
  catB.speed = lerp(catB.speed, v, damp(2.5, dt));
  if (inp.mag) {
    const want = Math.atan2(inp.dx, inp.dz);
    catB.yaw += clamp(Math.atan2(Math.sin(want - catB.yaw), Math.cos(want - catB.yaw)), -2 * dt, 2 * dt);
  }
  const x = catB.x + Math.sin(catB.yaw) * catB.speed * dt,
    z = catB.z + Math.cos(catB.yaw) * catB.speed * dt,
    a = W.toPot(x, z);
  if (!(a.u > -14 && a.u < W.POT.length + 12 && Math.abs(a.v) < 26)) {
    catB.x = clamp(x, -68, 68);
    catB.z = clamp(z, -122, 24);
  }
  // ส้มไม่เหยียบเนินปากรัง ไม่งั้นตัวมันจะทับทางลง
  const [hx, hz] = W.ANTHILL,
    d = Math.hypot(catB.x - hx, catB.z - hz) || 1;
  if (d < 24) {
    catB.x = hx + ((catB.x - hx) / d) * 24;
    catB.z = hz + ((catB.z - hz) / d) * 24;
  }
}

/* ---------- กล้อง ---------- */
const foc = V(),
  look = V(0, 3, -6),
  tgt = V();
function moveCamera(dt, t, inp) {
  if (dressing) dressCamera(dt);
  else if (mode === 'title') {
    const a = t * 0.035;
    tgt.set(-0.7 + Math.sin(a * 2) * 0.4, 0, W.SPAWN[1] + 5.4);
    tgt.y = heightAt(tgt.x, tgt.z) + 1.75 + Math.sin(a * 3) * 0.1;
    camera.position.lerp(tgt, t < 0.2 ? 1 : damp(2, dt));
    look.set(-3.3, heightAt(0, -6) + 3.6, -8);
  } else if (cut?.cam) {
    cut.cam(cut, tgt, foc);
    const first = !cut.set;
    cut.set = true;
    camera.position.lerp(tgt, first && cut.focus > 20 ? 1 : damp(2.5, dt));
    look.lerp(foc, first && cut.focus > 20 ? 1 : damp(4, dt));
  } else if (cut) {
    // มองจากก้นกระถางออกไปที่ปากกระถาง
    const [x, z] = W.fromPot(2.8, 1.8),
      [lx, lz] = W.fromPot(30, 0);
    tgt.set(x, potFloor() + 3.4, z);
    camera.position.lerp(tgt, damp(3, dt));
    look.lerp(V(lx, potFloor() + 8.2, lz), damp(3, dt));
  } else {
    const big = move === 'cat' ? 9 : move === 'lady' ? 1.75 : move === 'spring' ? 1.5 : 1;
    cam.auto -= dt;
    const foe = move === 'foot' ? fight.rival(12)?.[1] : null;
    // กำลังสู้: กล้องถอยและยกขึ้น เลื่อนไปอยู่ด้านหลังเรา ให้เห็นศัตรูเสมอ
    cam.duel = lerp(cam.duel, foe ? 1 : 0, damp(foe ? 3 : 1.5, dt));
    if (foe && cam.auto <= 0) cam.yaw = angTo(cam.yaw, Math.atan2(pl.p.x - foe.x, pl.p.z - foe.z), damp(2.2, dt));
    else if (inp.mag && cam.auto <= 0 && inp.iz >= 0 && move !== 'spring')
      cam.yaw = angTo(cam.yaw, (move === 'cat' ? catB.yaw : pl.yaw) + Math.PI, damp(1.3, dt));
    foc.copy(move === 'cat' ? cat.pos : pl.p);
    foc.y += move === 'cat' ? 25 : move === 'lady' ? 2.6 : 1.55;
    if (foe) {
      cam.fx = foe.x - pl.p.x;
      cam.fz = foe.z - pl.p.z;
    }
    if (cam.duel > 0.01) {
      foc.x += (cam.fx ?? 0) * 0.26 * cam.duel;
      foc.z += (cam.fz ?? 0) * 0.26 * cam.duel;
    }
    let pitch = lerp(cam.pitch, Math.max(cam.pitch, 0.4), cam.duel);
    const inside = insidePot(foc.x, foc.z);
    let D = cam.dist * big * (1 + 0.28 * cam.duel);
    if (inside) D = Math.min(D, 5.5);
    // ตัวสัตว์ใหญ่ขวางกล้อง: เงยข้าม ขยับเข้า แล้วค่อยๆ หมุนออกด้านที่โล่ง
    const free = inside || isCave(foc.x) || isTree(foc.x) ? null : clearSight(foc, cam.yaw, pitch, D, bulk());
    if (free?.turn && cam.auto <= 0) cam.yaw += free.turn * 0.7 * dt;
    cam.lift = lerp(cam.lift, free ? free.pitch - pitch : 0, cam.snap ? 1 : damp(free?.turn ? 8 : 2, dt));
    const near = free ? free.dist / D : 1;
    cam.near = near < cam.near || cam.snap ? near : lerp(cam.near, near, damp(2, dt));
    pitch += cam.lift;
    D *= cam.near;
    const cp = Math.cos(pitch);
    tgt.set(foc.x + Math.sin(cam.yaw) * cp * D, foc.y + Math.sin(pitch) * D, foc.z + Math.cos(cam.yaw) * cp * D);
    if (inside) {
      const a = W.toPot(tgt.x, tgt.z);
      [tgt.x, tgt.z] = W.fromPot(Math.max(1.6, a.u), clamp(a.v, -9, 9));
      tgt.y = Math.min(tgt.y, potFloor() + 12);
    }
    if (isCave(foc.x)) {
      // อยู่ก้นหลุม: ยกกล้องให้มองข้ามขอบ
      for (let i = 2; i <= 8; i++) {
        const k = i / 8,
          rim = heightAt(lerp(foc.x, tgt.x, k), lerp(foc.z, tgt.z, k)) + 0.6;
        tgt.y = Math.max(tgt.y, foc.y + (rim - foc.y) / k);
      }
      const k = nest.clearView(foc, tgt);
      cam.room = k < cam.room ? k : lerp(cam.room, k, damp(3, dt));
      tgt.lerpVectors(foc, tgt, cam.room);
    }
    // บนต้นไม้ กิ่งที่อยู่สูงกว่ามากไม่ใช่พื้นของกล้อง ให้ลอดใต้ไปได้
    const under = isTree(foc.x) ? (treeGround(tgt.x, tgt.z, Math.max(tgt.y, foc.y), 1.6)?.y ?? ABYSS) : heightAt(tgt.x, tgt.z);
    tgt.y = Math.max(tgt.y, under + 0.75, W.channelDist(tgt.x, tgt.z) < 7 ? W.WATER_Y + 0.6 : -99);
    camera.position.lerp(tgt, cam.snap ? 1 : damp(10, dt));
    look.lerp(foc, cam.snap ? 1 : damp(16, dt));
    cam.snap = false;
  }
  camera.lookAt(look);
  if (fight.jolt > 0.01) {
    camera.position.x += Math.sin(t * 71) * fight.jolt * 0.1;
    camera.position.y += Math.sin(t * 89) * fight.jolt * 0.1;
  }
  const free = window.__game?.free;
  if (free) {
    camera.position.set(...free[0]);
    camera.lookAt(...free[1]);
  }
  uCam.value.copy(camera.position);
  uPlayer.value.copy(mode === 'title' ? V(0, heightAt(...W.SPAWN), W.SPAWN[1]) : pl.p);
  sky.position.copy(camera.position);
  const fd = free
    ? camera.position.distanceTo(V(...free[1]))
    : cut
      ? (cut.focus ?? 27)
      : camera.position.distanceTo(mode === 'title' ? hero.g.position : foc);
  uFocus.value = lerp(uFocus.value, fd, damp(6, dt));
  uRange.value = lerp(
    uRange.value,
    dressing ? 5 : move === 'cat' ? 90 : move === 'lady' ? 36 + Math.max(0, pl.p.y) : cut ? (cut.focus > 40 ? 400 : 30) : 16,
    damp(4, dt),
  );
  const texel = ((QS.range * 2) / QS.shadow) * 8,
    ahead = move === 'cat' ? 0 : 14,
    c = foc.lengthSq() ? foc : camera.position;
  sun.target.position.set(
    Math.round((camera.position.x * 0.4 + c.x * 0.6) / texel) * texel,
    c.y,
    Math.round((c.z - ahead * Math.cos(cam.yaw)) / texel) * texel,
  );
  sun.position.copy(sun.target.position).addScaledVector(U.sun.value, 150);
}

/** ก้อนทึบของสัตว์ใหญ่ที่กล้องต้องหลบ */
function bulk() {
  if (move === 'cat') return [];
  const out = cat.blocks(),
    add = (p, up, r) => out.push([p.x, p.y + up, p.z, r]);
  add(snail.pos, 2.6, 3);
  add(rhino.pos, 1.8, 2.8);
  if (mouseB.state !== 'hidden') add(mouse.pos, 2.4, 3);
  if (birdB.y < 6) add(bird.pos, 5, 4);
  if (fight.roller.state !== 'gone') add(roller.pos, 1.4, 1.7);
  add(X.spider.pos, 1.4, 2);
  return out;
}

/** กล้องลองชุด: อยู่ทิศเดิมแต่เข้าใกล้ ตัวละครหันมาหาเอง จึงไม่ชนผนังหรือหญ้า */
function dressCamera(dt) {
  const [h, D] = { head: [1.62, 3.7], top: [1.15, 3.7], back: [1.15, 4.4], feet: [0.5, 3.2], self: [1.6, 3] }[dressing.slot],
    box = $('dress').getBoundingClientRect(),
    side = innerWidth > 760,
    half = Math.tan((camera.fov * Math.PI) / 360) * D,
    // เลื่อนภาพให้ตัวละครอยู่กลางส่วนที่แผงไม่บัง
    dx = side ? half * camera.aspect * ((innerWidth - box.left) / innerWidth) : 0,
    dy = side ? 0 : half * ((innerHeight - box.top) / innerHeight),
    s = Math.sin(cam.yaw),
    c = Math.cos(cam.yaw);
  foc.copy(pl.p);
  foc.y += h;
  tgt.set(foc.x + s * D, foc.y + D * 0.16, foc.z + c * D);
  if (isCave(foc.x)) tgt.lerpVectors(foc, tgt, nest.clearView(foc, tgt));
  tgt.y = Math.max(tgt.y, (isTree(foc.x) ? (treeGround(tgt.x, tgt.z, foc.y, 1)?.y ?? ABYSS) : heightAt(tgt.x, tgt.z)) + 0.6);
  for (const q of [foc, tgt]) {
    q.x += c * dx;
    q.z -= s * dx;
    q.y -= dy;
  }
  camera.position.lerp(tgt, damp(5, dt));
  look.lerp(foc, damp(7, dt));
}

/** สัตว์และของที่มีเฉพาะบนสวน */
function updateGarden(dt, t, p) {
  X.springs.forEach((s) => s.update(dt));
  updateMimosa(p.x, p.z, p.y, dt);
  placeLady(ladyB, move === 'lady', pl.v, dt, t);
  placeRhino(rhinoB, dt, t);
  placeSpider(spiderB, dt, t);
  placeMouse(mouseB, dt, t);
  placeBird(birdB, dt, t);
  updateAmbient(dt, t);
  const built = updateAnts(ants, world, dt, t);
  if (built && !world.bridgeOpen) {
    world.bridgeOpen = true;
    if (!bridgeSaid) ui.toast('สะพานมดพร้อมแล้ว เดินข้ามได้เลย');
  }
  cat.pos.x = catB.x;
  cat.pos.z = catB.z;
  cat.yaw = catB.yaw;
  cat.pose = move === 'cat' && catB.speed > 0.8 ? 'stand' : catB.pose;
  cat.speed = catB.speed;
  cat.ridden = move === 'cat';
  cat.tailMood = catB.suspicion;
  if (cat.ridden) {
    // คนขี่อยู่บนหัว มองทางข้างหน้าแทนการมองหาคนขี่
    const a = catB.yaw + Math.sin(t * 0.3) * 0.18;
    cat.lookAt.set(catB.x + Math.sin(a) * 60, cat.pos.y + 24, catB.z + Math.cos(a) * 60);
  } else if (cut?.stage === 'home') cat.lookAt.copy(camera.position);
  else if (cut || catB.state === 'friend') cat.lookAt.copy(p).setY(p.y + 1);
  else if (catB.suspicion > 0.2) cat.lookAt.set(catB.known[0], heightAt(...catB.known) + 1, catB.known[1]);
  else
    cat.lookAt.set(
      catB.x + Math.sin(catB.yaw + Math.sin(t * 0.2) * 0.7) * 60,
      cat.pos.y + 14,
      catB.z + Math.cos(catB.yaw + Math.sin(t * 0.2) * 0.7) * 60,
    );
  cat.update(dt, t);
  uCat.value.copy(cat.pos);
  world.movers = [
    { x: snail.pos.x, z: snail.pos.z, r: 3.4 },
    { x: rhinoB.x, z: rhinoB.z, r: 4.2 },
    { x: jewel.pos.x, z: jewel.pos.z, r: 2.4 },
    // ตัวที่บินอยู่หรือลงโพรงไปแล้วต้องไม่ดันผู้เล่นบนพื้น
    ...(mouseB.state === 'hidden' ? [] : [{ x: mouse.pos.x, z: mouse.pos.z, r: 3.2 }]),
    ...(birdB.y > 0.4 ? [] : [{ x: bird.pos.x, z: bird.pos.z, r: 2.6 }]),
    ...(spiderB.state === 'lunge' ? [] : [{ x: spiderB.x, z: spiderB.z, r: 1.9 }]),
    ...(['roll', 'leave', 'gone'].includes(fight.roller.state) ? [] : [{ x: fight.roller.x, z: fight.roller.z, r: 1.9 }]),
    ...(move === 'lady' ? [] : [{ x: ladyB.x, z: ladyB.z, r: 2.8 }]),
    ...(catB.state === 'pounce' || cut
      ? []
      : [1, -1].map((k) => ({ x: catB.x + Math.sin(catB.yaw) * 9 * k, z: catB.z + Math.cos(catB.yaw) * 9 * k, r: 8 }))),
  ];
}
/* ---------- หนึ่งก้าวเวลา ---------- */
const LAMP_LIGHT = lamp.color.clone(),
  CAP_LIGHT = new THREE.Color('#9fe8dc');
const m4 = new THREE.Matrix4();
function step(real, t) {
  tAbs = t;
  const dt = fight.time(real);
  const inp = input(),
    live = inPlay();
  let exert = 0;
  if (mode === 'play' && !ui.anyDialog()) {
    if (move === 'foot') exert = moveFoot(dt, inp);
    else if (move === 'spring') moveSpring(dt, inp);
    else if (move === 'lady') moveLady(dt, inp);
    else moveCat(dt, inp);
  } else if (mode === 'title') pl.p.set(W.SPAWN[0], heightAt(...W.SPAWN), W.SPAWN[1]);
  if (move !== 'lady') {
    fly = Math.min(1, fly + dt * 0.12);
    prev.copy(pl.p);
  }
  const p = pl.p,
    speed = Math.hypot(pl.v.x, pl.v.z),
    north = W.isNorth(p.x, p.z),
    below = isCave(p.x),
    aloft = isTree(p.x),
    outside = !below && !aloft;
  if (surface.visible !== outside || cave.visible !== below) {
    surface.visible = outside;
    cave.visible = below;
    if (treeGroup) treeGroup.visible = aloft;
    sky.visible = !below;
    if (!outside) birdB = new Bird();
    if (!below) night = -1; // ออกมากลางแจ้ง: ตั้งแสงใหม่ทั้งหมด
  }

  /* เวลาและร่างกาย */
  if (live) {
    st.clock += dt / S.DAY;
    if (st.clock >= 1) {
      st.clock -= 1;
      st.days++;
    }
  }
  const n = clamp(window.__game?.night ?? S.nightness(st.clock), 0, 1);
  if (cut?.sky)
    night = -1; // ฉากนี้คุมแสงเอง
  else if (!below && Math.abs(n - night) > 0.002) {
    setTime((night = n));
    if (aloft) aerie.mood(n);
    sunI = sun.intensity;
  }
  const sheltered =
    (st.camp !== null && Math.hypot(p.x - st.camp.x, p.z - st.camp.z) < 5 && move === 'foot') || (aloft && aerie.sheltered());
  pl.wet = Math.max(0, pl.wet - dt * (sheltered ? 4 : 1));
  pl.grace -= dt;
  if (live) {
    S.tickBody(
      st.body,
      {
        night: below ? 0 : night,
        sheltered,
        lantern: lit,
        wet: pl.wet > 0,
        exert,
        cold: fx.chill,
        tire: fx.tire,
        winded: fight.f.breath > 0 || fight.f.guarding,
      },
      dt,
    );
    if (st.body.hp <= 0) return void faint();
  }
  for (const [id, left] of respawn) {
    if (left - dt > 0) respawn.set(id, left - dt);
    else {
      respawn.delete(id);
    }
  }

  /* สัญญาณ */
  if (live && keys.KeyQ && move === 'foot' && st.nectar > 0) {
    const a = pl.yaw + Math.PI;
    if (sig.smear(p.x + Math.sin(a) * 0.7, p.z + Math.cos(a) * 0.7)) st.nectar--;
  }
  const beam = lit && live && (keys.KeyV || beamBtn) && move === 'foot';
  if (beam) {
    const a = cam.yaw + Math.PI,
      far = clamp(17 - (cam.pitch - 0.2) * 26, 4, 24);
    let r = far;
    if (below) for (r = 2; r < far && inCave(p.x + Math.sin(a) * (r + 1), p.z + Math.cos(a) * (r + 1), 0.6);) r += 1;
    X.lightSpot.position.set(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r);
    X.lightSpot.position.y = heightAt(X.lightSpot.position.x, X.lightSpot.position.z) + 0.8;
  }
  X.lightSpot.visible = beam;
  sig.light = lit
    ? beam
      ? { x: X.lightSpot.position.x, z: X.lightSpot.position.z, r: 5, beam: true }
      : { x: p.x, z: p.z, r: 8, beam: false }
    : null;
  if (pebble && mode === 'play') {
    pebble.v.y -= 30 * dt;
    pebble.p.addScaledVector(pebble.v, dt);
    const g = aloft
      ? (treeGround(pebble.p.x, pebble.p.z, pebble.p.y + 0.6, 0.9)?.y ?? ABYSS)
      : Math.max(heightAt(pebble.p.x, pebble.p.z), W.waterDepth(pebble.p.x, pebble.p.z) > 0 ? W.WATER_Y : -99);
    pebbleMesh.position.copy(pebble.p);
    if (aloft && (aerie.pebble(pebble.p) || pebble.p.y < ABYSS + 10)) {
      pebble = null;
      pebbleMesh.visible = false;
    } else if (pebble.p.y <= g) {
      shake(pebble.p.x, pebble.p.z, 24);
      sfx.tap();
      pebble = null;
      pebbleMesh.visible = false;
    }
  }
  sig.tick(dt);

  /* สัตว์ */
  const potted = insidePot(p.x, p.z),
    under = W.MUSHROOMS.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < W.capRadius(m) && p.y < W.capTop(m) - m.s);
  const cover = potted || under || (W.openness(p.x, p.z) > O.coverNeed(fx, night) && (pl.sneak || speed < 0.6));
  const me = {
    x: p.x,
    z: p.z,
    y: p.y,
    speed,
    sneaking: pl.sneak,
    hidden: cover || pl.grace > 0,
    airborne: move === 'lady' || (move === 'spring' && pl.climb > 0.5),
    trust: fx.trust,
    birdEye: fx.birdEye,
    armed: st.tools.includes('spear') || st.tools.includes('glider'),
    ease: settings.gentle ? 1.5 : 1,
  };
  if (below) {
    const was = mode;
    nest.update(dt, t, { live, me, exert, night: n });
    if (mode !== was) return; // เพิ่งโดนยามหาม
  }
  if (aloft) aerie.update(dt, t, { live, me });
  if (mode !== 'title' && outside) {
    if (live || cut) {
      const a = ants.update(sig, dt);
      if (a === 'follow') ui.toast('มดได้กลิ่นแล้ว มันกำลังเดินตามเส้น');
      if (a === 'home') {
        st.flags.antsHome = true;
        sfx.goal();
        ui.toast('มดหลงกลับเข้าขบวนแล้ว มันช่วยกันต่อตัวเป็นสะพาน');
      }
      if (ladyB.calling) {
        if (move !== 'foot' || ladyB.go(p.x + 3.5, p.z, 17, dt, 6, 1.5)) ladyB.calling = false;
      } else if (move !== 'lady') {
        const l = ladyB.update(sig, me, dt);
        if (l === 'startled') ui.toast('เต่าทองตกใจบินหนีไป เข้าหาเบาๆ แล้วยืนนิ่ง');
        if (l === 'friend') {
          st.flags.lady = true;
          sfx.goal();
          ui.toast('เต่าทองไว้ใจแล้ว กด E เพื่อขี่ กด R เรียกได้ทุกเมื่อ');
          save();
        }
      }
      const s = rhinoB.update(sig, world.shards, night, dt);
      if (s >= 0) {
        topple(s);
        st.flags.shard = true;
        sfx.land(1);
        shake(world.shards[s].x, world.shards[s].z, 20);
        ui.toast('ด้วงดันเศษกระถางล้มแล้ว ทางเข้าเปิด');
        save();
      }
      if (move !== 'cat') {
        const c = catB.update(sig, me, night, dt);
        if (c === 'alert') sfx.alert();
        if (c === 'caught' && pl.grace <= 0 && mode === 'play') return void caught();
        if (c === 'arrived' && cut) cut.stage = 'peek';
      }
      const bd = birdB.update(me, night, sheltered, dt);
      if (bd === 'shadow') sfx.alert();
      if (bd === 'miss') ui.toast('นกมองหาไม่เจอ บินกลับไปแล้ว');
      if (bd === 'caught' && pl.grace <= 0 && mode === 'play' && !(move === 'foot' && fight.bird(birdB))) return void snatched();
      if (mouseB.update(sig, me, dt) === 'startled') ui.toast('หนูตกใจวิ่งลงโพรง ย่องเข้าหามันเบาๆ');
      const sp = spiderB.update(sig, me, night, st.camp ? [st.camp.x, st.camp.z] : null, dt);
      if (sp === 'notice') sfx.alert();
      fight.spider(sp, spiderB);
      fight.updateRoller(me, night, dt);
    }
  }
  sig.endFrame();
  if (outside) updateGarden(dt, t, p);
  else
    world.movers = aloft
      ? aerie
          .foes()
          .filter(([, b]) => !['lunge', 'leave', 'gone', 'leap'].includes(b.state))
          .map(([, b]) => ({ x: b.x, z: b.z, r: b.r }))
      : [];
  if (below || cut) fight.hide();
  else fight.draw(dt, t, camera);

  /* ของในโลก */
  X.updateRings(dt);
  X.shards.forEach((s, i) => {
    if (!s.falling || s.done) return;
    s.fall = Math.min(1, s.fall + dt * (0.5 + s.fall * 3));
    s.o.rotation.x = s.fall * s.fall * 1.5; // ล้มออกไปทางปากกระถาง
    s.o.position.y = heightAt(world.shards[i].x, world.shards[i].z) - 0.5 + s.fall * 0.6;
    if (s.fall >= 1) s.done = true;
  });
  sig.dots.forEach((d, i) => {
    const s = 0.2 * clamp((260 - d.age) / 30, 0.05, 1) * (0.8 + 0.4 * W.h2(d.id, 1));
    X.scentMesh.setMatrixAt(i, m4.makeScale(s, s * 0.7, s).setPosition(d.x, heightAt(d.x, d.z) + 0.1, d.z));
  });
  if (sig.dots.length || X.scentMesh.count) {
    X.scentMesh.count = sig.dots.length;
    X.scentMesh.instanceMatrix.needsUpdate = true;
  }
  W.MARBLES.forEach((k, i) => {
    const o = X.marbles[i];
    if (!o.visible) return;
    o.rotation.y += dt * 0.5;
    if (live && !st.marbles.includes(i) && Math.hypot(k.x - p.x, k.y - p.y - 1, k.z - p.z) < (move === 'lady' ? 4 : 2.1)) {
      st.marbles.push(i);
      o.visible = false;
      sfx.marble();
      ui.toast(`${k.memory} (${st.marbles.length}/${W.MARBLES.length})`);
      save();
    }
  });

  /* ตัวเอก */
  hero.g.rotation.order = 'YXZ';
  hero.lantern.visible = lit;
  hero.spear.visible = st.tools.includes('spear');
  if (move === 'lady') {
    hero.g.position.set(0, 1.62, 0.55).applyQuaternion(lady.g.quaternion).add(lady.g.position);
    hero.g.quaternion.copy(lady.g.quaternion);
    hero.animate(dt, t, 'ride', 0);
  } else if (move === 'cat') {
    cat.root.updateMatrixWorld(true);
    cat.crown(hero.g.position);
    pl.p.copy(hero.g.position);
    hero.g.rotation.set(0, cat.yaw + cat.headYaw, 0);
    hero.animate(dt, t, 'ride', 0);
  } else {
    hero.g.position.copy(p);
    // หน้าเปิดเกมหันมาทักคนเล่น พอเริ่มแล้วค่อยหมุนตัวกลับไปทางเดิน
    greet = mode === 'title' ? 1 : greet * Math.exp(-5 * dt);
    turn = lerp(turn, dressing ? 1 : 0, damp(7, dt));
    if (dressing) dressing.spin = lerp(dressing.spin, dressing.want, damp(8, dt));
    const face = (mode === 'title' ? Math.PI : cut && !cut.cam ? W.POT.yaw : pl.yaw) - 3.35 * greet;
    hero.g.rotation.set(0, turn > 0.002 ? angTo(face, cam.yaw + (dressing?.spin ?? 0), turn) : face, 0);
    const glide = !pl.ground && keys.Space && st.tools.includes('glider') && pl.v.y < 0;
    hero.animate(
      dt,
      t,
      move === 'spring' ? 'spring' : pl.ground || mode !== 'play' ? 'ground' : glide ? 'glide' : 'air',
      mode === 'play' ? speed : 0,
      { sneak: pl.sneak, pose: !!dressing, fight: fight.look(), alert: fight.rival() !== null },
    );
  }

  hero.uGlow.value = lerp(0.2, 2.4, below ? 0.9 : night);

  /* เนื้อเรื่องและหน้าจอ */
  if (cut) {
    cut.t += dt;
    if (cut.stage === 'wait' && cut.t > cut.next) {
      cut.next += 2.2;
      sfx.bell();
    }
    if (cut.stage === 'peek') {
      cut.stage = 'talk';
      cat.blinkSlow();
      setTimeout(() => {
        sfx.purr();
        endScene();
      }, 2200);
    }
  }
  if (mode === 'play') {
    if (outside && north && !st.flags.north && Math.abs(W.channelDist(p.x, p.z)) > 7) {
      st.flags.north = true;
      ui.toast('ฝั่งเหนือ ถิ่นของส้ม ย่องแล้วซ่อนในหญ้าสูง');
      save();
    }
    if (potted) st.flags.inPot = true;
    const g = currentGoal(st.flags);
    if (g && g.id !== lastGoal) {
      if (lastGoal) sfx.goal();
      lastGoal = g.id;
    }
    // ของรางวัลเป็นชุด: รอให้ข้อความก่อนหน้าหายก่อนค่อยบอก
    const due = live ? O.rewards(st.outfit, st.flags, st.marbles.length) : [];
    gift = due.length ? gift + dt : 0;
    if (gift > 3.4) {
      st.outfit.owned.push(...due);
      sfx.goal();
      ui.toast(`ได้ชุดใหม่: ${due.map((i) => O.ITEMS[i].name).join(', ')} กด Tab เพื่อแต่งตัว`);
      save();
    }
    mark = nextMark(st.flags, {
      x: p.x,
      z: p.z,
      bag: st.bag,
      nectar: st.nectar,
      ants: [ants.x, ants.z],
      antsFollowing: ants.state === 'follow',
      rhino: [rhinoB.x, rhinoB.z],
      rhinoBusy: ['follow', 'light', 'push'].includes(rhinoB.state),
      elder: ELDER_AT,
      taken: (id) => respawn.has(id),
      under: below,
      ...(below ? nest.where() : aloft ? aerie.where() : {}),
    });
    if (mark && mark.name !== markName && live) {
      markName = mark.name;
      X.guide(8);
    }
    ui.setMark(
      mark && {
        name: mark.name,
        d: mark.d ?? Math.hypot(mark.at[0] - p.x, mark.at[1] - p.z),
        turn: cam.yaw + Math.PI - Math.atan2((mark.via ?? mark.at)[0] - p.x, (mark.via ?? mark.at)[1] - p.z),
      },
    );
    ui.setGoal(g, st.flags.done);
    ui.setPrompt(live ? (interactable()?.text ?? '') : '');
    const near = below
      ? nest.threat()
      : aloft
        ? fight.tip() || aerie.threat(t)
        : catB.state === 'stalk' || catB.state === 'pounce'
          ? 'ส้มกำลังย่องเข้ามา หลบเข้าหญ้าสูงหรือปากรวดล่อ'
          : birdB.state === 'circle' || birdB.state === 'dive'
            ? 'เงานกวนอยู่เหนือหัว รีบหลบใต้เห็ดหรือหญ้าสูงแล้วนิ่งไว้'
            : catB.suspicion > 0.3 && ['look', 'sit', 'walk'].includes(catB.state) && north
              ? 'ส้มได้ยินอะไรบางอย่าง หยุดนิ่งไว้'
              : fight.tip() || spiderB.state === 'hunt'
                ? fight.tip() || 'แมงมุมกำลังตามเสียงเท้า'
                : st.body.warm < 25
                  ? 'หนาวมาก เข้าที่พักหรือเปิดโคม'
                  : cover && north && !st.flags.done
                    ? 'ซ่อนตัวอยู่'
                    : pl.sneak
                      ? 'กำลังย่อง'
                      : '';
    ui.setThreat(near);
    if ((mapT -= dt) <= 0) {
      mapT = 0.045;
      drawMini(mapState());
    }
    ui.drawHud({
      body: st.body,
      bag: st.bag,
      tools: st.tools,
      nectar: st.nectar,
      cloak: below ? st.cloak : 0,
      place: below ? nest.room() : aloft ? aerie.room() : null,
      open: !below,
      clock: st.clock,
      days: st.days,
      night,
      fly: move === 'lady' ? fly : null,
      lit,
      fighting: !below && fight.rival() !== null,
    });
    cardWait -= dt;
    const deep = below ? nest.seen() : aloft && aerie.seen();
    if (deep) discover(deep);
    const nearTo = (o, r) => Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) < r;
    for (const [id, o, r] of [
      ['snail', snail.pos, 9],
      ['lady', lady.pos, 7],
      ['rhino', rhino.pos, 13],
      ['jewel', jewel.pos, 11],
      ['dragonfly', dragon.pos, 14],
      ['mouse', mouse.pos, 16],
      ['bird', bird.pos, 24],
      ['cat', cat.pos, 62],
      ['spider', X.spider.pos, night > 0.5 ? 18 : 6],
      ...(fight.roller.state === 'gone' ? [] : [['roller', roller.pos, 11]]),
    ])
      if (nearTo(o, r)) discover(id);
    if (flies.some((b) => nearTo(b.pos, 11))) discover('butterfly');
    if (bees.some((b) => nearTo(b.pos, 9))) discover('bee');
    if (antPos.some((a) => Math.hypot(a.x - p.x, a.z - p.z) < 3)) discover('ant');
    if (night > 0.8 && !below) discover('firefly');
    saveT += dt;
    if (saveT > 20 && live) {
      saveT = 0;
      save();
    }
  }
  pl.hurt = Math.max(0, pl.hurt - dt * 1.6);
  uHurt.value = Math.max(pl.hurt * 0.8, mode === 'play' && st.body.hp < 30 ? 0.35 + Math.sin(t * 4) * 0.1 : 0);
  ambience(below ? 0 : night, move === 'lady' ? lady.pos.y : aloft ? 8 : 0, below, aloft ? aerie.breeze(t) : 0);

  X.updateShade(birdB, p, dt);
  X.updateGuide(dt, p, mode === 'play' && move !== 'cat' ? (mark?.via ?? mark?.at) : null, !!dressing);
  // เงานกพาดผ่านตัวเรา
  const over = birdB.y > 6 ? 1 - W.sstep(Math.hypot(birdB.x - p.x, birdB.z - p.z), 7, 15) : 0;
  if (!below && !cut?.sky) sun.intensity = sunI * (1 - 0.72 * over);

  /* กล้องและแสง */
  moveCamera(dt, t, inp);
  const atCamp = !lit && st.camp && Math.hypot(p.x - st.camp.x, p.z - st.camp.z) < 40;
  if (atCamp)
    lamp.position.set(st.camp.x + Math.sin(st.camp.yaw) * 2.2, X.camp.position.y + 2, st.camp.z + Math.cos(st.camp.yaw) * 2.2);
  // ห่างจากหน้าพอให้พื้นสว่างแต่หน้าไม่ขาวโพลน
  else lamp.position.set(p.x + Math.sin(pl.yaw - 0.7) * 2.8, p.y + 2.3, p.z + Math.cos(pl.yaw - 0.7) * 2.8);
  if (beam) lamp.position.copy(X.lightSpot.position).y += 1.6;
  // ไฟอ่อนส่องหน้าตัวเอกในหน้าเปิดเกม
  if (mode === 'title') lamp.position.set(p.x + 1.6, p.y + 2.1, p.z + 3);
  if (dressing) lamp.position.set(p.x + Math.sin(cam.yaw - 0.5) * 3.2, p.y + 2.1, p.z + Math.cos(cam.yaw - 0.5) * 3.2);
  // หมวกเห็ดส่องสว่างรอบตัวแทนโคม
  const cap = fx.glow && !lit && !beam && !dressing && mode === 'play';
  if (cap) lamp.position.set(p.x, p.y + 3.4, p.z);
  lamp.color.copy(cap ? CAP_LIGHT : LAMP_LIGHT);
  lamp.intensity =
    (dressing
      ? 11
      : cap
        ? below
          ? 30
          : 26 * night
        : below
          ? lit
            ? 42
            : 9
          : mode === 'title'
            ? 11
            : lit
              ? lerp(6, 46, night)
              : atCamp
                ? 34 * night
                : potted
                  ? 10
                  : 5 * night) *
    (1 + Math.sin(t * 7) * 0.04);
  if (!outside) return;
  // ของแต่งตัวลอยหมุนช้าๆ ให้เห็นพ้นยอดหญ้าเตี้ย
  for (const k of keeps)
    if (k.spin && k.o.visible) {
      k.spin.rotation.y += dt * 0.7;
      k.spin.position.y = 0.75 + Math.sin(t * 1.6 + k.x) * 0.12;
    }
  for (const f of LOD) f();
  cull();
}
/** สิ่งที่แผนที่แสดง: เฉพาะที่เรารู้จักแล้ว ศัตรูไม่ขึ้น */
let mapT = 0;
function mapState() {
  const f = st.flags,
    realm = isCave(pl.p.x) ? 'nest' : isTree(pl.p.x) ? 'tree' : 'garden',
    p = move === 'cat' ? cat.pos : pl.p,
    I = [],
    put = (ok, at, kind, name) => ok && I.push({ at, kind, name });
  if (realm === 'nest') nest.icons(put);
  else if (realm === 'tree') aerie.icons(put);
  else {
    put(true, ELDER_AT, 'elder', 'ปู่หอย');
    put(st.camp, st.camp && [st.camp.x, st.camp.z], 'camp', 'ที่พัก');
    put(world.bridgeOpen, [W.BRIDGE.x, (W.BRIDGE.z0 + W.BRIDGE.z1) / 2], 'bridge', 'สะพานมด');
    put(f.mouse, W.HOLES.south, 'hole', 'โพรงหนู');
    put(f.mouse, W.HOLES.north, 'hole', 'โพรงหนู');
    put(f.feather, W.NEST, 'nest', 'รังนก');
    put(f.done, W.ANTHILL, 'anthill', 'ปากรังมด');
    put(f.repaired, ROOTS, 'tree', 'ต้นมะม่วง');
    put(f.done && move !== 'cat', [catB.x, catB.z], 'cat', 'ส้ม');
  }
  return {
    x: p.x,
    z: p.z,
    cam: cam.yaw,
    yaw: move === 'cat' ? cat.yaw : pl.yaw,
    realm,
    span: realm === 'tree' ? 48 : move === 'foot' || move === 'spring' ? 34 : 58,
    clock: st.clock,
    goal: mark?.at ?? null,
    goalName: mark?.name ?? '',
    icons: I,
  };
}
/** ซ่อนของเล็กที่ไกลจนมองไม่เห็น เพื่อลดจำนวนคำสั่งวาด */
function cull() {
  const c = camera.position,
    near = (x, z, r) => Math.hypot(x - c.x, z - c.z) < r;
  W.RESOURCES.forEach((r) => (X.resources[r.id].visible = !respawn.has(r.id) && near(r.x, r.z, 48)));
  X.nectars.forEach((o) => (o.visible = near(o.position.x, o.position.z, 70)));
  keeps.forEach((k) => (k.o.visible = !st.outfit.picked.includes(k.id) && near(k.x, k.z, 60)));
  for (const b of [snail, rhino, jewel, dragon, mouse, bird, X.spider, ...flies, ...bees])
    b.g.visible = near(b.pos.x, b.pos.z, 95) && !(b === mouse && mouseB.state === 'hidden');
  if (!near(roller.pos.x, roller.pos.z, 80)) roller.g.visible = false;
}

/* ---------- เริ่ม ---------- */
const stats = { boot: performance.now() };
report('world', 0.9);
setTime(0);
sunI = sun.intensity;
night = 0;
step(0.016, 0);
makeGhosts(sceneDepth);
report('world', 1);
/** เตรียม shader ของทุกอย่างล่วงหน้า รวมของที่ยังไม่โผล่ จะได้ไม่กระตุกกลางเกม */
async function compile(root, tell = () => {}) {
  const hidden = [],
    offscreen = []; // ของนอกจอก็ต้องเตรียม ไม่งั้นกระตุกตอนหันกล้องไปเจอ
  root.traverse((o) => {
    if (o.frustumCulled) {
      offscreen.push(o);
      o.frustumCulled = false;
    }
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
  });
  const plain = renderer.compileAsync;
  let base = 0,
    share = 0.72;
  renderer.compileAsync = (s, c) =>
    plain.call(renderer, s, c, null, (...a) => {
      const v = typeof a[0] === 'object' ? a[0].loaded / a[0].total : a.length > 1 ? a[0] / a[1] : a[0];
      if (Number.isFinite(v)) tell(base + v * share);
    });
  await scenePass.compileAsync(renderer);
  tell((base = share));
  share = 1 - base;
  await ghostPass.compileAsync(renderer);
  renderer.compileAsync = plain;
  tell(1);
  post.render();
  hidden.forEach((o) => (o.visible = false));
  offscreen.forEach((o) => (o.frustumCulled = true));
}
await compile(scene, (v) => report('shaders', v));
prepareMaps();
stats.compiled = performance.now();
let last = performance.now(),
  slow = 0,
  dpr = renderer.getPixelRatio();
const times = [];
function frame(now) {
  const raw = now - last;
  last = now;
  if (busy) return;
  step(Math.min(raw / 1000, 0.05), tAbs + Math.min(raw / 1000, 0.05));
  post.render();
  stats.first ??= performance.now();
  if (times.push(raw) > 240) times.shift();
  // เครื่องไม่ไหว: ลดความละเอียดทีละขั้น
  if (raw < 200) slow = lerp(slow, raw, 0.03);
  if (slow > 26 && tAbs > 6 && dpr > 0.7) {
    dpr = Math.max(0.7, dpr * 0.85);
    renderer.setPixelRatio(dpr);
    slow = 16;
  }
}
renderer.setAnimationLoop(frame);

const old = parseSave(localStorage.getItem(SAVE_KEY)),
  mine = old?.outfit ?? O.freshOutfit();
hero.dress(mine);
// ชุดเพิ่มเติมมาทีหลัง ไม่ให้หน้าเปิดเกมต้องรอ
hero
  .loadWardrobe()
  .then(() => {
    const pose = {
      sandalL: ['sandals', (x, k) => x > 0 && k === 4, [-0.13, 0, 0], 0.7],
      sandalR: ['sandals', (x, k) => x < 0 && k === 4, [0.13, 0, 0], -0.5],
      moss: ['moss', null, [0, 0, 0], 2.4],
      jewel: ['jewel', (x, k, shine) => shine === 1, [0, -0.72, 0], 0.4],
    };
    for (const k of keeps) {
      const [id, keep, at, yaw] = pose[k.id],
        o = hero.prop(id, keep);
      o.position.set(...at);
      const spin = new THREE.Group();
      spin.add(o);
      spin.rotation.y = yaw;
      spin.scale.setScalar(k.id === 'jewel' ? 1.35 : 2.3);
      k.o.add(spin);
      k.spin = spin;
    }
  })
  .catch((e) => console.warn('โหลดชุดเพิ่มเติมไม่สำเร็จ ใช้ชุดเดิมไปก่อน', e));
async function begin(s) {
  startAudio(settings.volume);
  $('title').classList.add('off');
  if (isTree(s.pos[0])) {
    // เซฟไว้บนต้นไม้: โหลดฉากให้เสร็จก่อนเปิดจอ
    st = s;
    ui.fade(true, 'กำลังปีนขึ้นต้นมะม่วง…');
    try {
      await aerie.ready();
    } catch (e) {
      console.error(e);
      s.pos = [...ROOTS];
    }
    setTimeout(() => ui.fade(false), 400);
  }
  load(s);
  mode = 'play';
  document.body.classList.add('play');
  document.activeElement?.blur();
}
report('ready', 1);
$('continue').hidden = !old;
$('continue').onclick = () => begin(old);
$('face').hidden = false;
$('face').onclick = () => {
  cam.yaw = 0;
  startDress({
    outfit: mine,
    bag: freshSave().bag,
    selfOnly: true,
    done: () => old && localStorage.setItem(SAVE_KEY, JSON.stringify(old)),
  });
};
$('start').disabled = false;
$('start').textContent = old ? 'เริ่มใหม่' : 'เริ่มผจญภัย';
$('start').classList.toggle('quiet', !!old);
$('start').onclick = () => {
  if (old && !$('start').dataset.sure) {
    $('start').dataset.sure = '1';
    $('start').textContent = 'กดอีกครั้ง เซฟเดิมจะถูกแทนที่';
    return;
  }
  const fresh = freshSave();
  fresh.outfit.self = { ...mine.self };
  begin(fresh);
  ui.talk('', INTRO);
};
if (import.meta.env.DEV || Q.has('debug'))
  window.__game = {
    get st() {
      return st;
    },
    pl,
    cam,
    hero,
    dressUp,
    openWardrobe,
    keeps,
    get fx() {
      return fx;
    },
    sig,
    world,
    cat,
    camera,
    renderer,
    post,
    keys,
    stats,
    times,
    get mode() {
      return mode;
    },
    get move() {
      return move;
    },
    get ants() {
      return ants;
    },
    get lady() {
      return ladyB;
    },
    get rhino() {
      return rhinoB;
    },
    get bird() {
      return birdB;
    },
    get mouse() {
      return mouseB;
    },
    get mark() {
      return mark;
    },
    nest,
    aerie,
    fight,
    settings,
    set mode(v) {
      mode = v;
    },
    get cut() {
      return cut;
    },
    get spider() {
      return spiderB;
    },
    get catB() {
      return catB;
    },
    W,
    warp,
    interactable,
    step,
    S,
  };
