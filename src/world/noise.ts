/** คณิตพื้นฐานและ noise ที่ใช้ร่วมกันทั้งสวนและรังมด */
export type XZ = [x: number, z: number];

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** smoothstep(value, min, max) */
export const sstep = (v: number, lo: number, hi: number) => {
  const t = clamp((v - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

export function makeRandom(seed: number) {
  let s = seed;
  return (a = 1, b?: number) => {
    s = (s * 16807) % 2147483647;
    const r = (s - 1) / 2147483646;
    return b === undefined ? r * a : a + r * (b - a);
  };
}

export const h2 = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
export const vn = (x: number, y: number) => {
  const i = Math.floor(x),
    j = Math.floor(y);
  let f = x - i,
    g = y - j;
  f = f * f * (3 - 2 * f);
  g = g * g * (3 - 2 * g);
  return lerp(lerp(h2(i, j), h2(i + 1, j), f), lerp(h2(i, j + 1), h2(i + 1, j + 1), f), g);
};
export const fbm = (x: number, y: number, o = 4) => {
  let s = 0,
    a = 0.5;
  for (let i = 0; i < o; i++) {
    s += a * vn(x, y);
    x = x * 2.03 + 17;
    y = y * 2.03 + 5;
    a *= 0.5;
  }
  return s;
};
