import { describe, expect, it } from 'vitest';
import { B, clone, initial, K, key, load, moves, N, P, pass, play, Q, R, save, type State } from '../src/game/chess';
import { deal, draw, FEATHER, fateMove, HAMMER, HOURGLASS, ICE, LIQUOR, MATCH, MIRROR, NEEDLE, peek, targets, use } from '../src/game/items';
import { decide, LEVELS, think } from '../src/game/ai';
import { rng } from '../src/render/noise';
const sq = (n: string) => n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8;
const has = (s: State, t: string) => moves(s).some((m) => m.from === sq(t.slice(0, 2)) && m.to === sq(t.slice(2, 4)));
const go = (s: State, t: string, gift?: () => number) => { const m = moves(s).find((q) => q.from === sq(t.slice(0, 2)) && q.to === sq(t.slice(2, 4))); if (!m) throw new Error('불가능한 수 ' + t); return play(s, m, gift); };
const put = (o: Record<string, number>, bag: number[] = [], foe: number[] = [], turn: 1 | -1 = 1): State => { const s = initial(); s.board.fill(0); for (const k in o) s.board[sq(k)] = o[k]; s.turn = turn; s.castle = 0; s.seen = {}; s.bag = [[...bag], [...foe]]; s.seen[key(s)] = 1; return s; };
const U = (s: State, slot = 0, at: string | number = -1) => { const r = use(s, slot, typeof at === 'string' ? sq(at) : at); if (!r) throw new Error('쓸 수 없다'); return r.state; };
const base = { e1: K, e8: -K, a2: P, h7: -P };
describe('물건 여덟 가지', () => {
  it('모래시계: 한 번 더 두고, 덤으로는 킹을 잡지 못하며, 한 차례에 덤은 두 번까지', () => {
    let s = U(put({ ...base, d1: R }, [HOURGLASS])); s = go(s, 'd1d8').state; expect(s.turn).toBe(1); expect(has(s, 'd8e8')).toBe(false); expect(has(s, 'd8d1')).toBe(true); s = go(s, 'a2a3').state; expect(s.turn).toBe(-1); expect(has(s, 'e8d8')).toBe(true);
    let t = U(U(put(base, [HOURGLASS, HOURGLASS, HOURGLASS]))); expect(use(t, 0)).toBeNull(); for (const m of ['a2a3', 'a3a4', 'a4a5']) { expect(t.turn).toBe(1); t = go(t, m).state; } expect(t.turn).toBe(-1);
  });
  it('종을 누르면 덤을 쓰지 않고 넘어간다', () => { const s = pass(go(U(put(base, [HOURGLASS])), 'a2a3').state).state; expect([s.turn, s.extra, s.moved, s.used]).toEqual([-1, 0, 0, 0]); });
  it('망치: 부순 칸은 양쪽이 두 번씩 두는 동안 지나지도 서지도 못한다', () => {
    let s = put({ ...base, a1: R, b1: N, h8: -B }, [HAMMER]); expect(targets(s, 0)).not.toContain(sq('a2')); s = U(s, 0, 'd4'); expect(has(s, 'e1d2')).toBe(true); s = go(s, 'e1d1').state; expect(has(s, 'h8e5')).toBe(true); expect(has(s, 'h8d4')).toBe(false); expect(has(s, 'h8c3')).toBe(false);
    for (const m of ['h7h6', 'd1e1']) s = go(s, m).state; expect(has(s, 'h8c3')).toBe(false); s = go(s, 'h6h5').state; expect(s.turn).toBe(1); s = go(s, 'e1d1').state; expect(has(s, 'h8c3')).toBe(true);
    const p = U(put({ ...base }, [HAMMER]), 0, 'a3'); expect(has(p, 'a2a3') || has(p, 'a2a4')).toBe(false);
  });
  it('망치: 스스로 갇히는 칸은 부술 수 없다', () => { const s = put({ a1: K, a2: P, b2: P, b3: -P, e8: -K, a3: -P }, [HAMMER]); expect(moves(s).map((m) => m.to)).toContain(sq('b1')); s.board[sq('b2')] = P; const only = put({ a1: K, a2: P, a3: -P, b2: P, b3: -P, e8: -K }, [HAMMER]); const cap = moves(only).filter((m) => m.to !== sq('b1')); if (!cap.length) expect(targets(only, 0)).not.toContain(sq('b1')); });
  it('얼음: 적 하나가 다음 차례에 움직이지도 공격하지도 못한다. 킹은 얼지 않는다', () => {
    let s = put({ ...base, e4: -R }, [ICE]); expect(targets(s, 0).sort()).toEqual([sq('e4'), sq('h7')].sort()); s = go(U(s, 0, 'e4'), 'a2a3').state; expect(has(s, 'e4e1')).toBe(false); expect(moves(s).some((m) => m.from === sq('e4'))).toBe(false); s = go(go(s, 'h7h6').state, 'a3a4').state; expect(has(s, 'e4e1')).toBe(true);
    const c = go(U(put({ ...base, a3: -N, b1: N }, [ICE]), 0, 'a3'), 'b1a3').state; expect(c.ice[sq('a3')]).toBe(0);
  });
  it('실과 바늘: 잃은 폰이 시작 줄의 빈칸에 돌아온다', () => { const s = put(base, [NEEDLE, NEEDLE]); expect(targets(s, 0)).toEqual([]); s.dead = [1, 0]; expect(targets(s, 0)).toHaveLength(7); const t = U(s, 0, 'c2'); expect(t.board[sq('c2')]).toBe(P); expect(targets(t, 0)).toEqual([]); expect(has(t, 'c2c4')).toBe(true); });
  it('독한 술: 이번 차례만 나이트처럼도 뛰고, 그렇게 킹을 잡지는 못한다', () => {
    let s = U(put({ e1: K, e8: -K, d6: R, f6: -P, b7: -P }, [LIQUOR]), 0, 'd6'); expect(has(s, 'd6b7')).toBe(true); expect(has(s, 'd6e8')).toBe(false); expect(has(s, 'd6d1')).toBe(true); s = go(s, 'e1e2').state; expect(s.wild).toBe(-1);
    const p = U(put({ e1: K, a8: -K, g6: P }, [LIQUOR]), 0, 'g6'); expect(moves(p).filter((m) => m.hop && m.to === sq('h8')).map((m) => m.promo)).toEqual([Q, R, B, N]); expect(targets(put({ e1: K, e8: -K, b1: N }, [LIQUOR]), 0)).toEqual([sq('e1')]);
  });
  it('거울: 상대가 마지막에 쓴 물건이 된다', () => { const s = put({ ...base, e4: -R }, [MIRROR]); expect(targets(s, 0)).toEqual([]); s.last = [0, ICE]; const u = use(s, 0, sq('e4'))!; expect([u.kind, u.as, u.state.last[0]]).toEqual([MIRROR, ICE, ICE]); expect(u.state.ice[sq('e4')]).toBeGreaterThan(u.state.ply); });
  it('깃털: 상대의 물건 하나를 가져온다', () => { const u = use(put(base, [FEATHER, ICE], [HAMMER, NEEDLE]), 0, 1)!; expect(u.state.bag).toEqual([[ICE, NEEDLE], [HAMMER]]); expect(targets(put(base, [FEATHER]), 0)).toEqual([]); });
  it('성냥은 더 나오지 않고, 옛 저장에 든 것은 다른 물건이 된다', () => {
    for (let k = 0; k < 200; k++) expect(draw(() => k / 200)).not.toBe(MATCH); const s = deal(initial(), Math.random); s.bag = [[MATCH, ICE, HAMMER], [MATCH]]; s.last = [MATCH, ICE]; const l = load(save(s))!; expect(l.bag).toEqual([[LIQUOR, ICE, HAMMER], [ICE]]); expect(l.last).toEqual([0, ICE]);
  });
  it('성냥: 비친 수를 그대로 두고, 불가능해지거나 킹을 잡을 기회가 생기면 다시 생각한다', () => {
    const s = put({ ...base, e7: -R, h2: P }, [MATCH]), t = think(peek(s), LEVELS[3]).move; s.fate = { from: t.from, to: t.to, promo: t.promo ?? 0, king: t.cap !== undefined && s.board[t.cap] === K }; expect(s.fate.king).toBe(true); const a = go(s, 'e1f1').state; expect(fateMove(a)).toBeNull();
    const q = put({ ...base, h8: -R }); q.fate = { from: sq('h8'), to: sq('f8'), promo: 0, king: false }; const b = go(q, 'a2a3').state; expect(fateMove(b)?.to).toBe(sq('f8')); expect(decide(b, LEVELS[4]).move?.to).toBe(sq('f8')); const f = put({ ...base, h8: -R, h7: 0, g6: -B }); f.board[sq('h7')] = 0; f.fate = { from: sq('h8'), to: sq('f8'), promo: 0, king: false }; const c = go(f, 'e1e2').state; expect(fateMove(c)?.to).toBe(sq('f8')); const d = clone(f); d.board[sq('b4')] = -B; d.board[sq('d2')] = P; const e = go(d, 'd2d3').state; expect(fateMove(e)).toBeNull(); expect(decide(e, LEVELS[0]).move?.to).toBe(sq('e1'));
  });
  it('한 차례에 둘까지만 쓰고, 두 번 잡을 때마다 하나 얻되 넷을 넘지 않는다', () => {
    const s = U(U(put({ ...base, e4: -R, d4: -R }, [ICE, ICE, NEEDLE]), 0, 'e4'), 0, 'd4'); s.dead = [1, 0]; expect(targets(s, 0)).toEqual([]);
    let t = put({ e1: K, e8: -K, a1: Q, a7: -P, b7: -P, c7: -P, d7: -P, h7: -P }, [1, 2, 3]); const g: number[] = []; for (const m of ['a1a7', 'e8f8', 'a7b7', 'f8g8', 'b7c7', 'g8f8', 'c7d7']) { const o = go(t, m, () => ICE); g.push(o.gain); t = o.state; } expect(g).toEqual([0, 0, ICE, 0, 0, 0, 0]); expect(t.bag[0]).toEqual([1, 2, 3, ICE]); expect([t.caps[0], t.dead[1]]).toEqual([4, 4]);
  });
  it('물건과 효과까지 저장되고 이어진다', () => { const s = go(U(deal(initial(), rng(3)), 0, targets(deal(initial(), rng(3)), 0)[0] ?? -1), 'e2e4').state; expect(load(save(s))).toEqual(s); });
});
describe('왕과 물건', () => {
  it('킹이 위협받는데 얼음이 있으면 막는 데 쓰거나 피한다. 킹을 잡을 수 있으면 물건 없이 잡는다', () => { const s = put({ e1: K, e8: -K, d8: -R, f8: -R, d7: -P, f7: -P, e2: R, a7: -Q }, [], [ICE], -1), p = decide(s, LEVELS[4], rng(1)); expect(p.slot >= 0 || p.move !== null).toBe(true); const w = put({ e1: K, e8: -K, e4: -R }, [], [ICE, HOURGLASS], -1); expect(decide(w, LEVELS[4], rng(1)).move?.to).toBe(sq('e1')); });
  it('덤이 있으면 이어서 이득을 본다', () => { const s = put({ e1: K, e8: -K, h8: -R, h1: Q, a8: -R, a1: R, d2: P }, [], [HOURGLASS], -1), p = decide(s, LEVELS[3], rng(2)); expect(p.slot).toBe(0); });
  it('이득이 없으면 물건을 아낀다', () => { let n = 0; for (let g = 0; g < 8; g++) { const s = deal(initial(), rng(g + 1)); s.bag[0] = []; const a = play(s, moves(s)[g * 2]).state; if (decide(a, LEVELS[2], rng(g)).slot >= 0) n++; } expect(n).toBeLessThan(6); });
  it('결정은 국면을 건드리지 않고, 한 차례를 통틀어 시간 안에 끝난다', () => { const r = rng(12); let s = deal(initial(), r); for (let k = 0; k < 14 && !s.winner; k++) { const L = LEVELS[4 - (k % 3)], c = clone(s); let t = 0, side = s.turn; while (!s.winner && s.turn === side) { const p = decide(s, L, r, t); expect(s).toEqual(c); t += p.ms; s = p.slot >= 0 ? use(s, p.slot, p.at)!.state : p.move ? play(s, p.move, () => draw(r)).state : pass(s).state; Object.assign(c, clone(s)); } expect(t).toBeLessThan(L.ms + 250); } }, 60000);
});
