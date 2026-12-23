/** 규칙. 화면을 전혀 모른다. 칸 = 파일 + 8*랭크 (랭크 0 = 플레이어 쪽). 양수 = 플레이어(밝음), 음수 = 왕(어두움). */
export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export type Side = 1 | -1;
export interface Move { from: number; to: number; /** 잡히는 기물이 있는 칸(앙파상은 to 와 다르다) */ cap?: number; promo?: number; castle?: { from: number; to: number }; double?: boolean }
export interface State {
  board: Int8Array; turn: Side; /** 비트: 1 내 킹쪽, 2 내 퀸쪽, 4 상대 킹쪽, 8 상대 퀸쪽 */ castle: number; ep: number;
  /** 국면이 나온 횟수 */ seen: Record<string, number>; ply: number; /** 잡기나 폰 이동 없이 흐른 수 */ quiet: number; winner: Side | 0;
}
export const VALUE = [0, 1, 3, 3.2, 5, 9, 100];
export const file = (s: number) => s & 7, rank = (s: number) => s >> 3, sqOf = (f: number, r: number) => f + r * 8;
const BACK = [R, N, B, Q, K, B, N, R];
export function initial(): State {
  const board = new Int8Array(64); for (let f = 0; f < 8; f++) { board[f] = BACK[f]; board[8 + f] = P; board[48 + f] = -P; board[56 + f] = -BACK[f]; }
  const s: State = { board, turn: 1, castle: 15, ep: -1, seen: {}, ply: 0, quiet: 0, winner: 0 }; s.seen[key(s)] = 1; return s;
}
export const clone = (s: State): State => ({ ...s, board: s.board.slice(), seen: { ...s.seen } });
export const key = (s: State) => { let k = ''; for (const p of s.board) k += String.fromCharCode(77 + p); const epReal = s.ep >= 0 && [-1, 1].some((d) => { const f = file(s.ep) + d, r = rank(s.ep) - s.turn; return f >= 0 && f < 8 && s.board[sqOf(f, r)] === s.turn * P; }); return k + (s.turn > 0 ? 'w' : 'b') + s.castle + ':' + (epReal ? s.ep : '-'); };
const DN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], DB = [[1, 1], [1, -1], [-1, -1], [-1, 1]], DR = [[1, 0], [0, -1], [-1, 0], [0, 1]], DQ = [...DB, ...DR];
export function attacked(b: Int8Array, s: number, by: Side): boolean {
  const f = file(s), r = rank(s), at = (x: number, y: number) => (x < 0 || x > 7 || y < 0 || y > 7 ? 0 : b[x + y * 8] * by);
  if (at(f - 1, r - by) === P || at(f + 1, r - by) === P) return true;
  for (const [x, y] of DN) if (at(f + x, r + y) === N) return true;
  for (const [x, y] of DQ) if (at(f + x, r + y) === K) return true;
  for (let d = 0; d < 8; d++) { const [x, y] = DQ[d], slide = d < 4 ? B : R; for (let k = 1; k < 8; k++) { const X = f + x * k, Y = r + y * k; if (X < 0 || X > 7 || Y < 0 || Y > 7) break; const q = b[X + Y * 8]; if (!q) continue; if (q * by === slide || q * by === Q) return true; break; } }
  return false;
}
export const kingSq = (b: Int8Array, side: Side) => b.indexOf(side * K);
export const inCheck = (s: State, side: Side) => { const k = kingSq(s.board, side); return k >= 0 && attacked(s.board, k, -side as Side); };
/** 둘 수 있는 모든 수. 체크를 무시하는 수도 포함한다(킹은 실제로 잡혀야 진다). */
export function moves(s: State, capsOnly = false): Move[] {
  const out: Move[] = []; if (s.winner) return out; const { board: b, turn: me } = s;
  for (let from = 0; from < 64; from++) {
    const p = b[from] * me; if (p <= 0) continue; const f = file(from), r = rank(from);
    if (p === P) {
      const last = me > 0 ? 7 : 0, push = (m: Move) => { if (rank(m.to) === last) for (const q of [Q, R, B, N]) out.push({ ...m, promo: q }); else out.push(m); }, r1 = r + me; if (r1 < 0 || r1 > 7) continue;
      const one = sqOf(f, r1); if (!b[one] && (!capsOnly || r1 === last)) { push({ from, to: one }); const two = sqOf(f, r + 2 * me); if (r === (me > 0 ? 1 : 6) && !b[two]) out.push({ from, to: two, double: true }); }
      for (const d of [-1, 1]) { const x = f + d; if (x < 0 || x > 7) continue; const t = sqOf(x, r1); if (b[t] * me < 0) push({ from, to: t, cap: t }); else if (t === s.ep) out.push({ from, to: t, cap: sqOf(x, r) }); }
      continue;
    }
    const D = p === N ? DN : p === B ? DB : p === R ? DR : DQ, far = p === N || p === K ? 1 : 7;
    for (const [x, y] of D) for (let k = 1; k <= far; k++) { const X = f + x * k, Y = r + y * k; if (X < 0 || X > 7 || Y < 0 || Y > 7) break; const t = X + Y * 8, q = b[t] * me; if (q > 0) break; if (q < 0) { out.push({ from, to: t, cap: t }); break; } if (!capsOnly) out.push({ from, to: t }); }
    if (p === K && !capsOnly) { const h = me > 0 ? 0 : 56, foe = -me as Side, ks = me > 0 ? 1 : 4, qs = ks * 2;
      if (from === h + 4 && s.castle & (ks | qs) && !attacked(b, from, foe)) {
        if (s.castle & ks && b[h + 7] * me === R && !b[h + 5] && !b[h + 6] && !attacked(b, h + 5, foe) && !attacked(b, h + 6, foe)) out.push({ from, to: h + 6, castle: { from: h + 7, to: h + 5 } });
        if (s.castle & qs && b[h] * me === R && !b[h + 1] && !b[h + 2] && !b[h + 3] && !attacked(b, h + 3, foe) && !attacked(b, h + 2, foe)) out.push({ from, to: h + 2, castle: { from: h, to: h + 3 } });
      } }
  }
  return out;
}
const RIGHTS: Record<number, number> = { 0: 2, 4: 3, 7: 1, 56: 8, 60: 12, 63: 4 };
/** 보드만 바꾸는 빠른 적용(탐색용). 되돌릴 수 있게 잡힌 기물을 돌려준다. */
export function applyFast(s: State, m: Move) {
  const b = s.board, p = b[m.from], got = m.cap === undefined ? 0 : b[m.cap]; if (m.cap !== undefined) b[m.cap] = 0; b[m.from] = 0; b[m.to] = m.promo ? m.promo * s.turn : p;
  if (m.castle) { b[m.castle.to] = b[m.castle.from]; b[m.castle.from] = 0; }
  s.castle &= ~((RIGHTS[m.from] ?? 0) | (RIGHTS[m.to] ?? 0)); s.ep = m.double ? (m.from + m.to) >> 1 : -1; if (Math.abs(got) === K) s.winner = s.turn; s.turn = -s.turn as Side; s.ply++; return got;
}
/** 반복이 아니어도 이만큼 아무 일이 없으면 보드가 무너진다. 끝나지 않는 판을 막는다 */
export const STALE = 60;
export type Fall = { sq: number; piece: number };
export interface Outcome { state: State; captured: number; check: boolean; /** 세 번째 반복으로 보드가 무너질 때 떨어지는 기물 */ falls: Fall[]; /** 둘 수가 없어 진 쪽 */ stuck: boolean }
/** 한 수를 정식으로 적용하고 승패, 반복, 막힘을 판정한다 */
export function play(s0: State, m: Move): Outcome {
  const s = clone(s0), pawn = Math.abs(s0.board[m.from]) === P, captured = applyFast(s, m), falls: Fall[] = []; let stuck = false;
  s.quiet = captured || pawn ? 0 : s.quiet + 1;
  if (!s.winner) {
    const k = key(s); s.seen[k] = (s.seen[k] ?? 0) + 1;
    if (s.seen[k] >= 3 || s.quiet >= STALE) { // 양쪽의 가장 약한 기물부터. 킹만 남았으면 킹이 떨어진다
      const lost: Side[] = [];
      for (const side of [1, -1] as Side[]) { const w = weakest(s.board, side); if (w >= 0) { falls.push({ sq: w, piece: s.board[w] }); if (Math.abs(s.board[w]) === K) lost.push(side); s.board[w] = 0; s.castle &= ~(RIGHTS[w] ?? 0); } }
      if (lost.length) s.winner = lost.length === 2 ? s.turn : (-lost[0] as Side); // 둘 다 킹뿐이면 반복을 완성한 쪽이 진다
      s.seen = {}; s.ep = -1; s.quiet = 0; if (!s.winner) s.seen[key(s)] = 1;
    }
    if (!s.winner && !moves(s).length) { s.winner = -s.turn as Side; stuck = true; }
  }
  return { state: s, captured, check: !s.winner && inCheck(s, s.turn), falls, stuck };
}
/** 가장 약한 기물. 값이 같으면 덜 나아간 쪽 */
export function weakest(b: Int8Array, side: Side) { let w = -1, v = 1e9; for (let i = 0; i < 64; i++) { const p = b[i] * side; if (p <= 0) continue; const adv = side > 0 ? rank(i) : 7 - rank(i), q = VALUE[p] * 100 + adv; if (q < v) { v = q; w = i; } } return w; }
export const save = (s: State) => JSON.stringify({ ...s, board: [...s.board] });
export function load(t: string | null): State | null { try { const o = JSON.parse(t!); if (o?.board?.length !== 64 || Math.abs(o.turn) !== 1 || !o.seen || typeof o.quiet !== 'number') return null; const s: State = { ...o, board: Int8Array.from(o.board) }; return s.winner || kingSq(s.board, 1) < 0 || kingSq(s.board, -1) < 0 || !moves(s).length ? null : s; } catch { return null; } }
