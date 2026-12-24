import { applyFast, endTurn, B, LAP, PIERCE, RETURN, RIME, SB, SN, SR, THRUST,  file, inCheck, K, key as keyLite, moves, N, P, Q, R, rank, type Move, type State } from './chess';
import { aimOf, FEATHER, fateMove, HAMMER, HOURGLASS, ICE, LIQUOR, MATCH, MIRROR, NEEDLE, PER_TURN, real, targets, use } from './items';
/** 알파베타 탐색. 킹은 '잡힐 수 있는 기물'이라 체크 판정 없이도 킹을 지키고 노린다. */
export interface Level { depth: number; /** 최선이 아닌 수를 둘 확률 */ blunder: number; /** 점수에 섞는 흔들림(폰=100) */ noise: number; ms: number; /** 상대의 응수를 내다보지 않고 두는 확률. 초보에게 틈을 준다 */ blind?: number; /** 물건 쓸 생각을 하는 확률 */ wit?: number }
export const LEVELS: Level[] = [{ depth: 2, blunder: 0.30, noise: 70, ms: 500, blind: 0.80, wit: 0.10 }, { depth: 2, blunder: 0.18, noise: 45, ms: 700, blind: 0.55, wit: 0.35 }, { depth: 3, blunder: 0.10, noise: 25, ms: 1000, blind: 0.22, wit: 0.75 }, { depth: 4, blunder: 0.03, noise: 10, ms: 1300, wit: 1 }, { depth: 6, blunder: 0, noise: 4, ms: 1500, wit: 1 }];
const V = [0, 100, 320, 330, 500, 900, 20000];
function placed(p: number, s: number, side: number, end: boolean) {
  const f = file(s), r = side > 0 ? rank(s) : 7 - rank(s), c = 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5));
  switch (p) { case P: return r * r * (end ? 4 : 1.6) + (f > 1 && f < 6 ? r * 4 : 0) + (r === 1 && (f === 3 || f === 4) ? -14 : 0); case N: return c * 14 - (r === 0 ? 14 : 0); case B: return c * 7 - (r === 0 ? 12 : 0); case R: return r === 6 ? 22 : f === 3 || f === 4 ? 6 : 0; case Q: return c * 3; case K: return end ? c * 12 : r === 0 ? (f > 5 || f < 3 ? 26 : 0) : -26 * r; } return 0;
}
/** 새겨진 것의 값어치 */
export const worth = (k: number) => (k & SN ? 240 : 0) + (k & SB ? 260 : 0) + (k & SR ? 400 : 0) + (k & PIERCE ? 50 : 0) + (k & RIME ? 70 : 0) + (k & THRUST ? 30 : 0) + (k & RETURN ? 10 : 0);
export function evaluate(s: State) { let v = 0, heavy = 0; const b = s.board; for (let i = 0; i < 64; i++) { const p = Math.abs(b[i]); if (p > 1 && p < 6) heavy += V[p]; } const end = heavy < 2600; for (let i = 0; i < 64; i++) { const p = b[i]; if (p) { const a = Math.abs(p), g = p > 0 ? 1 : -1; v += g * (V[a] + placed(a, i, g, end) + (s.mark[i] ? worth(s.mark[i]) : 0)); } } return v * s.turn; }
// ---- 치환표: 다른 순서로 도착한 같은 국면을 다시 풀지 않는다. 지그재그 난수는 씨앗이 정해져 있어 결과가 재현된다
const Z = (() => { let a = 0x9e3779b9; const r = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; }; return Int32Array.from({ length: (13 * 64 + 16 + 65) * 2 }, r); })();
const ZC = 13 * 64, ZE = ZC + 16, NT = 1 << 17, TK = new Int32Array(NT), TV = new Int32Array(NT), TM = new Int32Array(NT), TD = new Int8Array(NT), TF = new Uint8Array(NT);
const code = (m: Move) => m.from | (m.to << 6) | ((m.promo ?? 0) << 12);
export interface Thought { move: Move; /** 왕(두는 쪽)에게 유리한 정도. 폰=100 */ score: number; depth: number; ms: number; /** 가장 좋은 수와 그다음 수의 차이. 작을수록 고민스럽다 */ gap: number }
export function think(s0: State, L: Level, rnd: () => number = Math.random): Thought {
  const t0 = performance.now(), s: State = { ...s0, board: s0.board.slice(), ice: s0.ice.slice(), mark: s0.mark.slice(), hole: s0.hole.slice(), gone: [] as unknown as State['gone'], dead: [0, 0], seen: {} }, b = s.board, kill = new Int32Array(64), hist = new Int32Array(4096); let nodes = 0, stop = false, h1 = 0, h2 = 0; TF.fill(0);
  const flip = (p: number, q: number) => { const i = ((p + 6) * 64 + q) * 2; h1 ^= Z[i]; h2 ^= Z[i + 1]; }, side = (c: number, e: number) => { h1 ^= Z[(ZC + c) * 2] ^ Z[(ZE + e + 1) * 2]; h2 ^= Z[(ZC + c) * 2 + 1] ^ Z[(ZE + e + 1) * 2 + 1]; };
  for (let i = 0; i < 64; i++) if (b[i]) flip(b[i], i); side(s.castle, s.ep); if (s.turn < 0) h1 = ~h1; let timed = false; for (let i = 0; i < 64; i++) if (s.hole[i] > s.ply || s.ice[i] > s.ply) timed = true; if (s0.law) timed = true; // 얼음과 구멍은 시간이 지나면 풀리므로 때를 함께 본다
  /** 왕의 규칙이 벌어지거나 둘레가 얼면 여러 칸이 한꺼번에 바뀐다. 그때만 통째로 적어 두고 되돌린다 */
  const wide_ = s0.law || s0.mark.some((k) => k & RIME), shot = (m: Move | null) => (wide_ && ((s.law && (s.ply + 1) % LAP === 0) || (m?.cap !== undefined && s.mark[m.from] & RIME)) ? { b: b.slice(), i: s.ice.slice(), k: s.mark.slice(), h: s.hole.slice(), w: s.wild } : null), undo = (q: NonNullable<ReturnType<typeof shot>>) => { b.set(q.b); s.ice.set(q.i); s.mark.set(q.k); s.hole.set(q.h); };
  const rehash = () => { h1 = h2 = 0; for (let i = 0; i < 64; i++) { if (b[i]) flip(b[i], i); if (s.ice[i] > s.ply) h2 ^= Math.imul(i + 1, 0x27d4eb2f) ^ s.ice[i]; } side(s.castle, s.ep); if (s.turn < 0) h1 = ~h1; };
  /** 수를 두어 보고 값을 구한 뒤 되돌린다. 덤이 남아 차례가 그대로면 f 에 true 를 준다 */
  const go = (m: Move, f: (same: boolean) => number) => {
    const c = s.castle, e = s.ep, w = s.winner, t = s.turn, y = s.ply, x = s.extra, mv = s.moved, us = s.used, wl = s.wild, fz = m.cap !== undefined ? s.ice[m.cap] : 0, p = b[m.from], a1 = h1, a2 = h2, big = shot(m), kf = s.mark[m.from], kc = m.cap !== undefined ? s.mark[m.cap] : 0; side(c, e); flip(p, m.from); if (m.cap !== undefined) flip(b[m.cap], m.cap); if (m.castle) { flip(b[m.castle.from], m.castle.from); flip(b[m.castle.from], m.castle.to); }
    const got = applyFast(s, m); flip(b[m.to], m.to); side(s.castle, s.ep); const same = s.turn === t; if (!same) h1 = ~h1; else h2 ^= 0x5bd1e995 * s.moved; if (big) rehash(); const v = f(same); h1 = a1; h2 = a2;
    s.turn = t; s.ply = y; s.extra = x; s.moved = mv; s.used = us; s.wild = wl; s.castle = c; s.ep = e; s.winner = w; if (big) { undo(big); return v; } s.mark[m.to] = 0; s.mark[m.from] = kf; if (m.cap !== undefined) s.mark[m.cap] = kc; b[m.from] = p; b[m.to] = 0; if (m.castle) { b[m.castle.from] = b[m.castle.to]; b[m.castle.to] = 0; } if (m.cap !== undefined) { b[m.cap] = got; s.ice[m.cap] = fz; } return v; };
  /** 두지 않고 넘겼을 때의 값 */
  const skip = (f: () => number) => { const t = s.turn, y = s.ply, x = s.extra, mv = s.moved, us = s.used, wl = s.wild, e = s.ep, a1 = h1, a2 = h2, big = shot(null); side(s.castle, e); endTurn(s); s.ep = -1; side(s.castle, -1); h1 = ~h1; if (big) rehash(); const v = -f(); if (big) undo(big); s.turn = t; s.ply = y; s.extra = x; s.moved = mv; s.used = us; s.wild = wl; s.ep = e; h1 = a1; h2 = a2; return v; };
  const order = (l: Move[], first = -1, ply = 63) => { const k = new Float64Array(l.length), n = l.length; for (let i = 0; i < n; i++) { const m = l[i], c = code(m); k[i] = c === first ? 1e9 : (m.cap !== undefined ? 1e6 + V[Math.abs(b[m.cap])] * 10 - V[Math.abs(b[m.from])] : c === kill[ply] ? 9e5 : hist[c & 4095]) + (m.promo ? 1e6 + V[m.promo] : 0); }
    for (let i = 1; i < n; i++) { const a = k[i], m = l[i]; let j = i - 1; while (j >= 0 && k[j] < a) { k[j + 1] = k[j]; l[j + 1] = l[j]; j--; } k[j + 1] = a; l[j + 1] = m; } return l; };
  const quiet = (a: number, z: number, d: number): number => { if (s.winner) return -30000 + d; let v = evaluate(s); if (v >= z || d > 6) return v; a = Math.max(a, v); for (const m of order(moves(s, true))) { const x = go(m, (same) => (same ? quiet(a, z, d + 1) : -quiet(-z, -a, d + 1))); if (x > v) v = x; if (v >= z) break; a = Math.max(a, v); } return v; };
  const dfs = (d: number, a: number, z: number, ply: number, pass = true): number => {
    if (s.winner) return -30000 + ply; if ((++nodes & 511) === 0 && performance.now() - t0 > L.ms) stop = true; if (stop) return 0; if (d <= 0) return quiet(a, z, 0);
    const when = timed ? Math.imul(s.ply, 0x9e3779b1) : 0, k2 = h2 ^ when, i = (h1 ^ (k2 << 5)) & (NT - 1), hit = TF[i] && TK[i] === k2, a0 = a; if (hit && TD[i] >= d && Math.abs(TV[i]) < 25000) { const v = TV[i], f = TF[i]; if (f === 1 || (f === 2 && v >= z) || (f === 3 && v <= a)) return v; }
    // 한 수를 쉬어도 여전히 좋다면 깊이 볼 필요가 없다. 킹이 위협받거나 기물이 적을 때는 쉬지 않는다
    if (pass && !s.extra && !s.moved && s.wild < 0 && d >= 3 && z < 20000 && z > -20000 && !inCheck(s, s.turn)) { let big = 0; for (let q = 0; q < 64; q++) { const p = b[q] * s.turn; if (p > 1 && p < 6) big++; } if (big > 1 && evaluate(s) >= z) { const x = skip(() => dfs(d - 3, -z, -z + 1, ply + 1, false)); if (stop) return 0; if (x >= z) return Math.min(x, 20000); } }
    const l = moves(s); if (!l.length && !s.moved) return -29000 + ply; let v = -1e9, bm = 0, n = 0; if (s.moved) { v = skip(() => dfs(d - 1, -z, -a, ply + 1)); if (stop) return 0; if (v >= z) return v; a = Math.max(a, v); } const p2 = Math.min(62, ply);
    for (const m of order(l, hit ? TM[i] : -1, p2)) { const c = code(m); let x: number; const kid = (d2: number, lo: number, hi: number) => go(m, (same) => (same ? dfs(d2, lo, hi, ply + 1) : -dfs(d2, -hi, -lo, ply + 1))); if (n++ === 0) x = kid(d - 1, a, z); else { const late = n > 6 && d >= 3 && m.cap === undefined && !m.promo ? 1 : 0; x = kid(d - 1 - late, a, a + 1); if (x > a && (x < z || late) && !stop) x = kid(d - 1, a, z); } if (stop) return 0; if (x > v) { v = x; bm = c; } a = Math.max(a, v); if (a >= z) { if (m.cap === undefined) { kill[p2] = c; hist[c & 4095] += d * d; } break; } }
    TK[i] = k2; TV[i] = v; TM[i] = bm; TD[i] = d; TF[i] = v >= z ? 2 : v <= a0 ? 3 : 1; return v; };
  // 뿌리: 실수로 고를 수도 있는 범위까지만 정확한 점수를 구한다
  const all = moves(s); if (!all.length) throw new Error('둘 수가 없다'); const wide = L.blunder > 0 ? 400 : L.noise * 2 + 60; let depth = 0, table: { m: Move; v: number }[] = all.map((m) => ({ m, v: 0 })), done = false;
  const again = new Map(all.map((m) => [m, go(m, () => s0.seen[keyLite(s)] ?? 0) * 45]));
  for (let d = 1; d <= L.depth && !stop; d++) {
    const row: { m: Move; v: number }[] = []; let best = -1e9; for (const { m } of table) { const r = again.get(m)!, lo = Math.max(-31000, best - wide + r), v = go(m, (same) => (same ? dfs(d - 1, lo, 31000, 1) : -dfs(d - 1, -31000, -lo, 1))); if (stop) break; best = Math.max(best, v - r); row.push({ m, v: v - r }); }
    if (stop && row.length < all.length) { if (row.length > 1 && row[0].v > -20000 && best > row[0].v + 30) { row.sort((x, y) => y.v - x.v); table = [row[0], ...table.filter((x) => x.m !== row[0].m)]; } break; } // 끝까지 못 봤어도 더 나은 수를 찾았으면 쓴다
    table = row.sort((x, y) => y.v - x.v); depth = d; done = true; if (table[0].v > 25000) break;
  }
  if (!done) table = [table[0]]; let { m: best, v: score } = table[0]; const gap = table.length > 1 ? table[0].v - table[1].v : 9999;
  const wins = table[0].v > 20000, sane = table.filter((x) => x.v > -20000); // 킹을 잡을 기회는 놓치지 않고, 킹을 그냥 내주지는 않는다
  if (!wins && sane.length > 1) { if (rnd() < L.blunder) { const pool = sane.filter((x) => x.v > table[0].v - 380).slice(1); if (pool.length) { const c = pool[(rnd() * pool.length) | 0]; best = c.m; score = c.v; } } else if (L.noise) { const c = sane.map((x) => ({ ...x, n: x.v + (rnd() - 0.5) * 2 * L.noise })).sort((x, y) => y.n - x.n)[0]; best = c.m; score = c.v; } }
  if (!wins && L.blind && rnd() < L.blind * (inCheck(s, s.turn) ? 0.6 : 1)) { const c = all.map((m) => ({ m, n: go(m, (same) => (same ? 1 : -1) * evaluate(s)) + (rnd() - 0.5) * 160 })).sort((x, y) => y.n - x.n)[0].m, x = table.find((q) => q.m === c); best = c; score = Math.max(-2000, x?.v ?? score); }
  return { move: best, score, depth, ms: performance.now() - t0, gap };
}
// ---- 한 차례의 결정: 물건을 쓸지, 무엇을 둘지, 덤을 넘길지
export interface Plan { /** 쓸 물건의 자리(없으면 -1) */ slot: number; at: number; /** 둘 수(없으면 null). 물건도 수도 없으면 종을 누른다 */ move: Move | null; score: number; gap: number; ms: number }
/** 이만큼은 이득이어야 쓴다(폰=100). 나중에 쓸 때의 값어치 */
const KEEP: Record<number, number> = { [HOURGLASS]: 110, [HAMMER]: 60, [MATCH]: 0, [ICE]: 80, [NEEDLE]: 35, [LIQUOR]: 70, [MIRROR]: 40, [FEATHER]: 30 }, WORTH: Record<number, number> = { [HOURGLASS]: 170, [HAMMER]: 70, [MATCH]: 60, [ICE]: 110, [NEEDLE]: 95, [LIQUOR]: 100, [MIRROR]: 70, [FEATHER]: 60 };
/** spent 는 이번 차례에 이미 생각한 시간(ms). 한 차례를 통틀어 L.ms 를 넘지 않는다 */
export function decide(s: State, L: Level, rnd: () => number = Math.random, spent = 0): Plan {
  const t0 = performance.now(), i = s.turn > 0 ? 0 : 1, left = () => Math.max(20, L.ms - spent - (performance.now() - t0)), F = fateMove(s), done = (p: Partial<Plan>): Plan => ({ slot: -1, at: -1, move: null, score: 0, gap: 9999, ...p, ms: performance.now() - t0 });
  if (F) return done({ move: F, score: think(s, { depth: 2, blunder: 0, noise: 0, ms: Math.min(200, left()) }).score });
  const D = Math.max(2, Math.min(3, L.depth)), quick = (q: State, d: number, ms: number) => think(q, { depth: d, blunder: 0, noise: 0, ms }, () => 0.5);
  const lit = s.used > 0 && s.last[i] === MATCH, eye: Level = lit ? { ...L, depth: L.depth + 1, blunder: 0, blind: 0, noise: L.noise * 0.3 } : L; // 불빛으로 비춰 본 차례에는 한 수 더 깊이, 실수 없이 본다
  if (s.bag[i].length && s.used < PER_TURN && rnd() < (L.wit ?? 1)) {
    const cap = L.ms * 0.55, room = () => cap - spent - (performance.now() - t0); let best = { slot: -1, at: -1, gain: 25, score: 0 };
    if (room() > 40) { const base = quick(s, D, Math.min(room() * 0.35, left())); if (base.score < 20000) {
      const seen = new Set<number>(); for (let slot = 0; slot < s.bag[i].length; slot++) { const kind = s.bag[i][slot], k = real(s, kind); if (!k || seen.has(kind) || room() < 20) continue; seen.add(kind); const T = targets(s, slot), keep = KEEP[kind === MIRROR ? MIRROR : k]; if (!T.length) continue;
        const offer = (at: number, score: number, gain: number) => { if (gain > best.gain) best = { slot, at, gain, score }; };
        if (k === MATCH) { if (!s.moved && (base.gap < 14 || base.score < -120) && base.score > -20000) offer(-1, base.score, 40); continue; }
        if (aimOf(k) === 'thing') { for (const at of T) offer(at, base.score, WORTH[s.bag[1 - i][at]] - KEEP[FEATHER] - 20 * (s.bag[1 - i][at] === MIRROR ? 1 : 0)); continue; }
        let l = T.map((at) => ({ at, q: use(s, slot, at)!.state, v: 0 })); if (l.length > 2) { for (const c of l) { if (room() < 10) break; c.v = quick(c.q, 1, 25).score; } l.sort((a, b) => b.v - a.v); l = l.slice(0, 3); }
        for (const c of l) { if (room() < 10) break; const v = quick(c.q, base.depth, Math.max(15, Math.min(room() * 0.5, left()))); if (v.depth >= base.depth) offer(c.at, v.score, v.score - base.score - keep); } } } }
    if (best.slot >= 0) return done({ slot: best.slot, at: best.at, score: best.score });
  }
  const t = think(s, { ...eye, ms: Math.max(20, left()) }, rnd);
  if (s.moved) { const q: State = { ...s }; endTurn(q); q.ep = -1; if (moves(q).length && -quick(q, D, Math.min(120, left())).score > t.score + 15) return done({ score: t.score }); }
  return done({ move: t.move, score: t.score, gap: t.gap });
}
