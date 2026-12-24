import { B, FOREVER, GALE, K, LAP, me01, N, omen, P, PIERCE, plain, Q, R, RETURN, RIME, RUIN, SB, SN, SOUL, soulOf, SR, sqOf, THRUST, key, type State } from './chess';
/** 산을 오르는 한 번의 런. 내 군대, 잃은 기물, 체스판이 변한 산길, 들르는 곳. 화면을 모른다 */
export interface Unit { t: number; m: number }
export type Kind = 'duel' | 'elite' | 'summit' | 'forge' | 'altar' | 'fire' | 'stranger';
export interface Node { sq: number; kind: Kind; /** 대국이면 왕의 규칙, 대장간이면 새길 것 */ x: number }
export type Loot = { kind: 'piece'; t: number } | { kind: 'mark'; m: number } | { kind: 'back' };
export interface Run {
  seed: number; /** 뽑기를 한 횟수. 새로 고쳐도 같은 것이 나온다 */ rolls: number; army: Unit[]; lost: Unit[]; nodes: Node[]; /** 내 킹이 선 칸 */ at: number; /** 몇 번째 대국인가 */ stage: number;
  phase: 'fight' | 'loot' | 'road'; loot: Loot[]; /** 고를 수 있는 보상의 수 */ picks: number; /** 눈보라가 덮은 줄(이 줄까지) */ storm: number; /** 지금 칸에서 할 일을 했는가 */ done: boolean; fight: Node;
}
export const isFight = (k: Kind) => k === 'duel' || k === 'elite' || k === 'summit';
export const FIGHTS = 5, MAX = 15, ROW = [0, 2, 4, 6, 7];
const f = (q: number) => q & 7, r = (q: number) => q >> 3;
/** 씨앗과 횟수로 정해지는 난수 0..1 */
export function roll(run: { seed: number; rolls: number }) { let a = (Math.imul(run.seed ^ 0x5bf03635, 0x9e3779b1) + Math.imul(++run.rolls, 0x6d2b79f5)) | 0; a = Math.imul(a ^ (a >>> 15), 1 | a); a = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a; return ((a ^ (a >>> 14)) >>> 0) / 4294967296; }
const pick = <T>(run: Run, l: T[]) => l[Math.min(l.length - 1, Math.floor(roll(run) * l.length))];
const shuffle = <T>(run: Run, l: T[]) => { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(roll(run) * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
export const START: Unit[] = [R, B, N, P, P, P, P].map((t) => ({ t, m: 0 }));
export function begin(seed: number): Run {
  const run: Run = { seed, rolls: 0, army: START.map((u) => ({ ...u })), lost: [], nodes: [], at: 0, stage: 0, phase: 'fight', loot: [], picks: 0, storm: -2, done: true, fight: { sq: 0, kind: 'duel', x: GALE } };
  // 길: 줄마다 나란한 세 칸. 가운데가 한 칸씩만 흔들려서 어느 칸에서든 다음 줄로 이어진다
  let c = roll(run) < 0.5 ? 3 : 4; run.at = c; run.fight.sq = c; run.nodes.push(run.fight);
  for (let row = 1; row < 8; row++) {
    if (row === 7) { run.nodes.push({ sq: sqOf(c, 7), kind: 'summit', x: GALE | RUIN }); break; }
    if (row > 1) c = Math.max(2, Math.min(5, c + Math.floor(roll(run) * 3) - 1)); const cols = [c - 1, c, c + 1];
    if (ROW.includes(row)) { const e = Math.floor(roll(run) * 3), g = roll(run) < 0.5; cols.forEach((x, i) => run.nodes.push({ sq: sqOf(x, row), kind: i === e ? 'elite' : 'duel', x: (i % 2 ? g : !g) ? GALE : RUIN })); }
    else { const k = shuffle<Kind>(run, ['forge', 'altar', 'fire', 'stranger']); cols.forEach((x, i) => run.nodes.push({ sq: sqOf(x, row), kind: k[i], x: k[i] === 'forge' ? pick(run, [PIERCE, RIME, THRUST, RETURN]) : 0 })); }
  }
  return run;
}
export const nodeAt = (run: Run, sq: number) => run.nodes.find((n) => n.sq === sq);
/** 킹이 갈 수 있는 칸: 앞의 세 칸, 그리고 눈보라가 발밑까지 오지 않았을 때 옆의 들르는 곳 */
export function steps(run: Run): Node[] {
  if (run.phase !== 'road') return []; const x = f(run.at), y = r(run.at), summit = y === 6; // 정상으로는 어느 칸에서든 이어진다
  return run.nodes.filter((n) => (r(n.sq) === y + 1 && (summit || Math.abs(f(n.sq) - x) <= 1)) || (r(n.sq) === y && Math.abs(f(n.sq) - x) === 1 && !isFight(n.kind) && !isFight(nodeAt(run, run.at)!.kind) && y - run.storm > 1));
}
export function walk(run: Run, to: number): Node {
  const n = steps(run).find((q) => q.sq === to); if (!n) throw new Error('갈 수 없는 칸'); if (r(to) > r(run.at)) run.storm = Math.max(run.storm, -2); run.storm++; run.at = to; run.done = !usable(run, n);
  if (isFight(n.kind)) { run.stage++; run.fight = n; run.phase = 'fight'; run.done = true; } return n;
}
/** 들른 곳에서 할 수 있는 일이 있는가 */
export const usable = (run: Run, n: Node) => (n.kind === 'forge' ? forgeable(run, n.x).length > 0 : n.kind === 'altar' ? offerings(run).length > 0 : n.kind === 'fire' ? run.lost.length > 0 && run.army.length < MAX : n.kind === 'stranger' ? run.army.length > 0 : false);
// ---- 능력을 새길 수 있는 기물(군대의 번호)
export const canMark = (u: Unit, m: number) => !(u.m & m) && (m === PIERCE ? u.t === B || u.t === R || u.t === Q || !!(u.m & (SB | SR)) : m === THRUST ? u.t === P : true);
export const forgeable = (run: Run, m: number) => run.army.flatMap((u, i) => (canMark(u, m) ? [i] : []));
export function engrave(run: Run, i: number, m: number) { if (!canMark(run.army[i], m)) throw new Error('새길 수 없다'); run.army[i].m |= m; }
// ---- 제단: 바친 기물의 움직임이 다른 기물에게 깃든다
const moves = (u: Unit) => soulOf(u.t) | (u.m & SOUL);
export const heirs = (run: Run, i: number) => { const s = moves(run.army[i]); return run.army.flatMap((u, k) => (k !== i && s & ~moves(u) ? [k] : [])); };
export const offerings = (run: Run) => run.army.flatMap((u, i) => (moves(u) && heirs(run, i).length ? [i] : []));
/** 바친 뒤 물려받은 기물의 번호 */
export function sacrifice(run: Run, i: number, to: number) { if (!heirs(run, i).includes(to)) throw new Error('바칠 수 없다'); const s = moves(run.army[i]), h = run.army[to]; h.m |= s & ~soulOf(h.t); run.army.splice(i, 1); return run.army.indexOf(h); }
// ---- 모닥불과 나그네
export function rescue(run: Run, i: number) { const u = run.lost.splice(i, 1)[0]; run.army.push(u); return u; }
const SWAP: Record<number, number[]> = { [P]: [N, B, N, B, N, B, R], [N]: [B, B, B, R, R, R, Q], [B]: [N, N, N, R, R, R, Q], [R]: [Q, Q, B, N], [Q]: [R] };
/** 다른 기물로 바뀐다. 새긴 것 가운데 새 기물이 쓸 수 있는 것은 남는다 */
export function swap(run: Run, i: number) { const u = run.army[i], t = pick(run, SWAP[u.t]); let m = u.m & (RETURN | RIME); const s = u.m & SOUL & ~soulOf(t); m |= s; if (u.m & PIERCE && canMark({ t, m }, PIERCE)) m |= PIERCE; return (run.army[i] = { t, m }); }
// ---- 대국의 시작과 끝
/** 왕의 군대. 뒤로 갈수록, 강적일수록 크다 */
export function foes(run: Run): Unit[] {
  const i = run.stage, hard = run.fight.kind === 'elite', T = [[R, B], [R, B, N], [R, B, N, N], [Q, R, B], [Q, R, B, N]][i], n = [4, 4, 5, 5, 6][i], out: Unit[] = [...T, ...new Array(n).fill(P)].map((t) => ({ t, m: 0 })), local = { seed: run.seed + i * 131, rolls: 0 } as Run;
  if (hard) out.push({ t: i > 1 ? R : B, m: 0 }); for (let k = 0; k < [0, 0, 0, 1, 1][i] + (hard ? 1 : 0); k++) { const m = pick(local, [SN, PIERCE, RIME]), l = out.filter((u) => u.t !== P && u.t !== Q && !u.m && (m !== SN || u.t !== N) && canMark(u, m)); if (l.length) pick(local, l).m |= m; }
  return out;
}
export const level = (run: Run) => Math.min(4, [0, 1, 1, 2, 2][run.stage] + (run.fight.kind === 'elite' ? 1 : 0));
/** 군대를 첫 두 줄에 세운다. side 가 -1 이면 위아래를 뒤집는다 */
export function place(army: Unit[]): { sq: number; u: Unit | null }[] {
  const out: { sq: number; u: Unit | null }[] = [{ sq: 4, u: null }], used = new Set([4]), WANT: Record<number, number[]> = { [Q]: [3], [R]: [3, 2, 0, 7], [B]: [5, 2], [N]: [6, 1] }, set = (sq: number, u: Unit) => { used.add(sq); out.push({ sq, u }); };
  for (const u of [...army].filter((q) => q.t !== P).sort((a, b) => b.t - a.t)) set([...WANT[u.t], 3, 5, 2, 6, 1, 7, 0, 11, 12, 10, 13, 9, 14, 8, 15].find((q) => !used.has(q))!, u);
  const cover = [4, ...out.filter((q) => q.u && q.u.t >= B && q.sq < 8).sort((a, b) => b.u!.t - a.u!.t).map((q) => q.sq)].map((q) => q + 8); // 폰은 킹과 줄을 타는 기물 앞을 먼저 막는다. 열린 줄에서 룩끼리 마주 보면 첫 수에 판이 끝난다
  for (const u of army.filter((q) => q.t === P)) set([...cover, 11, 12, 10, 13, 9, 14, 8, 15, 3, 5, 2, 6, 1, 7, 0].find((q) => !used.has(q))!, u); return out;
}
export function battle(run: Run): State {
  const s: State = { ...plain(), board: new Int8Array(64), turn: 1, castle: 0, ep: -1, seen: {}, ply: 0, quiet: 0, winner: 0 }; s.law = run.fight.x; s.seed = (run.seed + run.stage * 977) & 0xffff;
  for (const { sq, u } of place(run.army)) { s.board[sq] = u ? u.t : K; s.mark[sq] = u?.m ?? 0; } for (const { sq, u } of place(foes(run))) { s.board[sq ^ 56] = -(u ? u.t : K); s.mark[sq ^ 56] = u?.m ?? 0; }
  s.seen[key(s)] = 1; return s;
}
/** 이긴 판에서 살아남은 군대를 거둔다. 돌아옴이 새겨진 기물은 잃어도 돌아온다. 돌아온 번호를 알려 준다 */
export function reap(run: Run, s: State) {
  run.army = []; for (let q = 0; q < 64; q++) if (s.board[q] > 0 && s.board[q] !== K) run.army.push({ t: s.board[q], m: s.mark[q] });
  const back: Unit[] = []; for (const g of s.gone[me01(1)]) { const u = { t: g & 7, m: g >> 3 }; if (u.t === K) continue; if (u.m & RETURN && run.army.length < MAX) { run.army.push(u); back.push(u); } else run.lost.push(u); } return back;
}
/** 보상 셋: 새 기물, 새길 능력, 잃은 기물 되찾기(잃은 것이 없으면 새 기물 하나 더) */
export function spoils(run: Run) {
  const hard = run.fight.kind === 'elite', T = hard ? [R, R, B, N, Q] : [N, N, B, B, R], full = run.army.length >= MAX, a = pick(run, T); let b = pick(run, T); for (let k = 0; b === a && k < 8; k++) b = pick(run, T); if (b === a) b = a === N ? B : N;
  const M = shuffle(run, [PIERCE, RIME, THRUST, RETURN]).filter((m) => forgeable(run, m).length), l: Loot[] = []; if (!full) l.push({ kind: 'piece', t: a }); if (M.length) l.push({ kind: 'mark', m: M[0] }); if (!full) l.push(run.lost.length ? { kind: 'back' } : { kind: 'piece', t: b }); if (full && M[1]) l.push({ kind: 'mark', m: M[1] });
  run.loot = l; run.picks = Math.min(l.length, hard ? 2 : 1); run.phase = l.length ? 'loot' : 'road'; run.done = true;
}
/** 보상 하나를 집었다. 능력과 되찾기는 고른 기물의 번호를 함께 받는다 */
export function take(run: Run, i: number, who = -1) {
  const l = run.loot[i]; if (l.kind === 'piece') run.army.push({ t: l.t, m: 0 }); else if (l.kind === 'mark') engrave(run, who, l.m); else rescue(run, who);
  run.loot.splice(i, 1); run.picks--; run.loot = run.loot.filter((q) => (q.kind === 'back' ? run.lost.length > 0 : q.kind === 'mark' ? forgeable(run, q.m).length > 0 : true) && (q.kind === 'mark' || run.army.length < MAX)); if (run.picks <= 0 || !run.loot.length) { run.phase = 'road'; run.loot = []; run.picks = 0; }
}
export const save = (run: Run) => JSON.parse(JSON.stringify(run)) as Run;
export function valid(o: unknown): o is Run { const q = o as Run; return !!q && typeof q.seed === 'number' && typeof q.rolls === 'number' && Array.isArray(q.army) && Array.isArray(q.lost) && Array.isArray(q.nodes) && q.nodes.length > 10 && Array.isArray(q.loot) && ['fight', 'loot', 'road'].includes(q.phase) && q.stage >= 0 && q.stage < FIGHTS && !!q.fight && !!nodeAt(q, q.at) && [...q.army, ...q.lost].every((u) => u.t >= P && u.t <= Q && u.m >= 0 && u.m < 128); }
export { FOREVER, LAP, omen, SN, SR };
