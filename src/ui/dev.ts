import * as THREE from 'three';
import type { CameraRig } from '../camera/rig';
import type { Game } from '../play/game';
import { B, K, key, moves, N, P, plain, play, Q, R, type Move, type State } from '../game/chess';
import type { GestureName } from '../king/gesture';
/** 숫자 1 왼쪽의 ` 키로 여닫는 개발자 메뉴. 왕의 자세, 기물과 물건의 동작, 연출을 골라 보고 시간과 시점을 바꾼다. 하던 판은 건드리지 않는다 */
type View = 'game' | 'front' | 'side' | 'top' | 'hand';
const POSES: [GestureName | null, string][] = [[null, '기본 자세'], ['invite', '두라고 손짓'], ['crystal', '결정 띄우기'], ['table', '두 손 얹기'], ['pray', '합장'], ['halt', '멈춰 세우기'], ['clap', '느린 박수']];
const MEN: [number, string][] = [[P, '폰'], [N, '나이트'], [B, '비숍'], [R, '룩'], [Q, '퀸'], [K, '킹']], PREY: [number, string][] = [[0, '빈칸'], [P, '폰'], [Q, '퀸'], [K, '킹']];
const ITEMS: [number, string][] = [[1, '모래시계'], [2, '망치'], [4, '얼음 조각'], [5, '실과 바늘'], [6, '독한 술'], [7, '거울'], [8, '까마귀 깃털']], SPEEDS = [1, 0.5, 0.25, 0.1];
const VIEWS: [View, string][] = [['game', '게임 그대로'], ['front', '정면'], ['side', '옆'], ['top', '위'], ['hand', '손 가까이']];
/** 보는 곳, 돌린 각도, 올려다본 각도, 거리 */
const EYES: Record<Exclude<View, 'game'>, [THREE.Vector3, number, number, number]> = { front: [new THREE.Vector3(0, 0.36, -0.60), 0, 0.10, 1.75], side: [new THREE.Vector3(0, 0.30, -0.56), -1.45, 0.12, 1.65], top: [new THREE.Vector3(0, 0.05, -0.42), 0, 1.35, 1.45], hand: [new THREE.Vector3(), -0.35, 0.42, 0.62] };
// ---- 확인용 국면. 왕 쪽으로 적어 두고 내 쪽은 위아래를 뒤집는다
const FROM = [0, 35, 45, 46, 52, 55, 36], TO = 28;
const field = (men: [number, number][], turn: 1 | -1, more: Partial<State> = {}): State => { const board = new Int8Array(64); for (const [q, p] of men) board[q] = p; return { ...plain(), board, turn, castle: 0, ep: -1, seen: {}, ply: 0, quiet: 0, winner: 0, ...more }; };
export function duel(side: 1 | -1, type: number, prey: number): { s: State; mv: Move } {
  const f = (q: number) => (side < 0 ? q : q ^ 56), from = f(type === P && !prey ? 52 : FROM[type]), to = f(type === P && !prey ? 36 : TO), men: [number, number][] = [[f(8), -side * P], [f(48), side * P], [from, side * type]];
  if (type !== K) men.push([f(60), side * K]); if (prey !== K) men.push([f(4), -side * K]); if (prey) men.push([to, -side * prey]); const s = field(men, side); return { s, mv: moves(s).find((m) => m.from === from && m.to === to)! };
}
export function special(side: 1 | -1, what: 'castle' | 'promo'): { s: State; mv: Move } {
  const f = (q: number) => (side < 0 ? q : q ^ 56), men: [number, number][] = [[f(60), side * K], [f(4), -side * K], [f(8), -side * P], [f(48), side * P]]; if (what === 'castle') men.push([f(63), side * R]); else men.push([f(9), side * P]);
  const s = field(men, side, { castle: what === 'castle' ? (side < 0 ? 4 : 1) : 0 }); return { s, mv: moves(s).find((m) => (what === 'castle' ? !!m.castle : m.promo === Q))! };
}
/** 세 번째 반복이 되는 수 */
export function fall(): { s: State; mv: Move } { const s = field([[4, K], [60, -K], [0, R], [56, -R], [9, P], [49, -P], [14, N], [54, -N]], -1), mv = moves(s).find((m) => m.from === 56 && m.to === 57)!; s.seen[key(play(s, mv).state)] = 2; return { s, mv }; }
export const threat = () => field([[4, K], [60, -K], [44, -R], [8, P], [48, -P]], 1);
const MIDDLE: [number, number][] = [[6, K], [60, -K], [0, R], [3, Q], [10, N], [13, P], [14, P], [15, P], [27, P], [59, -Q], [56, -R], [42, -N], [53, -P], [54, -P], [55, -P]], HIS = [0, -1, 20, -1, 3, 50, 59, 3, 1], MINE = [0, -1, 36, -1, 42, 9, 3, 42, 1];
export const using = (side: 1 | -1, k: number): { s: State; to: number } => ({ s: field(MIDDLE, side, { bag: side < 0 ? [[2, 6], [k]] : [[k], [2, 6]], dead: [2, 2], last: [4, 4] }), to: (side < 0 ? HIS : MINE)[k] });

export class Dev {
  private el = document.createElement('div'); private info = document.createElement('p'); private marks: [HTMLButtonElement, () => boolean][] = [];
  private speed = 1; private paused = false; private one = false; private view: View = 'game'; private loop = false; private glare = false; private side: 1 | -1 = -1; private prey = P;
  private last: (() => void) | null = null; private name = ''; private pose: GestureName | null = null; private wait: GestureName | null = null; private since = 0; private still = 0; private fps = 0; private count = 0; private from = 0; private told = 0;
  private yaw = 0; private pitch = 0; private dist = 1; private at = new THREE.Vector3(); private ptr = -1; private x = 0; private y = 0;
  constructor(canvas: HTMLCanvasElement, private rig: CameraRig, private game: Game, private res: () => { w: number; h: number }, private begin: () => void) {
    const el = this.el; el.id = 'dev'; el.hidden = true; el.setAttribute('role', 'region'); el.setAttribute('aria-label', '개발자 메뉴'); this.build(); document.body.append(el);
    el.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true }); // 바깥에서 막아 둔 스크롤을 이 안에서만 허락한다
    window.addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Backquote') { e.preventDefault(); if (!e.repeat) this.toggle(); return; } if (!this.open) return; // 한글 자판에서도 되도록 글자가 아니라 자리로 본다
      if (e.code === 'Escape') this.toggle(); else if (e.code === 'KeyP' && !e.repeat) this.pause(); else if (e.code === 'Period') this.step(); else if (e.code === 'KeyR' && !e.repeat) this.last?.(); });
    // 게임 시점이 아니면 화면을 끌어 둘러보고 휠로 당긴다
    const mine = (e: PointerEvent | WheelEvent) => this.open && this.view !== 'game' && e.target === canvas;
    window.addEventListener('pointerdown', (e) => { if (!mine(e)) return; e.stopImmediatePropagation(); if (this.ptr >= 0) return; this.ptr = e.pointerId; this.x = e.clientX; this.y = e.clientY; }, true);
    window.addEventListener('pointermove', (e) => { if (e.pointerId !== this.ptr) return; e.stopImmediatePropagation(); this.yaw -= (e.clientX - this.x) * 0.006; this.pitch = Math.max(-0.05, Math.min(1.53, this.pitch + (e.clientY - this.y) * 0.005)); this.x = e.clientX; this.y = e.clientY; }, true);
    for (const n of ['pointerup', 'pointercancel'] as const) window.addEventListener(n, (e) => { if (e.pointerId !== this.ptr) return; e.stopImmediatePropagation(); this.ptr = -1; }, true);
    window.addEventListener('wheel', (e) => { if (mine(e)) this.dist = Math.max(0.25, Math.min(3, this.dist * Math.exp(e.deltaY * 0.001))); }, { passive: true });
  }
  get open() { return !this.el.hidden; }
  toggle() {
    this.el.hidden = !this.el.hidden; if (this.open) { this.count = 0; this.from = performance.now(); this.begin(); this.mark(); return; }
    this.speed = 1; this.paused = this.one = this.loop = this.glare = false; this.look('game'); this.ptr = -1; this.last = this.wait = this.pose = null; this.name = ''; this.game.unlab(); // 닫으면 모두 원래대로
  }
  // ---- 메뉴
  private row(l: [string, () => void, (() => boolean)?][]) { const d = document.createElement('div'); for (const [t, f, on] of l) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { f(); this.mark(); }; if (on) this.marks.push([b, on]); d.append(b); } this.into.append(d); }
  private head(t: string) { const h = document.createElement('h2'); h.textContent = t; this.into.append(h); }
  private mark() { for (const [b, on] of this.marks) b.setAttribute('aria-pressed', String(on())); }
  private into: HTMLElement = document.createElement('header');
  private build() {
    this.el.append(this.into); this.into.append(this.info); // 시간은 아래로 내려도 늘 보인다
    this.row(SPEEDS.map((k) => [k === 1 ? '보통' : `${k}배`, () => { this.speed = k; this.paused = false; }, () => !this.paused && this.speed === k])); this.row([['멈춤 (P)', () => this.pause(), () => this.paused], ['한 장면 (.)', () => this.step()], ['다시 (R)', () => this.last?.()], ['반복', () => { this.loop = !this.loop; }, () => this.loop], ['닫기', () => this.toggle()]]);
    this.into = this.el;
    this.head('두는 방식'); this.row(([['climb', '산길'], ['chess', '일반 체스'], ['items', '물건 있는 체스']] as const).map(([r, t]) => [t, () => { this.game.setRule(r); this.toggle(); }, () => this.game.rule === r])); // 고르면 바로 둘 수 있게 메뉴를 닫는다
    this.head('시점'); this.row(VIEWS.map(([v, t]) => [t, () => this.look(v), () => this.view === v]));
    this.head('왕의 자세'); this.row(POSES.map(([g, t]) => [t, () => this.gesture(g, t), () => (this.name === '' || this.name === t) && this.game.actor.posing === g])); this.row([['눈빛', () => { this.glare = !this.glare; if (!this.game.inLab) this.game.lab(); }, () => this.glare]]);
    this.head('누가 움직이나'); this.row([['왕', () => { this.side = -1; }, () => this.side < 0], ['나', () => { this.side = 1; }, () => this.side > 0]]);
    this.head('기물이 갈 곳'); this.row(PREY.map(([p, t]) => [t, () => { this.prey = p; }, () => this.prey === p]));
    this.head('기물'); const who = () => (this.side < 0 ? '왕' : '나'), prey = () => (this.prey ? PREY.find((p) => p[0] === this.prey)![1] + ' 잡기' : '옮기기'); this.row(MEN.map(([p, t]) => [t, () => { const side = this.side, on = this.prey; this.run(`${who()}: ${t}, ${prey()}`, () => this.move(duel(side, p, on))); }]));
    this.row([['캐슬링', () => { const side = this.side; this.run(`${who()}: 캐슬링`, () => this.move(special(side, 'castle'))); }], ['승격', () => { const side = this.side; this.run(`${who()}: 승격`, () => this.move(special(side, 'promo'))); }]]);
    this.head('물건'); this.row(ITEMS.map(([k, t]) => [t, () => { const side = this.side; this.run(`${who()}: ${t}`, () => { const u = using(side, k); this.game.lab(u.s); this.game.demoUse(u.to); }); }]));
    this.head('산길 장면'); this.row(([['loot', '보상'], ['road', '산이 솟음'], ['forge', '모루'], ['altar', '돌그릇'], ['fire', '모닥불'], ['stranger', '등불'], ['duel', '대국 앞'], ['elite', '강적 앞'], ['summit', '정상 앞']] as const).map(([k, t]) => [t, () => this.run('산길: ' + t, () => this.game.labClimb(k))]));
    this.head('연출'); this.row([['킹이 위협받음', () => this.run('킹이 위협받음', () => this.game.lab(threat()))], ['보드 무너짐', () => this.run('보드 무너짐', () => this.move(fall()))], ['이겼을 때', () => this.run('이겼을 때', () => this.move(duel(1, R, K)))], ['졌을 때', () => this.run('졌을 때', () => this.move(duel(-1, R, K)))]]);
  }
  private pause() { this.paused = !this.paused; this.mark(); }
  private step() { this.paused = this.one = true; this.mark(); }
  // ---- 동작
  private run(name: string, f: () => void) { this.pose = this.wait = null; this.name = name; this.last = () => { this.since = this.still = 0; this.told = 0; f(); }; this.last(); }
  private move(d: { s: State; mv: Move }) { this.game.lab(d.s); this.game.demo(d.mv); }
  private gesture(g: GestureName | null, name: string) {
    const A = this.game.actor; this.run(name, () => { if (!this.game.inLab || !this.game.quiet || this.game.phase !== 'mine') this.game.lab(); this.wait = null; if (g && A.posing === g) { A.gesture(null); this.wait = g; } else A.gesture(g); }); this.pose = g; }
  /** 화면이 흐른 시간을 게임이 쓸 시간으로 */
  clock(wall: number) { if (!this.open) return wall; if (!this.paused) return wall * this.speed; if (!this.one) return 0; this.one = false; return 1 / 24 + 1e-4; }
  private look(v: View) { this.view = v; if (v === 'game') { this.rig.cam.clearViewOffset(); return; } const [p, yaw, pitch, dist] = EYES[v]; this.at.copy(v === 'hand' ? this.wrist() : p); this.yaw = yaw; this.pitch = pitch; this.dist = dist; }
  private wrist() { const w = this.game.actor.hand; return new THREE.Vector3(w[0] * 0.94, Math.max(0.03, w[1] + 0.02), w[2] + 0.05); }
  /** 시점을 정한 뒤 매 프레임. dt 는 게임이 흐른 시간 */
  frame(wall: number, dt: number) {
    if (!this.open) return; const now = performance.now(); this.count++; if (now - this.from > 500) { this.fps = this.count * 1000 / (now - this.from); this.count = 0; this.from = now; } this.since += dt; const G = this.game, A = G.actor, body = A.body; if (this.glare) G.mood.aura = 1; else if (G.inLab) G.mood.aura = 0;
    if (this.wait && body.resting) { A.gesture(this.wait); this.wait = null; this.since = 0; }
    if (this.loop && this.last) { if (this.pose && body.name === this.pose && this.since > 5 && A.idle) A.gesture(null); this.still = G.quiet && !this.wait && body.resting && this.since > 1 ? this.still + dt : 0; if (this.still > 0.7) this.last(); }
    if (this.view !== 'game') { const c = this.rig.cam, d = this.dist * Math.max(1, (this.view === 'hand' ? 0.8 : 1.15) / c.aspect), h = Math.cos(this.pitch); if (this.view === 'hand') this.at.lerp(this.wrist(), 1 - Math.exp(-wall * 6)); c.position.set(Math.sin(this.yaw) * h, Math.sin(this.pitch), Math.cos(this.yaw) * h).multiplyScalar(d).add(this.at); c.fov = 34; c.lookAt(this.at); const tall = c.aspect < 1, x = tall ? 0 : this.el.offsetWidth / innerWidth / 2, y = tall ? this.el.offsetHeight / innerHeight / 2 : 0; c.setViewOffset(c.aspect, 1, -x * c.aspect, y, c.aspect, 1); /* 메뉴에 가리지 않는 쪽의 가운데로 */ c.updateProjectionMatrix(); c.updateMatrixWorld(); }
    if ((this.told -= wall) < 0) { this.told = 0.1; const r = this.res(), t = `${this.name || '동작을 고르세요'}${this.name ? `\n시작한 뒤 ${this.since.toFixed(2)}초` : ''}\n초당 ${Math.round(this.fps)}장, ${r.w}×${r.h}`; if (this.info.textContent !== t) this.info.textContent = t; this.mark(); }
  }
}
