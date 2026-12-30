/* บทที่ 2: ประกอบรังมดเข้ากับเกม รับสิ่งที่ต้องใช้จาก main.js ผ่าน g */
import * as C from './world/cave';
import { clamp, h2, lerp } from './world/noise';
import { ANTHILL } from './world/terrain';
import { CLOAK_FULL, Garden, Guard, Porters, antlions, fadeCloak } from './creatures/nest';
import { NECTAR_FULL } from './game/signals';
import { GREET, QUEEN_ASK, QUEEN_WAIT, REPAIR } from './game/story';
import { ANT_N, flushAnts, setAnt } from './gfx/ants.js';
import * as V from './gfx/cave.js';
import { sfx } from './core/audio';
import * as ui from './ui/hud';
import * as THREE from 'three/webgpu';

const damp = (k, dt) => 1 - Math.exp(-k * dt);
const local = (l) => l.map(([x, z]) => [x + C.CAVE_X, z]);
const ring = (n, r, from = 0, dir = 1) =>
  local(
    Array.from({ length: n }, (_, i) => [Math.sin(from + (dir * i * 6.283) / n) * r, Math.cos(from + (dir * i * 6.283) / n) * r]),
  );
const PORT = 6,
  GUARDS = 4,
  GREET_I = PORT + GUARDS,
  FIRST = GREET_I + 1;

export function createNest(g) {
  const { pl, sig } = g;
  const porters = new Porters(),
    garden = new Garden(),
    lions = antlions();
  const guards = [
    new Guard(ring(7, 10)),
    new Guard(ring(7, 7, 3.1, -1)),
    new Guard(
      local([
        [1, -21],
        [-1, -34],
      ]),
    ),
    new Guard(
      local([
        [15, 5],
        [30, 9.5],
      ]),
    ),
  ];
  const hist = [];
  let warned = false,
    drip = 3,
    spores = 0.3;

  /* ---------- มดงานเดินตามอุโมงค์ ---------- */
  const roads = C.TUNNELS.filter((t) => t.a.id !== 'sand' && t.b.id !== 'sand');
  const lane = (t, from, side) => {
    const a = t.a === from ? t.a : t.b,
      b = a === t.a ? t.b : t.a,
      ux = (b.x - a.x) / t.len,
      uz = (b.z - a.z) / t.len;
    const at = (d) => {
      const k = t.a === a ? d / t.len : 1 - d / t.len,
        w = Math.sin(k * Math.PI * 2) * 2.2 * (t.a === a ? 1 : -1);
      return [a.x + ux * d - uz * (w + side), a.z + uz * d + ux * (w + side)];
    };
    return { to: b, pts: [at(a.r - 3), at(t.len * 0.35), at(t.len * 0.5), at(t.len * 0.65), at(t.len - b.r + 3)] };
  };
  const walkers = Array.from({ length: ANT_N - FIRST }, (_, i) => {
    const t = roads[i % roads.length],
      w = { t, side: 1.5 + h2(i, 2), load: i % 3 === 0 ? 0.55 + 0.35 * h2(i, 5) : 0, yaw: 0, gait: i, y: 0, k: 0 };
    Object.assign(w, lane(t, i % 2 ? t.a : t.b, w.side));
    w.k = i % w.pts.length;
    [w.x, w.z] = w.pts[w.k];
    return w;
  });
  const crew = Array.from({ length: PORT }, () => ({ x: porters.x, z: porters.z, yaw: 0, gait: 0, y: 0, set: false }));
  const m4 = new THREE.Matrix4();
  /** เลื่อนมดหนึ่งตัวไปหาจุดหมายอย่างนุ่มนวล */
  function glide(a, x, z, v, dt) {
    const dx = x - a.x,
      dz = z - a.z,
      d = Math.hypot(dx, dz),
      s = Math.min(d, v * dt);
    if (d > 0.01) {
      a.x += (dx / d) * s;
      a.z += (dz / d) * s;
      const want = Math.atan2(dx, dz);
      a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * damp(8, dt);
    }
    a.gait += s * 7;
    return d - s;
  }
  function draw(i, a, dt, scale, load = 0) {
    const y = C.caveFloor(a.x, a.z);
    a.y = lerp(a.y || y, y, damp(14, dt));
    setAnt(i, a.x, a.y, a.z, a.yaw, a.gait, load, scale);
  }
  function place(dt, t) {
    if (porters.state === 'follow' && (!hist.length || Math.hypot(hist[0][0] - porters.x, hist[0][1] - porters.z) > 0.5)) {
      hist.unshift([porters.x, porters.z]);
      if (hist.length > 40) hist.pop();
    }
    crew.forEach((a, i) => {
      let x, z;
      if (porters.state === 'done') {
        const k = -1.25 + (i / (PORT - 1)) * 2.5;
        x = C.QUEEN[0] + Math.sin(k) * 8.5;
        z = C.QUEEN[1] + Math.cos(k) * 7.5;
      } else if (porters.state === 'follow') [x, z] = hist[Math.min(hist.length - 1, i * 4)] ?? [porters.x, porters.z];
      else [x, z] = [porters.x + Math.sin(i * 1.05 + t * 0.12) * 2.2, porters.z + Math.cos(i * 1.05 + t * 0.12) * 2.2];
      if (!a.set || Math.hypot(a.x - x, a.z - z) > 60) Object.assign(a, { x, z, set: true });
      glide(a, x, z, 6, dt);
      draw(i, a, dt, 1.25);
      m4.makeScale(0.42, 0.42, 0.42).setPosition(a.x - Math.sin(a.yaw) * 1.3, a.y + 1.25, a.z - Math.cos(a.yaw) * 1.3);
      V.loads.setMatrixAt(i, m4);
    });
    V.loads.instanceMatrix.needsUpdate = true;
    guards.forEach((b, i) => {
      b.gait = (b.gait ?? 0) + b.speed * dt * 3.6;
      draw(PORT + i, b, dt, 2.3);
    });
    const [gx, gz] = C.GREETER;
    setAnt(GREET_I, gx, C.caveFloor(gx, gz), gz, Math.atan2(pl.p.x - gx, pl.p.z - gz), Math.sin(t * 1.4) * 0.2, 0, 1.45);
    walkers.forEach((w, i) => {
      if (glide(w, ...w.pts[w.k], 5, dt) < 0.4 && ++w.k >= w.pts.length) {
        const here = w.to,
          next = roads.filter((r) => (r.a === here || r.b === here) && r !== w.t);
        w.t = next.length ? next[Math.floor(Math.random() * next.length)] : w.t;
        Object.assign(w, lane(w.t, here, w.side));
        w.k = 0;
      }
      C.resolveCave(w);
      draw(FIRST + i, w, dt, 1.18, w.load);
    });
    flushAnts();
  }

  /* ---------- เหตุการณ์ ---------- */
  const flags = () => g.st().flags;
  function won(k, text) {
    flags()[k] = true;
    sfx.goal();
    ui.toast(text);
    g.save();
  }
  function calm() {
    guards.forEach((b) => b.reset());
  }
  async function enter() {
    sfx.land(0.3);
    const first = !flags().nest;
    await g.blackout(() => {
      g.warp(...C.GATE_IN);
      pl.yaw = Math.PI;
      g.cam.yaw = 0;
      flags().nest = true;
      calm();
    });
    if (first) ui.talk('มดน้อย', GREET(flags().antsHome));
  }
  function leave() {
    sfx.jump();
    g.blackout(() => {
      g.warp(ANTHILL[0] - 5, ANTHILL[1] + 4.5);
    });
  }
  function rub() {
    g.st().cloak = CLOAK_FULL;
    warned = false;
    sfx.craft();
    if (!flags().cloaked) won('cloaked', 'กลิ่นรังติดตัวแล้ว ยามจะนึกว่าเราเป็นมด อย่าเพิ่งวิ่งนะ');
    else ui.toast('กลิ่นรังเต็มอีกครั้ง');
  }
  function scoop() {
    const s = g.st();
    s.nectar = NECTAR_FULL;
    s.body.food = Math.min(100, s.body.food + 30);
    s.body.water = Math.min(100, s.body.water + 25);
    sfx.drink();
    ui.toast('อิ่มอร่อย และมีน้ำผึ้งไว้ลากกลิ่น กดค้าง Q');
  }
  function talkQueen() {
    const f = flags();
    if (!f.queen) return ui.talk('ราชินีมด', QUEEN_ASK, () => won('queen', 'ราชินีขอสามอย่าง ทำอันไหนก่อนก็ได้'));
    if (f.repaired) return ui.talk('ราชินีมด', ['ไปเถิด หลานของเด็กใส่หมวกฟาง แสงแรกรอเจ้าอยู่บนยอดมะม่วง']);
    if (!(f.honey && f.glow && f.amber)) return ui.talk('ราชินีมด', QUEEN_WAIT);
    repair();
  }
  function repair() {
    pl.p.set(C.QUEEN_TALK[0] - 4.2, C.caveFloor(C.QUEEN_TALK[0] - 4.2, C.QUEEN_TALK[1]), C.QUEEN_TALK[1]);
    pl.v.set(0, 0, 0);
    pl.yaw = Math.PI + 0.5;
    V.galaxy.visible = true;
    V.uMend.value = 0;
    g.startCut({ stage: 'nest', t: 0, said: false, cam: cutCamera, focus: 11 });
  }
  /** ฉากซ่อมลูกแก้ว คืนจุดกล้อง */
  function cutCamera(cut, pos, look) {
    const [x, z] = C.QUEEN,
      y = C.caveFloor(x, z),
      a = 0.5 - cut.t * 0.035;
    V.galaxy.position.set(x, y + 6.2 + Math.sin(cut.t * 1.3) * 0.2, z + 6);
    V.uMend.value = clamp((cut.t - 1.2) / 4, 0, 1);
    // เล็งต่ำกว่าหน้าราชินี เพราะครึ่งล่างของจอเป็นกล่องบทพูด
    pos.set(x + Math.sin(a) * 15, y + 6.4, z + 6 + Math.cos(a) * 12);
    look.set(x, y + 1.9, z + 3);
    if (cut.t > 2.6 && !cut.said) {
      cut.said = true;
      sfx.marble();
      sfx.goal();
      ui.talk('ราชินีมด', REPAIR, () => {
        V.galaxy.visible = false;
        flags().repaired = true;
        g.endCut();
        const s = g.st();
        ui.openEnd({ chapter: 2, days: s.days, marbles: s.marbles.length, found: g.found() }, () =>
          ui.toast('ออกไปสูดอากาศข้างบนได้แล้ว'),
        );
      });
    }
  }
  function caught() {
    sfx.alert();
    g.blackout(() => {
      g.warp(...C.GATE_IN);
      calm();
      ui.toast('ยามหามเรามาวางที่ปากรัง ไปถูกลิ่นรังไหมก่อน');
    });
  }

  return {
    porters,
    garden,
    guards,
    lions,
    enter,
    load() {
      const f = flags();
      if (f.honey) {
        [porters.x, porters.z] = C.PORTER_GOAL;
        porters.state = 'done';
      }
      if (f.glow) garden.finish();
      V.amber.visible = !f.amber;
      V.lampCap.visible = !g.st().tools.includes('lantern');
    },
    /** หมดสติในรัง: มดพี่เลี้ยงหามไปห้องอนุบาล */
    bed: [C.COCOON[0] + 5, C.COCOON[1] - 2],
    calm,
    interact(add) {
      const s = g.st(),
        f = s.flags,
        y = pl.p.y;
      add(C.GATE_OUT[0], y, C.GATE_OUT[1], 3.6, 'ปีนกลับขึ้นสวน', leave);
      add(C.GREETER[0], y, C.GREETER[1], 4, 'คุยกับมดน้อย', () => ui.talk('มดน้อย', GREET(f.antsHome).slice(1)), 1);
      if (s.cloak < CLOAK_FULL * 0.85) add(C.COCOON[0], y, C.COCOON[1], 5.4, 'ถูตัวกับรังไหม', rub);
      if (s.nectar < NECTAR_FULL - 5 || s.body.food < 80) for (const [x, z] of C.HONEY) add(x, y, z, 3.2, 'ตักน้ำผึ้ง', scoop);
      if (!s.tools.includes('lantern'))
        add(...[C.LAMP_CAP[0], y, C.LAMP_CAP[1]], 3.2, 'เด็ดเห็ดเรืองแสงมาทำโคม', () => {
          s.tools.push('lantern');
          V.lampCap.visible = false;
          g.light(true);
          sfx.craft();
          ui.toast('ได้โคมแล้ว ค้าง V เพื่อส่องลำแสงไปที่ดอกตูม');
        });
      if (!f.amber)
        add(C.AMBER[0], y, C.AMBER[1], 3.2, 'หยิบอำพันอุ่น', () => {
          V.amber.visible = false;
          sfx.marble();
          won('amber', 'อำพันอุ่นอยู่ในมือ ข้างในมีแสงแดดเก่าติดอยู่');
        });
      add(
        C.QUEEN_TALK[0],
        y,
        C.QUEEN_TALK[1],
        6.5,
        f.queen && f.honey && f.glow && f.amber && !f.repaired ? 'มอบของให้ราชินี' : 'คุยกับราชินี',
        talkQueen,
        1,
      );
    },
    update(dt, t, { live, me, exert, night }) {
      const s = g.st(),
        f = s.flags,
        p = pl.p;
      if (live) {
        const had = s.cloak > 0;
        s.cloak = fadeCloak(s.cloak, exert, dt);
        if (had && s.cloak <= 0) ui.toast('กลิ่นรังหมดแล้ว ยามจะจำได้ว่าเราไม่ใช่มด');
        else if (had && s.cloak < 18 && !warned) {
          warned = true;
          ui.toast('กลิ่นรังใกล้หมด กลับไปถูรังไหมอีกครั้ง');
        }
        for (const b of guards) {
          const e = b.update(me, s.cloak > 0, f.antsHome ? 3.4 : 2.2, dt);
          if (e === 'alert') sfx.alert();
          if (e === 'caught') return void caught();
        }
        const e = porters.update(sig, dt);
        if (e === 'follow') ui.toast('มดขนน้ำผึ้งได้กลิ่นแล้ว มันกำลังเดินตามเส้น');
        if (e === 'done') won('honey', 'น้ำผึ้งถึงมือราชินีแล้ว');
        const b = garden.update(sig.light, dt);
        if (b === 'bud') {
          sfx.marble();
          ui.toast('ดอกเห็ดบานแล้ว ต้องปลุกให้ครบสามดอกก่อนมันหุบ');
        }
        if (b === 'bloom') won('glow', 'สวนเห็ดสว่างทั้งห้อง ละอองแสงติดเต็มหมวก');
        for (const a of lions) {
          const e = a.update(sig, me, dt);
          if (e === 'awake') {
            sfx.alert();
            V.fling(a.pit, 20);
          }
          if (e === 'fed') {
            sfx.land(0.5);
            V.fling(a.pit, 10);
            ui.toast('แมลงช้างงับกรวดไปแล้ว รีบผ่านตอนนี้');
          }
          if (e === 'bite') {
            g.hurt(16);
            V.fling(a.pit, 24);
            pl.v.set((C.chamber('sand').x - 2 - p.x) * 0.6, 13, 13);
            pl.ground = false;
            ui.toast('โดนแมลงช้างเหวี่ยงขึ้นมา คราวนี้ลองย่อง');
          }
          if (pl.ground) {
            const [vx, vz] = a.pull(p, pl.sneak);
            p.x += vx * dt;
            p.z += vz * dt;
            if (vx || vz) p.y = C.caveFloor(p.x, p.z);
          }
          if (a.state === 'awake' && Math.random() < dt * 7) V.fling(a.pit, 3);
        }
        if ((drip -= dt) < 0) {
          drip = 2 + Math.random() * 5;
          sfx.drip();
        }
      }
      garden.open.forEach((o, i) =>
        V.buds[i].set(garden.done ? 1 : Math.max(garden.charge[i] * 0.45, o > 0 ? 0.55 + 0.45 * Math.min(1, o / 6) : 0)),
      );
      spores = garden.done ? 1 : 0.3 + 0.13 * garden.open.filter((o) => o > 0).length;
      V.uBloom.value = lerp(V.uBloom.value, spores, damp(1.2, dt));
      lions.forEach((a, i) => V.lions[i].update(a, p.x, p.z, dt, t));
      place(dt, t);
      V.animateCave(dt, t, p);
      V.caveLight(p.x, p.z, night, dt);
    },
    /** หลุมทรายที่อยู่ในแนวขว้าง */
    pitAhead(a) {
      const p = pl.p,
        l = C.PITS.map((q) => {
          const dx = q.x - p.x,
            dz = q.z - p.z,
            d = Math.hypot(dx, dz);
          return { x: q.x, z: q.z, d, off: d < q.r ? 0 : Math.acos(clamp((dx * Math.sin(a) + dz * Math.cos(a)) / d, -1, 1)) };
        })
          .filter((q) => q.d < 19 && q.off < 0.45)
          .sort((q, r) => q.d - r.d)[0];
      return l && { ...l, y: C.caveFloor(l.x, l.z) };
    },
    /** สิ่งที่ nextMark ต้องรู้ */
    where: () => ({
      cloak: g.st().cloak,
      lantern: g.st().tools.includes('lantern'),
      porters: [porters.x, porters.z],
      portersFollowing: porters.state === 'follow',
      buds: C.BUDS.filter((_, i) => garden.open[i] <= 0),
    }),
    icons(put) {
      const f = flags();
      put(true, C.GATE_OUT, 'exit', 'ทางขึ้น');
      put(true, C.COCOON, 'silk', 'รังไหม');
      C.HONEY.forEach((h, i) => put(true, h, 'honey', i === 1 ? '' : 'น้ำผึ้ง'));
      put(f.queen, C.QUEEN, 'queen', 'ราชินี');
      C.BUDS.forEach((b, i) => put(f.queen && !f.glow && garden.open[i] <= 0, b, 'bud', ''));
    },
    room: () => C.chamberAt(pl.p.x, pl.p.z).name,
    threat() {
      const p = pl.p;
      if (guards.some((b) => b.state === 'chase')) return 'ยามไล่มาแล้ว วิ่งหนีหรือหาที่ถูกลิ่นรัง';
      if (guards.some((b) => b.state === 'check')) return 'ยามกำลังดมเรา ถอยออกมาก่อน';
      const pit = lions.find((a) => Math.hypot(a.pit.x - p.x, a.pit.z - p.z) < a.pit.r + 5);
      if (pit?.state === 'awake') return 'ทรายกำลังไหล ปีนออกจากหลุมเร็ว';
      if (pit && !pl.sneak) return 'กด C ย่อง แมลงช้างฟังเสียงเท้า';
      return pl.sneak ? 'กำลังย่อง' : '';
    },
    /** ชนิดสัตว์ที่อยู่ใกล้พอจะจดลงสมุด */
    seen() {
      const p = pl.p,
        near = ([x, z], r) => Math.hypot(x - p.x, z - p.z) < r;
      if (near(C.QUEEN, 16)) return 'queen';
      if (near([C.chamber('honey').x, C.chamber('honey').z], 13)) return 'honeypot';
      if (lions.some((a) => a.state === 'awake' && near([a.pit.x, a.pit.z], 14))) return 'antlion';
      return near(C.GREETER, 6) ? 'ant' : null;
    },
    /** กล้องต้องไม่ทะลุผนังหรือเพดาน: คืนสัดส่วนระยะที่ถอยได้ */
    clearView(from, to) {
      for (let i = 1; i <= 16; i++) {
        const k = i / 16,
          x = lerp(from.x, to.x, k),
          z = lerp(from.z, to.z, k),
          y = lerp(from.y, to.y, k);
        if (!C.inCave(x, z, 0.7) || y > C.caveCeil(x, z) - 0.6) return Math.max(0.12, (i - 1) / 16);
      }
      return 1;
    },
  };
}
