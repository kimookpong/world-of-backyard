/* ต่อกติกาต่อสู้เข้ากับโลก: ปุ่มกด เป้าหมาย เสียง ภาพ และของที่ศัตรูทิ้งไว้ */
import * as THREE from 'three/webgpu';
import { heightAt } from './world/terrain';
import { sfx } from './core/audio';
import { Fighter, GUARD, HEAVY, HOLD, QUICK, ROLL, inReach } from './game/combat';
import { ROLLER, Roller, SPIDER } from './creatures/brains';
import { takeLoot } from './game/survival';
import { angTo } from './creatures/ambient.js';
import { isTree } from './world/tree';
import { hero } from './gfx/hero.js';
import { burst, placeRoller, roller, updateFx } from './gfx/foes.js';
import * as X from './gfx/things.js';
import * as ui from './ui/hud';

/** สิ่งที่ต่างกันของศัตรูแต่ละชนิด star, bar = ความสูงของดาวมึนและเกจเหนือพื้น */
const KIND = {
  spider: {
    name: 'แมงมุมหมาป่า',
    color: '#d9b98a',
    star: 3.9,
    bar: 4.9,
    glance: 'ปัดหอก รอมันพลาดก่อน',
    beaten: 'แมงมุมใจเสีย ถอยกลับรังไปทั้งคืน ทิ้งใยไว้ด้วย',
    loot: 'เก็บใยแมงมุม',
    wind: 'มันง้างขาแล้ว แตะ Shift กลิ้งหลบข้าง',
    idle: 'แมงมุมจ้องหาจังหวะ',
  },
  roller: {
    name: 'กระสุนพระอินทร์',
    color: '#f1c27a',
    star: 3,
    bar: 4.2,
    glance: 'ม้วนอยู่ เกราะแข็งมาก',
    beaten: 'กระสุนพระอินทร์ยอมแพ้ กลิ้งหนีไปแล้ว ทิ้งของที่เก็บไว้ให้',
    loot: 'เก็บของที่มันทิ้งไว้',
    wind: 'มันกำลังจะกลิ้งมา แตะ Shift หลบข้าง',
    idle: 'กระสุนพระอินทร์ชวนประลอง',
  },
  pede: {
    name: 'ตะขาบโพรงไม้',
    color: '#f0a23c',
    star: 3.6,
    bar: 5.2,
    glance: 'เกราะหัวแข็ง รอมันงับพลาดก่อน',
    beaten: 'ตะขาบยอมแพ้ มุดหายเข้าไปในซอกเปลือกไม้ โพรงนี้ปลอดภัยแล้ว',
    loot: 'เก็บเขี้ยวที่มันทำหล่น',
    wind: 'มันชูหัวขึ้นแล้ว แตะ Shift กลิ้งหลบข้าง',
    idle: 'ตะขาบวิ่งวนล้อม มองที่หัวไว้',
  },
  mantis: {
    name: 'ตั๊กแตนตำข้าว',
    color: '#cfe87a',
    star: 8.6,
    bar: 9.4,
    glance: 'แขนตำข้าวปัดไว้ รอมันฟันพลาดก่อน',
    beaten: 'ตั๊กแตนตำข้าวเก็บแขน แล้วก้มหัวให้เรา',
    loot: '',
    wind: 'แขนยกแล้ว กาง Z รับให้ทันสองจังหวะ หรือกลิ้งหลบข้าง',
    idle: 'มันโยกตัวหาจังหวะ',
  },
};

export function createFight(g) {
  const f = new Fighter(),
    tip = new THREE.Vector3();
  let rollB = new Roller(),
    shift = -9, // เวลาที่เริ่มกด Shift
    tap = false,
    mouse = false,
    key = false,
    pressed = false, // แตะเร็วกว่าหนึ่งเฟรมก็ต้องนับ
    dirX = 0,
    dirZ = 1,
    freeze = 0,
    jolt = 0,
    shown = null, // ตัวที่เกจกำลังแสดง
    showT = 0,
    note = '',
    noteT = 0,
    loot = null;
  const web = X.lootBall();
  g.scene.add(web);

  const foes = () =>
    isTree(g.pl.p.x)
      ? g.tree().foes()
      : [
          ['spider', g.spider()],
          ['roller', rollB],
        ];
  const model = (id) => (id === 'spider' ? X.spider : id === 'roller' ? roller : g.tree().models()[id]);
  const active = ([, b]) => !['den', 'flee', 'gone', 'leave', 'bow', 'friend'].includes(b.state);
  const floor = (b) => heightAt(b.x, b.z) + (b.y ?? 0);
  /** ศัตรูที่กำลังสู้อยู่และใกล้ที่สุด */
  const rival = (r = 16) => {
    const p = g.pl.p;
    let best = null,
      bd = r;
    for (const e of foes()) {
      const d = Math.hypot(e[1].x - p.x, e[1].z - p.z);
      if (active(e) && e[1].engaged && d < bd) [best, bd] = [e, d];
    }
    return best;
  };
  const say = (t) => {
    note = t;
    noteT = 0.9;
  };
  const watch = (e) => {
    shown = e;
    showT = 3;
  };
  const beaten = (id, b) => {
    sfx.won();
    showT = 1.2;
    if (KIND[id].loot) {
      loot = { id, x: b.x, z: b.z, t: 0 };
      web.position.set(b.x, heightAt(b.x, b.z), b.z);
      web.visible = true;
    }
    burst(b.x, floor(b) + 1.6, b.z, '#ffe9b0', 18, 8);
    ui.toast(KIND[id].beaten);
    if (isTree(b.x)) g.tree().beaten(id);
  };
  function land(id, b, power, heavy) {
    const p = g.pl.p,
      a = Math.atan2(b.x - p.x, b.z - p.z),
      r = b.struck(power, heavy, p.x, p.z);
    watch([id, b]);
    tip.set(b.x - Math.sin(a) * b.r * 0.8, floor(b) + (id === 'mantis' ? 3 : 1.3), b.z - Math.cos(a) * b.r * 0.8);
    if (r === 'glance') {
      sfx.deflect();
      burst(tip.x, tip.y, tip.z, '#fff3d0', 5, 4);
      say(KIND[id].glance);
      freeze = 0.03;
    } else {
      sfx.hit(heavy ? 1 : 0.45);
      burst(tip.x, tip.y, tip.z, KIND[id].color, heavy ? 16 : 9, heavy ? 8 : 5.5);
      freeze = heavy ? 0.09 : 0.045;
      jolt = heavy ? 0.7 : 0.25;
      const m = model(id);
      if (m) m.flinch = 1;
    }
    if (r === 'beaten') beaten(id, b);
  }
  /** ศัตรูพุ่งมาถึงตัว คืนผลว่าเรารับได้ไหม */
  function incoming(id, b, dmg, knock) {
    const pl = g.pl,
      p = pl.p;
    if (pl.grace > 0 || p.y - heightAt(p.x, p.z) > (id === 'mantis' ? 3.2 : 1.7)) return b.bounce(p.x, p.z, false);
    const from = Math.atan2(b.x - p.x, b.z - p.z),
      r = f.receive(from, pl.yaw, g.st().body);
    watch([id, b]);
    if (r === 'dodged') {
      b.bounce(p.x, p.z, false);
      if (f.act === 'roll') say('หลบพ้น สวนเลย');
    } else if (r === 'parried') {
      sfx.parry();
      freeze = 0.12;
      jolt = 0.6;
      hero.jolt = 1;
      say('พอดีจังหวะ!');
      burst(p.x + Math.sin(from) * 1.4, p.y + 1.4, p.z + Math.cos(from) * 1.4, '#fff0b0', 18, 9);
      if (b.parried(GUARD.power, p.x, p.z) === 'beaten') beaten(id, b);
    } else if (r === 'blocked') {
      sfx.block();
      hero.jolt = 1;
      jolt = 0.4;
      b.bounce(p.x, p.z, true);
      pl.v.x -= Math.sin(from) * 7;
      pl.v.z -= Math.cos(from) * 7;
    } else {
      if (r === 'broken') say('แรงหมด ร่มหลุดมือ');
      g.hurt(dmg);
      jolt = 0.8;
      pl.v.set(-Math.sin(from) * knock, knock * 0.62, -Math.cos(from) * knock);
      pl.ground = false;
      pl.sneak = false;
    }
  }

  return {
    f,
    incoming,
    get roller() {
      return rollB;
    },
    /** หยุดเวลาสั้นๆ ตอนโดน ให้รู้สึกถึงแรง คืนเวลาที่โลกเดินจริง */
    time(real) {
      freeze -= real;
      return freeze > 0 ? real * 0.08 : real;
    },
    get loot() {
      return loot && [loot.x, loot.z];
    },
    get jolt() {
      return jolt;
    },
    rival,
    /** ปุ่ม */
    attack(on, byMouse) {
      byMouse ? (mouse = on) : (key = on);
      if (on) pressed = true;
    },
    shiftDown: (t) => (shift = t),
    shiftUp(t) {
      if (t - shift < 0.2) tap = true;
      shift = -9;
    },
    roll: () => (tap = true),
    release() {
      mouse = key = tap = pressed = false;
      shift = -9;
    },
    reset() {
      f.reset();
      this.release();
      freeze = jolt = 0;
      shown = null;
    },
    /** ก่อนเดิน: อัปเดตท่า แล้วบอกว่าเดินได้เร็วแค่ไหน */
    control(dt, inp, live) {
      const st = g.st(),
        pl = g.pl,
        p = pl.p,
        foot = g.onFoot();
      jolt *= Math.exp(-9 * dt);
      noteT -= dt;
      if (!foot) f.reset();
      const cues = f.update(
        {
          spear: foot && live && st.tools.includes('spear'),
          umbrella: foot && live && st.tools.includes('glider') && pl.ground,
          attack: mouse || key || pressed,
          guard: live && !!g.keys.KeyZ,
          roll: tap && foot && live,
          grounded: pl.ground,
          dodge: g.fx().dodge,
        },
        st.body,
        dt,
      );
      tap = pressed = false;
      for (const c of cues) {
        if (c === 'tired') {
          sfx.nope();
          say('แรงไม่พอ');
          noteT = 0.7;
        }
        if (c === 'open') sfx.open();
        if (c === 'swing') {
          // หันหาศัตรูที่อยู่ใกล้ ถ้าไม่มีก็ไปทางที่มอง
          const foe = foes()
              .filter(active)
              .map((e) => e[1])
              .filter((b) => Math.hypot(b.x - p.x, b.z - p.z) < 9)
              .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0],
            a = foe ? Math.atan2(foe.x - p.x, foe.z - p.z) : inp.mag ? Math.atan2(inp.dx, inp.dz) : g.cam.yaw + Math.PI;
          dirX = Math.sin(a);
          dirZ = Math.cos(a);
          sfx.poke(f.act === 'heavy' ? 1 : 0);
        }
        if (c === 'roll') {
          const e = rival();
          if (inp.mag) [dirX, dirZ] = [inp.dx, inp.dz];
          else {
            // ไม่กดทิศ: ถอยห่างจากศัตรู หรือม้วนไปข้างหน้า
            const a = e ? Math.atan2(p.x - e[1].x, p.z - e[1].z) : pl.yaw;
            [dirX, dirZ] = [Math.sin(a), Math.cos(a)];
          }
          pl.yaw = Math.atan2(dirX, dirZ);
          pl.sneak = false;
          sfx.roll();
          g.sig.shake(p.x, p.z, 9 * g.fx().noise);
        }
        if (c === 'strike') {
          const m = f.act === 'heavy' ? HEAVY : QUICK;
          let hit = false;
          for (const e of foes())
            if (active(e) && Math.abs(floor(e[1]) - p.y) < 3.4 && inReach(p.x, p.z, pl.yaw, e[1], m.reach))
              ((hit = true), land(e[0], e[1], m.power, m === HEAVY));
          if (!hit && isTree(p.x)) {
            // ไม่โดนหัวใคร: ขั้วมะม่วง หรือลำตัวตะขาบ
            const x = p.x + Math.sin(pl.yaw) * 1.9,
              z = p.z + Math.cos(pl.yaw) * 1.9,
              c = g.tree().pede;
            if (g.tree().strike(x, z, m.power)) {
              freeze = 0.04;
              jolt = 0.35;
            } else if (active(['pede', c]) && c.onBody(x, z, 1.9)) {
              sfx.deflect();
              burst(x, p.y + 1, z, '#fff3d0', 5, 4);
              watch(['pede', c]);
              say('เกราะลำตัวแข็ง ต้องตีที่หัว');
              if (!c.engaged) c.struck(0, false, p.x, p.z);
            }
          }
          if (m === HEAVY) g.sig.shake(p.x, p.z, 10);
        }
      }
      if (f.act === 'quick' || f.act === 'heavy') pl.yaw = angTo(pl.yaw, Math.atan2(dirX, dirZ), 1 - Math.exp(-30 * dt));
      else if (f.guarding || f.charge > 0.12) {
        const e = rival(),
          a = e ? Math.atan2(e[1].x - p.x, e[1].z - p.z) : g.cam.yaw + Math.PI;
        pl.yaw = angTo(pl.yaw, a, 1 - Math.exp(-16 * dt));
      }
      return {
        pace: f.pace,
        /** หันหน้าถูกล็อกไว้ ไม่ตามทิศที่เดิน */
        aim: f.busy || f.guarding || f.charge > 0.12,
        dash:
          f.act === 'roll'
            ? [dirX * ROLL.speed * (1 - 0.45 * f.u), dirZ * ROLL.speed * (1 - 0.45 * f.u)]
            : f.act === 'heavy' && f.u < 0.3
              ? [dirX * 6.5, dirZ * 6.5]
              : null,
      };
    },
    /** หลังสัตว์คิดแล้ว */
    spider(e, b) {
      if (e === 'windup') sfx.rattle();
      if (e === 'bite') incoming('spider', b, SPIDER.bite, 11);
    },
    updateRoller(me, night, dt) {
      const e = rollB.update(me, night, dt);
      if (e === 'windup') sfx.tick();
      if (e === 'bump') incoming('roller', rollB, ROLLER.bump, 8);
    },
    /** นกโฉบ: ร่มกันได้ */
    bird(b) {
      const r = f.receive(Math.atan2(b.x - g.pl.p.x, b.z - g.pl.p.z), g.pl.yaw, g.st().body);
      if (r === 'hit' || r === 'broken') {
        f.reset();
        return false;
      }
      if (r === 'dodged') {
        ui.toast('กลิ้งพ้นกรงเล็บนกพอดี');
        return true;
      }
      r === 'parried' ? sfx.parry() : sfx.block();
      hero.jolt = 1;
      jolt = 0.9;
      ui.toast('นกจิกโดนร่มแล้วบินกลับไป');
      return true;
    },
    pick(add) {
      if (loot)
        add(loot.x, g.pl.p.y, loot.z, 3.2, KIND[loot.id].loot, () => {
          const got = takeLoot(g.st().bag, loot.id);
          if (!got.length) return void (sfx.nope(), ui.toast('เป้เต็มแล้ว'));
          sfx.pick();
          const n = {};
          got.forEach((k) => (n[k] = (n[k] ?? 0) + 1));
          ui.toast(
            `ได้${Object.entries(n)
              .map(([k, v]) => `${ui.NAMES[k]} ${v}`)
              .join(' ')}`,
          );
          loot = null;
          web.visible = false;
        });
    },
    tip() {
      const e = rival();
      if (!e) return '';
      const [id, b] = e,
        st = g.st();
      if (b.windup > 0) return KIND[id].wind;
      if (b.state === 'dizzy' || b.state === 'recover' || b.state === 'stagger')
        return st.tools.includes('spear') ? 'มันเผลอแล้ว จิ้มเลย' : 'มันเผลอแล้ว รีบหนี';
      return KIND[id].idle;
    },
    /** ภาพและเกจ เรียกทุกเฟรมบนสวน */
    draw(dt, t, camera) {
      const aloft = isTree(g.pl.p.x);
      if (!aloft) placeRoller(rollB, dt, t);
      const st = [...foes()].find(([, b]) => b.state === 'recover' || b.state === 'stagger' || b.state === 'dizzy');
      updateFx(dt, t, st ? [st[1].x, floor(st[1]) + KIND[st[0]].star, st[1].z] : null);
      web.visible = !!loot && isTree(loot.x) === aloft;
      if (loot) {
        loot.t += dt;
        web.rotation.y += dt * 0.6;
        if (loot.t > 90) {
          loot = null;
          web.visible = false;
        }
      }
      const e = rival();
      if (e) watch(e);
      showT -= dt;
      if (showT <= 0) shown = null;
      const b = shown?.[1];
      if (b) tip.set(b.x, floor(b) + KIND[shown[0]].bar, b.z).project(camera);
      ui.setFoe(
        b && tip.z < 1
          ? {
              name: KIND[shown[0]].name,
              morale: Math.max(0, b.morale / b.max),
              windup: b.windup,
              open: b.engaged && b.open,
              x: (tip.x * 0.5 + 0.5) * innerWidth,
              y: (0.5 - tip.y * 0.5) * innerHeight,
            }
          : null,
        noteT > 0 ? note : '',
      );
    },
    hide() {
      web.visible = false;
      ui.setFoe(null, '');
    },
    /** ข้อมูลท่าทางให้โมเดล */
    look() {
      return {
        act: f.act,
        u: f.u,
        charge: f.charge > 0.12 ? Math.min(1, f.charge / HOLD) : 0,
        guard: f.guarding,
        open: f.open,
        combo: f.combo,
        jolt: hero.jolt ?? 0,
      };
    },
  };
}
