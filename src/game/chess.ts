/** 규칙. 화면을 전혀 모른다. 칸 = 파일 + 8*랭크 (랭크 0 = 플레이어 쪽). 양수 = 플레이어(밝음), 음수 = 왕(어두움). */
export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export type Side = 1 | -1;
export interface Move { from: number; to: number; /** 잡히는 기물이 있는 칸(앙파상은 to 와 다르다) */ cap?: number; promo?: number; castle?: { from: number; to: number }; double?: boolean; /** 술기운으로 뛰는 수 */ hop?: boolean }
export interface State {
  board: Int8Array; turn: Side; /** 비트: 1 내 킹쪽, 2 내 퀸쪽, 4 상대 킹쪽, 8 상대 퀸쪽 */ castle: number; ep: number;
  /** 국면이 나온 횟수 */ seen: Record<string, number>; ply: number; /** 잡기나 폰 이동 없이 흐른 수 */ quiet: number; winner: Side | 0;
  // ---- 탁자 위의 물건이 만드는 변수. [0] 은 플레이어, [1] 은 왕
  /** 이 ply 가 되면 구멍이 메워진다 */ hole: Int16Array; /** 이 ply 가 되면 얼음이 녹는다 */ ice: Int16Array; /** 이번 차례에 나이트처럼도 뛰는 기물의 칸 */ wild: number;
  /** 이번 차례에 더 둘 수 있는 덤 */ extra: number; /** 이번 차례에 둔 수 */ moved: number; /** 이번 차례에 쓴 물건 */ used: number;
  bag: [number[], number[]]; /** 잃은 폰 */ dead: [number, number]; /** 잡은 기물 */ caps: [number, number]; /** 마지막으로 쓴 물건 */ last: [number, number]; /** 불빛에 비친 왕의 다음 수 */ fate: { from: number; to: number; promo: number; king: boolean } | null;
  // ---- 산길에서 얻은 것
  /** 칸에 선 기물에 새겨진 것(아래 비트) */ mark: Int8Array; /** 이번 판에 왕이 건 규칙(비트) */ law: number; /** 규칙이 어느 칸을 고를지 정하는 씨앗 */ seed: number; /** 이 판에서 잃은 기물. t | mark << 3 */ gone: [number[], number[]];
}
/** 새긴 능력: 아군 하나를 뚫고 지나감, 잡으면 둘레의 적이 얼어붙음, 폰이 바로 앞의 적도 잡음, 잡혀도 다음 판에 돌아옴. 그 위로는 깃든 움직임 */
export const PIERCE = 1, RIME = 2, THRUST = 4, RETURN = 8, SN = 16, SB = 32, SR = 64, SOUL = SN | SB | SR;
/** 왕의 규칙: 눈보라가 한 줄을 얼림, 양옆 칸이 바깥부터 무너짐 */
export const GALE = 1, RUIN = 2, LAP = 6;
export const soulOf = (t: number) => (t === N ? SN : t === B ? SB : t === R ? SR : t === Q ? SB | SR : 0);
/** ply 에 벌어질 일. 여섯 번 둘 때마다(양쪽이 세 번씩) 한 번이고, 늘 내 차례가 시작될 때다 */
export function doom(law: number, seed: number, ply: number): { gale: number; ruin: number[] } {
  const k = ply > 0 && ply % LAP === 0 ? ply / LAP : 0; if (!k || !law) return NONE; const g = law === (GALE | RUIN) ? (k % 2 ? k >> 1 : -1) : k - 1, u = law === (GALE | RUIN) ? (k % 2 ? -1 : (k >> 1) - 1) : k - 1; // 둘 다 걸렸으면 번갈아 온다
  let gale = -1; if (law & GALE && g >= 0) { const row = (n: number) => { let a = Math.imul(seed + n * 7919, 0x9e3779b1); a ^= a >>> 15; a = Math.imul(a, 0x85ebca6b); a ^= a >>> 13; return (a >>> 0) % 6; }; let r = row(0); for (let n = 1; n <= g; n++) r = (r + 1 + (row(n) % 5)) % 6; gale = r + 1; } // 가운데 여섯 줄 가운데 하나. 같은 줄이 이어지지 않는다
  const ruin: number[] = []; if (law & RUIN && u >= 0 && u < 4) { const f = u >> 1; for (const r of [(u & 1) * 2, (u & 1) * 2 + 1]) ruin.push(sqOf(f, r), sqOf(7 - f, r), sqOf(f, 7 - r), sqOf(7 - f, 7 - r)); } // 한 번에 여덟 칸. a, h 줄이 다 무너지면 b, g 줄
  return { gale, ruin };
}
const NONE = { gale: -1, ruin: [] as number[] };
/** 다음에 벌어질 일과 그때까지 남은 ply. 한 바퀴 앞서 알려 준다 */
export const omen = (s: State) => { if (!s.law || s.winner) return null; const at = (Math.floor(s.ply / LAP) + 1) * LAP, d = doom(s.law, s.seed, at); return d.gale < 0 && !d.ruin.length ? null : { ...d, left: at - s.ply }; };
export const me01 = (side: Side): 0 | 1 => (side > 0 ? 0 : 1);
export const plain = (): Pick<State, 'hole' | 'ice' | 'wild' | 'extra' | 'moved' | 'used' | 'bag' | 'dead' | 'caps' | 'last' | 'fate' | 'mark' | 'law' | 'seed' | 'gone'> => ({ mark: new Int8Array(64), law: 0, seed: 0, gone: [[], []], hole: new Int16Array(64), ice: new Int16Array(64), wild: -1, extra: 0, moved: 0, used: 0, bag: [[], []], dead: [0, 0], caps: [0, 0], last: [0, 0], fate: null });
export const VALUE = [0, 1, 3, 3.2, 5, 9, 100];
export const file = (s: number) => s & 7, rank = (s: number) => s >> 3, sqOf = (f: number, r: number) => f + r * 8;
const BACK = [R, N, B, Q, K, B, N, R];
export function initial(): State {
  const board = new Int8Array(64); for (let f = 0; f < 8; f++) { board[f] = BACK[f]; board[8 + f] = P; board[48 + f] = -P; board[56 + f] = -BACK[f]; }
  const s: State = { board, turn: 1, castle: 15, ep: -1, seen: {}, ply: 0, quiet: 0, winner: 0, ...plain() }; s.seen[key(s)] = 1; return s;
}
export const clone = (s: State): State => ({ ...s, mark: s.mark.slice(), gone: [[...s.gone[0]], [...s.gone[1]]], board: s.board.slice(), seen: { ...s.seen }, hole: s.hole.slice(), ice: s.ice.slice(), bag: [[...s.bag[0]], [...s.bag[1]]], dead: [...s.dead], caps: [...s.caps], last: [...s.last], fate: s.fate && { ...s.fate } });
export const key = (s: State) => { let k = ''; for (const p of s.board) k += String.fromCharCode(77 + p); const epReal = s.ep >= 0 && [-1, 1].some((d) => { const f = file(s.ep) + d, r = rank(s.ep) - s.turn; return f >= 0 && f < 8 && s.board[sqOf(f, r)] === s.turn * P; }); let t = ''; for (let i = 0; i < 64; i++) { if (s.hole[i] > s.ply) t += 'h' + i; if (s.ice[i] > s.ply) t += 'i' + i; if (s.mark[i]) t += 'm' + i + ',' + s.mark[i]; } return k + (s.turn > 0 ? 'w' : 'b') + s.castle + ':' + (epReal ? s.ep : '-') + t; };
const DN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], DB = [[1, 1], [1, -1], [-1, -1], [-1, 1]], DR = [[1, 0], [0, -1], [-1, 0], [0, 1]], DQ = [...DB, ...DR];
/** 얼어붙은 기물은 공격하지 못하고, 구멍은 시선은 막지 않아도 길은 막는다 */
export function attacked(b: Int8Array, s: number, by: Side, S?: State): boolean {
  const f = file(s), r = rank(s), at = (x: number, y: number) => (x < 0 || x > 7 || y < 0 || y > 7 || (S && S.ice[x + y * 8] > S.ply) ? 0 : b[x + y * 8] * by);
  if (at(f - 1, r - by) === P || at(f + 1, r - by) === P) return true;
  for (const [x, y] of DN) if (at(f + x, r + y) === N) return true;
  for (const [x, y] of DQ) if (at(f + x, r + y) === K) return true;
  for (let d = 0; d < 8; d++) { const [x, y] = DQ[d], slide = d < 4 ? B : R; for (let k = 1; k < 8; k++) { const X = f + x * k, Y = r + y * k; if (X < 0 || X > 7 || Y < 0 || Y > 7) break; const q = b[X + Y * 8]; if (S && S.hole[X + Y * 8] > S.ply) break; if (!q) continue; if (S && S.ice[X + Y * 8] > S.ply) break; if (q * by === slide || q * by === Q) return true; break; } }
  if (S) for (let i = 0; i < 64; i++) if (S.mark[i] & (SOUL | PIERCE | THRUST) && b[i] * by > 0 && S.ice[i] <= S.ply && rune(S, i, by).some((m) => m.to === s)) return true;
  return false;
}
export const kingSq = (b: Int8Array, side: Side) => b.indexOf(side * K);
export const inCheck = (s: State, side: Side) => { const k = kingSq(s.board, side); return k >= 0 && attacked(s.board, k, -side as Side, s); };
/** 새겨진 능력으로만 닿는 자리. 제 움직임으로도 닿는 곳이 섞일 수 있으니 부르는 쪽에서 거른다 */
function rune(s: State, from: number, me: Side): { to: number; hit: boolean }[] {
  const b = s.board, k = s.mark[from], p = b[from] * me, f = file(from), r = rank(from), out: { to: number; hit: boolean }[] = [], add = (D: number[][], far: number, pass: boolean) => { for (const [x, y] of D) { let over = pass; for (let n = 1; n <= far; n++) { const X = f + x * n, Y = r + y * n; if (X < 0 || X > 7 || Y < 0 || Y > 7) break; const t = X + Y * 8, q = b[t] * me; if (s.hole[t] > s.ply) break; if (q > 0) { if (!over) break; over = false; continue; } out.push({ to: t, hit: q < 0 }); if (q < 0) break; } } };
  if (k & SN) add(DN, 1, false); if (k & SB) add(DB, 7, !!(k & PIERCE)); if (k & SR) add(DR, 7, !!(k & PIERCE));
  if (k & PIERCE && (p === B || p === Q)) add(DB, 7, true); if (k & PIERCE && (p === R || p === Q)) add(DR, 7, true);
  if (k & THRUST && p === P) { const t = from + 8 * me; if (t >= 0 && t < 64 && b[t] * me < 0) out.push({ to: t, hit: true }); }
  return out;
}
/** 둘 수 있는 모든 수. 체크를 무시하는 수도 포함한다(킹은 실제로 잡혀야 진다). */
export function moves(s: State, capsOnly = false): Move[] {
  const out: Move[] = []; if (s.winner) return out; const { board: b, turn: me, hole, ice, ply } = s, pit = (q: number) => hole[q] > ply;
  const hop = (from: number, f: number, r: number, p: number) => { for (const [x, y] of DN) { const X = f + x, Y = r + y; if (X < 0 || X > 7 || Y < 0 || Y > 7) continue; const t = X + Y * 8, q = b[t] * me; if (q > 0 || pit(t) || q === -K || (p === P && Y === (me > 0 ? 0 : 7)) || (capsOnly && !q)) continue; const m: Move = { from, to: t, hop: true, ...(q ? { cap: t } : {}) }; if (out.some((o) => o.from === from && o.to === t)) continue; if (p === P && Y === (me > 0 ? 7 : 0)) for (const g of [Q, R, B, N]) out.push({ ...m, promo: g }); else out.push(m); } };
  for (let from = 0; from < 64; from++) {
    const p = b[from] * me; if (p <= 0 || ice[from] > ply) continue; const f = file(from), r = rank(from);
    if (s.mark[from] & (SOUL | PIERCE | THRUST)) { const n0 = out.length; own(from, p, f, r); for (const m of rune(s, from, me)) { if (capsOnly && !m.hit && !(p === P && rank(m.to) === (me > 0 ? 7 : 0))) continue; let had = false; for (let i = n0; i < out.length; i++) if (out[i].to === m.to) had = true; if (had || (p === P && rank(m.to) === (me > 0 ? 0 : 7))) continue; const q: Move = { from, to: m.to, ...(m.hit ? { cap: m.to } : {}) }; if (p === P && rank(m.to) === (me > 0 ? 7 : 0)) for (const g of [Q, R, B, N]) out.push({ ...q, promo: g }); else out.push(q); } } else own(from, p, f, r);
  }
  if (s.moved) return out.filter((m) => m.cap === undefined || b[m.cap] * me !== -K); // 덤으로 두는 수는 킹을 잡지 못한다
  return out;
  function own(from: number, p: number, f: number, r: number) {
    if (p === P) {
      const last = me > 0 ? 7 : 0, push = (m: Move) => { if (rank(m.to) === last) for (const q of [Q, R, B, N]) out.push({ ...m, promo: q }); else out.push(m); }, r1 = r + me; if (from === s.wild) hop(from, f, r, p); if (r1 < 0 || r1 > 7) return;
      const one = sqOf(f, r1); if (!b[one] && !pit(one) && (!capsOnly || r1 === last)) { push({ from, to: one }); const two = sqOf(f, r + 2 * me); if (r === (me > 0 ? 1 : 6) && !b[two] && !pit(two)) out.push({ from, to: two, double: true }); }
      for (const d of [-1, 1]) { const x = f + d; if (x < 0 || x > 7) continue; const t = sqOf(x, r1); if (b[t] * me < 0) push({ from, to: t, cap: t }); else if (t === s.ep && !pit(t)) out.push({ from, to: t, cap: sqOf(x, r) }); }
      return;
    }
    const D = p === N ? DN : p === B ? DB : p === R ? DR : DQ, far = p === N || p === K ? 1 : 7;
    for (const [x, y] of D) for (let k = 1; k <= far; k++) { const X = f + x * k, Y = r + y * k; if (X < 0 || X > 7 || Y < 0 || Y > 7) break; const t = X + Y * 8, q = b[t] * me; if (q > 0 || pit(t)) break; if (q < 0) { out.push({ from, to: t, cap: t }); break; } if (!capsOnly) out.push({ from, to: t }); }
    if (from === s.wild && p !== N) hop(from, f, r, p);
    if (p === K && !capsOnly) { const h = me > 0 ? 0 : 56, foe = -me as Side, ks = me > 0 ? 1 : 4, qs = ks * 2;
      if (from === h + 4 && s.castle & (ks | qs) && !attacked(b, from, foe, s)) {
        if (s.castle & ks && b[h + 7] * me === R && !b[h + 5] && !b[h + 6] && !pit(h + 5) && !pit(h + 6) && !(ice[h + 7] > ply) && !attacked(b, h + 5, foe, s) && !attacked(b, h + 6, foe, s)) out.push({ from, to: h + 6, castle: { from: h + 7, to: h + 5 } });
        if (s.castle & qs && b[h] * me === R && !b[h + 1] && !b[h + 2] && !b[h + 3] && !pit(h + 1) && !pit(h + 2) && !pit(h + 3) && !(ice[h] > ply) && !attacked(b, h + 3, foe, s) && !attacked(b, h + 2, foe, s)) out.push({ from, to: h + 2, castle: { from: h, to: h + 3 } });
      } }
  }
}
const RIGHTS: Record<number, number> = { 0: 2, 4: 3, 7: 1, 56: 8, 60: 12, 63: 4 };
/** 보드만 바꾸는 빠른 적용(탐색용). 되돌릴 수 있게 잡힌 기물을 돌려준다. */
export function applyFast(s: State, m: Move) {
  const b = s.board, p = b[m.from], got = m.cap === undefined ? 0 : b[m.cap], k = s.mark; if (m.cap !== undefined) { b[m.cap] = 0; s.ice[m.cap] = 0; k[m.cap] = 0; } b[m.from] = 0; b[m.to] = m.promo ? m.promo * s.turn : p; k[m.to] = k[m.from]; k[m.from] = 0;
  if (got && k[m.to] & RIME) for (const [x, y] of DQ) { const X = file(m.to) + x, Y = rank(m.to) + y; if (X < 0 || X > 7 || Y < 0 || Y > 7) continue; const t = X + Y * 8, q = b[t] * s.turn; if (q < 0 && q !== -K) s.ice[t] = s.ply + 2; }
  if (m.castle) { b[m.castle.to] = b[m.castle.from]; b[m.castle.from] = 0; k[m.castle.to] = k[m.castle.from]; k[m.castle.from] = 0; }
  s.castle &= ~((RIGHTS[m.from] ?? 0) | (RIGHTS[m.to] ?? 0)); s.ep = m.double ? (m.from + m.to) >> 1 : -1; if (Math.abs(got) === K) s.winner = s.turn; if (s.wild === m.from) s.wild = m.to;
  if (s.extra > 0 && !s.winner) { s.extra--; s.moved++; } else endTurn(s); return got;
}
/** 차례를 넘긴다 */
export function endTurn(s: State) { s.turn = -s.turn as Side; s.ply++; s.extra = s.moved = s.used = 0; s.wild = -1; if (s.law && !s.winner && s.ply % LAP === 0) strike(s); }
/** 왕의 규칙이 벌어진다. 킹은 얼지 않고, 킹이 선 칸은 무너지지 않는다 */
function strike(s: State) {
  const d = doom(s.law, s.seed, s.ply), b = s.board; sunk = [];
  if (d.gale >= 0) for (let f = 0; f < 8; f++) { const q = sqOf(f, d.gale); if (b[q] && Math.abs(b[q]) !== K) s.ice[q] = Math.max(s.ice[q], s.ply + 2); }
  for (const q of d.ruin) { if (Math.abs(b[q]) === K) continue; if (b[q]) { sunk.push({ sq: q, piece: b[q] }); lose(s, q); } s.hole[q] = FOREVER; if (s.ep === q) s.ep = -1; }
}
export const FOREVER = 30000; let sunk: Fall[] = [];
/** q 의 기물이 사라지고 잃은 것으로 적힌다. 탐색 중에는 gone 이 비어 있어 적지 않는다 */
function lose(s: State, q: number) { const i = me01(s.board[q] as Side), t = Math.abs(s.board[q]); if (s.gone[i]) s.gone[i].push(t | (s.mark[q] << 3)); if (t === P) s.dead[i]++; s.board[q] = 0; s.ice[q] = 0; s.mark[q] = 0; s.castle &= ~(RIGHTS[q] ?? 0); if (s.wild === q) s.wild = -1; if (t === P) s.ep = -1; }
/** 반복이 아니어도 이만큼 아무 일이 없으면 보드가 무너진다. 끝나지 않는 판을 막는다 */
export const STALE = 60;
export type Fall = { sq: number; piece: number };
export interface Outcome { state: State; captured: number; check: boolean; /** 세 번째 반복으로 보드가 무너질 때 떨어지는 기물 */ falls: Fall[]; /** 무너진 칸과 함께 떨어진 기물 */ sunk: Fall[]; /** 둘 수가 없어 진 쪽 */ stuck: boolean; /** 새로 얻은 물건 */ gain: number }
/** 한 수를 정식으로 적용하고 승패, 반복, 막힘을 판정한다. gift 는 두 번 잡을 때마다 얻는 물건을 정한다(없으면 얻지 않는다) */
export function play(s0: State, m: Move, gift?: () => number): Outcome {
  const s = clone(s0), i = me01(s0.turn), pawn = Math.abs(s0.board[m.from]) === P, mk = m.cap === undefined ? 0 : s0.mark[m.cap]; sunk = []; if (m.cap !== undefined) s.gone[1 - i].push(Math.abs(s0.board[m.cap]) | (mk << 3)); const captured = applyFast(s, m), fell = sunk; let gain = 0;
  s.quiet = captured || pawn ? 0 : s.quiet + 1; if (captured) { if (Math.abs(captured) === P) s.dead[1 - i]++; if (++s.caps[i] % 2 === 0 && gift && s.bag[i].length < BAG) s.bag[i].push((gain = gift())); }
  if (!s.winner && s.turn === s0.turn && !moves(s).length) endTurn(s); // 덤이 남았어도 둘 곳이 없으면 넘어간다
  return { ...finish(s, s0.turn), captured, gain, sunk: fell };
}
/** 덤을 쓰지 않고 종을 눌러 넘긴다 */
export function pass(s0: State): Outcome { const s = clone(s0), t = s0.turn; sunk = []; endTurn(s); const fell = sunk; return { ...finish(s, t), captured: 0, gain: 0, sunk: fell }; }
export const BAG = 4;
/** 차례가 넘어갔을 때 반복과 막힘을 본다 */
function finish(s: State, was: Side): Omit<Outcome, 'captured' | 'gain' | 'sunk'> {
  const falls: Fall[] = []; let stuck = false; if (was < 0 && s.turn !== was) s.fate = null; // 비친 수는 왕의 차례가 끝나면 지난 일이다
  if (!s.winner && s.turn !== was) {
    const k = key(s); s.seen[k] = (s.seen[k] ?? 0) + 1;
    if (s.seen[k] >= 3 || s.quiet >= STALE) { // 양쪽의 가장 약한 기물부터. 킹만 남았으면 킹이 떨어진다
      const lost: Side[] = [];
      for (const side of [1, -1] as Side[]) { const w = weakest(s.board, side); if (w >= 0) { falls.push({ sq: w, piece: s.board[w] }); if (Math.abs(s.board[w]) === K) lost.push(side); lose(s, w); } }
      if (lost.length) s.winner = lost.length === 2 ? s.turn : (-lost[0] as Side); // 둘 다 킹뿐이면 반복을 완성한 쪽이 진다
      s.seen = {}; s.ep = -1; s.quiet = 0; if (!s.winner) s.seen[key(s)] = 1;
    }
    if (!s.winner && !moves(s).length) { s.winner = -s.turn as Side; stuck = true; }
  }
  return { state: s, check: !s.winner && inCheck(s, s.turn), falls, stuck };
}
/** 가장 약한 기물. 값이 같으면 덜 나아간 쪽 */
export function weakest(b: Int8Array, side: Side) { let w = -1, v = 1e9; for (let i = 0; i < 64; i++) { const p = b[i] * side; if (p <= 0) continue; const adv = side > 0 ? rank(i) : 7 - rank(i), q = VALUE[p] * 100 + adv; if (q < v) { v = q; w = i; } } return w; }
export const save = (s: State) => JSON.stringify({ ...s, board: [...s.board], mark: [...s.mark], hole: [...s.hole], ice: [...s.ice] });
export function load(t: string | null): State | null { try { const o = JSON.parse(t!), two = (a: unknown) => Array.isArray(a) && a.length === 2; if (o?.board?.length !== 64 || Math.abs(o.turn) !== 1 || !o.seen || typeof o.quiet !== 'number' || o.hole?.length !== 64 || o.ice?.length !== 64 || o.mark?.length !== 64 || !two(o.gone) || !two(o.bag) || !two(o.dead) || !two(o.caps) || !two(o.last)) return null; const s: State = { ...o, board: Int8Array.from(o.board), mark: Int8Array.from(o.mark), hole: Int16Array.from(o.hole), ice: Int16Array.from(o.ice) }; for (const l of s.bag) for (let k = 0; k < l.length; k++) if (l[k] === 3) l[k] = [4, 2, 6, 5].find((q) => !l.includes(q))!; s.last = s.last.map((q) => (q === 3 ? 0 : q)) as [number, number]; s.fate = null; /* 없어진 성냥이 든 옛 저장은 다른 물건으로 바꾼다 */ return s.winner || kingSq(s.board, 1) < 0 || kingSq(s.board, -1) < 0 || !moves(s).length ? null : s; } catch { return null; } }
