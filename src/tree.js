/* บทที่ 3: ประกอบต้นมะม่วงเข้ากับเกม รับสิ่งที่ต้องใช้จาก main.js ผ่าน g */
import * as T from './world/tree';
import { clamp, h2, lerp, sstep } from './world/noise';
import { Centipede, Fruits, MANTIS, Mantis, PEDE } from './creatures/tree';
import * as S from './game/story';
import { ANT_N, flushAnts, setAnt } from './gfx/ants.js';
import { burst } from './gfx/foes.js';
import { galaxy, uMend } from './gfx/cave.js';
import { ENV, scene } from './gfx/stage.js';
import { sfx } from './core/audio';
import * as ui from './ui/hud';

const ORDER = ['climb', 'freed', 'weave', 'wind', 'hollow', 'arena', 'mantis'];
/** ที่พักแต่ละแห่งใช้ได้เมื่อผ่านอะไรมาแล้ว */
const OPEN = { gate: 'climb', nest: 'weave', song: 'hollow', arena: 'arena' };
const near = (p, [x, z], r) => Math.hypot(x - p.x, z - p.z) < r;

export function createTree(g) {
  const { pl, sig } = g,
    fruits = new Fruits();
  let pede = new Centipede(),
    mantis = new Mantis(),
    V = null,
    F = null,
    loading = null,
    falling = false,
    singT = 3,
    sing = 0,
    creak = 0;
  const flags = () => g.st().flags;
  /** ผ่านจุดนี้แล้ว ถือว่าผ่านทุกจุดก่อนหน้าด้วย */
  function reach(k, text) {
    const f = flags();
    if (f[k]) return false;
    for (const o of ORDER.slice(0, ORDER.indexOf(k) + 1)) f[o] = true;
    g.world.tree.veil = !f.mantis;
    sfx.goal();
    if (text) ui.toast(text);
    g.save();
    return true;
  }
  const furthest = () => T.RESTS.filter((r) => flags()[OPEN[r.id]]).at(-1) ?? T.RESTS[0];

  /** โหลดภาพของต้นไม้ครั้งแรกที่ต้องใช้ */
  function ready() {
    return (loading ??= (async () => {
      V = await import('./gfx/tree.js');
      F = await import('./gfx/treefoes.js');
      V.setTree({ cut: g.st().mangoes, veil: !flags().mantis });
      place(0.016, 0);
      await g.adopt(V.tree);
    })().catch((e) => {
      loading = null;
      throw e;
    }));
  }

  /* ---------- มดช่างเย็บ ---------- */
  const low = T.LIMBS[0].pts,
    nest = T.plaza('nest');
  const walkers = Array.from({ length: ANT_N }, (_, i) => ({ gait: i, yaw: 0, x: 0, z: 0, set: false, i }));
  function ants(dt, t) {
    const freed = flags().freed;
    for (const a of walkers) {
      let x,
        z,
        scale = 1.18,
        load = 0;
      if (a.i === 0) [x, z, scale] = [...T.WEAVER, 1.75];
      else if (a.i < 16) {
        // เดินวนในรัง
        const k = a.i * 0.42 + t * (a.i % 2 ? 0.07 : -0.06),
          r = nest.r * (0.62 + 0.24 * h2(a.i, 3));
        [x, z] = [nest.x + Math.sin(k) * r, nest.z + Math.cos(k) * r];
      } else if (a.i < 40 && freed) {
        // ขบวนขึ้นลงกิ่งที่ดีดกลับมาแล้ว
        const back = a.i % 2,
          n = low.length - 1,
          s = (((a.i / 24) * n + (back ? -1 : 1) * t * 1.1) % n) + (back ? n : 0),
          c = clamp(s % n, 0, n - 0.001),
          k = Math.floor(c),
          [p, q] = [low[k], low[k + 1]],
          l = Math.hypot(q[0] - p[0], q[1] - p[1]),
          side = back ? 2.7 : -2.7;
        x = lerp(p[0], q[0], c - k) - ((q[1] - p[1]) / l) * side;
        z = lerp(p[1], q[1], c - k) + ((q[0] - p[0]) / l) * side;
        load = back ? 0 : 0.7;
      } else {
        setAnt(a.i, nest.x, -90, nest.z, 0, 0, 0, 0.001);
        continue;
      }
      if (a.i === 0) a.yaw = Math.atan2(pl.p.x - x, pl.p.z - z);
      else if (a.set) {
        const dx = x - a.x,
          dz = z - a.z,
          d = Math.hypot(dx, dz);
        if (d < 2 && d > 1e-4) {
          const w = Math.atan2(dx, dz);
          a.yaw += Math.atan2(Math.sin(w - a.yaw), Math.cos(w - a.yaw)) * (1 - Math.exp(-9 * dt));
          a.gait += d * 7;
        }
      }
      [a.x, a.z, a.set] = [x, z, true];
      setAnt(a.i, x, T.treeFloor(x, z), z, a.yaw, a.i ? a.gait : Math.sin(t * 1.5) * 0.2, load, scale);
    }
    flushAnts();
  }
  function place(dt, t) {
    ants(dt, t);
    V.animateTree(dt, t, { brain: fruits, veil: g.world.tree.veil });
    F.placePede(pede, dt, t);
    F.placeMantis(mantis, pl.p, dt, t);
    F.animateCicada(t, sing > 0);
  }

  /* ---------- เข้าและออก ---------- */
  async function enter() {
    const first = !flags().climb;
    sfx.jump();
    await g.blackout(() => {
      g.warp(...furthest().at);
      pl.yaw = Math.PI * 0.35;
      g.cam.yaw = pl.yaw + Math.PI;
      g.cam.pitch = 0.24;
      flags().climb = true;
      pede.calm();
      mantis.reset();
    }, ready);
    if (first) ui.toast('ง่ามไม้ใหญ่ มองลงไปเห็นสวนทั้งสวน กิ่งข้างหน้าโน้มลงเพราะมะม่วงสุก');
  }
  function leave() {
    sfx.jump();
    g.blackout(() => {
      g.warp(...T.ROOTS);
      pl.yaw = -Math.PI / 2;
      g.cam.yaw = Math.PI / 2;
    });
  }
  function calm() {
    pede.calm();
    mantis.reset();
  }
  function sleep() {
    sfx.craft();
    g.blackout(() => {
      g.rest();
      g.warp(...T.RESTS[1].at);
      calm();
      ui.toast(`เช้าวันที่ ${g.st().days} ในรังใบไม้ของมดช่างเย็บ`);
    });
  }

  /* ---------- มะม่วง ---------- */
  function cut(x, z, r, power) {
    const e = fruits.hit(x, z, r, power);
    if (e === null) return false;
    const f = T.FRUITS.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b)),
      y = T.treeFloor(f.x, f.z);
    sfx.hit(0.5);
    burst(f.x, y + 0.8, f.z, '#c8d86a', 9, 5);
    if (e === 'hit') return true;
    const s = g.st();
    if (!s.mangoes.includes(e)) s.mangoes.push(e);
    burst(f.x, y + 0.8, f.z, '#ffd05a', 18, 8);
    sfx.creak();
    creak = 1;
    setTimeout(() => sfx.land(1), 1500);
    if (fruits.left) {
      ui.toast(`มะม่วงหลุดแล้ว กิ่งดีดขึ้นหน่อย เหลืออีก ${fruits.left} ลูก`);
      g.save();
    } else reach('freed', 'หลุดครบสามลูก กิ่งดีดขึ้นไปถึงรังใบไม้แล้ว');
    return true;
  }

  /* ---------- ฉากจบ ---------- */
  const isDawn = (c) => c > 0.93 || c < 0.02;
  function dawn() {
    const later = !isDawn(g.st().clock);
    g.blackout(
      () => {
        g.warp(T.DAWN_SPOT[0], T.DAWN_SPOT[1] - 4);
        pl.yaw = Math.PI;
        if (later) g.st().clock = 0.95;
        V.tree.add(galaxy);
        galaxy.visible = true;
        uMend.value = 0.3;
        g.light(false);
        cam0(0);
        g.startCut({ stage: 'dawn', t: 0, said: false, cam: dawnCam, focus: 60, sky: true });
      },
      null,
      'cut',
    );
  }
  function cam0(k) {
    V.dawnLight(k);
    scene.environment = ENV[k > 0.45 ? 0 : 1];
    scene.environmentIntensity = lerp(0.5, 0.62, k) * (0.55 + 0.45 * Math.abs(k * 2 - 0.9));
  }
  function dawnCam(c, pos, look) {
    const x = T.DAWN_SPOT[0],
      z = T.DAWN_SPOT[1] - 4,
      y = T.treeFloor(x, z),
      k = clamp(c.t / 13, 0, 1),
      rise = sstep(c.t, 2.5, 8);
    cam0(k);
    // เริ่มชิดหลังตัวเอก แล้วถอยขึ้นให้เห็นบ้านทั้งหลัง
    pos.set(x - 2.4 + k * 1.2, y + 2.6 + k * 2.6, z + 5.6 + k * 2.6);
    look.set(x + 1.2, y + 1.5 - k * 2.4, z - 12);
    galaxy.position.set(x + 0.9, y + 2.5 + rise * 1.9 + Math.sin(c.t * 1.3) * 0.12, z - 1.6);
    galaxy.scale.setScalar(lerp(0.32, 0.5, rise));
    uMend.value = 0.3 + 0.9 * rise;
    if (c.t > 4.2 && !c.said) {
      c.said = true;
      sfx.marble();
      ui.talk('', S.DAWN, home);
    }
  }
  function home() {
    sfx.goal();
    g.blackout(
      () => {
        galaxy.visible = false;
        galaxy.scale.setScalar(1);
        g.cave.add(galaxy);
        g.home();
        g.startCut({ stage: 'home', t: 0, said: false, cam: g.homeCam, focus: 120 });
        setTimeout(() => ui.talk('', S.HOME, finish), 2600);
      },
      null,
      'cut',
    );
  }
  function finish() {
    g.blackout(() => {
      const f = flags();
      for (const k of ORDER) f[k] = true;
      f.home = true;
      g.endCut();
      g.homeDone();
      const s = g.st();
      setTimeout(
        () =>
          ui.openEnd({ chapter: 3, days: s.days, marbles: s.marbles.length, found: g.found(), notes: s.notes.length }, () =>
            ui.toast('ลูกแก้วยังอุ่นอยู่ในกระเป๋า สวนทั้งสวนยังรอให้เที่ยวต่อ'),
          ),
        900,
      );
    });
  }

  return {
    ready,
    enter,
    calm,
    fruits,
    get pede() {
      return pede;
    },
    get mantis() {
      return mantis;
    },
    get V() {
      return V;
    },
    /** เรียกก่อนคำนวณความสูงของจุดเซฟ เพราะกิ่งแรกสูงไม่เท่าเดิม */
    load() {
      const f = flags();
      fruits.load(g.st().mangoes);
      if (!fruits.left) f.freed ||= f.climb;
      pede = new Centipede();
      mantis = new Mantis();
      if (f.pede) pede.state = 'gone';
      if (f.mantis) mantis.yield();
      g.world.tree.veil = !f.mantis;
      V?.setTree({ cut: g.st().mangoes, veil: !f.mantis });
    },
    foes: () => [
      ['pede', pede],
      ['mantis', mantis],
    ],
    models: () => (F ? { pede: F.pede, mantis: F.mantis } : {}),
    beaten(id) {
      if (id === 'pede') {
        flags().pede = true;
        g.save();
      } else {
        // รอให้คำนับจบก่อนพูด
        setTimeout(() => ui.talk('ตั๊กแตนตำข้าว', S.WARDEN_BEATEN, () => reach('mantis', 'ใบอ่อนเปิดทางขึ้นยอดแล้ว')), 1300);
      }
    },
    /** หอกจิ้มไปที่จุดนี้ */
    strike(x, z, power) {
      return cut(x, z, 2.5, power);
    },
    /** กรวดที่ลอยอยู่โดนขั้วมะม่วงไหม */
    pebble(p) {
      for (const [i, f] of T.FRUITS.entries())
        if (fruits.hp[i] > 0 && Math.hypot(f.x - p.x, f.z - p.z) < 1.7 && Math.abs(p.y - T.treeFloor(f.x, f.z) - 0.8) < 2.2)
          return cut(f.x, f.z, 2, 18);
      return false;
    },
    /** ขั้วมะม่วงที่อยู่ในแนวขว้าง */
    stalkAhead(a) {
      const p = pl.p;
      return T.FRUITS.filter((_, i) => fruits.hp[i] > 0)
        .map((f) => {
          const dx = f.x - p.x,
            dz = f.z - p.z,
            d = Math.hypot(dx, dz);
          return {
            x: f.x,
            z: f.z,
            y: T.treeFloor(f.x, f.z) + 0.7,
            d,
            off: Math.acos(clamp((dx * Math.sin(a) + dz * Math.cos(a)) / (d || 1), -1, 1)),
          };
        })
        .filter((f) => f.d < 24 && f.d > 1 && f.off < 0.4)
        .sort((a, b) => a.off - b.off)[0];
    },
    mood: (n) => V?.treeMood(n),
    /** ลมยกตัว 0..1 ตรงจุดนี้ */
    lift: (p, t) => T.liftForce(p.x, p.y, p.z, t),
    sheltered: () => flags().weave && near(pl.p, T.BED, 6),
    fell() {
      if (falling) return;
      falling = true;
      sfx.poke(1);
      g.blackout(() => {
        falling = false;
        g.warp(pl.safe.x, pl.safe.z);
        calm();
        ui.toast('ใบมะม่วงข้างล่างรับเราไว้พอดี ไต่กลับขึ้นมาตรงเดิม');
      });
    },
    faint() {
      g.warp(...(flags().weave ? T.RESTS[1].at : T.GATE));
      calm();
    },
    interact(add) {
      const s = g.st(),
        f = s.flags,
        y = pl.p.y;
      add(T.EXIT[0], y, T.EXIT[1], 3.4, 'ไต่กลับลงสวน', leave);
      for (const r of T.RESTS.slice(1)) if (f[OPEN[r.id]]) add(r.at[0], y, r.at[1], 2.4, 'ไต่ลงไปที่โคนต้น', leave, 2);
      T.FRUITS.forEach((q, i) => {
        if (fruits.hp[i] > 0) add(q.x, y, q.z, 3.4, '!ขั้วมะม่วงเหนียวมาก จิ้มด้วยหอก หรือถอยแล้วกด <kbd>G</kbd> ปากรวดใส่', () => {}, 3);
      });
      add(T.WEAVER[0], y, T.WEAVER[1], 4.6, 'คุยกับมดช่างเย็บ', () =>
        ui.talk('มดช่างเย็บ', f.weave ? S.WEAVERS_AGAIN : S.WEAVERS, () =>
          reach(
            'weave',
            s.tools.includes('glider') ? 'กระโดดออกไปหากลีบดอกที่ลอยขึ้น แล้วค้าง Space' : 'ต้องมีร่มก่อน ช่อดอกมะม่วงข้างรังน่าจะใช้ทำได้',
          ),
        ),
      );
      if (!s.tools.includes('glider'))
        add(T.PANICLE[0], y, T.PANICLE[1], 3.4, 'เด็ดช่อดอกมะม่วงมาทำร่ม', () => {
          s.tools.push('glider');
          sfx.craft();
          ui.toast('ได้ร่มแล้ว กระโดดเข้าหาลมแล้วค้าง Space');
          g.save();
        });
      if (s.body.food < 92 || s.body.water < 92)
        add(T.FEAST[0], y, T.FEAST[1], 3.6, 'กินมะม่วงสุก', () => {
          s.body.food = Math.min(100, s.body.food + 45);
          s.body.water = Math.min(100, s.body.water + 45);
          sfx.eat();
          ui.toast('หวานฉ่ำจนน้ำไหลถึงข้อศอก');
        });
      if (f.weave && s.clock > 0.45) add(T.BED[0], y, T.BED[1], 4, 'นอนถึงเช้า', sleep);
      T.NOTES.forEach(([x, z], i) =>
        add(x, y, z, 2.8, s.notes.includes(i) ? 'อ่านรอยสลักอีกครั้ง' : 'อ่านรอยสลัก', () => {
          const fresh = !s.notes.includes(i);
          sfx.pick();
          ui.talk('ลายมือปู่ตอนเด็ก', [S.CARVINGS[i]], () => {
            if (!fresh) return;
            s.notes.push(i);
            sfx.marble();
            ui.toast(`รอยสลักของปู่ ${s.notes.length}/${T.NOTES.length}`);
            g.save();
          });
        }),
      );
      add(T.CICADA[0], y, T.CICADA[1], 5.4, 'คุยกับจักจั่น', () => ui.talk('จักจั่น', S.SINGER), 1);
      if (mantis.state === 'friend')
        add(mantis.x, y, mantis.z, 6, 'คุยกับผู้เฝ้ายอดไม้', () => ui.talk('ตั๊กแตนตำข้าว', S.WARDEN_AFTER), 2);
      if (f.mantis)
        add(T.DAWN_SPOT[0], y, T.DAWN_SPOT[1], 5, isDawn(s.clock) ? 'ชูลูกแก้วรับแสงแรก' : 'นั่งรอแสงแรก', dawn, f.home ? 3 : -1);
    },
    update(dt, t, { live, me }) {
      if (!V) return;
      const p = pl.p,
        f = flags();
      if (live) {
        fruits.update(dt);
        // กิ่งดีดขึ้นขณะที่เรายืนอยู่: พาตัวเราขึ้นไปด้วย
        if (pl.ground) {
          const y = T.treeGround(p.x, p.z, p.y, 1.4)?.y;
          if (y !== undefined && y > p.y) p.y = y;
        }
        const on = (id, k = 1) => pl.ground && near(p, T.spotOf(id), T.plaza(id).r * k) && Math.abs(p.y - T.plaza(id).y) < 3;
        if (on('bloom')) reach('wind', 'ถึงกิ่งช่อดอกแล้ว ข้างหน้าเป็นโพรงไม้เก่า เดินเบาๆ');
        if (pl.ground && !f.hollow && T.progress(p.x, p.z) >= T.progress(...T.PASSED))
          reach('hollow', 'พ้นโพรงไม้แล้ว ลมข้างหน้าแรงขึ้นเรื่อยๆ');
        if (on('arena')) reach('arena');
        const e = pede.update(sig, me, dt);
        if (e === 'notice') {
          sfx.alert();
          sfx.hiss();
        }
        if (e === 'windup') sfx.hiss();
        if (e === 'bite') g.fight.incoming('pede', pede, PEDE.bite, 6);
        const m = mantis.update(me, dt);
        if (m === 'greet') ui.talk('ตั๊กแตนตำข้าว', S.WARDEN);
        if (m === 'feint') {
          sfx.slash(0.4);
          ui.toast('มันขยับแขนลองใจ อย่าเพิ่งขยับ');
        }
        if (m === 'rouse') {
          sfx.alert();
          ui.toast('มันเห็นเราขยับ ตั้งท่าแล้ว');
        }
        if (m === 'windup') sfx.draw();
        if (m === 'swing') sfx.slash(1);
        if (m === 'slash') g.fight.incoming('mantis', mantis, MANTIS.cut, 6);
        if (m === 'slam') {
          sfx.land(1);
          g.fight.incoming('mantis', mantis, MANTIS.slam, 7);
        }
        if (m === 'respect') ui.talk('ตั๊กแตนตำข้าว', S.WARDEN_CALM, () => reach('mantis', 'ใบอ่อนเปิดทางขึ้นยอดแล้ว'));
        // แพ้การประลองไม่ใช่ตาย มันยั้งคมแขนไว้
        if (mantis.engaged && g.st().body.hp <= 12 && near(p, T.spotOf('arena'), 20)) {
          g.st().body.hp = 12;
          g.blackout(() => {
            g.st().body.hp = 65;
            g.st().body.stamina = 100;
            g.warp(...T.RESTS[3].at);
            mantis.reset();
            ui.toast('มันยั้งคมแขนไว้ก่อนถึงตัวเรา พักก่อนแล้วค่อยลองใหม่ หรือลองยืนนิ่งดู');
          });
        }
        sing -= dt;
        if ((singT -= dt) < 0) {
          singT = 7 + Math.random() * 6;
          sing = 2.6;
          const d = Math.hypot(T.CICADA[0] - p.x, T.CICADA[1] - p.z);
          if (d < 90) sfx.cicada(1 - d / 100);
        }
        creak = Math.max(0, creak - dt);
      }
      place(dt, t);
    },
    where: () => ({ aloft: true, stalks: T.FRUITS.filter((_, i) => fruits.hp[i] > 0).map((q) => [q.x, q.z]) }),
    icons(put) {
      const f = flags(),
        s = g.st();
      put(true, T.EXIT, 'exit', 'ทางลงสวน');
      T.FRUITS.forEach((q, i) => put(fruits.hp[i] > 0, [q.x, q.z], 'mango', ''));
      put(f.freed, T.WEAVER, 'silk', '');
      T.DRAFTS.forEach((d) => put(f.weave, [d.x, d.z], 'wind', ''));
      put(f.wind && pede.state !== 'gone', T.spotOf('hollow'), 'pede', '');
      put(f.hollow, T.CICADA, 'cicada', '');
      put(f.arena, [mantis.x, mantis.z], 'mantis', '');
      T.NOTES.forEach((n, i) => put(s.notes.includes(i), n, 'note', ''));
    },
    room: () => T.placeName(pl.p.x, pl.p.z),
    /** ลมแรงแค่ไหนใกล้ตัวเรา ใช้กับเสียง */
    breeze(t) {
      const p = pl.p;
      return Math.max(...T.DRAFTS.map((d) => T.gust(d, t) * (1 - sstep(Math.hypot(d.x - p.x, d.z - p.z), d.r, 34))));
    },
    threat(t) {
      const p = pl.p;
      if (['hunt', 'listen'].includes(pede.state) && near(p, T.spotOf('hollow'), 24))
        return 'ตะขาบตื่นแล้ว หยุดนิ่ง หรือปากรวดล่อไปอีกทาง';
      if (pede.state === 'sleep' && near(p, T.spotOf('hollow'), 23))
        return pl.sneak ? 'กำลังย่อง ตะขาบยังหลับ' : 'กด C ย่อง ตะขาบฟังแรงสั่นจากเท้า';
      if (mantis.state === 'watch' && near(p, T.spotOf('arena'), 18))
        return mantis.still > 0.12 ? `ยืนนิ่งไว้ มันกำลังดูเรา ${Math.round(mantis.still * 100)}%` : 'มันมองเห็นแต่สิ่งที่ขยับ จะสู้หรือยืนนิ่ง';
      if (!pl.ground && T.liftForce(p.x, p.y, p.z, t) > 0.1 && !g.keys.Space) return 'ค้าง Space กางร่ม ลมจะยกตัวเรา';
      const d = T.DRAFTS[2];
      if (pl.ground && Math.hypot(d.x - p.x, d.z - p.z) < 22 && !flags().arena)
        return T.gust(d, t) > 0.5 ? 'ลมมาแล้ว กระโดดเลย' : 'ลมพักอยู่ รอให้กลีบดอกลอยก่อน';
      return pl.sneak ? 'กำลังย่อง' : '';
    },
    seen() {
      const p = pl.p;
      if (pede.state !== 'gone' && Math.hypot(pede.x - p.x, pede.z - p.z) < 15) return 'pede';
      if (Math.hypot(mantis.x - p.x, mantis.z - p.z) < 17) return 'mantis';
      if (near(p, T.CICADA, 10)) return 'cicada';
      return near(p, T.WEAVER, 8) ? 'ant' : null;
    },
  };
}
