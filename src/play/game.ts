import { Grip, under } from './grip';
import * as THREE from 'three';
import { ID, shared } from '../render/shared';
import { BOARD_TOP, FRAME, SQ, squarePos } from '../scene/table';
import { HEIGHT, type PieceModels } from '../scene/pieces';
import { B, file, initial, K, load, moves, N, P, pass, plain, play, Q, R, rank, save, type Move, type Outcome, type State } from '../game/chess';
import { decide, LEVELS, think, type Level, type Plan } from '../game/ai';
import { deal, draw, fateMove, peek } from '../game/items';
import type { ThingModels } from '../scene/things';
import { Spells } from './spells';
import type { Thing } from './shelf';
import AiWorker from '../game/ai.worker?worker&inline';
import type { King } from '../king/king';
import { type CameraRig } from '../camera/rig';
import type { Sound } from '../audio/sound';
import { calm, Fx, pieceMat } from './fx';
import { KingActor, type Job } from './actor';
import { Mood } from './mood';
import { Climb } from './climb';
import { valid, type Run } from '../game/run';
import type { PeakModels } from '../scene/peak';
import { Carry, CARRY, smooth, strike, type Beat, type Pose1, type Strike } from './motion';
interface Man { type: number; side: 1 | -1; sq: number; m: THREE.Mesh; /** 들썩임 */ y: number; v: number; tx: number; tz: number; vx: number; vz: number; held: boolean; yaw: number; rise: number; /** 든 기물 1, 들고 있는 동안의 나머지 -1 */ lit: number; /** 제자리로 돌아가는 중 */ home: Carry | null; /** 얼어붙었는가, 서리가 퍼진 정도 */ iced: number; frost: number; rime: THREE.Mesh | null }
type Phase = 'storm' | 'mine' | 'mystrike' | 'think' | 'his' | 'choose' | 'use' | 'end' | 'over' | 'climb';
/** 나이트는 옆모습이 말로 읽히도록 가운데 쪽으로 돌려 세운다 */ const TURN = 0.95;
const UP = new THREE.Vector3(0, 1, 0), KEY: Record<Rule, string> = { climb: 'checy-climb-1', chess: 'checy-chess-1', items: 'checy-items-1' }, RULE = 'checy-rule', clampD = (x: number, a: number) => Math.max(-a, Math.min(a, x));
const at = (sq: number) => squarePos(file(sq), rank(sq));
/** 어떻게 두는가: 산길, 물건 없는 일반 체스, 물건이 있는 체스 */ export type Rule = 'climb' | 'chess' | 'items';
const gift = () => draw(Math.random);
export interface Hooks { sound: Sound; flash: () => boolean; /** 짧은 설명을 띄운다. 빈 글이면 지운다 */ say: (t: string) => void; mirror: (eye: THREE.Vector3, at: THREE.Vector3, fov: number) => THREE.Texture | null }
export class Game {
  readonly root = new THREE.Group(); readonly fx: Fx; readonly actor = new KingActor(); phase: Phase = 'storm'; state: State = initial(); level = 0;
  men: Man[] = []; private ai: Worker | null = null; private aiId = 0; private wait: Plan | null = null; /** 이번 차례에 왕이 생각한 시간(ms) */ private spent = 0; private side = 0; private onLook: ((r: { from: number; to: number; promo: number; king: boolean }) => void) | null = null; private lookId = 0; private press: { t?: Thing; to?: number } | null = null; readonly spells: Spells; readonly climb: Climb; private thinkT = 0; private waited = 0; readonly mood = new Mood(); /** 왕이 보는 형세 */ score = 0; private hold = 0; private combo = { 1: 0, '-1': 0 };
  // 내가 든 기물
  private held: Man | null = null; private hp = new THREE.Vector3(); private hq = new THREE.Quaternion(); private carry = new Carry(); private grabT = 0; private legal: Move[] = []; private hover = -1; private want: THREE.Vector3 | null = null; private drag = false; private queued: Move | null = null;
  private st: { s: Strike; t: number; mv: Move; second?: boolean; done: (() => void) } | null = null; private lift = 0;
  private sweepT = 0; private lastTo = 0; private promo: { mv: Move[]; men: THREE.Mesh[]; t: number } | null = null; private danger = 0; private beatT = 0; dim = 0; still = 0; ava = 0; private inv = 0; private endT = 0; private won = false; boost = 1; private reveal = 0; stormy = 0;
  rule: Rule = 'climb'; /** 서른두 기물로 여는 새 판 */ private fresh() { return this.rule === 'chess' ? initial() : deal(initial(), Math.random); }
  constructor(readonly models: PieceModels, things: ThingModels, readonly rig: CameraRig, king: King, readonly hooks: Hooks, private candles: (mine: boolean) => void, peak: PeakModels, board: THREE.Group) {
    this.fx = new Fx(models); this.root.add(this.fx.group); this.spells = new Spells(this, things); this.climb = new Climb(this, things, peak, board); this.root.add(this.climb.root);
    king.act = (t, dt) => this.actor.step(t, dt); this.actor.onCue = (k, p) => { const S = hooks.sound; if (k === 'clap') { S.clap(); this.fx.snow(p.clone().setY(p.y - 0.05), 5, 0.10, 0.05, 0.7); } else if (k === 'gem') S.crystal(); else { S.ice(); this.fx.snow(p, 46, 0.36, 0.22, 1); } }; this.fx.onTick = (k) => hooks.sound.tick(k);
    try { this.ai = new AiWorker(); this.ai.onmessage = (e) => { if (e.data.look) { if (e.data.id === this.lookId) this.looked(e.data.move, e.data.king); } else if (e.data.id === this.aiId) this.wait = e.data; }; this.ai.onerror = (e) => { console.warn('AI 워커를 못 켜서 여기서 생각한다', e.message); this.ai = null; if (this.phase === 'think' && !this.wait) this.wait = decide(this.state, this.lv(), Math.random, this.spent); if (this.onLook) this.peek(this.onLook); }; } catch (e) { console.warn(e); }
    if (/[?&]classic\b/.test(location.search)) this.rule = 'items'; else try { const r = localStorage.getItem(RULE); if (r === 'chess' || r === 'items') this.rule = r; } catch { /* 저장소가 막힌 환경 */ }
    const s = this.recall(); this.setup(s ?? this.none()); if (s) this.climb.herald(false); else this.climb.stage();
  }
  /** 이 방식으로 두던 판을 불러온다. 없으면 새 판, 산길에서 대국이 아닌 자리면 null */
  private recall(): State | null {
    const C = this.climb; C.on = this.rule === 'climb'; let o: { s: string | null; run?: unknown; level?: number } | null = null; try { o = JSON.parse(localStorage.getItem(KEY[this.rule]) ?? 'null'); } catch { /* 저장소가 막힌 환경 */ }
    if (C.on) { if (o && valid(o.run)) return C.resume(o.run, load(o.s)); C.fresh(); return C.lay(); } if (!C.run) C.fresh(); this.level = Math.max(0, Math.min(4, Math.floor(Number(o?.level) || 0))); return load(o?.s ?? null) ?? this.fresh(); }
  /** 두는 방식을 바꾼다. 하던 판은 저장해 두고, 돌아오면 이어서 둔다 */
  setRule(r: Rule) {
    const k = this.kept; if (r === this.rule) { this.unlab(); return; } if (k) { this.write(k.s, k.level, k.run); this.kept = null; this.mood.off = false; } else this.store(); this.rule = r; try { localStorage.setItem(RULE, r); } catch { /* 저장소가 막힌 환경 */ }
    const s = this.recall(); this.cut(s ?? this.none()); this.combo = { 1: 0, '-1': 0 }; this.rig.go('seat', 0.5); if (s) { this.climb.herald(true); this.turn(); } else { this.climb.stage(); this.climb.begin(); } this.store(); }
  /** 기물이 하나도 없는 판 */ none(): State { return { ...plain(), board: new Int8Array(64), turn: 1, castle: 0, ep: -1, seen: {}, ply: 0, quiet: 0, winner: 0 }; }
  /** 산길로 넘어간다. 곧 바스러질 기물만 남기고 국면을 비운다 */ empty(left: Man[]) { for (const m of this.men) if (!left.includes(m)) this.drop(m); this.men = left; this.combo = { 1: 0, '-1': 0 }; this.held = null; this.legal = []; this.danger = 0; const p = this.men.map((m) => m.sq); this.state = this.none(); this.spells.sync(this.state); this.men.forEach((m, i) => { m.sq = p[i]; }); }
  private lv(): Level { return LEVELS[this.level]; }
  store() { if (!this.kept) this.write(this.state.winner || (this.climb.on && this.climb.run.phase !== 'fight') ? null : this.state, this.level, this.climb.run); }
  private write(s: State | null, level: number, run: Run) { try { localStorage.setItem(KEY[this.rule], JSON.stringify({ s: s && save(s), ...(this.climb.on ? { run } : { level }) })); } catch { /* 저장소가 막힌 환경 */ } }
  add(type: number, side: 1 | -1, sq: number) { const i = this.men.length, m = new THREE.Mesh(this.models.whole[type], pieceMat(side, ID.piece + (this.ids++ % 60))); m.layers.enable(1); m.frustumCulled = false; this.root.add(m); const q: Man = { type, side, sq, m, y: 0, v: 0, tx: 0, tz: 0, vx: 0, vz: 0, held: false, yaw: (side < 0 ? Math.PI : 0) + Math.sin(i * 7.7) * 0.10 + (type === N ? (file(sq) < 4 ? -1 : 1) * side * TURN : 0), rise: 1, lit: 0, home: null, iced: 0, frost: 0, rime: null }; this.men.push(q); return q; }
  private ids = 0;
  setup(s0: State) { const s: State = { ...plain(), ...s0 }; this.press = null; this.side = 0; for (const m of this.men) this.drop(m); this.men = []; this.fx.clear(); this.state = s; for (let i = 0; i < 64; i++) if (s.board[i]) this.add(Math.abs(s.board[i]), Math.sign(s.board[i]) as 1 | -1, i); this.combo = { 1: 0, '-1': 0 }; this.spells.setup(s); }
  drop(m: Man) { this.root.remove(m.m); (m.m.material as THREE.Material).dispose(); }
  private man(sq: number) { return this.men.find((m) => m.sq === sq); }
  /** 눈보라가 걷히면 시작 */
  begin() { if (this.phase !== 'storm') return; this.hooks.sound.snuff(true); if (this.climb.on && this.climb.begin()) return; this.turn(); }
  /** 성냥불에 비칠 수를 묻는다. 왕이 실제로 생각하는 만큼 생각한다 */
  peek(f: NonNullable<Game['onLook']>) { this.onLook = f; this.lookId++; if (this.ai) this.ai.postMessage({ id: this.lookId, state: this.state, level: this.lv(), spent: 0, peek: true }); else { const s = peek(this.state), m = think(s, this.lv()).move; this.looked(m, Math.abs(s.board[m.cap ?? -1] ?? 0) === K); } }
  private looked(m: Move, king: boolean) { const f = this.onLook; this.onLook = null; f?.({ from: m.from, to: m.to, promo: m.promo ?? 0, king }); }
  /** 물건을 다 썼다. 다시 내 차례 */
  used() { this.phase = 'mine'; this.boost = 1; this.actor.gaze = null; if (this.rig.name === 'close') this.rig.go('seat', 0.5); this.danger = +this.threat(1); this.light(); this.store(); }
  /** 종을 눌러 덤을 쓰지 않고 넘긴다 */
  ring() { this.spells.bell.press = 1; this.spells.bell.nudge(0.05); this.hooks.sound.bell(); this.fx.snow(this.spells.bell.home, 8, 0.18, 0.15); this.settle(pass(this.state), null, 1, null); }
  turn() { if (this.state.winner) return; if (this.kept) { this.state.turn = this.side = 1; this.phase = 'mine'; this.boost = 1; this.danger = +this.threat(1); this.candles(true); return; } const again = this.side === this.state.turn; if (!again) { this.side = this.state.turn; this.spent = 0; } this.danger = this.state.turn > 0 ? +this.threat(1) : 0; this.boost = 1; if (this.state.turn > 0) { this.phase = 'mine'; this.actor.gaze = null; this.mood.wait(this.actor.posing ? 3 : 0); this.candles(true); this.store(); } else { this.phase = 'think'; this.candles(false); this.wait = null; this.thinkT = 0; this.waited = 0; this.hold = again ? 0.12 : 0; this.actor.gaze = null; this.rig.go('seat', 0.55); this.aiId++; if (this.ai) this.ai.postMessage({ id: this.aiId, state: this.state, level: this.lv(), spent: this.spent }); else this.wait = decide(this.state, this.lv(), Math.random, this.spent); } }
  private threat(side: 1 | -1) { const k = this.state.board.indexOf(side * K); return k >= 0 && moves({ ...this.state, turn: -side as 1 | -1 }, true).some((m) => m.cap === k); }
  // ---- 칸의 빛
  light() { const d = (shared.tSq.value.image.data as unknown as Uint8Array); d.fill(0); if (this.phase === 'climb') { this.climb.light(d); shared.tSq.value.needsUpdate = true; return; } const on = this.held && this.phase === 'mine'; if (on) for (const m of this.legal) { const i = (file(m.to) + (7 - rank(m.to)) * 8) * 4; d[i + (m.cap !== undefined ? 1 : 0)] = 235; if (m.to === this.hover) d[i + 2] = 200; } const sl = this.phase === 'mine' && this.spells?.sel; if (sl && sl.slot >= 0 && this.spells.squares) for (const q of sl.to) { const i = (file(q) + (7 - rank(q)) * 8) * 4; d[i + (this.state.board[q] ? 1 : 0)] = 235; if (q === sl.hover) d[i + 2] = 200; } if (this.spells) for (let q = 0; q < 64; q++) if (this.spells.isPit(q)) d[(file(q) + (7 - rank(q)) * 8) * 4 + 3] = 255; shared.tSq.value.needsUpdate = true; }
  // ---- 입력(화면 좌표는 css px)
  project(p: THREE.Vector3) { const v = p.clone().project(this.rig.cam); return new THREE.Vector2((v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight); }
  private ground(x: number, y: number, h: number) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.rig.cam); return r.ray.intersectPlane(new THREE.Plane(UP, -h), new THREE.Vector3()); }
  axis(m: { p: THREE.Vector3; h: number }, x: number, y: number) { const a = this.project(m.p), b = this.project(m.p.clone().setY(m.p.y + m.h)), d = b.clone().sub(a), t = Math.max(0, Math.min(1, ((x - a.x) * d.x + (y - a.y) * d.y) / Math.max(1, d.lengthSq()))); return Math.hypot(a.x + d.x * t - x, a.y + d.y * t - y); }
  near<T>(l: T[], f: (t: T) => number, max: number) { let b: T | null = null, bd = max; for (const q of l) { const d = f(q); if (d < bd) { bd = d; b = q; } } return b !== null ? { q: b, d: bd } : null; }
  get tol() { const a = this.project(new THREE.Vector3(0, BOARD_TOP, 0)), b = this.project(new THREE.Vector3(SQ, BOARD_TOP, 0)); return Math.max(24, a.distanceTo(b) * 0.72); }
  /** 겹쳐 보일 때는 움직일 수 있는 것 중 앞에 있는 기물이 이긴다. 몸통을 벗어난 곳을 눌렀으면 가까운 것 중 움직일 수 있는 기물을 먼저 본다 */
  private pickMine(x: number, y: number) {
    const L = this.men.filter((m) => m.side > 0 && !m.held).map((q) => { const p = at(q.sq), a = this.project(p), b = this.project(p.clone().setX(p.x + SQ)); return { q, d: this.axis({ p, h: HEIGHT[q.type] * 0.9 }, x, y), r: a.distanceTo(b) * 0.27, z: p.distanceTo(this.rig.cam.position) }; });
    const can = new Set(moves(this.state).map((m) => m.from)), hits = L.filter((c) => c.d < c.r).sort((a, b) => a.d / a.r + (a.z / SQ) * 0.5 - b.d / b.r - (b.z / SQ) * 0.5), hit = hits.find((c) => can.has(c.q.sq)); if (hit) return { q: hit.q, d: hit.d };
    const near = L.filter((c) => c.d < this.tol).sort((a, b) => a.d - b.d); if (!near.length) return null; const c = hits[0] ?? near.find((n) => can.has(n.q.sq)) ?? near[0]; return { q: c.q, d: c.d };
  }
  private pickTo(x: number, y: number) { const to = [...new Map(this.legal.map((m) => [m.to, m])).values()]; return this.near(to, (m) => { const e = m.cap === m.to ? this.man(m.to) : null, g = this.axis({ p: at(m.to), h: e ? HEIGHT[e.type] * 0.9 : 0.001 }, x, y); return g; }, this.tol); }
  /** 눌렀을 때. 둘러보기로 넘겨야 하면 false */
  down(x: number, y: number, touch = false): boolean {
    this.touchy = touch; if (this.phase === 'climb') return this.climb.down(x, y);
    if (this.phase === 'choose') return true; if (this.phase !== 'mine') return false; if (this.queued) return true; if (this.held && this.home(x, y)) { this.press = null; this.kind = 'home'; this.hover = -1; this.light(); this.hook(at(this.held.sq), x, y); return true; } const o0 = this.touch(x, y); if (o0 !== null) return o0;
    if (this.held) { this.kind = 'away'; const t = this.pickTo(x, y), o = this.pickMine(x, y), g = t && this.ground(x, y, BOARD_TOP), mid = !!g && at(t!.q.to).distanceTo(g) < SQ * 0.32; /* 앞에 선 내 기물의 머리가 가려도 빛나는 칸의 가운데는 그 칸이다 */ if (t && (mid || !o || t.d <= o.d)) { this.kind = 'to'; this.aimed = this.hover = t.q.to; this.light(); this.hook(at(t.q.to), x, y); return true; } if (o) { this.back(); this.grab(o.q, x, y); return true; } const H = this.held, f = at(H.sq); this.hook(this.axis({ p: this.hp.clone(), h: HEIGHT[H.type] }, x, y) < this.tol ? f : this.point(x, y), x, y); return true; }
    const o = this.pickMine(x, y); if ((!o || o.d > 6) && this.climb.look(x, y)) return true; if (!o) return false; return this.grab(o.q, x, y);
  }
  /** 들고 있는 기물을 도로 내려놓으려는 누름인가. 떠나온 칸이 다른 무엇보다 먼저다. 잘못 둔 수는 무를 수 없으니 경계는 갈 칸 쪽으로 조금 넓힌다.
   *  키 큰 기물은 몸통이 앞 칸 위로 겹쳐 보이므로, 시점이 그대로일 때 집었던 그 자리를 다시 누른 것도 취소로 본다(갈 칸의 한가운데만 빼고) */
  private home(x: number, y: number) {
    const f = at(this.held!.sq), g = this.ground(x, y, BOARD_TOP); if (!g) return false; const d = Math.max(Math.abs(g.x - f.x), Math.abs(g.z - f.z)) / SQ; if (d < 0.62) return true;
    const a = this.project(f), w = this.project(f.clone().setX(f.x + SQ)).distanceTo(a); return a.distanceTo(this.spot.foot) < 3 && Math.hypot(x - this.spot.x, y - this.spot.y) < w * 0.3 && !this.legal.some((m) => at(m.to).distanceTo(g) < SQ * 0.32);
  }
  /** 이번 누름의 뜻: 새로 집음, 도로 내려놓음, 갈 칸을 고름, 그 밖 */ private kind: 'grab' | 'home' | 'to' | 'away' = 'away'; private aimed = -1; private pressT = 0; /** 집을 때 누른 자리와 그때 보이던 칸의 자리 */ private spot = { x: 0, y: 0, foot: new THREE.Vector2() };
  /** 물건, 종, 빛나는 대상. 상관없는 곳이면 null */
  private touch(x: number, y: number): boolean | null {
    this.press = null; const S = this.spells, sel = S.sel, h = S.hit(x, y); if (sel) { const to = S.target(x, y); if (to >= 0 && !(h && h.t === sel.t && h.d < 14)) { this.press = { to }; sel.hover = S.squares ? to : -1; this.light(); return true; } }
    if (h && !(this.held && this.pickTo(x, y))) { const o = this.pickMine(x, y); if (!o || h.d <= o.d) { this.press = { t: h.t }; return true; } }
    if (sel) { S.deselect(); return this.pickMine(x, y) ? null : true; } return null; }
  private grab(m: Man, x: number, y: number) {
    const l = moves(this.state).filter((q) => q.from === m.sq); if (!l.length) { this.hooks.sound.nope(); m.vx += 5; m.v += 0.10; return true; }
    this.held = m; m.held = true; this.legal = l; this.raise(m); this.drag = false; this.hover = -1; this.kind = 'grab'; this.spot = { x, y, foot: this.project(at(m.sq)) }; this.hook(at(m.sq), x, y); this.rig.go('board', 0.42); this.light(); this.climb.hint(m.type, this.state.mark[m.sq]); return true; }
  /** 기물이 제자리에서 들리기 시작한다 */
  private raise(m: Man) { this.carry.start(m.home ? m.home.p : at(m.sq).setY(BOARD_TOP + m.y), 1.3); m.home = null; m.y = m.v = 0; this.carry.pose(HEIGHT[m.type] * 0.8, this.hp, this.hq); this.grabT = 0; this.lift = 0; this.want = null; this.hooks.sound.pick(m.type); }
  private sx = 0; private sy = 0; private x0 = 0; private y0 = 0; private grip = new Grip(); private touchy = false;
  /** 손가락이 가리키는 보드 위의 점. 지평선 쪽을 가리켜도 너무 멀리 가지 않는다 */
  private point(x: number, y: number) { const g = this.ground(x, y, BOARD_TOP), o = this.rig.cam.position; if (g && g.z < o.z) return g.set(clampD(g.x, 1.2), BOARD_TOP, clampD(g.z, 1.2)); return new THREE.Vector3(clampD(o.x + ((x / innerWidth) * 2 - 1) * 1.2, 1.2), BOARD_TOP, -1.2); }
  /** 누른 자리와 기물(또는 누른 칸)의 간격을 기억한다 */
  private hook(foot: THREE.Vector3, x: number, y: number) { this.sx = this.x0 = x; this.sy = this.y0 = y; this.pressT = 0; this.grip.start(foot, this.point(x, y)); }
  /** 끄는 동안 남겨 둘 간격. 몸통을 잡은 만큼(지금 시점에서 몸통이 가리는 바닥의 길이)에서, 손가락은 기물을 가리니 더 좁힌다 */
  private rest() { const o = this.rig.cam.position, p = this.want ?? at(this.held!.sq); return HEIGHT[this.held!.type] * 0.6 * Math.hypot(o.x - p.x, o.z - p.z) / Math.max(0.05, o.y - BOARD_TOP) * (this.touchy ? 0.42 : 0.5); }
  move(x: number, y: number) { if (this.phase === 'climb') { this.climb.move(x, y); return; } if (this.press) return; if (this.phase !== 'mine' || !this.held || this.queued) return; if (!this.drag && Math.hypot(x - this.x0, y - this.y0) > 9) this.drag = true; if (this.drag) { this.sx = x; this.sy = y; this.grip.move(this.point(x, y), this.rest()); this.aim(); } }
  /** 기물은 잡은 간격 그대로 손가락을 따라가고, 바로 밑의 칸이 놓일 칸이 된다 */
  private aim() {
    const w = this.grip.foot(new THREE.Vector3());
    const lim = FRAME + 0.05; w.x = clampD(w.x, lim); w.z = clampD(w.z, lim); const h = under(w, at(this.held!.sq), this.legal.map((m) => ({ sq: m.to, p: at(m.to) })));
    if (h !== this.hover) { this.hover = h; if (h >= 0) this.hooks.sound.buzz(3); this.light(); } this.want = w.setY(BOARD_TOP + SQ); }
  up(x: number, y: number) {
    if (this.phase === 'climb') { this.climb.up(); return; }
    if (this.phase === 'choose') { this.choose(x, y); return; } if (this.press) { const p = this.press; this.press = null; if (this.phase !== 'mine') return; if (p.t) { if (this.held) this.back(); this.spells.tapThing(p.t); } else this.spells.cast(this.spells.sel!.slot, p.to!); return; } if (this.phase !== 'mine' || !this.held || this.queued) return;
    if (this.drag) { this.move(x, y); const h = this.hover, slip = this.pressT < 0.3 && Math.hypot(x - this.x0, y - this.y0) < 22; this.drag = false;
      if (slip && this.kind === 'grab') { this.want = null; this.hover = -1; this.light(); } else if (slip && this.kind === 'to') this.commit(this.aimed); else if (h >= 0 && !slip) this.commit(h); else this.back(); return; } // 짧게 누르다 살짝 미끄러진 것은 끈 것이 아니라 누른 것이다
    if (this.kind === 'home') { this.back(); return; }
    if (this.hover >= 0) { this.commit(this.hover); return; } if (this.lift > 0.5) { const o = this.pickMine(x, y); if (!o) { const m = this.axis({ p: at(this.held.sq), h: 0.1 }, x, y); if (m > this.tol || this.grabT > 0.3) this.back(); } }
  }
  cancel() { this.press = null; if (this.phase === 'climb') { this.climb.cancel(); return; } if (this.phase === 'mine' && this.held && !this.queued) this.back(); }
  /** 제자리에 도로 내려놓는다 */
  private back() { const m = this.held; if (!m) return; this.held = null; m.held = false; this.legal = []; this.hover = -1; m.y = m.v = 0; m.home = this.carry; this.carry = new Carry(); this.light(); this.climb.hush(); }
  private commit(to: number) { const l = this.legal.filter((m) => m.to === to); this.hover = to; this.light(); if (l.length > 1) { this.offer(l); return; } this.queued = l[0]; }
  // ---- 승격: 네 기물이 떠올라 하나를 집는다
  private offer(l: Move[]) { this.phase = 'choose'; const men = [Q, R, B, N].map((t, i) => { const m = new THREE.Mesh(this.models.whole[t], pieceMat(1, 110 + i)); m.layers.enable(1); m.frustumCulled = false; this.root.add(m); return m; }); this.promo = { mv: [Q, R, B, N].map((t) => l.find((m) => m.promo === t)!), men, t: 0 }; this.hooks.sound.shimmer(); }
  private choose(x: number, y: number) { const p = this.promo!; if (p.t < 0.25) return; const n = this.near([0, 1, 2, 3], (i) => this.axis({ p: p.men[i].position, h: 0.05 * p.men[i].scale.y }, x, y), this.tol * 1.5); for (const m of p.men) { this.fx.snow(m.position, 10, 0.25, 0.2); this.root.remove(m); (m.material as THREE.Material).dispose(); } this.promo = null; this.phase = 'mine'; if (n) this.queued = p.mv[n.q]; else this.back(); this.light(); }
  // ---- 결과가 정해진 수를 눈앞에서 벌인다
  private beat(side: 1 | -1, type: number, mv: Move, dir: THREE.Vector3, tip: () => THREE.Vector3) {
    const v = mv.cap !== undefined ? this.man(mv.cap)! : null, T = v ? at(v.sq) : at(mv.to), S = this.hooks.sound, c = v ? this.combo[side] : 0, big = v && (v.type === K || v.type === Q || type === K), up = 1 + 0.16 * Math.min(5, c);
    const eye = this.rig.cam.position, side3 = new THREE.Vector3().crossVectors(UP, dir), kill = (push: (c: THREE.Vector3, i: number) => THREE.Vector3, spin = 14) => { if (!v) return; this.men = this.men.filter((m) => m !== v); this.fx.shatter(v.type, v.side, T, v.m.quaternion, push, spin); this.drop(v); if (v.type === K) this.fell(v.side); }, rnd = (a: number) => (Math.random() - 0.5) * 2 * a;
    const blow = (stop: number, k: number, dust: number) => { this.fx.stop((stop + 0.012 * c) * (v?.type === K ? 2.2 : 1)); this.fx.slam(T.x, T.z, k * up); this.fx.kick(0.0032 * k * up); this.fx.snow(T, dust, 0.55 * k, 0.55, 1.1, dir.clone().multiplyScalar(0.5)); this.hop(T, 0.42 * k * up); S.hit(type, v?.type ?? 1, c); this.rig.punch = Math.min(1.6, k * up); };
    return (k: Beat) => { switch (k) {
      case 'hush': S.whoosh(0.8 + type * 0.05); if (big || c > 1) { S.hush(0.12); this.fx.slow(0.35, 0.22); } if (type === R) S.charge(); break;
      case 'swing': S.whoosh(1); S.hush(0.1); break;
      case 'hit': if (!v) break; blow(type === K ? 0.13 : type === R ? 0.085 : type === N ? 0.075 : 0.055, type === K ? 1.7 : type === R ? 1.35 : type === N ? 1.25 : 0.9, type === K ? 90 : 46); kill(type === P ? (q) => dir.clone().multiplyScalar(0.55 + 0.5 * Math.random() + q.y * 5).add(new THREE.Vector3(rnd(0.22), 0.25 + Math.random() * 0.5, rnd(0.22))) : type === R ? (q) => dir.clone().multiplyScalar(0.9 + Math.random() * 1.1).add(new THREE.Vector3(rnd(0.45), 0.2 + Math.random() * 0.8, rnd(0.45))).addScaledVector(side3, q.dot(side3) * 20) : (q) => new THREE.Vector3(q.x * 34 + rnd(0.45), 0.35 + Math.random() * (type === K ? 1.1 : 0.7), q.z * 34 + rnd(0.45)).normalize().multiplyScalar(0.7 + Math.random() * (type === K ? 1.0 : 0.6)), type === R ? 26 : 16); break;
      case 'beam': { S.beam(c); const a = T.clone().addScaledVector(dir, -0.17).addScaledVector(UP, 0.155), b = T.clone().addScaledVector(dir, 0.20).addScaledVector(UP, -0.055); this.fx.streak([0, 0.25, 0.5, 0.75, 1].map((t) => a.clone().lerp(b, t)), 0.0052, 0.34, eye); this.fx.stop(0.04); this.fx.snow(T.clone().addScaledVector(dir, 0.10).setY(BOARD_TOP), 24, 0.4, 0.4); break; }
      case 'split': { const n = dir.clone().multiplyScalar(0.6).addScaledVector(UP, 1).normalize(); S.hit(type, v?.type ?? 1, c); this.fx.slam(T.x, T.z, 0.8 * up); this.hop(T, 0.25); const mid = (v ? HEIGHT[v.type] : 0.05) * 0.5; kill((q) => { const s = (q.y - mid + q.dot(dir) * 0.55) > 0 ? 1 : -1; return n.clone().multiplyScalar(s > 0 ? 0.30 : 0.02).addScaledVector(dir, s * 0.36).add(new THREE.Vector3(rnd(0.07), 0, rnd(0.07))); }, 4); break; }
      case 'slash': { S.slash(c); this.fx.stop(0.03); const pts: THREE.Vector3[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(T.clone().addScaledVector(dir, -0.13 + 0.27 * t).addScaledVector(side3, 0.035 * Math.sin(t * Math.PI)).addScaledVector(UP, 0.062 - 0.024 * t)); } this.fx.streak(pts, 0.0060, 0.30, eye); this.flash(0.05); break; }
      case 'collapse': S.hit(type, v?.type ?? 1, c); this.fx.kick(0.003 * up); this.fx.slam(T.x, T.z, 0.7 * up); this.fx.snow(T, 34, 0.32, 0.25); kill((q) => new THREE.Vector3(q.x * 9 + rnd(0.10), -0.05 + q.y * 2, q.z * 9 + rnd(0.10)).addScaledVector(dir, 0.10 + q.y * 3), 7); break;
      case 'land': { const p = tip(); S.land(type, v ? 0.75 : 1); this.fx.slam(p.x, p.z, v ? 0.5 : 0.62 + type * 0.05); this.fx.snow(p.clone().setY(BOARD_TOP), v ? 14 : 26, 0.34, 0.22); this.hop(p, v ? 0.12 : 0.20 + type * 0.015); if (!v) this.fx.stop(0.030); if (mv.promo) this.promote(mv, side); break; } } };
  }
  private promote(mv: Move, side: 1 | -1) { const m = this.men.find((q) => q.held && q.side === side) ?? this.man(mv.from); if (!m) return; this.fx.shatter(P, side, at(mv.to), new THREE.Quaternion(), (q) => new THREE.Vector3(q.x * 40, 0.5 + Math.random() * 0.6, q.z * 40)); m.type = mv.promo!; m.m.geometry = this.models.whole[m.type]; this.fx.snow(at(mv.to), 60, 0.5, 0.8, 1.2); this.hooks.sound.shimmer(); this.flash(0.05); m.rise = 0; }
  flash(sec: number) { if (this.hooks.flash()) this.inv = Math.max(this.inv, sec); }
  hop(p: THREE.Vector3, k: number) { this.spells.hop(p, k * 0.7); for (const m of this.men) { if (m.held) continue; const q = at(m.sq), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d < 0.01) continue; const f = k * Math.exp(-d / 0.10); if (f < 0.012) continue; m.v += f * (0.85 + Math.random() * 0.3); m.vx += (dz / d) * f * 14; m.vz += (-dx / d) * f * 14; } }
  private fell(side: 1 | -1) { this.won = side < 0; this.phase = 'end'; this.endT = 0; this.fx.slow(0.22, 0.9); if (!this.climb.on) this.level = Math.max(0, Math.min(4, this.level + (this.won ? 1 : -1))); }
  /** 수가 끝나 보드 상태를 확정한다 */
  private settle(o: Outcome, mv: Move | null, side: 1 | -1, who: Man | null) {
    if (mv && who) { who.sq = this.lastTo = mv.to; if (!mv.promo) who.type = Math.abs(o.state.board[mv.to]) || who.type; } this.combo[side] = o.captured ? this.combo[side] + 1 : 0; this.climb.struck(this.state, o); this.state = o.state; if (o.gain) this.spells.gain(side, o.gain); if (o.state.turn !== side || o.state.winner) this.spells.turnOver(); if (side < 0 && o.state.turn > 0) this.spells.unghost(); this.spells.forget(); this.spells.sync(o.state); if (o.state.turn < 0 && o.state.fate && !o.state.winner && !fateMove(o.state)) { o.state.fate = null; this.spells.unghost(); this.hooks.sound.snuff(false); }
    if (this.rig.name === 'close') this.rig.go('seat', 0.55);
    if (o.falls.length) { this.hooks.sound.crack(); this.fx.slam(0.1, 0, 2.6); this.fx.kick(0.010); this.hop(new THREE.Vector3(0, 0, 0), 0.5); for (const f of o.falls) { const m = this.man(f.sq); if (!m) continue; const p = at(m.sq), l = Math.abs(p.x) > Math.abs(p.z) ? new THREE.Vector3(Math.sign(p.x) || 1, 0, 0) : new THREE.Vector3(Math.sign(p.x) || 1, 0, Math.sign(p.z) * 0.6); this.men = this.men.filter((q) => q !== m); this.fx.topple(m.m.geometry, m.side, m.m.position, l.multiplyScalar(0.75).setY(0.75)); this.drop(m); } }
    if (o.state.winner && this.phase !== 'end') { const lose = -o.state.winner as 1 | -1, k = this.men.find((m) => m.type === K && m.side === lose); if (k) { this.hooks.sound.hit(K, K, 0); this.fx.shatter(K, lose, k.m.position, k.m.quaternion, (c) => new THREE.Vector3(c.x * 20, 0.3, c.z * 20)); this.men = this.men.filter((m) => m !== k); this.drop(k); } this.fell(lose); }
    if (this.phase === 'end') { this.mood.act(); this.actor.gesture(null); this.short = this.climb.on && !this.kept && this.won && !this.climb.last; if (this.short) this.climb.won(o.state); else if (this.climb.on && !this.kept) this.climb.fresh(); this.store(); return; } if (o.captured) this.sweepT = 0.55; const g = side < 0 && o.captured ? this.mood.took(Math.abs(o.captured)) : null; if (g) this.actor.gesture(g); this.turn(); if (side < 0 && this.phase === 'mine') this.rig.go('board', 0.5); // 왕이 다 두면 곧바로 보드를 내려다본다. 판을 여는 첫 차례만 왕을 마주 본다
  }
  // ---- 내 수
  private launch() {
    const m = this.held!, mv = this.queued!; this.queued = null; this.phase = 'mystrike'; this.climb.hush(); this.legal = []; const from = at(mv.from), to = at(mv.to), cap = mv.cap !== undefined ? at(mv.cap) : null, o = play(this.state, mv, this.rule === 'chess' ? undefined : gift), v = mv.cap !== undefined ? this.man(mv.cap)! : null; if (v?.type === K || (v?.type === Q) || (m.type === K && v)) this.rig.closeUp(cap!, 0.30); this.light();
    const dir = (cap ?? to).clone().sub(from).setY(0).normalize(), fire = this.beat(1, m.type, mv, dir, () => to), s = strike(m.type, { p: this.hp.clone(), q: this.hq.clone() }, to, cap, from);
    this.st = { s, t: 0, mv, done: () => { m.held = false; this.held = null; if (mv.castle && !this.st?.second) { const r = this.man(mv.castle.from)!; this.castle(r, mv, () => this.settle(o, mv, 1, m)); return; } this.settle(o, mv, 1, m); } }; for (const b of s.beats) (b as { fire?: () => void }).fire = () => fire(b.k); }
  /** 캐슬링의 두 번째 손: 룩을 집어 킹 옆에 세운다 */
  private castle(r: Man, mv: Move, end: () => void) { const a = at(mv.castle!.from), b = at(mv.castle!.to); this.held = r; r.held = true; this.raise(r); this.after = () => { const s = strike(R, { p: this.hp.clone(), q: this.hq.clone() }, b, null, a), fire = this.beat(1, R, { from: mv.castle!.from, to: mv.castle!.to }, b.clone().sub(a).normalize(), () => b); for (const q of s.beats) (q as { fire?: () => void }).fire = () => fire(q.k); this.st = { s, t: 0, mv, second: true, done: () => { r.held = false; r.sq = mv.castle!.to; this.held = null; end(); } }; }; }
  private after: (() => void) | null = null;
  // ---- 왕의 수
  private his(mv: Move) {
    this.phase = 'his'; const m = this.man(mv.from)!, o = play(this.state, mv, this.rule === 'chess' ? undefined : gift), from = at(mv.from), to = at(mv.to), cap = mv.cap !== undefined ? at(mv.cap) : null, v = cap ? this.man(mv.cap!)! : null, dir = (cap ?? to).clone().sub(from).setY(0).normalize(), type = m.type;
    let near = false; const put = (q: Man) => (p: Pose1) => { if (!near && v && (v.type === K || v.type === Q)) { near = true; this.rig.closeUp(cap!, 0.45); } if (!q.held) this.hooks.sound.pick(q.type); q.held = true; q.m.position.copy(p.p); q.m.quaternion.copy(p.q).multiply(new THREE.Quaternion().setFromAxisAngle(UP, q.yaw)); };
    const jobs: Job[] = [{ type, from, to, cap, place: put(m), beat: (() => { const f = this.beat(-1, type, mv, dir, () => to); return f; })(), landed: () => { m.held = false; m.sq = mv.to; if (!mv.castle) this.settle(o, mv, -1, m); } }];
    if (mv.castle) { const r = this.man(mv.castle.from)!, a = at(mv.castle.from), b = at(mv.castle.to), f = this.beat(-1, R, { from: mv.castle.from, to: mv.castle.to }, b.clone().sub(a).normalize(), () => b); jobs.push({ type: R, from: a, to: b, cap: null, place: put(r), beat: f, landed: () => { r.held = false; r.sq = mv.castle!.to; this.settle(o, mv, -1, m); } }); }
    this.actor.play(jobs); }
  /** 바깥에서 빠르게 넘기려고 눌렀을 때, 또는 끝난 판을 새로 시작할 때 */
  tap() { if (this.phase === 'climb') { this.climb.tap(); return; } if (this.phase === 'over') { if (this.kept) return; this.phase = 'storm'; this.reveal = 0.001; return; } if (this.phase === 'his' || this.phase === 'think' || this.phase === 'mystrike' || this.phase === 'use') this.boost = 2.1; }
  /** real 은 실제 시간. 멈춤과 느림이 적용된 게임 시간을 돌려준다 */
  update(real: number, time: number, px: number): number {
    const dt = this.fx.time(real) * (this.phase === 'end' || this.phase === 'over' ? 1 : this.boost), S = this.hooks.sound; const H = this.held;
    // 내 기물: 누르는 즉시 뿌리가 떨어지며 기울고, 곧바로 떠오른다
    if (H && !this.st) {
      const h = this.phase === 'mine' ? real : dt; this.grabT += h; this.pressT += h; this.lift += (1 - this.lift) * (1 - Math.exp(-h * CARRY.rise));
      if (this.phase === 'mine') { this.grip.camera(this.point(this.sx, this.sy)); if (this.drag) this.aim(); } const tgt = this.promo ? at(this.promo.mv[0].to) : this.want ? this.want.clone() : at(H.sq); tgt.y = BOARD_TOP + SQ;
      this.carry.step(tgt, h); this.carry.pose(HEIGHT[H.type] * 0.8, this.hp, this.hq);
      if (this.queued && this.lift >= 0.75 && this.phase === 'mine') this.launch(); else if (this.after && this.lift >= 0.9) { const f = this.after; this.after = null; f(); }
    }
    if (this.st) { const s = this.st; s.t += dt; const p = s.s.at(Math.min(s.t, s.s.dur)); this.hp.copy(p.p); this.hq.copy(p.q); for (const b of s.s.beats) if (!b.done && s.t >= b.t) { b.done = true; (b as { fire?: () => void }).fire?.(); } if (s.t >= s.s.dur) { this.st = null; s.done(); } }
    if (this.held) { const h = this.held; h.m.position.copy(this.hp); h.m.quaternion.copy(this.hq).multiply(new THREE.Quaternion().setFromAxisAngle(UP, h.yaw)); }
    if (this.sweepT > 0 && (this.sweepT -= dt) <= 0) this.fx.sweep(at(this.lastTo));
    // 손 대신 빛으로 알려 준다: 든 기물은 달빛을 받아 희어지고 남은 내 기물은 한 톤 가라앉는다
    const sel = this.held && this.phase === 'mine' ? 1 : 0, se = 1 - Math.exp(-real * 14); for (const m of this.men) if (m.side > 0) { const t = sel ? (m.held ? 1 : -1) : 0; m.lit += (t - m.lit) * se; const l = m.lit, u = (m.m.material as THREE.ShaderMaterial).uniforms.uTone.value as THREE.Vector3; if (l > 0) u.set(3.0 + 0.55 * l, 4.35 + 0.35 * l, 5); else u.set(3.0 + 0.9 * l, 4.35 + 1.15 * l, 5 + 1.0 * l); }
    // 제자리의 기물: 들썩임과 기울기
    const j = this.fx.jolt; for (const m of this.men) { if (m.iced || m.frost > 0) { m.frost += (m.iced - m.frost) * (1 - Math.exp(-dt * (m.iced ? 4.5 : 12))); if (!m.iced && m.frost < 0.02) { m.frost = 0; if (m.rime) { m.m.remove(m.rime); (m.rime.material as THREE.Material).dispose(); m.rime = null; } } (m.m.material as THREE.ShaderMaterial).uniforms.uFrost.value = m.frost; m.rime?.scale.set(0.8 + 0.2 * m.frost, Math.max(0.01, m.frost), 0.8 + 0.2 * m.frost); } if (m.rise < 1) m.rise = Math.min(1, m.rise + dt / 0.35); const sc = m.rise < 1 ? 0.35 + 0.65 * smooth(m.rise) + 0.12 * Math.sin(m.rise * Math.PI) : 1; m.m.scale.set(1 / Math.sqrt(sc), sc, 1 / Math.sqrt(sc)); if (m.held) continue;
      if (m.home) { const c = m.home, p = at(m.sq), d = Math.hypot(c.p.x - p.x, c.p.z - p.z); c.step(p.clone().setY(BOARD_TOP + SQ * smooth((d - 0.006) / 0.02)), dt, CARRY.push * 0.4); c.pose(HEIGHT[m.type] * 0.8 * smooth((c.p.y - BOARD_TOP) / 0.02), m.m.position, m.m.quaternion); m.m.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, m.yaw)); if (d < 0.0012 && c.p.y - BOARD_TOP < 0.0015) { m.home = null; m.v = 0.12; S.land(m.type, 0.35); } continue; } // 못 두는 곳에서 놓으면 날아서 제자리로
      for (let left = Math.min(dt, 0.05); left > 1e-6; left -= 1 / 240) { const h = Math.min(left, 1 / 240); m.v -= 7.5 * h; m.y += m.v * h; if (m.y < 0) { m.y = 0; if (m.v < -0.14) { S.tick(Math.min(0.5, -m.v * 0.7)); m.v *= -0.28; } else m.v = 0; } const wb = this.state.wild === m.sq ? 0.17 : 0; m.vx += (-(m.tx - wb * Math.sin(time * 3.1)) * 900 - m.vx * 15) * h; m.vz += (-(m.tz - wb * Math.sin(time * 2.3 + 1)) * 900 - m.vz * 15) * h; m.tx += m.vx * h; m.tz += m.vz * h; }
      if (this.state.wild !== m.sq) { calm(m, 'tx', 'vx', 1e-4); calm(m, 'tz', 'vz', 1e-4); }
      const p = at(m.sq); m.m.position.set(p.x, p.y + m.y + j.y + p.z * j.rx - p.x * j.rz, p.z); m.m.quaternion.setFromEuler(new THREE.Euler(clampD(m.tx, 0.3) + j.rx, 0, clampD(m.tz, 0.3) + j.rz)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, m.yaw)); }
    if (this.promo) { const p = this.promo; p.t += real; const c = this.rig.cam, f = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion), r = new THREE.Vector3(1, 0, 0).applyQuaternion(c.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion), w = Math.min(0.105, 0.205 * Math.tan((c.fov * Math.PI) / 360) * c.aspect), o = c.position.clone().addScaledVector(f, 0.46).addScaledVector(u, -0.05); p.men.forEach((m, i) => { const e = smooth((p.t - i * 0.05) / 0.3); m.position.copy(o).addScaledVector(r, (i - 1.5) * w).addScaledVector(u, -0.10 * (1 - e) + 0.004 * Math.sin(time * 2 + i)); m.scale.setScalar(Math.max(0.01, e) * Math.min(1, w / 0.075)); m.quaternion.copy(c.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, time * 0.7 + i + 0.6, 0))); }); }
    if (this.phase === 'think') { this.thinkT += dt; this.waited += real; const w = this.wait; this.scan.set(0.10 * Math.sin(time * 1.5), BOARD_TOP, 0.02 + 0.06 * Math.sin(time * 0.9));
      if (!this.hold && ((w && this.thinkT > 0.30) || this.waited > 0.9)) { if (w) this.score = w.score; const p = this.mood.ponder({ score: this.score, gap: w?.gap ?? 9999, threat: this.threat(-1), took: w ? 0 : this.waited }); if (p) { this.actor.gesture(p.g); this.actor.gaze = p.g ? null : this.scan; } else if (this.actor.posing) this.actor.gesture(null); this.hold = p ? this.thinkT + p.sec : 0.42; }
      if (w && this.hold && this.thinkT > this.hold) { this.score = w.score; this.wait = null; this.spent += w.ms; this.mood.act(); if (w.slot >= 0) { this.phase = 'his'; this.spells.perform(-1, w.slot, w.at, () => this.turn()); } else if (w.move) this.his(w.move); else this.settle(pass(this.state), null, -1, null); } }
    this.spells.update(real, dt, time); this.climb.update(real, dt, time);
    if (this.phase === 'mine' && this.actor.idle) { const g = this.mood.idle(real, this.score, !!this.held); if (g !== undefined) this.actor.gesture(g); } this.actor.aura = this.mood.aura;
    if (this.phase === 'mine') this.actor.gaze = this.held ? this.hp : null;
    // 킹이 위협받는 동안: 심장, 어두운 달, 멎은 바람
    const e = 1 - Math.exp(-real * 2.2), dg = this.danger && (this.phase === 'mine' || this.phase === 'choose' || this.phase === 'use') ? 1 : 0; if (dg) { this.beatT -= real; if (this.beatT <= 0) { this.beatT = 0.98; S.heart(1); this.pulse = 1; } } else this.beatT = Math.min(this.beatT, 0.3); this.pulse *= Math.exp(-real * 7);
    const lost = (this.phase === 'end' || this.phase === 'over') && !this.won; this.dim += ((dg ? 0.86 : lost ? 1.35 : this.climb.gloom) + (dg ? 0.30 * this.pulse : 0) - this.dim) * (dg && this.pulse > 0.3 ? Math.min(1, real * 20) : e); this.still += (Math.max(dg, lost ? 0.8 : 0) - this.still) * e;
    this.ending(real); this.inv = Math.max(0, this.inv - real); this.fx.update(dt, real, px); this.root.position.y = 0; return dt;
  }
  private pulse = 0;
  get invert() { return this.inv > 0 ? 1 : 0; }
  get tension() { let v = 0; for (const p of this.state.board) if (p && Math.abs(p) !== K) v += Math.sign(p) * [0, 1, 3, 3, 5, 9][Math.abs(p)]; return Math.min(1, Math.max(0, -v / 12) + (this.danger ? 0.5 : 0)); }
  /** 산꼭대기가 아니면 마무리를 짧게 하고 산길로 넘어간다 */ private short = false;
  private ending(real: number) {
    if (this.phase === 'end') { const a = this.endT; this.endT += real; const b = this.endT, x = (t: number) => a < t && b >= t; if (this.won && this.short) { this.actor.bow = b > 1.0 && b < 2.3 ? 1 : 0; if (x(0.7)) { if (this.hooks.flash()) this.inv = 0.4; this.hooks.sound.hush(0.4); } if (x(0.95)) this.rig.go('seat', 0.6); if (b > 2.35) { this.actor.bow = 0; this.endT = 0; this.climb.after(); } } else if (this.won) { this.actor.bow = b > 1.2 ? 1 : 0; if (x(0.75)) { if (this.hooks.flash()) this.inv = 0.55; this.hooks.sound.hush(0.5); } if (x(1.3)) { this.rig.go('seat', 0.6); this.hooks.sound.avalanche(); } if (b > 1.3) { this.ava = Math.min(1, (b - 1.3) / 5.2); this.fx.kick(0.0022 * Math.sin(Math.min(1, this.ava * 1.4) * Math.PI)); } this.stormy = 0.55 * smooth((b - 4.2) / 1.6) * (1 - smooth((b - 6.4) / 1.6)); if (b > 6.8) { this.phase = 'over'; this.ava = 0; } } else { if (x(0.8)) { this.hooks.sound.defeat(); this.rig.go('seat', 0.9); } if (x(1.0)) this.actor.gesture('clap'); if (x(1.1)) { this.candles(false); } this.stormy = 0.42 * smooth((b - 1.5) / 2); if (b > 2.6) this.phase = 'over'; } }
    if (this.phase === 'over') this.stormy = Math.max(this.stormy, 0); if (this.reveal > 0) { const a = this.reveal; this.reveal += real; this.stormy = smooth(this.reveal / 0.9) * (1 - smooth((this.reveal - 1.3) / 1.4)); if (a < 1.1 && this.reveal >= 1.1) { this.ava = 0; this.actor.bow = 0; this.climb.clear(); this.setup(this.climb.on ? this.climb.lay() : this.fresh()); this.candles(true); this.climb.herald(false); } if (this.reveal > 1.9) { this.reveal = 0; this.begin(); } } else if (this.phase !== 'end' && this.phase !== 'over') this.stormy *= Math.exp(-real * 2.5);
  }
  // ---- 개발자 메뉴의 확인용 판. 왕은 스스로 두지 않고, 저장하지 않으며, 나가면 하던 판으로 돌아온다
  /** 고민할 때 눈으로 훑는 자리 */ private scan = new THREE.Vector3(); private kept: { s: State | null; level: number; run: Run } | null = null;
  /** 벌이던 일을 모두 끊고 이 국면을 차린다 */
  private cut(s: State) {
    for (const m of this.promo?.men ?? []) { this.root.remove(m); (m.material as THREE.Material).dispose(); } this.promo = this.held = this.queued = this.st = this.after = this.want = this.wait = this.onLook = null; this.drag = this.won = false; this.legal = []; this.hover = -1; this.aiId++; this.lookId++;
    this.climb.clear(); this.hold = this.sweepT = this.inv = this.reveal = this.ava = this.stormy = this.endT = 0; this.actor.cut(); this.actor.bow = 0; this.actor.gaze = null; this.mood.act(); this.spells.cut(); this.setup(s); this.phase = 'mine'; this.boost = 1; this.danger = +this.threat(1); this.candles(s.turn > 0); if (this.rig.name === 'close') this.rig.go('seat', 0.3); }
  lab(s?: State) { this.kept ??= { s: this.state.winner || this.phase === 'end' || this.phase === 'over' || this.phase === 'storm' || this.phase === 'climb' ? null : load(save(this.state)), level: this.level, run: this.climb.run }; this.mood.off = true; this.cut(s ?? load(save(this.kept.s ?? this.fresh()))!); }
  unlab() { const k = this.kept; if (!k) return; this.kept = null; this.mood.off = false; this.level = k.level; this.climb.run = k.run; const s = this.climb.on ? this.climb.resume(k.run, k.s) : k.s ?? this.fresh(); this.cut(s ?? this.none()); this.rig.go('seat', 0.5); if (s) { this.climb.herald(false); this.turn(); } else { this.climb.stage(); this.climb.begin(); } }
  /** 산길의 한 자리를 본다(확인용) */ labClimb(what: Parameters<Climb['demo']>[0]) { this.lab(this.none()); this.climb.demo(what); }

  get inLab() { return !!this.kept; }
  /** 벌이던 일이 다 끝났는가 */ get quiet() { return (this.phase === 'mine' || this.phase === 'over' || (this.phase === 'climb' && this.climb.waiting)) && !this.held && !this.queued && !this.spells.busy && this.actor.idle; }
  /** 차려 둔 국면에서 한 수를 둔다 */
  demo(mv: Move) { if (this.state.turn > 0) this.poke(mv); else { this.rig.go('seat', 0.3); this.his(mv); } }
  /** 차려 둔 국면에서 첫 번째 물건을 쓴다 */
  demoUse(to: number) { if (this.state.turn > 0) this.spells.cast(0, to); else { this.phase = 'his'; this.rig.go('seat', 0.3); this.spells.perform(-1, 0, to, () => this.used()); } }
  /** 개발과 검사용: 화면 밖에서 수를 바로 둔다 */
  poke(mv: Move) { if (this.phase !== 'mine') return false; this.spells.deselect(); const m = this.man(mv.from)!; this.grab(m, 0, 0); this.queued = mv; return true; }
}
