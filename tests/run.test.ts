import { expect, it } from 'vitest';
import { B, clone, doom, endTurn, FOREVER, GALE, inCheck, K, LAP, load, moves, N, omen, P, PIERCE, plain, play, Q, R, RETURN, RIME, RUIN, save, SB, SN, SR, sqOf, THRUST, type State } from '../src/game/chess';
import { think } from '../src/game/ai'; import { rng } from '../src/render/noise'; import { use, NEEDLE } from '../src/game/items';
import * as U from '../src/game/run';
const at = (n: string) => sqOf(n.charCodeAt(0) - 97, +n[1] - 1);
const set = (men: Record<string, number | [number, number]>, more: Partial<State> = {}): State => { const s: State = { ...plain(), board: new Int8Array(64), turn: 1, castle: 0, ep: -1, seen: {}, ply: 0, quiet: 0, winner: 0, ...more }; for (const [k, v] of Object.entries(men)) { const [p, m] = Array.isArray(v) ? v : [v, 0]; s.board[at(k)] = p; s.mark[at(k)] = m; } return s; };
const to = (s: State, a: string) => [...new Set(moves(s).filter((m) => m.from === at(a)).map((m) => m.to))].sort((x, y) => x - y), go = (s: State, a: string, z: string) => play(s, moves(s).find((m) => m.from === at(a) && m.to === at(z))!);
const KK = { a1: K, h8: -K };

it('꿰뚫음: 아군 하나만 지나가고, 그 칸에는 서지 못하고, 둘은 못 지난다', () => {
  const s = set({ ...KK, d4: [R, PIERCE], d5: P, d7: -P, d2: P, d1: P }); const l = to(s, 'd4'); expect(l).toContain(at('d6')); expect(l).toContain(at('d7')); expect(l).not.toContain(at('d8')); expect(l).not.toContain(at('d5')); expect(l).toContain(at('d3')); expect(l).not.toContain(at('d1'));
  expect(to(set({ ...KK, d4: [B, PIERCE], e5: P }), 'd4')).toContain(at('f6')); expect(to(set({ ...KK, d4: [N, PIERCE] }), 'd4').length).toBe(8);
});
it('깃든 움직임: 룩이 나이트로도 비숍으로도 가고, 같은 칸을 두 번 내지 않는다', () => {
  const s = set({ ...KK, d4: [R, SN] }); expect(to(s, 'd4').length).toBe(14 + 8); const q = set({ ...KK, d4: [R, SB] }), k = set({ ...KK, d4: Q }); expect(to(q, 'd4')).toEqual(to(k, 'd4')); expect(moves(q).length).toBe(moves(k).length);
  const p = set({ ...KK, d7: [P, SN] }); expect(moves(p).filter((m) => m.from === at('d7') && m.promo).length).toBe(4 * (1 + 2)); // 앞 한 칸과 b8, f8
  const c = set({ h1: K, d4: -K, b3: [R, SN] }); expect(inCheck(c, -1)).toBe(true); expect(inCheck(set({ h1: K, d4: -K, b2: [R, SN] }), -1)).toBe(false);
});
it('찌르기: 폰이 바로 앞의 적을 잡는다', () => { const s = set({ ...KK, d4: [P, THRUST], d5: -N }); expect(to(s, 'd4')).toEqual([at('d5')]); const o = go(s, 'd4', 'd5'); expect(o.captured).toBe(-N); expect(o.state.mark[at('d5')]).toBe(THRUST); expect(to(set({ ...KK, d4: P, d5: -N }), 'd4')).toEqual([]); });
it('서리: 잡으면 둘레의 적만 얼고 킹은 얼지 않는다', () => {
  const s = set({ a1: K, d4: [R, RIME], d7: -P, e8: -N, c8: -K, e7: -B, c6: P, h7: -P }), o = go(s, 'd4', 'd7').state; expect(moves(o).filter((m) => m.from === at('e8') || m.from === at('e7'))).toEqual([]); expect(moves(o).some((m) => m.from === at('c8'))).toBe(true); expect(moves(o).some((m) => m.from === at('h7'))).toBe(true); endTurn(o); endTurn(o); expect(moves(o).some((m) => m.from === at('e8'))).toBe(true);
});
it('눈보라: 한 바퀴 앞서 알리고, 그 줄의 기물이 양쪽 다 한 번씩 못 움직인다', () => {
  for (let seed = 0; seed < 30; seed++) { const rows = [1, 2, 3, 4, 5, 6].map((k) => doom(GALE, seed, k * LAP).gale); rows.forEach((x, i) => { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(7); if (i) expect(x).not.toBe(rows[i - 1]); }); }
  const w = doom(GALE, 5, LAP).gale, c = (f: string) => f + (w + 1), s = set({ [`a${w === 1 ? 8 : 1}`]: K, [`h${w === 6 ? 1 : 8}`]: -K, [c('c')]: R, [c('f')]: -R }, { law: GALE, seed: 5, ply: LAP - 1, turn: -1 }); expect(omen(s)).toEqual({ gale: w, ruin: [], left: 1 });
  endTurn(s); expect(s.turn).toBe(1); expect(moves(s).some((m) => m.from === at(c('c')))).toBe(false); endTurn(s); expect(moves(s).some((m) => m.from === at(c('f')))).toBe(false); endTurn(s); expect(moves(s).some((m) => m.from === at(c('c')))).toBe(true);
});
it('무너짐: 바깥 칸부터 네 칸씩, 선 기물은 떨어지고 킹이 선 칸은 버틴다', () => {
  const s = set({ a1: [R, RIME], h1: K, d8: -K, a8: -N, d4: -P }, { law: RUIN, ply: LAP - 1, turn: -1 }), o = go(s, 'd4', 'd3'); expect(o.sunk.map((x) => x.sq).sort((a, b) => a - b)).toEqual([at('a1'), at('a8')]); expect(o.state.gone[0]).toEqual([R | (RIME << 3)]); expect(o.state.hole[at('a1')]).toBe(FOREVER); expect(o.state.hole[at('h1')]).toBe(0); expect(o.state.hole[at('h8')]).toBe(FOREVER); expect(s.board[at('a1')]).toBe(R);
  const all = new Set(Array.from({ length: 12 }, (_, k) => doom(RUIN, 0, (k + 1) * LAP).ruin).flat()); expect(all.size).toBe(32); for (const q of all) expect([0, 1, 6, 7]).toContain(q & 7); expect(doom(GALE | RUIN, 3, LAP).ruin).toEqual([]); expect(doom(GALE | RUIN, 3, LAP * 2).ruin.length).toBe(8);
});
it('두 칸 나간 폰이 땅과 함께 떨어지면 앙파상도 사라진다', () => { const q = set({ e1: K, e8: -K, a2: P, b4: -P }, { law: RUIN, ply: LAP * 2 - 1, turn: 1 }), o = go(q, 'a2', 'a4'); expect(o.sunk.map((x) => x.sq)).toEqual([at('a4')]); expect(o.state.ep).toBe(-1); expect(moves(o.state).some((m) => m.cap !== undefined)).toBe(false); });
it('잃은 기물이 적히고 꿰매면 지워진다. 저장했다 열어도 같다', () => {
  let s = set({ ...KK, d4: [P, THRUST], e5: -P, b2: P }, { turn: -1, bag: [[NEEDLE], []] }); s = go(s, 'e5', 'd4').state; expect(s.gone[0]).toEqual([P | (THRUST << 3)]); const z = load(save(s))!; expect(z).toEqual(s); const u = use(s, 0, at('c2'))!.state; expect(u.gone[0]).toEqual([]); expect(u.mark[at('c2')]).toBe(THRUST);
});
it('생각하고 나면 국면이 그대로다(되돌리기 검사)', () => {
  const r = rng(5); for (let g = 0; g < 14; g++) { const run = U.begin(g * 31 + 1); run.stage = g % 5; run.fight = { sq: run.at, kind: g % 2 ? 'elite' : 'duel', x: [GALE, RUIN, GALE | RUIN][g % 3] }; run.army = [{ t: R, m: SN | RIME }, { t: B, m: PIERCE | RIME }, { t: P, m: SB | THRUST }, { t: N, m: SR }, { t: P, m: 0 }]; let s = U.battle(run);
    for (let k = 0; k < 16 && !s.winner; k++) { const a = clone(s), t = think(s, { depth: 3, blunder: 0, noise: 20, ms: 90 }, r); expect(s).toEqual(a); expect(moves(s)).toContainEqual(t.move); s = play(s, t.move).state; } }
}, 60000);
it('탐색이 규칙을 내다본다: 다음 차례에 무너질 칸의 룩을 옮긴다', () => { const s = set({ a1: R, e1: K, e8: -K, d7: -P, d2: P }, { law: RUIN, ply: LAP - 2 }), t = think(s, { depth: 3, blunder: 0, noise: 0, ms: 800 }, () => 0.5); expect(t.move.from).toBe(at('a1')); });

// ---- 산길
it('어느 씨앗이든 길이 이어지고 다섯 판을 거쳐 정상에 닿는다', () => {
  for (let seed = 1; seed < 400; seed++) { const run = U.begin(seed), r = rng(seed); let fights = 1; expect(U.nodeAt(run, run.at)).toBe(run.fight);
    for (let k = 0; k < 40 && run.fight.kind !== 'summit'; k++) { run.phase = 'road'; const l = U.steps(run); expect(l.length).toBeGreaterThan(0); for (const n of l) expect(Math.abs((n.sq & 7) - (run.at & 7)) <= 1 || n.kind === 'summit').toBe(true); const n = U.walk(run, l[Math.floor(r() * l.length)].sq); if (U.isFight(n.kind)) fights++; expect(run.at >> 3).toBeGreaterThan(run.storm); expect(U.valid(U.save(run))).toBe(true); }
    expect(fights).toBe(5); expect(run.stage).toBe(4); }
});
it('옆으로 돌면 눈보라가 한 줄 다가오고, 발밑까지 오면 더는 돌 수 없다', () => { let seen = 0; for (let seed = 1; seed < 60; seed++) { const run = U.begin(seed); run.phase = 'road'; U.walk(run, U.steps(run)[0].sq); const side = U.steps(run).filter((n) => n.sq >> 3 === 1); expect(side.length).toBeGreaterThan(0); U.walk(run, side[0].sq); expect(run.storm).toBe(0); expect(U.steps(run).filter((n) => n.sq >> 3 === 1)).toEqual([]); seen++; } expect(seen).toBe(59); });
it('군대가 겹치지 않게 서고 킹은 e1', () => { const r = rng(3); for (let i = 0; i < 300; i++) { const a = Array.from({ length: Math.floor(r() * 16) }, () => ({ t: 1 + Math.floor(r() * 5), m: 0 })), p = U.place(a); expect(p.length).toBe(a.length + 1); expect(new Set(p.map((q) => q.sq)).size).toBe(p.length); for (const q of p) expect(q.sq).toBeLessThan(16); expect(p[0]).toEqual({ sq: 4, u: null }); } for (const st of [0, 1, 2, 3, 4]) for (const kind of ['duel', 'elite'] as const) { const run = U.begin(9); run.stage = st; run.fight = { sq: 0, kind, x: 1 }; expect(U.foes(run).length).toBeLessThanOrEqual(15); expect(U.foes(run)).toEqual(U.foes(run)); } });
it('살아남은 기물은 승격과 새김까지 이어지고, 돌아옴이 새겨진 기물은 돌아온다', () => { const run = U.begin(1), s = set({ e1: K, c8: [Q, THRUST], d4: [N, SB] }, { gone: [[R | (RETURN << 3), P], [Q]] }), b = U.reap(run, s); expect(run.army).toEqual([{ t: N, m: SB }, { t: Q, m: THRUST }, { t: R, m: RETURN }]); expect(run.lost).toEqual([{ t: P, m: 0 }]); expect(b.length).toBe(1); });
it('제단: 바친 기물의 움직임이 깃들고, 얻을 것이 없으면 고를 수 없다', () => {
  const run = U.begin(1); run.army = [{ t: R, m: 0 }, { t: B, m: 0 }, { t: Q, m: 0 }, { t: P, m: 0 }, { t: N, m: 0 }]; expect(U.offerings(run)).toEqual([0, 1, 2, 4]); expect(U.heirs(run, 1)).toEqual([0, 3, 4]); expect(U.heirs(run, 4)).toEqual([0, 1, 2, 3]); const i = U.sacrifice(run, 1, 0); expect(run.army.length).toBe(4); expect(run.army[i]).toEqual({ t: R, m: SB }); const j = U.sacrifice(run, i, run.army.findIndex((u) => u.t === N)); expect(run.army[j]).toEqual({ t: N, m: SR | SB }); expect(() => U.sacrifice(run, run.army.findIndex((u) => u.t === P), 0)).toThrow();
});
it('보상: 셋을 내놓고 하나(강적은 둘)를 집으면 길로 나선다. 새로 고쳐도 같은 보상이다', () => {
  for (let seed = 1; seed < 200; seed++) { const run = U.begin(seed); run.army = [{ t: R, m: 0 }, { t: P, m: 0 }]; run.lost = seed % 2 ? [{ t: B, m: RIME }, { t: P, m: 0 }] : []; if (seed % 3 === 0) run.fight.kind = 'elite'; const again = U.save(run); U.spoils(run); U.spoils(again); expect(again).toEqual(run); expect(run.loot.length).toBe(3); expect(run.loot.some((l) => l.kind === 'back')).toBe(!!(seed % 2)); const n = run.army.length + run.lost.length; let k = 0;
    while (run.phase === 'loot') { const i = seed % run.loot.length, l = run.loot[i]; U.take(run, i, l.kind === 'mark' ? U.forgeable(run, l.m)[0] : 0); k++; expect(k).toBeLessThan(4); } expect(k).toBe(seed % 3 ? 1 : 2); expect(run.army.length + run.lost.length).toBeGreaterThanOrEqual(n); }
  const full = U.begin(4); full.army = new Array(15).fill(0).map(() => ({ t: P, m: 0 })); full.lost = [{ t: N, m: 0 }]; U.spoils(full); expect(full.loot.every((l) => l.kind === 'mark')).toBe(true);
});
it('나그네: 다른 기물로 바뀌고 쓸 수 없는 새김만 사라진다', () => { const run = U.begin(77); for (let i = 0; i < 200; i++) { run.army = [{ t: 1 + (i % 5), m: RIME | PIERCE }]; const t = run.army[0].t, u = U.swap(run, 0); expect(u.t).not.toBe(t); expect(u.m & RIME).toBe(RIME); if (u.t === N) expect(u.m & PIERCE).toBe(0); } });
