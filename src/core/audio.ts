/** เสียงทั้งหมดสังเคราะห์สดด้วย WebAudio ไม่มีไฟล์เสียง */
let ctx: AudioContext | null = null,
  out: GainNode,
  noise: AudioBuffer,
  wind: GainNode,
  crickets: GainNode,
  hum: GainNode;
let volume = 0.7;

export function startAudio(v: number) {
  volume = v;
  if (ctx) return void ctx.resume();
  ctx = new AudioContext();
  out = ctx.createGain();
  out.gain.value = v;
  out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // ลมในพงหญ้า
  const w = ctx.createBufferSource(),
    wf = ctx.createBiquadFilter(),
    lfo = ctx.createOscillator(),
    depth = ctx.createGain();
  w.buffer = noise;
  w.loop = true;
  wf.type = 'bandpass';
  wf.frequency.value = 520;
  wf.Q.value = 0.5;
  wind = ctx.createGain();
  wind.gain.value = 0.05;
  lfo.frequency.value = 0.13;
  depth.gain.value = 220;
  lfo.connect(depth).connect(wf.frequency);
  w.connect(wf).connect(wind).connect(out);
  w.start();
  lfo.start();
  // เสียงทุ้มของรังมด
  hum = ctx.createGain();
  hum.gain.value = 0;
  hum.connect(out);
  for (const [f, v] of [
    [55, 0.5],
    [82.6, 0.3],
    [110.4, 0.16],
  ]) {
    const o = ctx.createOscillator(),
      k = ctx.createGain();
    o.frequency.value = f;
    k.gain.value = v;
    o.connect(k).connect(hum);
    o.start();
  }
  // จิ้งหรีดกลางคืน
  crickets = ctx.createGain();
  crickets.gain.value = 0;
  crickets.connect(out);
  for (const [f, r] of [
    [4300, 17],
    [4720, 13],
  ]) {
    const o = ctx.createOscillator(),
      am = ctx.createGain(),
      l = ctx.createOscillator(),
      lg = ctx.createGain();
    o.frequency.value = f;
    am.gain.value = 0;
    l.type = 'square';
    l.frequency.value = r;
    lg.gain.value = 0.006;
    l.connect(lg).connect(am.gain);
    o.connect(am).connect(crickets);
    o.start();
    l.start();
  }
}
export function setVolume(v: number) {
  volume = v;
  if (ctx) out.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
}
export const getVolume = () => volume;
export function ambience(night: number, height: number, below = false, breeze = 0) {
  if (!ctx) return;
  crickets.gain.setTargetAtTime(night, ctx.currentTime, 0.8);
  hum.gain.setTargetAtTime(below ? 0.09 : 0, ctx.currentTime, 0.8);
  wind.gain.setTargetAtTime(below ? 0.012 : 0.04 + Math.min(0.1, height * 0.004) + breeze * 0.16, ctx.currentTime, 0.4);
}
function tone(f: number, dur: number, vol: number, o: { type?: OscillatorType; to?: number; delay?: number } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + (o.delay ?? 0),
    n = ctx.createOscillator(),
    g = ctx.createGain();
  n.type = o.type ?? 'sine';
  n.frequency.setValueAtTime(f, t);
  if (o.to) n.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(g).connect(out);
  n.start(t);
  n.stop(t + dur + 0.05);
}
function hiss(freq: number, dur: number, vol: number, q = 1) {
  if (!ctx) return;
  const t = ctx.currentTime,
    s = ctx.createBufferSource(),
    f = ctx.createBiquadFilter(),
    g = ctx.createGain();
  s.buffer = noise;
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random());
  s.stop(t + dur);
}
export const sfx = {
  step: (loud: number) => hiss(300 + Math.random() * 250, 0.09, 0.05 + loud * 0.13, 1.4),
  jump: () => hiss(900, 0.16, 0.08),
  land: (p: number) => {
    hiss(180, 0.2, 0.2 + p * 0.3);
    tone(90, 0.16, 0.2 * p + 0.05, { to: 50 });
  },
  pick: () => {
    tone(620, 0.14, 0.12, { type: 'triangle' });
    tone(930, 0.2, 0.1, { type: 'triangle', delay: 0.07 });
  },
  eat: () => {
    hiss(1400, 0.07, 0.2, 2);
    tone(420, 0.12, 0.08, { to: 300 });
  },
  drink: () => {
    tone(500, 0.12, 0.12, { to: 900 });
    tone(600, 0.14, 0.1, { to: 1100, delay: 0.12 });
  },
  craft: () => [523, 659, 784].forEach((f, i) => tone(f, 0.28, 0.1, { type: 'triangle', delay: i * 0.09 })),
  marble: () => [1319, 1760, 2637].forEach((f, i) => tone(f, 0.5, 0.07, { delay: i * 0.08 })),
  nope: () => tone(190, 0.14, 0.1, { type: 'triangle', to: 150 }),
  goal: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.5, 0.08, { type: 'triangle', delay: i * 0.11 })),
  spring: () => tone(160, 0.35, 0.16, { type: 'triangle', to: 620 }),
  alert: () => {
    tone(233, 0.5, 0.13, { type: 'sawtooth', to: 220 });
    tone(247, 0.5, 0.1, { type: 'sawtooth', to: 233 });
  },
  hurt: () => {
    tone(300, 0.25, 0.2, { type: 'triangle', to: 110 });
    hiss(700, 0.12, 0.2);
  },
  splash: () => {
    hiss(900, 0.5, 0.35, 0.6);
    tone(240, 0.3, 0.1, { to: 90 });
  },
  whistle: () => {
    tone(1500, 0.16, 0.09, { to: 2000 });
    tone(1900, 0.24, 0.09, { to: 1500, delay: 0.18 });
  },
  drip: () => {
    const f = 900 + Math.random() * 900;
    tone(f, 0.12, 0.05, { to: f * 1.7 });
    tone(f * 0.8, 0.3, 0.02, { delay: 0.16 });
  },
  poke: (big = 0) => hiss(2200 - big * 1100, 0.1 + big * 0.12, 0.16 + big * 0.12, 2),
  hit: (p: number) => {
    hiss(1100, 0.09 + p * 0.08, 0.3 + p * 0.25, 1.2);
    tone(210 - p * 60, 0.12 + p * 0.1, 0.16 + p * 0.14, { type: 'triangle', to: 70 });
  },
  deflect: () => {
    tone(1250, 0.07, 0.09, { type: 'square', to: 900 });
    hiss(3800, 0.05, 0.12, 4);
  },
  block: () => {
    hiss(520, 0.2, 0.4, 0.9);
    tone(150, 0.16, 0.2, { type: 'triangle', to: 80 });
  },
  parry: () => {
    [1047, 1568, 2093].forEach((f, i) => tone(f, 0.5 - i * 0.08, 0.12, { type: 'triangle', delay: i * 0.03 }));
    hiss(3000, 0.12, 0.25, 1.5);
  },
  open: () => hiss(760, 0.13, 0.16, 0.8),
  roll: () => {
    hiss(420, 0.3, 0.2, 0.7);
    tone(170, 0.2, 0.06, { to: 95 });
  },
  /** แมงมุมง้าง: เสียงขากรอดไล่สูงขึ้น */
  rattle: () => {
    for (let i = 0; i < 9; i++) tone(150 + i * 24, 0.05, 0.1, { type: 'sawtooth', delay: i * 0.07 });
  },
  /** กระสุนพระอินทร์ง้าง: เกราะกระทบกันถี่ขึ้น */
  tick: () => {
    for (let i = 0; i < 8; i++)
      tone(520 + i * 46, 0.05, 0.12, { type: 'triangle', to: 380, delay: 0.8 * (1 - (1 - i / 8) ** 1.6) });
  },
  /** ตั๊กแตนง้างแขน: ใบมีดเสียดกัน */
  draw: () => {
    hiss(3200, 0.5, 0.12, 5);
    tone(680, 0.55, 0.07, { type: 'triangle', to: 1500 });
  },
  slash: (p: number) => {
    hiss(2600, 0.16, 0.3 * p, 1.2);
    tone(900, 0.12, 0.08 * p, { type: 'triangle', to: 260 });
  },
  /** ตะขาบ: ขานับสิบกรอกับเปลือกไม้ */
  hiss: () => {
    for (let i = 0; i < 14; i++) tone(230 + (i % 3) * 60, 0.03, 0.08, { type: 'square', delay: i * 0.055 });
    hiss(4200, 0.7, 0.1, 2);
  },
  creak: () => {
    for (let i = 0; i < 7; i++) tone(120 + i * 16, 0.12, 0.1, { type: 'sawtooth', to: 90 + i * 14, delay: i * 0.13 });
    hiss(600, 0.9, 0.16, 0.7);
  },
  cicada: (v: number) => {
    for (let i = 0; i < 52; i++)
      tone(3900 + (i % 2) * 260, 0.035, 0.022 * v * Math.sin(((i + 1) / 53) * Math.PI), { type: 'sawtooth', delay: i * 0.05 });
  },
  won: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, 0.09, { type: 'triangle', delay: i * 0.08 })),
  tap: () => tone(980, 0.07, 0.18, { type: 'triangle', to: 500 }),
  bell: () => [1568, 2349, 3951, 5274].forEach((f, i) => tone(f, 2.4 - i * 0.4, 0.13 / (i + 1))),
  purr: () => {
    for (let i = 0; i < 44; i++) tone(52 + (i % 11), 0.06, 0.16, { type: 'triangle', delay: i * 0.055 });
  },
};
