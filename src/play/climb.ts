import * as THREE from 'three';
import * as U from '../game/run';
import { FOREVER, GALE, K, N, omen, PIERCE, RETURN, RIME, RUIN, SB, SN, SR, THRUST, type Outcome, type State } from '../game/chess';
import { deal, HAMMER } from '../game/items';
import { solidMaterial } from '../render/solid';
import { shared } from '../render/shared';
import { BOARD_TOP, makeFlame, SQ, squarePos } from '../scene/table';
import { HEIGHT } from '../scene/pieces';
import type { PeakModels } from '../scene/peak';
import { Relief } from '../scene/relief';
import type { ThingModels } from '../scene/things';
import { pieceMat } from './fx';
import type { Game } from './game';
import { Carry, inPow, outPow, smooth, strike, type Strike } from './motion';
import { crackLines, Thing } from './shelf';
/** 대국과 대국 사이: 보상을 고르고, 산으로 변한 체스판에서 내 킹을 옮기고, 들른 곳에서 일을 벌이고, 다음 대국을 차린다 */
type Wait = number | (() => boolean); type Script<T = void> = Generator<Wait, T, void>;
/** 다음 장면까지 */ const NEXT = -1;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), at = (q: number) => squarePos(q & 7, q >> 3), R = (a: number) => (Math.random() - 0.5) * 2 * a, TURN = 0.95;
/** 산길 위의 킹은 놓인 물건을 가리지 않게 조금 작다 */ const SMALL = 0.84;
const NAME = ['', '폰', '나이트', '비숍', '룩', '퀸', '킹'];
const MARK: [number, string][] = [[PIERCE, '줄을 따라 갈 때 앞을 막은 기물 하나를 지나친다.'], [RIME, '적을 잡으면 둘레의 적이 함께 얼어붙는다.'], [THRUST, '바로 앞에 선 적도 잡는다.'], [RETURN, '잃어도 다음 판에는 돌아온다.'], [SN, '나이트처럼도 뛴다.'], [SB, '비숍처럼도 간다.'], [SR, '룩처럼도 간다.']];
const told = (m: number) => MARK.find((q) => q[0] === m)![1], about = (t: number, m: number) => { const l = MARK.filter((q) => m & q[0]).map((q) => q[1]); return l.length ? l.join('\n') : NAME[t]; };
const LAW = ['', '눈보라가 한 줄씩 휩쓴다.\n눈이 쌓이는 줄에 서 있으면 얼어붙는다.', '바깥쪽 칸이 차례로 무너진다.\n떨리는 칸에 선 기물은 함께 떨어진다.', '눈보라가 줄을 얼리고, 바깥쪽 칸이 무너진다.\n눈이 쌓이거나 떨리는 칸을 피해야 한다.'];
const AHEAD = ['', '눈보라가 휩쓰는 자리다.', '발밑이 무너지는 자리다.', '눈보라가 치고 발밑이 무너진다.'];
interface Hop { a: THREE.Vector3; b: THREE.Vector3; t: number; d: number; h: number; end?: () => void }
/** 판 위에 서 있는 것 하나. 돋아나고, 들리고, 뛰어 옮겨 앉는다 */
class Obj {
  readonly g = new THREE.Group(); readonly p: THREE.Vector3; yaw = 0; size = 1; grow = 0; to = 1; private gv = 0; up = 0; want = 0; lit = 0; glow = 0; hop: Hop | null = null; free = false; /** 새긴 띠가 드러난 정도 */ mark = 0; u: U.Unit | null = null; h = 0.05; flame: { m: THREE.Mesh; lit: { value: number }; to: number; y: number } | null = null; dying = false; lag = 0;
  private tones: { v: THREE.Vector3; b: THREE.Vector3 }[] = []; private marks: THREE.IUniform[] = [];
  constructor(parts: [THREE.BufferGeometry, THREE.Material][], p: THREE.Vector3) { this.p = p.clone(); for (const [g, m] of parts) { const q = new THREE.Mesh(g, m), t = (m as THREE.ShaderMaterial).uniforms; q.layers.enable(1); q.frustumCulled = false; this.g.add(q); if (t?.uTone) this.tones.push({ v: t.uTone.value, b: (t.uTone.value as THREE.Vector3).clone() }); if (t?.uMark) this.marks.push(t.uMark); } this.g.position.copy(p); this.g.scale.setScalar(0.001); }
  now() { this.grow = this.to; this.gv = 0; return this; }
  jump(b: THREE.Vector3, d = 0.46, h = 0.06, wait = 0, end?: () => void) { this.hop = { a: this.p.clone(), b: b.clone(), t: -wait, d, h, end }; }
  update(dt: number, time: number) {
    if (this.lag > 0) this.lag -= dt; else for (let left = Math.min(dt, 0.05); left > 1e-6; left -= 1 / 120) { const s = Math.min(left, 1 / 120); this.gv += ((this.to - this.grow) * 320 - this.gv * 21) * s; this.grow += this.gv * s; } if (this.to === 0 && this.grow < 0) this.grow = 0;
    this.up += (this.want - this.up) * (1 - Math.exp(-dt * 13)); this.lit += (this.glow - this.lit) * (1 - Math.exp(-dt * 12)); const l = this.lit; for (const t of this.tones) if (l >= 0) t.v.set(t.b.x + 0.55 * l, t.b.y + 0.6 * l, Math.min(5, t.b.z + 0.7 * l)); else t.v.set(t.b.x + 0.9 * l, t.b.y + 1.15 * l, t.b.z + l); for (const m of this.marks) m.value = this.mark;
    if (this.flame) { const f = this.flame; f.lit.value += (f.to * Math.min(1, this.grow) - f.lit.value) * (1 - Math.exp(-dt * 7)); f.m.visible = f.lit.value > 0.02; }
    if (this.free) return; let sy = 1, lean = 0, dx = 0, dz = 0; const o = this.hop; if (o) { o.t += dt; const k = Math.max(0, o.t / o.d); if (k >= 1) { this.p.copy(o.b); this.hop = null; o.end?.(); } else if (k > 0) { const e = smooth((k - 0.14) / 0.72); this.p.lerpVectors(o.a, o.b, e); this.p.y += 4 * o.h * e * (1 - e); sy = k < 0.14 ? 1 - 0.13 * Math.sin((k / 0.14) * Math.PI) : k > 0.86 ? 1 - 0.12 * Math.sin(((k - 0.86) / 0.14) * Math.PI) : 1 + 0.05 * Math.sin(e * Math.PI); const d = Math.hypot(o.b.x - o.a.x, o.b.z - o.a.z) || 1; lean = 0.42 * Math.sin(e * Math.PI * 2) * -1; dx = (o.b.x - o.a.x) / d; dz = (o.b.z - o.a.z) / d; } }
    this.g.position.copy(this.p); this.g.position.y += 0.026 * this.up + 0.0018 * this.up * Math.sin(time * 2.4); this.g.quaternion.setFromAxisAngle(V(dz, 0, -dx), lean).multiply(new THREE.Quaternion().setFromAxisAngle(Y, this.yaw + this.up * 0.2 * Math.sin(time * 1.1))); const s = Math.max(0.001, this.grow * this.size), w = 1 / Math.sqrt(sy); this.g.scale.set(s * w, s * sy, s * w);
  }
}
interface Opt { o: Obj; say: string }
export class Climb {
  /** 끄면 예전처럼 서른두 기물로 한 판씩 둔다(주소 끝에 ?classic, 검사용) */ on = true; run!: U.Run; readonly relief: Relief; readonly root = new THREE.Group(); /** 화면이 어두워진 정도 */ gloom = 0;
  private co: Script | null = null; private wait: Wait = 0; private t = 0; private figs: Obj[] = []; private king: Obj | null = null; private props = new Map<number, Obj>(); private objs = new Set<Obj>(); private slabs: Obj[] = []; private ids = 0; private pid = 0; private sayT = 0; private back: U.Unit[] = [];
  // 고르는 중
  private mode: 'none' | 'pick' | 'roam' = 'none'; private opts: Opt[] = []; private sel = -1; private ans: number | undefined; private leave = false; private press: number | null = null; private ask = ''; private rest = 0.5;
  // 길 위의 킹
  private carry = new Carry(); private held = false; private drag = false; private aim = -1; private lift = 0; private x0 = 0; private y0 = 0; private ox = 0; private oy = 0; private under = false; private want = V(0, 0, 0); private st: { s: Strike; t: number; on: (k: string) => void } | null = null;
  // 왕의 규칙
  private seen = ''; private cracks = new Map<number, THREE.Mesh>(); private fire: Obj | null = null;
  constructor(private G: Game, private M: ThingModels, private A: PeakModels, board: THREE.Group) { this.relief = new Relief(board.userData.tiles, A); board.add(this.relief.group); }
  private get S() { return this.G.hooks.sound; }
  // ---- 만들기
  private put(o: Obj, now = false) { this.objs.add(o); this.root.add(o.g); if (now) o.now(); return o; }
  private kill(o: Obj) { this.objs.delete(o); this.root.remove(o.g); o.g.traverse((m) => { const q = (m as THREE.Mesh).material as THREE.Material | undefined; q?.dispose(); }); }
  /** 눈 속으로 사그라든다 */ private sink(o: Obj, wait = 0) { o.to = 0; o.dying = true; o.lag = wait; if (o.flame) o.flame.to = 0; }
  private fig(u: U.Unit, side: 1 | -1, p: THREE.Vector3) { const o = this.put(new Obj([[this.G.models.whole[u.t], pieceMat(side, 40 + (this.ids++ % 60))]], p)); o.u = u; o.h = HEIGHT[u.t] * 0.9; o.mark = u.m ? side : 0; o.yaw = (side < 0 ? Math.PI : 0) + (u.t === N ? (p.x < 0 ? -1 : 1) * side * TURN : 0); return o; }
  private id() { return 110 + (this.pid++ % 18); }
  private prop(n: U.Node, now = false) {
    const id = this.id(), A = this.A, W = this.G.models.whole, dark = () => pieceMat(-1, id), stop = !U.isFight(n.kind), p = this.relief.at(n.sq), S = (tone: [number, number, number], kind: Parameters<typeof solidMaterial>[0]['kind'], spec = 0.6) => solidMaterial({ id, edge: 2, tone, kind, spec, grain: 0.8 }); if (stop) p.add(V(-0.0120, 0, 0)); let l: [THREE.BufferGeometry, THREE.Material][];
    switch (n.kind) { case 'forge': l = [[A.anvil, S([1.0, 2.8, 4.8], 'METAL', 1.4)]]; break; case 'altar': l = [[A.bowl, S([1.0, 2.6, 4.2], 'PIECE', 0.4)]]; break; case 'fire': l = [[A.pyre, S([0.5, 1.7, 3.4], 'PIECE', 0.3)]]; break; case 'stranger': l = [[A.lamp, S([0.3, 1.3, 3.2], 'METAL', 1.3)], [A.pane, S([4.0, 4.8, 5], 'WAX', 0)]]; break;
      case 'duel': l = [[W[N], dark()]]; break; case 'elite': l = [[W[4], dark()], [A.crown, S([1.4, 3.2, 5], 'METAL', 1.4)]]; break; default: l = [[W[K], dark()]]; }
    const o = new Obj(l, p); o.h = 0.055; o.size = stop ? 0.96 : n.kind === 'summit' ? 1.22 : 1; o.yaw = n.kind === 'duel' ? Math.PI - ((n.sq & 7) < 4 ? 1 : -1) * TURN : n.kind === 'forge' ? -0.5 : n.kind === 'stranger' ? 0.5 : stop ? 0.3 : Math.PI; if (n.kind === 'elite') { const c = o.g.children[1]; c.position.y = HEIGHT[4] - 0.0045; c.scale.setScalar(1.12); o.h = 0.075; } if (n.kind === 'summit') o.h = 0.12;
    if (n.kind === 'fire' || n.kind === 'altar') { const lit = { value: 0 }, m = makeFlame(n.sq * 3.1, lit); m.frustumCulled = false; m.position.y = n.kind === 'fire' ? 0.014 : 0.030; o.g.add(m); o.flame = { m, lit, to: n.kind === 'fire' ? 0.9 : 0, y: m.position.y }; }
    this.props.set(n.sq, this.put(o, now)); return o; }
  /** 군대가 기다리는 자리. 세로 화면에선 보드 앞, 가로 화면에선 오른쪽 */
  private seat(i: number) { return this.G.spells.wide ? V(0.330 + 0.058 * (i % 4), 0, -0.175 + 0.066 * (i >> 2)) : i < 8 ? V(-0.201 + 0.0574 * i, 0, 0.318) : V(-0.105 + 0.0565 * (i - 8), 0, 0.385); }
  private reseat() { this.figs.forEach((f, i) => { const s = this.seat(i); if (f.p.distanceTo(s) > 0.004 && !f.hop) f.jump(s, 0.40, 0.035, i * 0.02, () => this.tap1(f)); }); }
  layout() { if (this.G.phase === 'climb') this.figs.forEach((f, i) => { if (!f.hop && !f.free) f.p.copy(this.seat(i)); }); this.slabs.forEach((s, i) => s.p.copy(this.slabAt(i))); }
  private tap1(f: Obj, k = 0.4) { this.S.land(f.u?.t ?? 1, k); this.G.fx.snow(f.p, 6, 0.14, 0.10, 0.8); }
  // ---- 처음과 이어 하기
  fresh() { this.run = U.begin((Math.random() * 0x7fffffff) | 0); }
  /** 이번 대국의 국면. 물건을 나눠 준다 */ lay() { this.G.level = U.level(this.run); return deal(U.battle(this.run), Math.random); }
  /** 저장된 자리에서 이어 간다. 대국 중이면 국면을, 아니면 null */
  resume(run: U.Run, s: State | null): State | null { this.run = run; if (run.phase !== 'fight') return null; const n = this.lay(); return s ?? n; }
  /** 대국이 아닌 자리의 모습을 바로 차린다 */
  stage() { this.clear(); this.figs = this.run.army.map((u, i) => this.put(this.fig(u, 1, this.seat(i)), true)); this.king = this.put(this.fig({ t: K, m: 0 }, 1, this.run.phase === 'road' ? at(this.run.at) : at(4)), true); if (this.run.phase === 'road') { this.ridge(true); this.king.p.copy(this.foot(this.run.at)); this.king.size = SMALL; } }
  /** 눈보라가 걷힌 뒤 */
  begin() { if (this.run.phase === 'fight') { this.herald(true); return false; } this.G.phase = 'climb'; this.G.rig.go('road', 0.8); this.play(this.flow(true)); return true; }
  clear() { this.co = null; this.wait = 0; this.mode = 'none'; this.opts = []; this.press = null; this.held = this.drag = false; this.st = null; this.fire = null; this.gloom = 0; this.hush(); for (const o of [...this.objs]) this.kill(o); this.figs = []; this.props.clear(); this.king = null; this.slabs = []; this.relief.flat(); this.uncrack(); this.G.fx.floor = null; if (this.tool) { this.root.remove(this.tool.g); this.tool.dispose(); this.tool = null; } }
  // ---- 이야기의 흐름
  private play(g: Script) { this.co = g; this.wait = 0; }
  private *tween(d: number, f: (k: number) => void): Script { const a = this.t; for (;;) { const k = Math.min(1, (this.t - a) / d); f(k); if (k >= 1) return; yield NEXT; } }
  /** 이긴 판을 거둔다. 이때 저장해 두므로 연출 중에 꺼도 잃지 않는다 */
  won(s: State) { this.back = U.reap(this.run, s); U.spoils(this.run); }
  get last() { return this.run.fight.kind === 'summit'; }
  after() { this.G.phase = 'climb'; this.G.boost = 1; this.play(this.flow(false)); }
  private *flow(resumed: boolean): Script {
    const G = this.G, run = this.run; G.actor.gesture(null); if (!resumed) yield* this.harvest(); else if (run.phase === 'loot') yield 0.7; if (run.phase === 'loot') yield* this.loot(); if (run.phase !== 'road') return;
    if (!resumed || !this.props.size) yield* this.riseUp(); else { yield 0.8; } if (!run.done) yield* this.visit();
    for (;;) { const q = yield* this.roam(); if (q < 0) { yield* this.visit(); continue; } yield* this.walk(q); const now = this.run as U.Run; if (now.phase === 'fight') { yield* this.muster(); return; } if (!now.done) yield* this.visit(); } }
  /** 판을 거둔다: 남은 적은 바스러지고 내 기물은 앞으로 모인다 */
  private *harvest(): Script {
    const G = this.G, men = [...G.men], mine = men.filter((m) => m.side > 0 && m.type !== K).sort((a, b) => a.sq - b.sq), k = men.find((m) => m.type === K && m.side > 0)!; this.lawEnd(); for (const s of this.slabs) this.sink(s, 0.2); this.slabs = []; G.rig.go('road', 0.7); G.spells.leave();
    this.figs = mine.map((m) => { const f = this.put(this.fig({ t: m.type, m: G.state.mark[m.sq] }, 1, at(m.sq)), true); f.yaw = m.yaw; return f; }); this.king = this.put(this.fig({ t: K, m: 0 }, 1, at(k.sq)), true); this.figs.forEach((f, i) => { f.u = this.run.army[i]; }); const foes = men.filter((m) => m.side < 0); G.empty(foes);
    for (const m of foes.sort((a, b) => b.sq - a.sq)) { const p = at(m.sq); G.men = G.men.filter((q) => q !== m); G.fx.shatter(m.type, -1, p, m.m.quaternion, (c) => V(c.x * 5 + R(0.08), 0.02 + c.y, c.z * 5 + R(0.08)), 5); G.drop(m); this.S.tick(0.9); this.S.land(1, 0.4); G.fx.snow(p, 16, 0.18, 0.18); yield 0.075; }
    yield 0.25; G.fx.sweep(V(0, 0, 0.2)); let n = 0; for (const f of this.figs) { const i = n++; f.jump(this.seat(i), 0.50, 0.075, i * 0.075, () => this.tap1(f, 0.55)); } this.king.jump(at(4), 0.5, 0.05, 0.1, () => this.tap1(this.king!, 0.7)); yield 0.5 + n * 0.075;
    for (const u of this.back) { const f = this.put(this.fig(u, 1, this.seat(n))); f.u = this.run.army[n++]; this.figs.push(f); this.S.shimmer(); G.fx.snow(f.p, 40, 0.3, 0.6, 1.1); yield 0.3; } this.back = []; }
  // ---- 고르기: 한 번 누르면 들리며 설명, 한 번 더 누르면 결정
  private *choose(opts: Opt[], ask: string, leave: boolean, dim = 0.5): Script<number> {
    const G = this.G; this.opts = opts; this.sel = -1; this.ans = undefined; this.leave = leave; this.mode = 'pick'; this.ask = ask; this.rest = dim; G.boost = 1; for (const q of opts) q.o.glow = dim; G.hooks.say(ask); yield () => this.ans !== undefined; this.mode = 'none'; for (const q of opts) { q.o.glow = 0; q.o.want = 0; } G.hooks.say(''); this.opts = []; return this.ans!; }
  private *who(l: number[], ask: string): Script<number> { this.figs.forEach((f, i) => { f.glow = l.includes(i) ? 0.5 : -1; }); const k = yield* this.choose(l.map((i) => ({ o: this.figs[i], say: about(this.run.army[i].t, this.run.army[i].m) })), ask, true); for (const f of this.figs) f.glow = 0; return k < 0 ? -1 : l[k]; }
  /** 잃은 기물이 빛으로 서면 하나를 고른다 */
  private *fallen(ask: string): Script<number> {
    const L = this.run.lost, S = this.S; for (const f of this.figs) f.to = 0; yield 0.18; const g = L.map((u, i) => { const o = this.put(this.fig(u, 1, this.seat(i))); o.lag = i * 0.05; o.lit = o.glow = -0.9; return o; }); S.shimmer(); yield 0.25; const k = yield* this.choose(g.map((o, i) => ({ o, say: about(L[i].t, L[i].m) })), ask, true, -0.75); this.fire = null;
    for (const [i, o] of g.entries()) if (i !== k) this.sink(o); if (k < 0) { for (const f of this.figs) f.to = 1; return -1; } const o = g[k]; o.want = 0; this.ghost = o; return k; }
  private ghost: Obj | null = null;
  // ---- 보상
  private *loot(): Script {
    const G = this.G, S = this.S, run = this.run, n = run.loot.length, X = n === 3 ? [0, 3, 6] : n === 2 ? [1, 5] : [3]; const toks: Obj[] = []; S.grind(1.1); G.fx.kick(0.0016);
    run.loot.forEach((_, i) => { for (const f of [X[i], X[i] + 1]) for (const r of [3, 4]) this.relief.lift(f + r * 8, 0.046, i * 0.14, 0.55, f === X[i] && r === 3 ? () => { S.land(4, 0.8); G.fx.snow(V((X[i] - 3) * SQ, BOARD_TOP + 0.03, 0), 34, 0.35, 0.25); G.fx.kick(0.0012); } : undefined); }); yield 0.45 + n * 0.14;
    run.loot.forEach((l, i) => { const p = V((X[i] - 3) * SQ, BOARD_TOP + 0.046, 0), id = this.id(); let o: Obj; if (l.kind === 'piece') { o = this.fig({ t: l.t, m: 0 }, 1, p); o.size = 1.25; } else if (l.kind === 'mark') { o = this.put(new Obj([[this.A.chisel, solidMaterial({ id, edge: 2, tone: [0.8, 2.6, 4.6], kind: 'METAL', spec: 1.4 })]], p)); o.size = 1.7; o.yaw = 0.7; o.h = 0.03; } else { const u = run.lost[0], sh = G.models.shards[u.t]; o = this.put(new Obj(sh.map((s) => [s.geo, pieceMat(1, id)]), p)); o.h = 0.04; o.size = 1.25; o.g.children.forEach((m, k) => { const a = k * 2.4, r = 0.010 + 0.017 * ((k * 37) % 10) / 10; m.position.set(Math.sin(a) * r, sh[k].r * 0.45, Math.cos(a) * r); m.rotation.set(k * 1.7, k * 2.3, k); }); } o.lag = i * 0.12; toks.push(o); }); S.shimmer(); yield 0.35;
    let l = run.loot.map((q, i) => ({ q, o: toks[i] }));
    while (run.phase === 'loot') {
      const i = yield* this.choose(l.map(({ q, o }) => ({ o, say: q.kind === 'piece' ? `${NAME[q.t]} 하나가 군대에 든다.` : q.kind === 'mark' ? '기물 하나에 새긴다.\n' + told(q.m) : '잃은 기물 하나를 되찾는다.' })), '', false), { q, o } = l[i]; let who = -1;
      if (q.kind === 'mark') { const c = yield* this.who(U.forgeable(run, q.m), '새길 기물을 고른다.'); if (c < 0) continue; who = c; } else if (q.kind === 'back') { who = yield* this.fallen('되찾을 기물을 고른다.'); if (who < 0) continue; }
      U.take(run, i, who); G.store(); l = l.filter((k) => k.o !== o); if (q.kind === 'piece') { o.u = run.army[run.army.length - 1]; const s = this.seat(this.figs.length); this.figs.push(o); o.size = 1; o.jump(s, 0.62, 0.10, 0, () => { this.tap1(o, 1); G.fx.slam(s.x, s.z, 0.4); G.fx.snow(s, 26, 0.3, 0.3); }); S.pick(q.t); yield 0.75; } else if (q.kind === 'mark') yield* this.carve(o, this.figs[who]); else { this.sink(o); yield* this.returns(o.p.clone().setY(o.p.y + 0.02)); }
      const keep = run.loot; for (const k of l) if (!keep.includes(k.q)) this.sink(k.o); l = l.filter((k) => keep.includes(k.q)); }
    for (const k of l) this.sink(k.o); S.grind(0.7); for (let q = 24; q < 40; q++) if (this.relief.y[q]) this.relief.lift(q, 0, 0.05, 0.40); yield 0.5; }
  /** 정이 날아가 세 번 새긴다 */
  private *carve(c: Obj, f: Obj): Script {
    const G = this.G, a = c.g.position.clone(), qa = c.g.quaternion.clone(), s0 = c.g.scale.x, left = !G.spells.wide && f.p.x < -0.02, side = new THREE.Quaternion().setFromAxisAngle(Y, G.spells.wide ? -0.80 : left ? -1.90 : -1.25), out = (x: number, y: number, z: number) => V(x, y, z).applyQuaternion(side), tipQ = side.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0.62))), b = f.p.clone().add(out(0.050, 0.034, 0)); /* 옆 기물 사이로 비스듬히 들어온다 */ c.free = true; G.rig.focus(f.p, 0.45, left ? 1 : -1); /* 촛대에 가리지 않는 쪽에서 본다 */ this.S.whoosh(0.7);
    yield* this.tween(0.42, (k) => { const e = smooth(k); c.g.position.lerpVectors(a, b, e); c.g.position.y += 0.09 * Math.sin(e * Math.PI); c.g.quaternion.copy(qa).slerp(tipQ, e); c.g.scale.setScalar(s0 + (1.05 - s0) * e); });
    for (let i = 0; i < 3; i++) { yield* this.tween(0.13, (k) => { c.g.position.copy(b).add(out(0.012, 0.009, 0).multiplyScalar(outPow(k))); }); yield* this.tween(0.055, (k) => { c.g.position.copy(b).add(out(0.012, 0.009, 0).multiplyScalar(1 - 1.35 * inPow(k, 2))); }); this.spark(f.p.clone().add(out(0.018, 0.005, 0)), i); f.mark = (i + 1) / 3; yield 0.07; } G.flash(0.05); c.free = false; c.p.copy(c.g.position); this.sink(c); yield 0.30; G.rig.go('road', 0.5); yield 0.25; }
  private spark(p: THREE.Vector3, i: number) { const G = this.G, eye = G.rig.cam.position; this.S.clang(i); G.fx.stop(0.045); G.fx.kick(0.0022 + 0.0008 * i); G.fx.snow(p, 26 + 8 * i, 0.55, 0.75, 0.8); for (let k = 0; k < 5 + i; k++) { const a = Math.random() * 6.28, d = V(Math.sin(a), 0.5 + Math.random() * 0.9, Math.cos(a)).multiplyScalar(0.035 + 0.03 * Math.random()); G.fx.streak([p.clone(), p.clone().addScaledVector(d, 0.55), p.clone().add(d).add(V(0, -0.006, 0))], 0.0011, 0.22, eye); } G.hop(p, 0.10); }
  /** 빛이던 기물이 from 의 불꽃에서 돌이 되어 돌아온다 */
  private *returns(from: THREE.Vector3): Script {
    const G = this.G, g = this.ghost!; this.ghost = null; for (const [i, f] of this.figs.entries()) { f.to = 1; f.lag = 0.15 + i * 0.03; } this.S.whoosh(0.9); g.jump(from, 0.55, 0.08); yield 0.52; this.sink(g); G.fx.snow(from, 70, 0.4, 0.8, 1.2); this.S.ignite(); G.flash(0.05); G.fx.kick(0.002); const u = this.run.army[this.run.army.length - 1], f = this.put(this.fig(u, 1, from)); this.figs.push(f); yield 0.42; G.rig.go('road', 0.45); yield 0.12; const s = this.seat(this.figs.length - 1); f.jump(s, 0.55, 0.09, 0, () => { this.tap1(f, 0.9); G.fx.snow(s, 20, 0.3, 0.3); }); yield 0.65; }
  // ---- 산길
  /** 칸의 높이: 길을 따라 솟은 능선, 양옆은 비탈 */
  private height(q: number) { const f = q & 7, r = q >> 3, L = this.run.nodes.filter((n) => n.sq >> 3 === r).map((n) => n.sq & 7), d = L.length ? Math.max(0, Math.min(...L) - f, f - Math.max(...L)) : 0, j = Math.sin(q * 12.9898) * 43758.5, k = j - Math.floor(j); return Math.max(0.0008, 0.010 + r * 0.0205 + (r === 7 && !d ? 0.016 : 0) + (d ? -0.0125 * d - 0.004 + 0.018 * (k - 0.4) : 0.003 * (k - 0.5))) * (r <= this.run.storm ? 0.45 : 1); }
  private ridge(now: boolean) {
    const X = this.relief, G = this.G, storm = this.run.storm; G.fx.floor = (x, z) => X.floor(x, z); for (let q = 0; q < 64; q++) { const r = q >> 3, n = U.nodeAt(this.run, q), gone = r <= storm, k = Math.abs(Math.sin(q * 78.233) * 43758.5) % 1; X.lift(q, this.height(q), now ? 0 : 0.06 + r * 0.085 + Math.abs((q & 7) - 3.5) * 0.03, now ? 0.01 : 0.62, !now && (q & 7) === 3 ? () => { this.S.land(4, 0.5 + r * 0.06); G.fx.kick(0.0014 + r * 0.00025); } : undefined); if (!n || gone) { X.cover(q, gone ? 1.7 : 0.45 + 0.55 * k); X.plant(q, gone ? 0 : k > 0.42 ? 1 : 0); } }
    if (now) { X.settle(); for (const n of this.run.nodes) if (this.there(n)) this.prop(n, true); } }
  /** 아직 길에 놓여 있는가 */ private there(n: U.Node) { const r = n.sq >> 3; return r > this.run.storm && r > 0 && !(U.isFight(n.kind) && r <= this.run.at >> 3); }
  private foot(q: number) { const p = this.relief.at(q), n = U.nodeAt(this.run, q); return n && !U.isFight(n.kind) ? p.add(V(0.0180, 0, -0.0120)) : p; }
  private *riseUp(): Script {
    const G = this.G, S = this.S, run = this.run, kg = this.king!, X = this.relief; G.rig.go('road', 0.6); kg.jump(at(run.at), 0.45, 0.05, 0, () => this.tap1(kg, 0.8)); yield 0.5; S.hush(0.12); yield 0.1; S.grind(2.2); S.avalanche2(); G.fx.kick(0.003); this.ridge(false); kg.free = true; kg.size = SMALL; for (let r = 0; r < 8; r++) for (let k = 0; k < 2; k++) G.fx.snow(V(R(0.22), BOARD_TOP + 0.02, (3.5 - r) * SQ), 22, 0.5, 0.5, 1);
    yield* this.tween(1.35, () => { kg.g.position.copy(this.foot(run.at)); kg.p.copy(kg.g.position); G.fx.kick(0.0012); }); kg.free = false; const l = run.nodes.filter((n) => this.there(n)); for (const n of l) { const o = this.prop(n); o.lag = 0.02; G.fx.snow(X.at(n.sq), 12, 0.2, 0.25); S.land(U.isFight(n.kind) ? 4 : 2, 0.35); yield U.isFight(n.kind) ? 0.05 : 0.07; } yield 0.25; }
  /** 킹을 옮길 칸을 기다린다. 지금 칸의 일을 다시 하겠다면 -1 */
  private *roam(): Script<number> { this.ans = undefined; this.sel = this.aim = -1; this.mode = 'roam'; this.G.boost = 1; this.G.rig.go('road', 0.5); this.G.light(); yield () => this.ans !== undefined && (this.ans < 0 || this.lift > 0.72); this.mode = 'none'; this.G.hooks.say(''); this.G.light(); return this.ans!; }
  private *walk(q: number): Script {
    const G = this.G, S = this.S, run = this.run, kg = this.king!, from = this.foot(run.at), n = U.walk(run, q), fight = U.isFight(n.kind), to = this.foot(q), o = this.props.get(q)!; G.store(); this.held = false; const pose = { p: V(0, 0, 0), q: new THREE.Quaternion() }; this.carry.pose(0.08, pose.p, pose.q); if (fight) { G.rig.focus(to, 0.40); } const dir = to.clone().sub(from).setY(0).normalize();
    this.st = { s: strike(K, pose, to, fight ? to : null, from), t: 0, on: (k) => { if (k === 'hush') { S.whoosh(1); S.hush(0.12); G.fx.slow(0.35, 0.22); } if (k === 'hit') { this.props.delete(q); for (const m of n.kind === 'summit' ? [K] : n.kind === 'elite' ? [4] : [N]) G.fx.shatter(m, -1, to, o.g.quaternion, (c) => dir.clone().multiplyScalar(0.5 + Math.random() * 0.6).add(V(c.x * 24 + R(0.2), 0.35 + Math.random() * 0.8, c.z * 24 + R(0.2)))); this.kill(o); S.hit(K, 4, 0); G.fx.stop(0.14); G.fx.slam(to.x, to.z, 1.7); G.fx.kick(0.006); G.fx.snow(to, 90, 0.8, 0.7, 1.2); G.rig.punch = 1.5; G.flash(0.05); } if (k === 'land') { S.land(K, fight ? 0.6 : 1); G.fx.snow(to, 26, 0.34, 0.24); G.fx.slam(to.x, to.z, 0.5); if (!fight) G.fx.stop(0.03); } } }; kg.free = true;
    yield () => !this.st; kg.free = false; kg.p.copy(to); if (fight) { yield 0.35; return; } yield* this.gust(); if (!run.done) yield 0.1; }
  /** 눈보라가 한 줄 더 따라붙는다 */
  private *gust(): Script {
    const G = this.G, r = this.run.storm, X = this.relief; G.stormy = 0.30; this.S.gust(1); if (r < 0) { yield 0.35; return; } for (let q = r * 8; q < r * 8 + 8; q++) { X.lift(q, this.height(q), (q & 7) * 0.05, 0.5); X.cover(q, 1.7); X.plant(q, 0); G.fx.snow(X.at(q), 24, 0.45, 0.25, 1.2, V(1.2, 0, 0)); const o = this.props.get(q); if (o) { this.sink(o); this.props.delete(q); } } for (let k = 0; k < 5; k++) { G.stormy = 0.34; yield 0.08; } yield 0.2; }
  // ---- 들르는 곳
  private *visit(): Script {
    const run = this.run, n = U.nodeAt(run, run.at)!, o = this.props.get(n.sq); if (!o || run.done) return; const G = this.G, S = this.S, p = o.p.clone();
    if (n.kind === 'forge') {
      const w = yield* this.who(U.forgeable(run, n.x), '새길 기물을 고른다.\n' + told(n.x)); if (w < 0) return; U.engrave(run, w, n.x); run.done = true; G.store(); const f = this.figs[w], home = this.seat(w), top = p.clone().add(V(0, 0.0445 * o.size, 0)); S.pick(f.u!.t); f.jump(top.clone().add(V(0, 0.012, 0)), 0.5, 0.07); yield 0.12; G.rig.focus(p, 0.5); yield 0.38;
      const lie = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0, 1.45)), q0 = f.g.quaternion.clone(), r = 0.013, lay = top.clone().add(V(HEIGHT[f.u!.t] * 0.36, r, 0)), a = f.g.position.clone(); f.free = true; yield* this.tween(0.16, (k) => { f.g.quaternion.copy(q0).slerp(lie, inPow(k, 2)); f.g.position.lerpVectors(a, lay, inPow(k, 2)); }); S.land(2, 0.5);
      yield* this.hammer(lay.clone().add(V(-0.006, r * 0.9, 0)), (i) => { this.spark(lay.clone().add(V(-0.004, r, 0.004)), i); f.mark = (i + 1) / 3; if (i === 2) G.flash(0.06); }); const b = f.g.position.clone(); yield* this.tween(0.22, (k) => { f.g.quaternion.copy(lie).slerp(q0, smooth(k)); f.g.position.lerpVectors(b, a, smooth(k)); f.g.position.y += 0.02 * Math.sin(k * Math.PI); }); f.p.copy(a); f.free = false; G.rig.go('road', 0.5); f.jump(home, 0.52, 0.08, 0, () => this.tap1(f, 0.8)); yield 0.6;
    } else if (n.kind === 'altar') {
      const i = yield* this.who(U.offerings(run), '바칠 기물을 고른다.\n그 움직임은 다른 기물에게 깃든다.'); if (i < 0) return; const F = this.figs[i]; F.jump(this.over(p), 0.5, 0.07); S.pick(F.u!.t); yield 0.45; const l = U.heirs(run, i); F.glow = 1; const h = yield* this.who(l, '깃들 기물을 고른다.'); if (h < 0) { F.jump(this.seat(i), 0.45, 0.06, 0, () => this.tap1(F)); yield 0.4; yield* this.visit(); return; }
      const H = this.figs[h]; U.sacrifice(run, i, h); run.done = true; G.store(); G.rig.focus(p, 0.5); yield 0.45; const a = F.p.clone(), bowl = p.clone().add(V(0, 0.030, 0)); F.free = true; S.hush(0.15); yield* this.tween(0.30, (k) => { F.g.position.lerpVectors(a, a.clone().add(V(0, 0.018, 0)), outPow(k)); }); const c = F.g.position.clone(); yield* this.tween(0.09, (k) => F.g.position.lerpVectors(c, bowl, inPow(k, 3)));
      G.fx.shatter(F.u!.t, 1, bowl, F.g.quaternion, (s) => V(s.x * 16 + R(0.12), 0.35 + Math.random() * 0.5, s.z * 16 + R(0.12))); this.figs.splice(i, 1); this.kill(F); S.hit(1, F.u!.t, 1); S.ignite(); G.fx.stop(0.08); G.fx.kick(0.004); G.fx.snow(bowl, 60, 0.4, 0.9, 1.1); G.flash(0.05); o.flame!.to = 1.9; this.fire = o; yield 0.55; G.rig.go('road', 0.45); yield 0.3;
      const z = H.p.clone().setY(H.p.y + 0.03), mid = bowl.clone().lerp(z, 0.5).setY(bowl.y + 0.16), pts = Array.from({ length: 15 }, (_, k) => { const t = k / 14, u = 1 - t; return bowl.clone().multiplyScalar(u * u).addScaledVector(mid, 2 * u * t).addScaledVector(z, t * t); }); G.fx.streak(pts, 0.0042, 0.55, G.rig.cam.position); S.beam(0); yield 0.24; H.mark = 1; H.glow = 1; H.jump(H.p, 0.4, 0.035, 0, () => this.tap1(H, 0.8)); G.fx.snow(z, 40, 0.3, 0.5, 1); S.shimmer(); yield 0.5; H.glow = 0; o.flame!.to = 0; S.snuff(false); this.reseat(); yield 0.45; this.fire = null;
    } else if (n.kind === 'fire') {
      this.fire = o; o.flame!.to = 1.5; S.ignite(); const k = yield* this.fallen('불 곁으로 부를 기물을 고른다.'); if (k < 0) { o.flame!.to = 0.9; yield 0.2; return; } U.rescue(run, k); run.done = true; G.store(); this.fire = o; o.flame!.to = 2.2; G.rig.focus(p, 0.5); yield* this.returns(p.clone().add(V(0, 0.020, 0))); o.flame!.to = 0; S.snuff(false); G.fx.snow(p, 16, 0.08, 0.4, 0.9); this.fire = null; yield 0.2;
    } else if (n.kind === 'stranger') {
      const w = yield* this.who(run.army.map((_, i) => i), '두고 갈 기물을 고른다.\n무엇이 되어 돌아올지는 모른다.'); if (w < 0) return; const f = this.figs[w], u = U.swap(run, w), pane = (o.g.children[1] as THREE.Mesh); run.done = true; G.store(); const by = this.relief.at(n.sq).add(V(0.006, 0, 0.020)); S.pick(f.u!.t); f.jump(by, 0.5, 0.08, 0, () => this.tap1(f, 0.6)); yield 0.15; G.rig.focus(p, 0.5); yield 0.5;
      S.snuff(false); S.hush(0.5); pane.visible = false; this.gloom = 1.9; yield 0.45; this.kill(f); const g = this.put(this.fig(u, 1, by)); g.yaw += 0.4; this.figs[w] = g; g.lag = 0.6; S.gust(0.6); G.fx.snow(by, 70, 0.45, 0.5, 1.2); yield 0.6; pane.visible = true; this.gloom = 0; S.snuff(true); S.shimmer(); G.flash(0.05); G.fx.snow(by, 30, 0.3, 0.5); yield 0.75; G.rig.go('road', 0.5); g.jump(this.seat(w), 0.55, 0.08, 0, () => this.tap1(g, 0.8)); yield 0.65; } }
  private over(p: THREE.Vector3) { return p.clone().add(V(0, 0.062, 0)); }
  private tool: Thing | null = null;
  /** 망치가 세 번 내려친다. p 는 때릴 자리 */
  private *hammer(p: THREE.Vector3, hit: (i: number) => void): Script {
    const T = (this.tool = new Thing(this.M, HAMMER, 128, 1)), grip = V(-0.036, 0.0118, 0), face = V(0.052, 0.0165, 0.033), yaw = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI + 0.35), flat = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2); T.acting = true; this.root.add(T.g);
    const pose = (a: number, k: number) => { const q = yaw.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a)).multiply(flat), q0 = yaw.clone().multiply(flat), hand = p.clone().sub(face.clone().sub(grip).applyQuaternion(q0)); T.g.quaternion.copy(q); T.g.position.copy(hand).add(V(0.10 * (1 - k), 0.05 * (1 - k) + 0.022 * Math.max(0, a), 0)).sub(grip.clone().applyQuaternion(q)); T.g.scale.setScalar(Math.max(0.001, Math.min(1, k * 1.6))); }; this.S.lift(HAMMER);
    yield* this.tween(0.26, (k) => pose(0.75 * outPow(k), smooth(k))); let from = 0.75; for (let i = 0; i < 3; i++) { const top = 1.05 + 0.16 * i, f0 = from; yield* this.tween(0.17 + 0.04 * i, (k) => pose(f0 + (top - f0) * outPow(k), 1)); this.S.whoosh(0.9); yield* this.tween(0.065, (k) => pose(top * (1 - inPow(k, 2.4)), 1)); hit(i); yield 0.03; yield* this.tween(0.10, (k) => pose(0.32 * outPow(k), 1)); from = 0.32; } yield* this.tween(0.24, (k) => pose(0.32 + 0.5 * k, 1 - smooth(k))); this.root.remove(T.g); T.dispose(); this.tool = null; }
  // ---- 다음 대국을 차린다
  private *muster(): Script {
    const G = this.G, S = this.S, run = this.run, X = this.relief, kg = this.king!; G.actor.gesture('halt'); G.rig.go('seat', 0.7); S.grind(1.8); for (const [, o] of this.props) this.sink(o, Math.random() * 0.2); this.props.clear(); for (let q = 0; q < 64; q++) { X.lift(q, 0, 0.10 + (7 - (q >> 3)) * 0.05, 0.55, (q & 7) === 4 ? () => { S.land(4, 0.6); G.fx.kick(0.002); } : undefined); X.cover(q, 0); X.plant(q, 0); G.fx.snow(X.at(q), 4, 0.4, 0.4, 1); }
    kg.free = true; const a = kg.p.clone(), q0 = run.at; yield* this.tween(1.05, () => { kg.g.position.set(a.x, X.top(q0), a.z); }); kg.free = false; kg.size = 1; kg.p.copy(kg.g.position); G.fx.floor = null; X.flat();
    const spots = U.place(run.army), foes = U.place(U.foes(run)), sqs: number[] = []; for (const { sq, u } of spots) { const f = u ? this.figs[run.army.indexOf(u)] : kg, i = sqs.push(sq) - 1; f.jump(at(sq), 0.52, 0.08, i * 0.055, () => { this.tap1(f, 0.7); G.fx.slam(f.p.x, f.p.z, 0.12); }); } yield 0.35; G.actor.gesture(null);
    const his = foes.sort((x, y) => (x.sq & 7) - (y.sq & 7)).map(({ sq, u }) => { const o = this.fig(u ?? { t: K, m: 0 }, -1, at(sq ^ 56)); o.lag = 9; return o; }); for (const o of his) { o.lag = 0; G.fx.snow(o.p, 22, 0.24, 0.42, 1); S.land(o.u!.t, 0.55); G.fx.kick(0.0008); yield 0.07; } yield 0.30 + Math.max(0, sqs.length * 0.055 - his.length * 0.07);
    const yaw = new Map<number, number>(); for (const { sq, u } of spots) yaw.set(sq, (u ? this.figs[run.army.indexOf(u)] : kg).yaw); for (const o of his) { const q = Math.round(o.p.x / SQ + 3.5) + 8 * Math.round(3.5 - o.p.z / SQ); yaw.set(q, o.yaw); } const s = this.lay(); for (const o of [...this.objs]) this.kill(o); this.figs = []; this.king = null; G.setup(s); for (const m of G.men) m.yaw = yaw.get(m.sq) ?? m.yaw; let i = 0; for (const l of G.spells.lists) for (const t of l) { t.drop(); t.nudge(0.02 * i++); } S.lift(HAMMER); this.co = null; this.herald(true); G.turn(); }
  // ---- 왕의 규칙: 돌판, 쌓이는 눈, 떨리는 칸
  private slabAt(i: number) { return this.G.spells.wide ? V(0.485, 0, -0.10 + 0.085 * i) : V(0.318 - 0.006 * i, 0, -0.165 + 0.075 * i); }
  /** 규칙이 새겨진 돌판을 세우고 한 번 읽어 준다 */
  herald(say: boolean) { const law = this.G.state.law; for (const s of this.slabs) this.kill(s); this.slabs = []; if (!law || !this.on) return; [GALE, RUIN].filter((l) => law & l).forEach((l, i) => { const o = this.put(new Obj([[this.A.slabs[l === GALE ? 0 : 1], solidMaterial({ id: 107 + i, edge: 2, tone: [2.3, 3.7, 4.8], kind: 'PIECE', spec: 0.5, carve: 1.6 })]], this.slabAt(i))); o.yaw = this.G.spells.wide ? -0.45 : -0.22; o.h = 0.045; o.lag = 0.15 * i; this.slabs.push(o); }); if (say) this.tell(LAW[law], 7); }
  tell(t: string, sec: number) { this.G.hooks.say(t); this.sayT = sec; }
  hush() { if (this.sayT > 0) { this.sayT = 0; this.G.hooks.say(''); } }
  /** 새긴 기물이면 할 수 있는 일을 알려 준다 */ hint(t: number, m: number) { if (m) this.tell(about(t, m), 6); else this.hush(); }
  /** 대국 중에 돌판이나 새겨진 상대 기물을 눌렀는가 */
  look(x: number, y: number) { const G = this.G, tol = Math.max(20, G.tol * 0.7); for (const s of this.slabs) if (G.axis({ p: s.p, h: s.h }, x, y) < tol) { this.tell(LAW[G.state.law], 7); this.S.land(2, 0.3); return true; } const m = G.near(G.men.filter((q) => q.side < 0 && G.state.mark[q.sq]), (q) => G.axis({ p: at(q.sq), h: HEIGHT[q.type] * 0.9 }, x, y), tol * 0.8); if (!m) return false; this.tell(about(m.q.type, G.state.mark[m.q.sq]), 6); return true; }
  private uncrack() { for (const c of this.cracks.values()) this.root.remove(c); this.cracks.clear(); this.seen = ''; }
  private lawEnd() { for (let q = 0; q < 64; q++) { this.relief.dust(q, 0); this.relief.tremble(q, 0); } this.uncrack(); }
  /** 국면이 바뀔 때마다 다음에 벌어질 일을 판에 드러낸다 */
  private sign() { const s = this.G.state, k = `${s.ply},${s.law},${s.winner}`; if (k === this.seen) return; const was = this.seen; this.seen = k; const o = omen(s); if (!o && !was) return; const near = o ? 1 - (o.left - 1) / U.LAP : 0; for (let q = 0; q < 64; q++) { const g = o && o.gale === q >> 3 && s.hole[q] <= s.ply, u = o && o.ruin.includes(q) && s.hole[q] < FOREVER; this.relief.dust(q, g ? 0.35 + 0.65 * near : 0); this.relief.tremble(q, u ? 0.25 + 0.75 * near * near : 0); const c = this.cracks.get(q); if (u && !c) { const m = crackLines(at(q), q + 5); m.scale.setScalar(0.8); this.cracks.set(q, m); this.root.add(m); } else if (!u && c) { this.root.remove(c); this.cracks.delete(q); } } if (o && o.left <= 2 && o.ruin.length) this.S.grind(0.35); else if (o && o.left <= 2) this.S.gust(0.35); }
  /** 규칙이 덮친 순간. 국면을 바꾸기 전에 부른다 */
  struck(a: State, o: Outcome) {
    if (!a.law) return; const s = o.state, G = this.G, S = this.S, broke: number[] = []; for (let q = 0; q < 64; q++) if (s.hole[q] >= FOREVER && a.hole[q] < FOREVER) broke.push(q); const w = omen(a);
    if (broke.length) { S.crack(); S.smash(); G.fx.stop(0.09); G.fx.kick(0.009); G.fx.slam(0, 0, 1.6); G.hop(V(0, 0, 0), 0.4); const mat = solidMaterial({ id: 34, edge: 2, tone: [0.6, 1.8, 3.2], kind: 'PIECE' }); for (const q of broke) { G.fx.snow(at(q), 20, 0.5, 0.5, 1.1); G.fx.burst(this.M.chips, mat, at(q), 3, 0.5, 0.7, 0.9); } for (const f of o.sunk) { const m = G.men.find((k) => k.sq === f.sq); if (!m) continue; G.men = G.men.filter((k) => k !== m); G.fx.shatter(m.type, m.side, m.m.position, m.m.quaternion, (c) => V(c.x * 8, -0.1 + c.y * 3, c.z * 8), 8); G.drop(m); S.hit(1, m.type, 0); } G.flash(0.04); }
    if (w && w.gale >= 0 && w.left === 1 && s.ply > a.ply) { S.gust(1); S.frost(); G.fx.kick(0.003); G.stormy = 0.32; for (let f = 0; f < 8; f++) G.fx.snow(at(w.gale * 8 + f), 40, 0.75, 0.30, 1.3, V(1.5, 0, 0)); } }
  // ---- 빛과 입력
  light(d: Uint8Array) { const on = this.mode === 'roam', go = on ? U.steps(this.run) : []; for (const [q, o] of this.props) o.glow = on ? (go.some((n) => n.sq === q) ? (q === this.aim ? 1 : 0.55) : -0.22) : 0; for (const n of go) { const i = ((n.sq & 7) + (7 - (n.sq >> 3)) * 8) * 4; d[i + 1] = 255; if (n.sq === this.aim) d[i] = d[i + 2] = 200; /* 물건에 가려도 보이게 테두리가 빛난다 */ } }
  private text(n: U.Node) { const r = this.run; switch (n.kind) { case 'duel': return '왕의 군대가 길을 막고 있다.\n' + AHEAD[n.x]; case 'elite': return '더 강한 군대다. 이기면 두 가지를 얻는다.\n' + AHEAD[n.x]; case 'summit': return '산꼭대기에서 왕이 기다린다.\n' + AHEAD[n.x]; case 'forge': return '모루에서 기물 하나에 새긴다.\n' + told(n.x); case 'altar': return '기물 하나를 바치면\n그 움직임이 다른 기물에게 깃든다.'; case 'fire': return r.lost.length ? '불 곁으로 잃은 기물 하나가 돌아온다.' : '불 곁으로 잃은 기물 하나가 돌아온다.\n아직 잃은 기물이 없다.'; default: return '등불 곁에 두고 간 기물은\n다른 모습이 되어 돌아온다.'; } }
  /** 누른 자리의 칸. 위아래 칸의 물건이 겹쳐 보이므로 갈 수 있는 칸을 조금 더 쳐 준다 */
  private spot(x: number, y: number) { const G = this.G, r = new Set(U.steps(this.run).map((n) => n.sq)); if (!this.run.done) r.add(this.run.at); return G.near([...this.props.entries()], ([q, o]) => G.axis({ p: o.g.position, h: o.h * 0.8 }, x, y) + (r.has(q) ? 0 : 9), G.tol * 1.05); }
  private reach(q: number) { return U.steps(this.run).some((n) => n.sq === q); }
  down(x: number, y: number) {
    const G = this.G; if (this.mode === 'pick') { const n = G.near(this.opts, (q) => G.axis({ p: q.o.g.position, h: q.o.h }, x, y), G.tol * 1.15); if (!n) return false; this.press = this.opts.indexOf(n.q); return true; } if (this.mode !== 'roam' || this.ans !== undefined) return false;
    // 킹의 머리가 뒤 칸의 물건과 겹쳐 보이면 갈 수 있는 칸을 먼저 본다. 그대로 끌면 킹이 들린다
    const kg = this.king!, k = G.axis({ p: kg.g.position, h: kg.h }, x, y), n = this.spot(x, y), go = !!n && n.q[0] !== this.run.at && this.reach(n.q[0]) && n.d <= k + 6; this.x0 = x; this.y0 = y; this.drag = false; this.under = k < G.tol;
    if (this.under && !go) { this.press = -1; if (!this.held) this.raise(); this.grab(x, y); return true; } if (!n) return false; this.press = n.q[0]; return true; }
  private raise() { const kg = this.king!; this.held = true; this.lift = 0; this.carry.start(kg.p, 1.3); kg.free = true; this.want.copy(kg.p); this.S.pick(K); }
  private ground(x: number, y: number, h: number) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.G.rig.cam); return r.ray.intersectPlane(new THREE.Plane(Y, -h), V(0, 0, 0)); }
  /** 손가락에서 킹의 발까지, 화면에서 잰 거리 */
  private grab(x: number, y: number) { const s = this.G.project(this.want.clone()); this.ox = s.x - x; this.oy = s.y - y; }
  move(x: number, y: number) {
    if (this.mode !== 'roam' || this.press === null) return; const far = Math.hypot(x - this.x0, y - this.y0) > 9; if (this.press !== -1) { if (!far || !this.under) return; this.press = -1; if (!this.held) this.raise(); this.grab(this.x0, this.y0); }
    if (!this.held) return; if (!this.drag && far) this.drag = true; if (!this.drag) return; const G = this.G, X = this.relief, fx = x + this.ox, fy = y + this.oy, at = (q: number) => G.project(X.at(q)), home = at(this.run.at), unit = Math.abs(G.project(X.at(this.run.at).add(V(SQ, 0, 0))).x - home.x);
    // 칸마다 높이가 다르므로 바닥이 아니라 화면에서 가까운 칸을 고른다
    let b = -1, bd = unit * 0.95; if (Math.hypot(fx - home.x, fy - home.y) > unit * 0.42) for (const n of U.steps(this.run)) { const p = at(n.sq), d = Math.hypot(p.x - fx, p.y - fy); if (d < bd) { bd = d; b = n.sq; } }
    const g = this.ground(fx, fy, X.top(b >= 0 ? b : this.run.at)); if (g) { g.x = Math.max(-0.3, Math.min(0.3, g.x)); g.z = Math.max(-0.3, Math.min(0.3, g.z)); this.want.copy(g); } if (b !== this.aim) { this.aim = b; G.light(); if (b >= 0) { this.S.buzz(3); G.hooks.say(this.text(U.nodeAt(this.run, b)!)); } else G.hooks.say(''); } }
  up() {
    const G = this.G, p = this.press; this.press = null; if (p === null) return; if (this.mode === 'pick') { const q = this.opts[p]; if (!q) return; if (this.sel === p) { this.ans = p; return; } if (this.sel >= 0) { const o = this.opts[this.sel].o; o.want = 0; o.glow = this.rest; } this.sel = p; q.o.want = 1; q.o.glow = 1; this.S.pick(q.o.u?.t ?? 2); G.hooks.say(q.say); return; } if (this.mode !== 'roam') return;
    if (p === -1) { if (!this.drag) { if (this.sel >= 0 && this.sel === this.aim) this.ans = this.aim; return; } this.drag = false; if (this.aim >= 0) this.ans = this.aim; else this.putBack(); return; }
    const n = U.nodeAt(this.run, p)!; if (p === this.run.at && !this.run.done) { if (this.sel === p) { this.putBack(); this.ans = -1; return; } } else if (this.sel === p && this.reach(p)) { this.ans = p; return; }
    this.sel = p; G.hooks.say(this.text(n)); if (this.reach(p)) { if (!this.held) this.raise(); this.want.copy(this.relief.at(p)); this.aim = p; } else { this.S.nope(); const o = this.props.get(p); if (o) { o.up = 0.4; } if (this.held) { this.want.copy(this.king!.p); } this.aim = -1; } G.light(); }
  private putBack() { this.sel = this.aim = -1; this.G.hooks.say(''); this.G.light(); const kg = this.king!; if (!this.held) return; this.held = false; kg.free = false; const p = kg.p.clone(); kg.p.copy(this.carry.p); kg.jump(p, 0.26, 0.004, 0, () => this.tap1(kg, 0.5)); }
  cancel() { this.press = null; if (this.mode === 'roam' && this.held) { this.drag = false; this.putBack(); } }
  /** 상관없는 곳을 눌렀다: 고르던 것을 물리거나, 연출 중이면 빨리 넘긴다 */
  tap() { if (this.mode === 'none') { this.G.boost = 2.1; return; } if (this.mode === 'roam') { this.putBack(); return; } if (this.sel >= 0) { const o = this.opts[this.sel].o; o.want = 0; o.glow = this.rest; this.sel = -1; this.G.hooks.say(this.ask); } else if (this.leave) this.ans = -1; }
  /** 산을 오른 정도 */ get height01() { return this.on ? (this.run.at >> 3) / 7 : 0; }
  get waiting() { return this.mode !== 'none'; }
  // ---- 매 프레임
  update(real: number, dt: number, time: number) {
    this.t += dt; const G = this.G; if (this.sayT > 0 && (this.sayT -= real) <= 0) G.hooks.say('');
    for (let n = 0; this.co && n < 40; n++) { if (typeof this.wait === 'number') { if (this.wait === NEXT) { this.wait = 0; } else if ((this.wait -= n ? 0 : dt) > 0) break; } else if (!this.wait()) break; const c = this.co, r = c.next(); if (this.co !== c) break; if (r.done) { this.co = null; break; } this.wait = r.value; if (this.wait === NEXT) break; }
    if (this.st) { const s = this.st, kg = this.king!; s.t += dt; const p = s.s.at(Math.min(s.t, s.s.dur)); kg.g.position.copy(p.p); kg.g.quaternion.copy(p.q); for (const b of s.s.beats) if (!b.done && s.t >= b.t) { b.done = true; s.on(b.k); } if (s.t >= s.s.dur) this.st = null; }
    else if (this.held && this.king) { const kg = this.king; this.lift += (1 - this.lift) * (1 - Math.exp(-real * 16)); const w = this.want.clone(); let top = this.relief.top(this.run.at); const f = Math.round(this.carry.p.x / SQ + 3.5), r = Math.round(3.5 - this.carry.p.z / SQ); if (f >= 0 && f < 8 && r >= 0 && r < 8) top = Math.max(top, this.relief.top(f + r * 8)); w.y = top + SQ * (this.aim >= 0 && !this.drag ? 1.35 : 0.95); this.carry.step(w, real); this.carry.pose(0.08, kg.g.position, kg.g.quaternion); kg.g.scale.setScalar(kg.size); }
    for (const o of [...this.objs]) { o.update(dt, time); if (o.dying && o.grow < 0.02 && o.lag <= 0) this.kill(o); }
    if (G.phase !== 'climb' && this.on) this.sign(); this.relief.update(dt, time); if (G.phase === 'climb') { const a = this.held ? this.king!.g.position : this.sel >= 0 && this.mode === 'pick' ? this.opts[this.sel]?.o.g.position : null; if (this.mode !== 'none') G.actor.gaze = a ?? null; }
    const F = this.fire ?? (G.phase === 'climb' ? [...this.props.values()].find((o) => o.flame && o.flame.to > 0) ?? null : null); if (F?.flame && F.flame.lit.value > 0.02) { const L = F.flame.lit.value * (1 + 0.07 * Math.sin(time * 13) + 0.05 * Math.sin(time * 29 + 1)); G.spells.fireP.copy(F.g.position); G.spells.fireP.y += F.flame.y + 0.02; G.spells.fire = Math.min(1.4, L * 0.75); shared.uCandleP.value[2].copy(G.spells.fireP); shared.uCandleI.value[2] = L * 1.1; }
  }
  /** 확인용: 이 자리부터 보여 준다 */
  demo(what: U.Kind | 'loot' | 'road') {
    const run = U.begin(20250); run.lost = [{ t: 4, m: RETURN }, { t: 1, m: 0 }, { t: 2, m: 0 }]; this.run = run; if (what === 'loot') { run.stage = 1; U.spoils(run); run.loot = [{ kind: 'piece', t: 3 }, { kind: 'mark', m: RIME }, { kind: 'back' }]; run.picks = 1; } else { run.phase = 'road'; const n = what === 'road' ? null : run.nodes.find((q) => q.kind === what && q.sq > 7); if (n) { const r = (n.sq >> 3) - 1, a = run.nodes.find((q) => q.sq >> 3 === r && Math.abs((q.sq & 7) - (n.sq & 7)) <= 1)!; run.at = a.sq; run.stage = U.ROW.filter((q) => q <= r).length - 1; run.storm = Math.max(-2, r - 3); } }
    this.stage(); this.G.phase = 'climb'; this.G.rig.go('road', 0.3); if (what === 'road') { this.relief.flat(); for (const o of this.props.values()) this.kill(o); this.props.clear(); } this.play(this.flow(true)); }
}
