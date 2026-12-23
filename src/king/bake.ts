import * as THREE from 'three';
import type { Cloth } from './cloth';
import { drape, type CoatDrape } from './drape';
import { makeSolids } from './solids';
import { maskHeight, maskWidth } from './mask';
/** 굽기 전용. 게임에는 결과만 들어간다. */
export const TONE_W = 256, TONE_H = 320, FX = 0.092, FY0 = -0.112, FY1 = 0.098;
const { max, min, hypot, pow, abs, cos, sin, exp } = Math;
const ss = (a: number, b: number, x: number) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, g = (t: number) => exp(-t * t);
/** 얼굴 명암: 실제 굴곡에 은 반사와 차폐를 계산하고, 디더링에서도 읽히도록 강조를 덧새긴다 */
export function faceTone(): Uint8Array {
  const o = new Uint8Array(TONE_W * TONE_H), H = new Float32Array(TONE_W * TONE_H), px = (2 * FX) / TONE_W, X = (i: number) => (i + 0.5) * px - FX, Y = (j: number) => FY0 + ((j + 0.5) / TONE_H) * (FY1 - FY0);
  for (let j = 0; j < TONE_H; j++) for (let i = 0; i < TONE_W; i++) H[j * TONE_W + i] = abs(X(i)) < maskWidth(Y(j)) ? maskHeight(X(i), Y(j)) : 0;
  for (let j = 0; j < TONE_H; j++) for (let i = 0; i < TONE_W; i++) {
    const x = X(i), y = Y(j), ax = abs(x), z = H[j * TONE_W + i], e = 0.0009; if (ax > maskWidth(y)) { o[j * TONE_W + i] = 30; continue; }
    const nx = -(maskHeight(x + e, y) - maskHeight(x - e, y)) / (2 * e), ny = -(maskHeight(x, y + e) - maskHeight(x, y - e)) / (2 * e), L = hypot(nx, ny, 1), m = [nx / L, ny / L, 1 / L];
    let ao = 0; for (let a = 0; a < 16; a++) for (const r of [4, 9, 18, 30]) { const u = Math.round(i + cos(a * 0.3927) * r), v = Math.round(j + sin(a * 0.3927) * r); if (u >= 0 && v >= 0 && u < TONE_W && v < TONE_H) ao += max(0, (H[v * TONE_W + u] - z) / (r * px) - 0.12) / 64; } ao = max(0, 1 - ao * 1.9);
    const R = [2 * m[2] * m[0], 2 * m[2] * m[1], 2 * m[2] * m[2] - 1], k = (a: number, b: number, c: number, p: number) => pow(max(0, (R[0] * a + R[1] * b + R[2] * c) / hypot(a, b, c)), p);
    const diff = max(0, m[0] * -0.42 + m[1] * 0.55 + m[2] * 0.55);
    let v = 0.35 + 1.15 * diff + 3.4 * k(-0.16, 0.42, 1, 11) + 1.2 * k(-0.85, 0.35, 0.55, 5) + 0.8 * k(0.95, 0.1, 0.35, 5);
    // 강조: 콧대 한 줄, 이마 가운데, 광대 모서리. 아랫입술은 이처럼 보이지 않게 누른다
    v += 2.4 * (1 - ss(0.0030, 0.0062, ax)) * ss(-0.0330, -0.0270, y) * (1 - ss(0.018, 0.034, y));
    v += 0.9 * g(x / 0.026) * g((y - 0.058) / 0.013);
    v += 0.8 * g(((ax - 0.050) * 0.92 + (y - 0.001) * 0.39) / 0.017) * g((-(ax - 0.050) * 0.39 + (y - 0.001) * 0.92) / 0.0045);
    v += 1.0 * g((y + 0.0520 + 2.2 * ax * ax * 4) / 0.0022) * (1 - ss(0.016, 0.026, ax)) + 0.9 * g((y + 0.0605) / 0.0030) * (1 - ss(0.010, 0.020, ax));
    v = min(v, mixLip(v, ax, y)); v *= ao;
    const er = hypot((ax - 0.034) / 0.026, (y - 0.0195) / 0.0150); v *= 1 - 0.72 * (1 - ss(0.55, 1.15, er)) * (ax < 0.034 ? 1 : 0.85);   // 깊은 눈구멍
    // 콧등 쪽으로 처지는 눈썹뼈의 날과, 그 아래 뚫린 듯한 눈. 감은 눈처럼 읽히지 않게 눈꺼풀의 빛을 지운다
    const bx = clamp01((ax - 0.010) / 0.046), brow = 0.0265 + 0.0105 * bx - 0.010 * bx ** 4, slit = 0.0145 + 0.0060 * bx, ey = (y - slit) / (y > slit ? 0.0088 : 0.0062);
    v *= 1 - 0.93 * (1 - ss(0.72, 1.08, hypot((ax - 0.0345) / 0.0225, ey)));
    v += 1.5 * g((y - brow) / 0.0017) * ss(0.008, 0.016, ax) * (1 - ss(0.044, 0.056, ax)); v *= 1 - 0.6 * g((y - brow + 0.0050) / 0.0026) * ss(0.006, 0.013, ax) * (1 - ss(0.046, 0.060, ax));
    // 광대 아래로 꺼진 볼과 각진 턱
    v *= 1 - 0.45 * g((y + 0.036 - (ax - 0.045) * 0.9) / 0.013) * ss(0.026, 0.042, ax); v += 0.95 * g((ax - (0.050 - (-(y + 0.070)) * 0.95)) / 0.0032) * ss(-0.100, -0.092, y) * (1 - ss(-0.070, -0.058, y));
    v *= 1 - 0.55 * ss(0.62, 1, ax / maskWidth(y)) - 0.25 * ss(-0.085, -0.107, y);                                       // 옆과 턱밑으로 갈수록 어둡게
    v += 0.75 * g((y - brow) / 0.0016) * ss(0.010, 0.018, ax) * (1 - ss(0.040, 0.054, ax));
    o[(j * TONE_W + i)] = max(0, min(255, Math.round(v * 50)));
  }
  return o;
}
const clamp01 = (t: number) => max(0, min(1, t));
const mixLip = (v: number, ax: number, y: number) => v + (min(v, 2.5) - v) * (1 - ss(0.020, 0.030, ax)) * ss(-0.0700, -0.0660, y) * (1 - ss(-0.0580, -0.0560, y));

/** 균일 격자 광선 추적으로 정점마다 주변이 얼마나 막혔는지 */
function occlusion(tris: Float32Array, P: Float32Array, N: Float32Array, rays = 40, reach = 0.16) {
  const C = 0.02, lo = [-0.7, -0.35, -1.2], D = [70, 66, 40], cells: number[][] = [], id = (a: number, b: number, c: number) => a + D[0] * (b + D[1] * c);
  for (let t = 0; t < tris.length; t += 9) { const r = [0, 1, 2].map((k) => { const a = tris[t + k], b = tris[t + 3 + k], c = tris[t + 6 + k]; return [max(0, Math.floor((min(a, b, c) - lo[k]) / C)), min(D[k] - 1, Math.floor((max(a, b, c) - lo[k]) / C))]; });
    for (let c = r[2][0]; c <= r[2][1]; c++) for (let b = r[1][0]; b <= r[1][1]; b++) for (let a = r[0][0]; a <= r[0][1]; a++) (cells[id(a, b, c)] ??= []).push(t); }
  const out = new Uint8Array(P.length / 3), dirs: number[][] = []; for (let k = 0; k < rays; k++) { const u = (k + 0.5) / rays, r = Math.sqrt(u), f = k * 2.39996; dirs.push([r * cos(f), r * sin(f), Math.sqrt(1 - u)]); }
  const seen = new Int32Array(tris.length / 9).fill(-1); let ray = 0;
  for (let i = 0; i < P.length / 3; i++) {
    const n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], t1 = abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [0, -n[2], n[1]], l = hypot(...t1), T = t1.map((q) => q / l), B = [n[1] * T[2] - n[2] * T[1], n[2] * T[0] - n[0] * T[2], n[0] * T[1] - n[1] * T[0]]; let open = 0;
    const O = [0, 1, 2].map((k) => P[i * 3 + k] + n[k] * 0.004);
    for (const q of dirs) { ray++; const d = [0, 1, 2].map((k) => T[k] * q[0] + B[k] * q[1] + n[k] * q[2]), c = O.map((p, k) => Math.floor((p - lo[k]) / C)), st = d.map((q2) => (q2 > 0 ? 1 : -1)), dt = d.map((q2) => abs(C / (q2 || 1e-9))), tm = d.map((q2, k) => ((c[k] + (q2 > 0 ? 1 : 0)) * C + lo[k] - O[k]) / (q2 || 1e-9)); let best = reach, tt = 0;
      while (tt < best && c.every((v, k) => v >= 0 && v < D[k])) {
        for (const t of cells[id(c[0], c[1], c[2])] ?? []) { if (seen[t / 9] === ray) continue; seen[t / 9] = ray;
          const ax = tris[t], ay = tris[t + 1], az = tris[t + 2], e1x = tris[t + 3] - ax, e1y = tris[t + 4] - ay, e1z = tris[t + 5] - az, e2x = tris[t + 6] - ax, e2y = tris[t + 7] - ay, e2z = tris[t + 8] - az, px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (abs(det) < 1e-14) continue;
          const f = 1 / det, sx = O[0] - ax, sy = O[1] - ay, sz = O[2] - az, u = f * (sx * px + sy * py + sz * pz); if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (d[0] * qx + d[1] * qy + d[2] * qz); if (v < 0 || u + v > 1) continue; const h = f * (e2x * qx + e2y * qy + e2z * qz); if (h > 0.002 && h < best) best = h; }
        const k = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : tm[1] < tm[2] ? 1 : 2; tt = tm[k]; tm[k] += dt[k]; c[k] += st[k];
      }
      open += Math.sqrt(best / reach); }
    out[i] = Math.round((255 * open) / rays);
  }
  return out;
}
/** 뾰족하게 뭉친 곳만 골라 편다. 큰 주름은 그대로 둔다 */
function relax(c: Cloth) {
  const nb: Set<number>[] = Array.from({ length: c.n }, () => new Set()), rim: Set<number>[] = Array.from({ length: c.n }, () => new Set()), edges = new Map<number, number>();
  for (const g2 of c.garments) for (let t = 0; t < g2.tri.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = g2.tri[t + a], q = g2.tri[t + b], k = Math.min(p, q) * c.n + Math.max(p, q); nb[p].add(q); nb[q].add(p); edges.set(k, (edges.get(k) ?? 0) + 1); }
  for (const [k, m] of edges) if (m === 1) { const p = Math.floor(k / c.n), q = k % c.n; rim[p].add(q); rim[q].add(p); }
  for (let it = 0; it < 8; it++) { const o = c.x.slice(), G = c.garments[1]; for (let i = 0; i < c.n; i++) { if (!c.w[i] && i >= G.start && i < G.start + G.count) continue; // 고른 주름은 건드리지 않는다
   
    const S = rim[i].size ? rim[i] : nb[i]; if (S.size < 2) continue; // 가장자리 점은 가장자리를 따라서만 편다
    const m = [0, 0, 0]; for (const j of S) for (let k = 0; k < 3; k++) m[k] += o[j * 3 + k] / S.size; const d = hypot(m[0] - o[i * 3], m[1] - o[i * 3 + 1], m[2] - o[i * 3 + 2]), w = 0.6 * ss(0.0016, 0.0040, d) + 0.06; for (let k = 0; k < 3; k++) c.x[i * 3 + k] += (m[k] - o[i * 3 + k]) * w; } }
}
const bytes = (a: Float32Array | Uint16Array | Int16Array) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
export function bakeKing(h: number, log: (s: string) => void, chosen?: CoatDrape) {
  const out = new Map<string, Uint8Array>(), { c, panel } = drape(h, log, chosen), solids = makeSolids(), T: number[] = [];
  for (const [n, s] of Object.entries(solids)) { if (n === 'brazier' || n === 'coal' || n === 'studs') continue; const q = (s as THREE.BufferGeometry).index ? (s as THREE.BufferGeometry).toNonIndexed() : s, a = q.attributes.position.array; for (let i = 0; i < a.length; i++) T.push(a[i]); }
  for (const g2 of c.garments) for (const i of g2.tri) T.push(c.x[i * 3], c.x[i * 3 + 1], c.x[i * 3 + 2]);
  // 카메라를 보는 쪽 면의 차폐를 굽는다
  relax(c); c.normals();
  const N = c.nrm.slice(); for (let i = 0; i < c.n; i++) { const a = i * 3; if (N[a] * (0 - c.x[a]) + N[a + 1] * (0.5 - c.x[a + 1]) + N[a + 2] * (1.05 - c.x[a + 2]) < 0) { N[a] *= -1; N[a + 1] *= -1; N[a + 2] *= -1; } }
  const t0 = Date.now(), ao = occlusion(new Float32Array(T), c.x, N); log(`AO ${Date.now() - t0} ms`);
  const q = new Int16Array(c.x.length); for (let i = 0; i < q.length; i++) q[i] = Math.round(max(-1.3, min(1.3, c.x[i])) * 25000);
  const uv = new Int16Array(c.n * 2); let p = 0; for (const g2 of c.garments) for (const u of g2.uv) uv[p++] = Math.round(u * 30000);
  const pan = new Uint8Array(c.n); c.garments.forEach((g2, k) => { for (let i = g2.start; i < g2.start + g2.count; i++) pan[i] = k * 4 + (k === 1 ? (panel[i] ?? 0) + 1 : 0); });
  const warp = new Uint16Array(c.n * 2); for (const g2 of c.garments) for (const [a, b] of g2.warp) { warp[a * 2] = a; warp[a * 2 + 1] = b; if (!warp[b * 2 + 1]) { warp[b * 2] = a; warp[b * 2 + 1] = b; } }
  out.set('pos', bytes(q)); out.set('uv', bytes(uv)); out.set('ao', ao); out.set('panel', pan); out.set('tri', bytes(new Uint16Array(c.garments.flatMap((g2) => g2.tri)))); out.set('warp', bytes(warp)); out.set('face', faceTone());
  return out;
}
export type { Cloth };
