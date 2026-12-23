import { describe, expect, it } from 'vitest';
import { applyFast, attacked, B, clone, inCheck, initial, K, kingSq, key, load, moves, N, P, play, Q, R, save, sqOf, STALE, weakest, type Move, type State } from '../src/game/chess';
import { LEVELS, think } from '../src/game/ai';
import { rng } from '../src/render/noise';
const sq = (n: string) => n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8;
const mv = (s: State, t: string, promo?: number) => { const m = moves(s).find((q) => q.from === sq(t.slice(0, 2)) && q.to === sq(t.slice(2, 4)) && (!promo || q.promo === promo)); if (!m) throw new Error('불가능한 수 ' + t); return m; };
const line = (s: State, l: string) => l.split(' ').reduce((a, t) => play(a, mv(a, t)).state, s);
const put = (o: Record<string, number>, turn: 1 | -1 = 1, castle = 0): State => { const s = initial(); s.board.fill(0); for (const k in o) s.board[sq(k)] = o[k]; s.turn = turn; s.castle = castle; s.seen = {}; s.seen[key(s)] = 1; return s; };
const fen = (t: string): State => { const [b, c, ca, ep] = t.split(' '), s = initial(); s.board.fill(0); b.split('/').forEach((row, i) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += +ch; else { const p = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1; s.board[sqOf(f++, 7 - i)] = ch === ch.toUpperCase() ? p : -p; } } }); s.turn = c === 'w' ? 1 : -1; s.castle = [...'KQkq'].reduce((a, q, i) => a | (ca.includes(q) ? 1 << i : 0), 0); s.ep = ep === '-' ? -1 : sq(ep); s.seen = {}; return s; };
/** 정식 체스 합법수(자기 킹을 내주지 않는 수)만 세면 공개된 perft 값과 같아야 한다 */
const perft = (s: State, d: number): number => { let n = 0; for (const m of moves(s)) { const c: State = { ...s, board: s.board.slice() }; const me = c.turn; applyFast(c, m); if (c.winner || attacked(c.board, kingSq(c.board, me), c.turn)) continue; n += d === 1 ? 1 : perft(c, d - 1); } return n; };
describe('이동은 정식 체스와 같다', () => {
  it('첫 국면 perft', () => { expect([1, 2, 3, 4].map((d) => perft(initial(), d))).toEqual([20, 400, 8902, 197281]); });
  it('캐슬링, 앙파상, 승격이 얽힌 국면 perft', () => {
    expect([1, 2, 3].map((d) => perft(fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'), d))).toEqual([48, 2039, 97862]);
    expect([1, 2, 3, 4].map((d) => perft(fen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'), d))).toEqual([14, 191, 2812, 43238]);
    expect([1, 2, 3].map((d) => perft(fen('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -'), d))).toEqual([44, 1486, 62379]);
  });
  it('캐슬링은 룩도 옮기고 권리를 잃는다', () => { const s = line(initial(), 'e2e4 e7e5 g1f3 g8f6 f1c4 f8c5 e1g1'); expect([s.board[6], s.board[5], s.board[7], s.castle]).toEqual([K, R, 0, 12]); });
  it('앙파상은 바로 다음 수에만', () => { const s = line(initial(), 'e2e4 a7a6 e4e5 d7d5'), o = play(s, mv(s, 'e5d6')); expect(o.captured).toBe(-P); expect(o.state.board[sq('d5')]).toBe(0); expect(() => mv(line(s, 'a2a3 a6a5'), 'e5d6')).toThrow(); });
  it('승격은 네 가지', () => { const s = put({ a7: P, e1: K, e8: -K }); expect(moves(s).filter((m) => m.promo).map((m) => m.promo)).toEqual([Q, R, B, N]); expect(play(s, mv(s, 'a7a8', N)).state.board[sq('a8')]).toBe(N); });
});
describe('이 게임만의 승패', () => {
  it('체크를 무시할 수 있고, 킹을 실제로 잡아야 이긴다', () => { const s = put({ e1: K, a2: P, e8: -K, e4: -R }); expect(inCheck(s, 1)).toBe(true); const a = play(s, mv(s, 'a2a3')); expect(a.state.winner).toBe(0); const b = play(a.state, mv(a.state, 'e4e1')); expect(b.state.winner).toBe(-1); expect(b.captured).toBe(K); expect(moves(b.state)).toEqual([]); });
  it('둘 수가 없으면 그쪽이 진다', () => { const t = put({ a3: P, a4: -P, e1: K }), o = play(t, mv(t, 'e1e2')); expect(o.stuck).toBe(true); expect(o.state.winner).toBe(1); });
  it('반복이 아니어도 오래 아무 일이 없으면 보드가 무너진다', () => { const s = put({ a1: K, b1: R, h8: -K, g8: -R }); s.quiet = STALE - 1; const o = play(s, mv(s, 'b1b2')); expect(o.falls.map((f) => f.piece)).toEqual([R, -R]); expect(o.state.quiet).toBe(0); });
  it('세 번 반복되면 양쪽의 가장 약한 기물이 떨어지고 계속된다', () => { let s = initial(), falls = 0; for (const t of 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'.split(' ')) { const o = play(s, mv(s, t)); s = o.state; falls += o.falls.length; if (o.falls.length) expect(o.falls.map((f) => f.piece)).toEqual([P, -P]); } expect(falls).toBe(2); expect(s.winner).toBe(0); expect(Object.keys(s.seen).length).toBe(1); });
  it('킹만 남은 쪽은 반복되면 킹이 떨어져 진다', () => { expect(weakest(put({ e1: K, a2: P, a1: R }).board, 1)).toBe(sq('a2')); let s = put({ a1: K, h1: R, e8: -K }); for (const t of 'h1h2 e8e7 h2h1 e7e8 h1h2 e8e7 h2h1 e7e8'.split(' ')) s = play(s, mv(s, t)).state; expect(s.winner).toBe(1); });
  it('저장했다가 그대로 이어진다. 망가진 저장은 버린다', () => { const s = line(initial(), 'e2e4 e7e5 g1f3'); expect(load(save(s))).toEqual(s); expect(load('{"x":1}')).toBeNull(); expect(load(null)).toBeNull(); });
});
describe('상대', () => {
  it('킹을 잡을 수 있으면 반드시 잡는다', () => { const R0 = rng(4); for (const L of LEVELS) for (let i = 0; i < 6; i++) { const s = put({ e1: K, d2: P, a5: Q, e8: -K, h4: -Q, a8: -R, f2: 0 }, -1), m = think(s, L, R0).move; expect(m.to, JSON.stringify(m)).toBe(sq('e1')); } });
  it('탐색이 국면을 원래대로 돌려놓고 시간 안에 끝난다', () => { const s = fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R b KQkq -'), c = clone(s); for (const L of LEVELS) { const r = think(s, L); expect(s).toEqual(c); expect(r.ms).toBeLessThan(L.ms + 200); expect(moves(s).some((m) => m.from === r.move.from && m.to === r.move.to)).toBe(true); } });
  it('AI끼리 100판을 끝까지 둔다', () => {
    const rnd = rng(77); let plies = 0, w = 0; const L = { depth: 1, blunder: 0.1, noise: 40, ms: 400 };
    for (let g = 0; g < 100; g++) { let s = initial(), n = 0; while (!s.winner) { const m: Move = think(s, L, rnd).move; const o = play(s, m); for (const side of [1, -1] as const) if (!o.state.winner) expect(kingSq(o.state.board, side)).toBeGreaterThanOrEqual(0); s = o.state; if (++n > 1500) throw new Error('끝나지 않는 판'); } plies += n; if (s.winner > 0) w++; }
    console.log(`100판: 평균 ${(plies / 100).toFixed(0)}수, 밝은 쪽 ${w}승`);
  }, 60000);
});
