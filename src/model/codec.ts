/** 구운 메시의 손실 없는 저장. 표면 격자의 안팎 비트에서 삼각형을 되살리고, 위치는 칸 안의 자리만, 노멀은 면에서 벗어난 만큼만 적는다. */
export interface Packed { n: string; v: number; g: number[]; min: number[]; cell: number[]; s: number[]; o: number[]; c: number; q: number }
/** 0 칸 번호(3바이트) 1 비트 2~4 위치 5 정점 변종 6~8 노멀 9 그늘 10 위치의 윗자리. 앞의 둘은 여러 줄기로 나뉜다 */
export const STREAMS = 13;
const base = (m: Packed, k: number, i: number) => Math.round((m.min[k] + i * m.cell[k] - m.o[k]) / m.s[k]);
/** 칸들에서 삼각형의 모서리 목록을 만든다. sdf.ts 의 bake 와 같은 순서 */
export function corners(g: number[], cells: Int32Array, bits: Uint8Array, count: number): Uint32Array {
  const [nx, ny] = g, sx = nx + 1, sy = ny + 1, L = [new Int32Array(sx * sy), new Int32Array(sx * sy)], T = new Uint32Array(count); let t = 0;
  for (let c = 0; c < cells.length; c++) {
    const id = cells[c], i = id % sx, j = ((id / sx) | 0) % sy, k = (id / (sx * sy)) | 0, b = bits[c], a = b & 1, cur = L[k & 1], old = L[1 - (k & 1)], f = i + sx * j; cur[f] = c;
    const at = (l: Int32Array, q: number, want: number) => { const r = l[q]; return cells[r] === want ? r : -1; };
    const quad = (p: number, q: number, r: number, s: number, flip: boolean) => { if (p < 0 || q < 0 || r < 0 || s < 0) return; T[t] = p; T[t + 3] = p; if (flip) { T[t + 1] = r; T[t + 2] = q; T[t + 4] = s; T[t + 5] = r; } else { T[t + 1] = q; T[t + 2] = r; T[t + 4] = r; T[t + 5] = s; } t += 6; };
    if (b < 2) continue; const dz = sx * sy;
    if (b & 2 && j && k) quad(at(old, f - sx, id - sx - dz), at(old, f, id - dz), c, at(cur, f - sx, id - sx), !a);
    if (b & 4 && i && k) quad(at(old, f - 1, id - 1 - dz), at(cur, f - 1, id - 1), c, at(old, f, id - dz), !a);
    if (b & 8 && i && j) quad(at(cur, f - 1 - sx, id - 1 - sx), at(cur, f - sx, id - sx), c, at(cur, f - 1, id - 1), !a);
  }
  return T;
}
/** 면의 방향을 노멀 눈금(1/24)으로 */
function facing(P: Int32Array, a: number, b: number, c: number, o: Int32Array) {
  a *= 3; b *= 3; c *= 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1;
  o[0] = Math.round((x / l) * 24); o[1] = Math.round((y / l) * 24); o[2] = Math.round((z / l) * 24);
}
const zig = (v: number) => ((v << 1) ^ (v >> 31)) & 255, zag = (v: number) => (v >>> 1) ^ -(v & 1);
/** 꼭짓점마다 변종 목록을 최근에 쓴 순서로 들고 있는다 */
class Variants { head: Int32Array; next: Int32Array; constructor(c: number, v: number) { this.head = new Int32Array(c).fill(-1); this.next = new Int32Array(v); }
  push(c: number, v: number) { this.next[v] = this.head[c]; this.head[c] = v; }
  take(c: number, nth: number) { let p = -1, v = this.head[c]; while (nth--) { p = v; v = this.next[v]; } if (p >= 0) { this.next[p] = this.next[v]; this.push(c, v); } return v; } }

export function pack(name: string, grid: { n: number[]; min: number[]; cell: number[]; cells: Int32Array; bits: Uint8Array; P: number[]; T: number[] }, nor: ArrayLike<number>, ao: ArrayLike<number>, o: number[], s: number[], out: number[][]): Packed {
  const c = grid.cells.length, m: Packed = { n: name, v: 0, g: grid.n, min: grid.min, cell: grid.cell, s, o, c, q: grid.T.length }, sx = grid.n[0] + 1, sy = grid.n[1] + 1, P = new Int32Array(c * 3);
  let last = -1; for (let i = 0; i < c; i++) {
    const id = grid.cells[i], d = id - last - 1; last = id; out[0].push(d & 255); out[1].push((d >> 8) & 255); out[2].push(d >> 16); out[3].push(grid.bits[i]); let hi = 0; const at = [id % sx, ((id / sx) | 0) % sy, (id / (sx * sy)) | 0];
    for (let k = 0; k < 3; k++) { const q = (P[i * 3 + k] = Math.round((Math.fround(grid.P[i * 3 + k]) - o[k]) / s[k])), r = q - base(m, k, at[k]) + 2; if (r < 0 || r > 1023) throw new Error(name + ' 칸이 너무 크다'); out[4 + k].push(r & 255); hi |= (r >> 8) << (2 * k); }
    out[12].push(hi);
  }
  const T = corners(grid.n, grid.cells, grid.bits, m.q), F = new Int32Array(3), V: number[][] = [], W = new Variants(c, m.q); let la = 255;
  for (let t = 0; t < m.q; t++) { if (T[t] !== grid.T[t]) throw new Error(name + ' 삼각형이 다르다'); if (t % 3 === 0) facing(P, T[t], T[t + 1], T[t + 2], F);
    const w = [0, 1, 2].map((k) => Math.round(nor[t * 3 + k] * 24)).concat(Math.round(ao[t] * 255)); let n = 0, v = W.head[T[t]]; while (v >= 0 && V[v].some((q, k) => q !== w[k])) { v = W.next[v]; n++; }
    if (v >= 0) { out[7].push(n + 1); W.take(T[t], n); la = w[3]; continue; }
    out[7].push(0); const h = W.head[T[t]], pa = h >= 0 ? V[h][3] : la; for (let k = 0; k < 3; k++) out[8 + k].push(zig(w[k] - F[k])); out[11].push((w[3] - pa) & 255); la = w[3]; W.push(T[t], V.length); V.push(w); }
  m.v = V.length; return m;
}
export function unpack(m: Packed, S: Uint8Array[], p: Uint32Array) {
  const { c, q, v } = m, cells = new Int32Array(c), I = new Int32Array(c * 3), sx = m.g[0] + 1, sy = m.g[1] + 1, B = [0, 1, 2].map((k) => Int32Array.from({ length: m.g[k] + 1 }, (_, i) => base(m, k, i)));
  const [a0, a1, a2, , p0, p1, p2, sv, n0, n1, n2, sa, ph] = S, c0 = p[0], bits = S[3].subarray(p[3], p[3] + c); let last = -1;
  for (let i = 0; i < c; i++) { const id = (last += 1 + (a0[c0 + i] | (a1[c0 + i] << 8) | (a2[c0 + i] << 16))), h = ph[c0 + i]; cells[i] = id; I[i * 3] = B[0][id % sx] + (p0[c0 + i] | ((h & 3) << 8)) - 2; I[i * 3 + 1] = B[1][((id / sx) | 0) % sy] + (p1[c0 + i] | ((h & 12) << 6)) - 2; I[i * 3 + 2] = B[2][(id / (sx * sy)) | 0] + (p2[c0 + i] | ((h & 48) << 4)) - 2; }
  const T = corners(m.g, cells, bits, q), P = new Float32Array(v * 3), M = new Float32Array(v * 3), A = new Float32Array(v), X = v < 65535 ? new Uint16Array(q) : new Uint32Array(q), F = new Int32Array(3), W = new Variants(c, v), Q = new Uint8Array(v); let n = 0, la = 255, e = p[8], t0 = p[7];
  for (let t = 0; t < q; t++) { const u = T[t], k = sv[t0 + t]; if (t % 3 === 0) facing(I, u, T[t + 1], T[t + 2], F);
    if (k) { const w = W.take(u, k - 1); X[t] = w; la = Q[w]; continue; }
    const h = W.head[u], b = n * 3; la = ((h >= 0 ? Q[h] : la) + sa[e]) & 255; Q[n] = la; A[n] = la / 255; P[b] = m.o[0] + I[u * 3] * m.s[0]; P[b + 1] = m.o[1] + I[u * 3 + 1] * m.s[1]; P[b + 2] = m.o[2] + I[u * 3 + 2] * m.s[2];
    M[b] = ((F[0] + zag(n0[e])) * 5) / 120; M[b + 1] = ((F[1] + zag(n1[e])) * 5) / 120; M[b + 2] = ((F[2] + zag(n2[e])) * 5) / 120; W.push(u, n); X[t] = n++; e++; }
  for (let k = 0; k < 7; k++) p[k] += c; p[7] += q; for (let k = 8; k < 12; k++) p[k] += v; p[12] += c; return { P, M, A, X };
}
