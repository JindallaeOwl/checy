import * as THREE from 'three';
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const h2 = (x: number, y: number, s: number) => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647 ^ 0x5bd1e995);
  n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** 2D 값 노이즈, 0..1. per>0 이면 그 주기로 타일링 */
export function vnoise(x: number, y: number, seed = 0, per = 0) {
  const X = Math.floor(x), Y = Math.floor(y), fx = fade(x - X), fy = fade(y - Y);
  const w = (i: number) => (per ? ((i % per) + per) % per : i);
  const a = h2(w(X), w(Y), seed), b = h2(w(X + 1), w(Y), seed), c = h2(w(X), w(Y + 1), seed), d = h2(w(X + 1), w(Y + 1), seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
export function fbm(x: number, y: number, oct = 4, seed = 0) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x, y, seed + i * 17); n += a; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; a *= 0.5; }
  return s / n;
}
export function ridged(x: number, y: number, oct = 4, seed = 0) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(vnoise(x, y, seed + i * 13) * 2 - 1)); n += a; x = x * 2.07 + 3.1; y = y * 2.07 + 9.2; a *= 0.5; }
  return s / n;
}
/** 셰이더용 타일링 노이즈. R=저주파 fbm, G=중간 fbm, B=고주파, A=능선형 */
export function makeNoiseTexture() {
  const N = 256, d = new Uint8Array(N * N * 4);
  const f = (x: number, y: number, p0: number, o: number, s: number, r = false) => {
    let a = 0.5, v = 0, n = 0, p = p0;
    for (let i = 0; i < o; i++) { const q = vnoise((x / N) * p, (y / N) * p, s + i, p); v += a * (r ? 1 - Math.abs(q * 2 - 1) : q); n += a; a *= 0.55; p *= 2; }
    return v / n;
  };
  const st = (v: number) => Math.max(0, Math.min(255, Math.round(((v - 0.5) * 1.5 + 0.5) * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    d[i] = st(f(x, y, 4, 5, 1)); d[i + 1] = st(f(x, y, 8, 5, 31)); d[i + 2] = st(f(x, y, 32, 3, 61)); d[i + 3] = st(f(x, y, 6, 5, 91, true));
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
