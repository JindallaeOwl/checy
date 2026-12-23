import { applyFast, B, file, inCheck, K, key as keyLite, moves, N, P, Q, R, rank, type Move, type State } from './chess';
/** 알파베타 탐색. 킹은 '잡힐 수 있는 기물'이라 체크 판정 없이도 킹을 지키고 노린다. */
export interface Level { depth: number; /** 최선이 아닌 수를 둘 확률 */ blunder: number; /** 점수에 섞는 흔들림(폰=100) */ noise: number; ms: number; /** 상대의 응수를 내다보지 않고 두는 확률. 초보에게 틈을 준다 */ blind?: number }
export const LEVELS: Level[] = [{ depth: 2, blunder: 0.30, noise: 70, ms: 500, blind: 0.68 }, { depth: 2, blunder: 0.18, noise: 45, ms: 700, blind: 0.36 }, { depth: 3, blunder: 0.10, noise: 25, ms: 1000, blind: 0.12 }, { depth: 4, blunder: 0.03, noise: 10, ms: 1300 }, { depth: 6, blunder: 0, noise: 4, ms: 1500 }];
const V = [0, 100, 320, 330, 500, 900, 20000];
function placed(p: number, s: number, side: number, end: boolean) {
  const f = file(s), r = side > 0 ? rank(s) : 7 - rank(s), c = 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5));
  switch (p) { case P: return r * r * (end ? 4 : 1.6) + (f > 1 && f < 6 ? r * 4 : 0) + (r === 1 && (f === 3 || f === 4) ? -14 : 0); case N: return c * 14 - (r === 0 ? 14 : 0); case B: return c * 7 - (r === 0 ? 12 : 0); case R: return r === 6 ? 22 : f === 3 || f === 4 ? 6 : 0; case Q: return c * 3; case K: return end ? c * 12 : r === 0 ? (f > 5 || f < 3 ? 26 : 0) : -26 * r; } return 0;
}
export function evaluate(s: State) { let v = 0, heavy = 0; const b = s.board; for (let i = 0; i < 64; i++) { const p = Math.abs(b[i]); if (p > 1 && p < 6) heavy += V[p]; } const end = heavy < 2600; for (let i = 0; i < 64; i++) { const p = b[i]; if (p) { const a = Math.abs(p), g = p > 0 ? 1 : -1; v += g * (V[a] + placed(a, i, g, end)); } } return v * s.turn; }
// ---- 치환표: 다른 순서로 도착한 같은 국면을 다시 풀지 않는다. 지그재그 난수는 씨앗이 정해져 있어 결과가 재현된다
const Z = (() => { let a = 0x9e3779b9; const r = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; }; return Int32Array.from({ length: (13 * 64 + 16 + 65) * 2 }, r); })();
const ZC = 13 * 64, ZE = ZC + 16, NT = 1 << 17, TK = new Int32Array(NT), TV = new Int32Array(NT), TM = new Int32Array(NT), TD = new Int8Array(NT), TF = new Uint8Array(NT);
const code = (m: Move) => m.from | (m.to << 6) | ((m.promo ?? 0) << 12);
export interface Thought { move: Move; /** 왕(두는 쪽)에게 유리한 정도. 폰=100 */ score: number; depth: number; ms: number; /** 가장 좋은 수와 그다음 수의 차이. 작을수록 고민스럽다 */ gap: number }
export function think(s0: State, L: Level, rnd: () => number = Math.random): Thought {
  const t0 = performance.now(), s: State = { ...s0, board: s0.board.slice(), seen: {} }, b = s.board, kill = new Int32Array(64), hist = new Int32Array(4096); let nodes = 0, stop = false, h1 = 0, h2 = 0; TF.fill(0);
  const flip = (p: number, q: number) => { const i = ((p + 6) * 64 + q) * 2; h1 ^= Z[i]; h2 ^= Z[i + 1]; }, side = (c: number, e: number) => { h1 ^= Z[(ZC + c) * 2] ^ Z[(ZE + e + 1) * 2]; h2 ^= Z[(ZC + c) * 2 + 1] ^ Z[(ZE + e + 1) * 2 + 1]; };
  for (let i = 0; i < 64; i++) if (b[i]) flip(b[i], i); side(s.castle, s.ep); if (s.turn < 0) h1 = ~h1;
  const go = (m: Move, f: () => number) => {
    const c = s.castle, e = s.ep, w = s.winner, p = b[m.from], a1 = h1, a2 = h2; side(c, e); flip(p, m.from); if (m.cap !== undefined) flip(b[m.cap], m.cap); if (m.castle) { flip(b[m.castle.from], m.castle.from); flip(b[m.castle.from], m.castle.to); }
    const got = applyFast(s, m); flip(b[m.to], m.to); side(s.castle, s.ep); h1 = ~h1; const v = f(); h1 = a1; h2 = a2;
    s.turn = -s.turn as 1 | -1; s.ply--; s.castle = c; s.ep = e; s.winner = w; b[m.from] = p; b[m.to] = 0; if (m.castle) { b[m.castle.from] = b[m.castle.to]; b[m.castle.to] = 0; } if (m.cap !== undefined) b[m.cap] = got; return v; };
  const order = (l: Move[], first = -1, ply = 63) => { const k = new Float64Array(l.length), n = l.length; for (let i = 0; i < n; i++) { const m = l[i], c = code(m); k[i] = c === first ? 1e9 : (m.cap !== undefined ? 1e6 + V[Math.abs(b[m.cap])] * 10 - V[Math.abs(b[m.from])] : c === kill[ply] ? 9e5 : hist[c & 4095]) + (m.promo ? 1e6 + V[m.promo] : 0); }
    for (let i = 1; i < n; i++) { const a = k[i], m = l[i]; let j = i - 1; while (j >= 0 && k[j] < a) { k[j + 1] = k[j]; l[j + 1] = l[j]; j--; } k[j + 1] = a; l[j + 1] = m; } return l; };
  const quiet = (a: number, z: number, d: number): number => { if (s.winner) return -30000 + d; let v = evaluate(s); if (v >= z || d > 6) return v; a = Math.max(a, v); for (const m of order(moves(s, true))) { const x = -go(m, () => quiet(-z, -a, d + 1)); if (x > v) v = x; if (v >= z) break; a = Math.max(a, v); } return v; };
  const dfs = (d: number, a: number, z: number, ply: number, pass = true): number => {
    if (s.winner) return -30000 + ply; if ((++nodes & 511) === 0 && performance.now() - t0 > L.ms) stop = true; if (stop) return 0; if (d <= 0) return quiet(a, z, 0);
    const i = (h1 ^ (h2 << 5)) & (NT - 1), hit = TF[i] && TK[i] === h2, a0 = a; if (hit && TD[i] >= d && Math.abs(TV[i]) < 25000) { const v = TV[i], f = TF[i]; if (f === 1 || (f === 2 && v >= z) || (f === 3 && v <= a)) return v; }
    // 한 수를 쉬어도 여전히 좋다면 깊이 볼 필요가 없다. 킹이 위협받거나 기물이 적을 때는 쉬지 않는다
    if (pass && d >= 3 && z < 20000 && z > -20000 && !inCheck(s, s.turn)) { let big = 0; for (let q = 0; q < 64; q++) { const p = b[q] * s.turn; if (p > 1 && p < 6) big++; } if (big > 1 && evaluate(s) >= z) { const e = s.ep, x1 = h1, x2 = h2; side(s.castle, e); s.ep = -1; side(s.castle, -1); h1 = ~h1; s.turn = -s.turn as 1 | -1; const x = -dfs(d - 3, -z, -z + 1, ply + 1, false); s.turn = -s.turn as 1 | -1; s.ep = e; h1 = x1; h2 = x2; if (stop) return 0; if (x >= z) return Math.min(x, 20000); } }
    const l = moves(s); if (!l.length) return -29000 + ply; let v = -1e9, bm = 0, n = 0; const p2 = Math.min(62, ply);
    for (const m of order(l, hit ? TM[i] : -1, p2)) { const c = code(m); let x: number; if (n++ === 0) x = -go(m, () => dfs(d - 1, -z, -a, ply + 1)); else { const late = n > 6 && d >= 3 && m.cap === undefined && !m.promo ? 1 : 0; x = -go(m, () => dfs(d - 1 - late, -a - 1, -a, ply + 1)); if (x > a && (x < z || late) && !stop) x = -go(m, () => dfs(d - 1, -z, -a, ply + 1)); } if (stop) return 0; if (x > v) { v = x; bm = c; } a = Math.max(a, v); if (a >= z) { if (m.cap === undefined) { kill[p2] = c; hist[c & 4095] += d * d; } break; } }
    TK[i] = h2; TV[i] = v; TM[i] = bm; TD[i] = d; TF[i] = v >= z ? 2 : v <= a0 ? 3 : 1; return v; };
  // 뿌리: 실수로 고를 수도 있는 범위까지만 정확한 점수를 구한다
  const all = moves(s); if (!all.length) throw new Error('둘 수가 없다'); const wide = L.blunder > 0 ? 400 : L.noise * 2 + 60; let depth = 0, table: { m: Move; v: number }[] = all.map((m) => ({ m, v: 0 })), done = false;
  const again = new Map(all.map((m) => [m, go(m, () => s0.seen[keyLite(s)] ?? 0) * 45]));
  for (let d = 1; d <= L.depth && !stop; d++) {
    const row: { m: Move; v: number }[] = []; let best = -1e9; for (const { m } of table) { const r = again.get(m)!, lo = Math.max(-31000, best - wide + r), v = -go(m, () => dfs(d - 1, -31000, -lo, 1)); if (stop) break; best = Math.max(best, v - r); row.push({ m, v: v - r }); }
    if (stop && row.length < all.length) { if (row.length > 1 && row[0].v > -20000 && best > row[0].v + 30) { row.sort((x, y) => y.v - x.v); table = [row[0], ...table.filter((x) => x.m !== row[0].m)]; } break; } // 끝까지 못 봤어도 더 나은 수를 찾았으면 쓴다
    table = row.sort((x, y) => y.v - x.v); depth = d; done = true; if (table[0].v > 25000) break;
  }
  if (!done) table = [table[0]]; let { m: best, v: score } = table[0]; const gap = table.length > 1 ? table[0].v - table[1].v : 9999;
  const wins = table[0].v > 20000, sane = table.filter((x) => x.v > -20000); // 킹을 잡을 기회는 놓치지 않고, 킹을 그냥 내주지는 않는다
  if (!wins && sane.length > 1) { if (rnd() < L.blunder) { const pool = sane.filter((x) => x.v > table[0].v - 380).slice(1); if (pool.length) { const c = pool[(rnd() * pool.length) | 0]; best = c.m; score = c.v; } } else if (L.noise) { const c = sane.map((x) => ({ ...x, n: x.v + (rnd() - 0.5) * 2 * L.noise })).sort((x, y) => y.n - x.n)[0]; best = c.m; score = c.v; } }
  if (!wins && L.blind && rnd() < L.blind * (inCheck(s, s.turn) ? 0.6 : 1)) { const c = all.map((m) => ({ m, n: -go(m, () => evaluate(s)) + (rnd() - 0.5) * 160 })).sort((x, y) => y.n - x.n)[0].m, x = table.find((q) => q.m === c); best = c; score = Math.max(-2000, x?.v ?? score); }
  return { move: best, score, depth, ms: performance.now() - t0, gap };
}
