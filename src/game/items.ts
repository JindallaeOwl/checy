import { BAG, clone, endTurn, K, me01, moves, N, P, type Side, type State } from './chess';
/** 탁자 위의 물건. 화면을 모른다. 성냥은 이제 나오지 않는다(KINDS 에서 뺐다). 불을 긋는 동작은 다른 데 쓸 수 있게 남겨 둔다 */
export const HOURGLASS = 1, HAMMER = 2, MATCH = 3, ICE = 4, NEEDLE = 5, LIQUOR = 6, MIRROR = 7, FEATHER = 8, KINDS = [1, 2, 4, 5, 6, 7, 8];
export const PER_TURN = 2, MAX_EXTRA = 2;
/** 대상이 무엇인가: 없음, 보드의 칸, 상대의 물건(자리 번호) */
export type Aim = 'none' | 'square' | 'thing';
export const aimOf = (k: number): Aim => (k === HAMMER || k === ICE || k === NEEDLE || k === LIQUOR ? 'square' : k === FEATHER ? 'thing' : 'none');
/** 거울은 상대가 마지막에 쓴 물건이 된다 */
export const real = (s: State, k: number) => (k === MIRROR ? s.last[1 - me01(s.turn)] : k);
/** 쓸 수 있는 대상들. 대상이 없는 물건은 [-1]. 빈 배열이면 지금은 쓸 수 없다 */
export function targets(s: State, slot: number): number[] {
  const i = me01(s.turn), k = s.bag[i][slot] === undefined ? 0 : real(s, s.bag[i][slot]), b = s.board, me = s.turn, out: number[] = []; if (!k || s.winner || s.used >= PER_TURN) return out;
  switch (k) {
    case HOURGLASS: return s.extra + s.moved < MAX_EXTRA ? [-1] : out;
    case MATCH: return s.fate || s.turn < 0 && s.moved ? out : [-1];
    case FEATHER: return s.bag[1 - i].map((_, q) => q);
    case HAMMER: for (let q = 0; q < 64; q++) if (!b[q] && s.hole[q] <= s.ply) { s.hole[q] = s.ply + 4; const ok = moves(s).length > 0; s.hole[q] = 0; if (ok) out.push(q); } return out; // 스스로 갇히는 칸은 부술 수 없다
    case ICE: for (let q = 0; q < 64; q++) if (b[q] * me < 0 && b[q] * me !== -K && s.ice[q] <= s.ply) out.push(q); return out;
    case NEEDLE: if (s.dead[i] > 0) for (let f = 0; f < 8; f++) { const q = f + (me > 0 ? 8 : 48); if (!b[q] && s.hole[q] <= s.ply) out.push(q); } return out;
    case LIQUOR: for (let q = 0; q < 64; q++) if (b[q] * me > 0 && b[q] * me !== N && s.ice[q] <= s.ply && s.wild < 0) { s.wild = q; if (moves(s).some((m) => m.from === q && m.hop)) out.push(q); s.wild = -1; } return out;
  } return out;
}
export interface Used { state: State; /** 쓴 물건 */ kind: number; /** 실제로 일어난 일(거울이면 베낀 물건) */ as: number; /** 훔친 물건 */ got: number }
/** 물건을 쓴다. 되지 않는 대상이면 null */
export function use(s0: State, slot: number, at = -1): Used | null {
  if (!targets(s0, slot).includes(at)) return null; const s = clone(s0), i = me01(s.turn), kind = s.bag[i][slot], as = real(s, kind); let got = 0; s.bag[i].splice(slot, 1); s.used++; s.last[i] = as;
  switch (as) { case HOURGLASS: s.extra++; break; case HAMMER: s.hole[at] = s.ply + 4; break; case ICE: s.ice[at] = s.ply + 2; break; case NEEDLE: { s.board[at] = s.turn * P; s.dead[i]--; const g = s.gone[i].findIndex((q) => (q & 7) === P); if (g >= 0) s.mark[at] = s.gone[i].splice(g, 1)[0] >> 3; break; } case LIQUOR: s.wild = at; break; case FEATHER: got = s.bag[1 - i].splice(at, 1)[0]; if (s.bag[i].length < BAG) s.bag[i].push(got); break; }
  return { state: s, kind, as, got };
}
export const draw = (rnd: () => number) => KINDS[Math.min(KINDS.length - 1, (rnd() * KINDS.length) | 0)];
/** 판을 시작할 때 양쪽에 서로 다른 물건 둘씩 */
export function deal(s: State, rnd: () => number, n = 2) { for (const i of [0, 1] as const) { s.bag[i] = []; while (s.bag[i].length < n) { const k = draw(rnd); if (!s.bag[i].includes(k) && !(k === MIRROR && !s.bag[i].length)) s.bag[i].push(k); } } return s; }
/** 불빛에 비친 수를 아직 그대로 둘 수 있는가. 킹을 잡을 기회가 새로 생겼으면 다시 생각한다 */
export function fateMove(s: State) { if (!s.fate) return null; const l = moves(s), F = s.fate, m = l.find((q) => q.from === F.from && q.to === F.to && (q.promo ?? 0) === F.promo); if (!m) return null; const takes = (q: typeof m) => q.cap !== undefined && Math.abs(s.board[q.cap]) === K; return takes(m) || (!F.king && !l.some(takes)) ? m : null; }
/** 플레이어가 두지 않고 왕의 차례가 된 국면(성냥불로 비춰 볼 때) */
export function peek(s0: State): State { const s = clone(s0); endTurn(s); s.fate = null; return s; }
export type { Side };
