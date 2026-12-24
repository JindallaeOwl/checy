import * as THREE from 'three';
import { ID, shared } from '../render/shared';
import { quatOf } from '../camera/rig';
import { makeFlame, squarePos } from '../scene/table';
import { BELL, thingMaterial, type ThingModels } from '../scene/things';
import { file, me01, P, rank, type State } from '../game/chess';
import { aimOf, FEATHER, HAMMER, HOURGLASS, LIQUOR, MATCH, MIRROR, NEEDLE, real, targets, use } from '../game/items';
import { TEXT } from '../ui/caption';
import { pieceMat } from './fx';
import type { Game } from './game';
import { smooth, type V3T } from './motion';
import { crackLines, Crow, frostMat, Ghost, lay, pitMat, places, Thing, Thread } from './shelf';
import { EYE, HOLDS, STICK_HEAD, useTrack, type UseBeat, type UseTrack } from './uses';
/** 물건을 고르고, 쓰고, 그 결과를 눈앞에서 벌인다 */
const at = (sq: number) => squarePos(file(sq), rank(sq)), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export interface Sel { t: Thing; /** 내 물건이면 자리 번호, 아니면 -1 */ slot: number; to: number[]; hover: number }
export class Spells {
  readonly lists: [Thing[], Thing[]] = [[], []]; readonly bell: Thing; readonly crow: Crow; ghost: Ghost | null = null; sel: Sel | null = null; busy = false; /** 눈발이 공중에 멈춘 정도 */ frozen = 0; woozy = 0; readonly fireP = new THREE.Vector3(); fire = 0;
  private ids = 0; private loose: { t: Thing; k: number }[] = []; private glassT: Thing | null = null; private pits = new Map<number, { g: THREE.Group; k: number }>(); private run: { tr: UseTrack; t: number; th: Thing; fire: (k: UseBeat) => void; done: () => void } | null = null; private lit = { value: 0 }; private flame: THREE.Mesh; private flameTo = 0; private burning: Thing | null = null; private thread = new Thread(); private sew: { sh: { m: THREE.Mesh; a: V3T; q: THREE.Quaternion; c: V3T }[]; k: number; to: number; at: V3T; loops: V3T[]; th: Thing } | null = null; private mir: { u: Record<string, THREE.IUniform>; side: 1 | -1; t: number; th: Thing; crack: number } | null = null; private end: (() => void) | null = null; wide = false; private debris: Record<string, THREE.Material>; private drunk = 0;
  /** 불빛에 비칠 왕의 다음 수를 미리 물어 둔 것 */ look: { from: number; to: number; promo: number; king: boolean } | null = null; private asked = false; private wants: (() => void) | null = null;
  constructor(private G: Game, private M: ThingModels) {
    this.bell = new Thing(M, BELL, 129, 1); this.crow = new Crow(M); this.flame = makeFlame(5, this.lit); this.flame.frustumCulled = false; this.flame.visible = false; G.root.add(this.bell.g, this.crow.g, this.flame, this.thread.line); const m = (p: Parameters<typeof thingMaterial>[0]) => thingMaterial(p, ID.debris); this.debris = { iron: m('iron'), wood: m('wood'), ice: m('ice'), dark: m('dark'), brass: m('brass'), light: m('wicker') };
  }
  private get S() { return this.G.hooks.sound; }
  private make(kind: number, side: 1 | -1) { const t = new Thing(this.M, kind, 112 + (this.ids = (this.ids + 1) % 16), side); this.G.root.add(t.g); return t; }
  private kill(t: Thing) { this.G.root.remove(t.g); t.dispose(); }
  layout(wide: boolean) { this.wide = wide; const p = places(wide); this.bell.place(V(p.bell[0], 0, p.bell[1]), 0, 0); for (const i of [0, 1] as const) for (const t of this.lists[i]) this.seat(t, i); }
  private seat(t: Thing, i: 0 | 1) { const p = places(this.wide)[i ? 'his' : 'mine'][t.slot]; t.place(V(p[0], 0, p[1]), lay(t.model, t.side, this.wide), t.slot); }
  /** 규칙의 가방대로 다시 늘어놓는다 */
  setup(s: State) {
    this.deselect(); this.run = null; this.busy = false; this.end = null; this.wants = null; this.look = null; this.asked = false; for (const i of [0, 1] as const) { for (const t of this.lists[i]) this.kill(t); this.lists[i] = s.bag[i].map((k, slot) => { const t = this.make(k, i ? -1 : 1); t.slot = slot; this.seat(t, i); return t; }); }
    for (const l of this.loose) this.kill(l.t); this.loose = []; if (this.glassT) { this.kill(this.glassT); this.glassT = null; } for (const p of this.pits.values()) this.G.root.remove(p.g); this.pits.clear(); this.unghost(true); if (this.sew) for (const h of this.sew.sh) this.G.root.remove(h.m); this.sew = null; this.thread.line.visible = false; this.mir = null; this.flameTo = this.lit.value = 0; this.drunk = this.woozy = this.frozen = 0; this.sync(s, true); if (s.fate) this.haunt(s);
  }
  /** 쓰던 물건까지 치운다. 이어서 setup 을 부른다 */
  cut() { const c = this.crow.stop(); if (c) this.kill(c); if (this.using) this.kill(this.using); this.using = this.burning = null; } private using: Thing | null = null;
  /** 판이 끝났다. 양쪽 물건이 눈 속으로 사그라든다 */
  leave() { this.deselect(); for (const l of this.lists) for (const t of l.splice(0)) this.vanish(t); this.turnOver(); this.unghost(); }
  /** 구멍과 얼음을 국면에 맞춘다 */
  sync(s: State, now = false) {
    for (let q = 0; q < 64; q++) { const on = s.hole[q] > s.ply, p = this.pits.get(q); if (on && !p) this.dig(q, now); else if (!on && p) { this.pits.delete(q); this.G.root.remove(p.g); if (!now) { this.G.fx.snow(at(q), 22, 0.22, 0.25); this.S.land(1, 0.6); } } }
    for (const m of this.G.men) { (m.m.material as THREE.ShaderMaterial).uniforms.uMark.value = s.mark[m.sq] ? m.side : 0; const on = s.ice[m.sq] > s.ply ? 1 : 0; if (m.iced !== on) { m.iced = on; if (now) m.frost = on; else if (!on) { this.S.thaw(); this.G.fx.burst(this.M.chips, this.debris.ice, at(m.sq).setY(at(m.sq).y + 0.015), 7, 0.35, 0.35, 0.8); this.G.fx.snow(at(m.sq), 16, 0.25, 0.25); } if (on && !m.rime) { m.rime = new THREE.Mesh(this.M.rime, frostMat()); m.rime.layers.enable(1); m.rime.frustumCulled = false; m.m.add(m.rime); } } }
    this.G.light();
  }
  isPit(q: number) { return this.pits.has(q); }
  private dig(q: number, now: boolean) { const g = new THREE.Group(), p = at(q), m = new THREE.Mesh(this.M.pit, pitMat()); m.position.copy(p).setY(p.y - 0.0015); m.scale.y = 0.72; m.rotation.y = (q % 4) * Math.PI / 2; m.frustumCulled = false; const c = crackLines(p, q + 1); g.add(m, c); this.G.root.add(g); this.pits.set(q, { g, k: now ? 1 : 0 }); }
  private haunt(s: State) { const F = s.fate; this.unghost(true); if (!F) return; const m = this.G.men.find((q) => q.sq === F.from); if (!m) return; this.ghost = new Ghost(this.G.models.whole[m.type], at(F.from), at(F.to), m.type === 2 ? 0.055 : 0.012, m.yaw); this.G.root.add(this.ghost.m); }
  unghost(now = false) { if (!this.ghost) return; if (now) { this.G.root.remove(this.ghost.m); this.ghost = null; } else this.ghost.want = 0; }
  gain(side: 1 | -1, kind: number) { const i = me01(side), t = this.make(kind, side), used = new Set(this.lists[i].map((q) => q.slot)); t.slot = [0, 1, 2, 3, 4].find((q) => !used.has(q)) ?? 4; this.seat(t, i); this.lists[i].push(t); t.drop(); this.S.lift(kind); }
  /** 탁자가 울리면 물건들도 들썩인다 */
  hop(p: V3T, k: number) { for (const t of [...this.lists[0], ...this.lists[1], this.bell]) { const f = k * Math.exp(-t.home.distanceTo(p) / 0.22); if (f > 0.03) t.nudge(f); } }
  /** 차례가 끝나면 모래시계가 바스러지고 술이 깬다 */
  turnOver() { if (this.glassT) { const t = this.glassT; this.glassT = null; const p = t.home.clone().setY(0.03); this.G.fx.burst(this.M.chips, this.debris.wood, p, 9, 0.4, 0.5); this.G.fx.burst(this.M.chips, this.debris.ice, p, 6, 0.4, 0.5, 0.6); this.G.fx.snow(p, 30, 0.3, 0.3); this.S.glass(); this.kill(t); } this.drunk = 0; }
  // ---- 고르기
  hit(x: number, y: number) { let b: { t: Thing; d: number } | null = null; for (const t of [...this.lists[0], ...this.lists[1], this.bell]) { const p = t.g.position, a = this.G.project(p), e = this.G.project(p.clone().setX(p.x + Math.max(0.026, t.model.w * 0.72))), r = Math.max(20, a.distanceTo(e)), d = this.G.axis({ p, h: t.model.h }, x, y); if (d < r && (!b || d < b.d)) b = { t, d }; } return b; }
  select(t: Thing) {
    this.deselect(); const slot = this.lists[0].indexOf(t), s = this.G.state, to = slot >= 0 ? targets(s, slot) : []; this.sel = { t, slot, to, hover: -1 }; t.want = 1; this.S.lift(t.kind); this.G.hooks.say(TEXT[t.kind]); const mine = t.side > 0, rig = this.G.rig; if (mine && t !== this.bell) rig.go('board', 0.42); else if (!mine) rig.go('seat', 0.45); rig.nudge.set(-t.home.x * (mine ? 0.045 : 0.16), mine ? -0.035 : -0.05); // 고른 물건 쪽으로 눈길이 간다
    if (slot >= 0 && real(s, t.kind) === MATCH && to.length) this.ask(); if (slot >= 0 && real(s, t.kind) === FEATHER) for (const q of to) this.lists[1][q].glow = 1; this.G.light(); }
  deselect() { if (!this.sel) return; this.sel.t.want = 0; for (const t of this.lists[1]) t.glow = 0; this.sel = null; this.G.hooks.say(''); this.G.rig.nudge.set(0, 0); this.G.light(); }
  /** 고른 물건이 보드의 칸을 고르는가 */ get squares() { return !!this.sel && this.aim(this.sel) === 'square'; }
  private aim(s: Sel) { return s.slot < 0 ? 'none' : aimOf(real(this.G.state, s.t.kind)); }
  /** 빛나는 곳을 눌렀으면 그 대상 */
  target(x: number, y: number): number { const s = this.sel; if (!s || s.slot < 0 || !s.to.length) return -1; const a = this.aim(s); if (a === 'thing') { const h = this.hit(x, y), i = h ? this.lists[1].indexOf(h.t) : -1; return s.to.includes(i) ? i : -1; } if (a !== 'square') return -1; const n = this.G.near(s.to, (q) => { const m = this.G.men.find((g) => g.sq === q); return this.G.axis({ p: at(q), h: m ? 0.05 : 0.001 }, x, y); }, this.G.tol); return n ? n.q : -1; }
  tapThing(t: Thing) {
    const s = this.sel; if (s?.t !== t) { this.select(t); return; } if (t === this.bell) { if (this.G.state.moved > 0) { this.deselect(); this.G.ring(); } else this.no(t); return; }
    if (s.slot < 0) { this.deselect(); return; } if (!s.to.length) { this.no(t); return; } if (s.to[0] === -1) { this.cast(s.slot, -1); return; } this.deselect(); }
  private no(t: Thing) { this.S.nope(); t.nudge(0.12); }
  cast(slot: number, to: number) { const t = this.lists[0][slot]; this.deselect(); if (real(this.G.state, t.kind) === MATCH && !this.look) { this.ask(); this.busy = true; this.G.phase = 'use'; t.want = 1; this.wants = () => { t.want = 0; this.perform(1, slot, to, () => this.G.used()); }; return; } this.G.phase = 'use'; this.perform(1, slot, to, () => this.G.used()); }
  /** 왕이 다음에 둘 수를 미리 묻는다 */
  private ask() { if (this.asked) return; this.asked = true; this.look = null; this.G.peek((r) => { this.look = r; const w = this.wants; this.wants = null; w?.(); }); }
  forget() { this.asked = false; this.look = null; }
  // ---- 쓰기
  perform(side: 1 | -1, slot: number, to: number, end: () => void) {
    const G = this.G, i = me01(side), u = use(G.state, slot, to); if (!u) { console.warn('쓸 수 없는 물건', slot, to); end(); return; } const t = this.lists[i].splice(slot, 1)[0], prey = u.as === FEATHER ? this.lists[1 - i][to] : null, fate = u.as === MATCH && side > 0 ? this.look : null; this.busy = true; if (fate) u.state.fate = { ...fate }; this.forget();
    let done = false; const commit = () => { if (done) return; done = true; if (prey) { this.lists[1 - i].splice(this.lists[1 - i].indexOf(prey), 1); } G.state = u.state; this.sync(u.state); };
    const fin = () => { commit(); this.busy = false; this.using = null; end(); }; if (u.kind === MIRROR) this.play(side, MIRROR, t, to, () => {}, () => { const c = this.make(u.as, side); c.slot = t.slot; this.seat(c, i); c.drop(); G.fx.snow(c.home, 26, 0.25, 0.4); this.S.glint(); this.play(side, u.as, c, to, commit, fin, prey, fate); }); else this.play(side, u.as, t, to, commit, fin, prey, fate); }
  private play(side: 1 | -1, kind: number, t: Thing, to: number, commit: () => void, done: () => void, prey: Thing | null = null, fate: Spells['look'] = null) {
    const G = this.G, aim = aimOf(kind), rig = G.rig, view = [HOURGLASS, LIQUOR, MIRROR, FEATHER].includes(kind) ? 'seat' as const : 'board' as const; this.using = t; t.want = t.glow = 0; const rest = t.spot(); t.up = 0; const raised = rest.p.y - t.spot().p.y; t.acting = true; if (side > 0) rig.go(view, 0.40);
    const cam = rig.poses[view], tall = rig.cam.aspect < 1, face = side > 0 ? (kind === MIRROR ? V(tall ? 0.004 : 0.02, tall ? -0.105 : -0.085, tall ? -0.33 : -0.30) : kind === FEATHER ? V(tall ? -0.02 : 0.03, -0.075, -0.40) : V(0.004, -0.060, -0.30)).applyQuaternion(quatOf(cam)).add(cam.pos) : kind === MIRROR ? V(-0.115, 0.335, -0.40) : V(-0.045, 0.655, -0.640);
    const tr = useTrack(kind, { side, rest, to: aim === 'square' ? at(to) : prey ? prey.home : null, path: fate ? [at(fate.from), at(fate.to)] : undefined, face, home: t.home, yaw: t.yaw, raised }), fire = (k: UseBeat) => this.beat(k, side, kind, t, to, commit, prey), over = () => { const go = () => { if (kind === MATCH || kind === NEEDLE) this.vanish(t); done(); }; if (this.crow.busy && kind === FEATHER) this.end = go; else go(); };
    if (side > 0) { this.run = { tr, t: 0, th: t, fire, done: over }; G.actor.gaze = t.g.position; } else G.actor.play([{ type: 5, from: rest.p, to: tr.at(tr.dur).p, cap: null, place: () => {}, beat: () => {}, landed: over, use: { hold: HOLDS[kind], track: tr, place: (s) => t.pose(s), beat: fire } }]);
  }
  private vanish(t: Thing) { this.loose.push({ t, k: 0 }); }
  private beat(k: UseBeat, side: 1 | -1, kind: number, t: Thing, to: number, commit: () => void, prey: Thing | null) {
    const G = this.G, S = this.S, fx = G.fx, C = this.M.chips, D = this.debris, T = aimOf(kind) === 'square' ? at(to) : t.home, here = () => t.g.position.clone();
    switch (k) {
      case 'lift': S.lift(kind); break;
      case 'flip': S.whoosh(0.8); t.fill = 1; break;
      case 'hush': S.whoosh(kind === HAMMER ? 1.3 : 0.9); S.hush(0.11); fx.slow(0.45, 0.14); break;
      case 'slam': S.freeze(); S.sand(1.6); fx.stop(0.07); fx.kick(0.0046); fx.slam(t.home.x, t.home.z, 0.8); fx.snow(t.home.clone().setY(0.002), 60, 0.62, 0.40, 1.1); G.hop(t.home, 0.7); this.hop(t.home, 0.5); G.rig.punch = 0.9; if (this.glassT) this.vanish(this.glassT); this.glassT = t; G.flash(0.04); commit(); break;
      case 'smash': { S.smash(); fx.stop(0.10); fx.slam(T.x, T.z, 2.0); fx.kick(0.0085); fx.snow(T, 80, 0.75, 0.7, 1.2); fx.burst(C, (file(to) + rank(to)) % 2 ? D.light : D.dark, T, 14, 0.75, 0.9, 0.9); G.hop(T, 0.75); this.hop(T, 0.5); G.rig.punch = 1.5; G.flash(0.045); commit(); break; }
      case 'spent': if (kind === HAMMER) { S.splinter(); const p = here(); fx.burst(C, D.iron, p, 6, 0.4, 0.5, 1.2); fx.burst(C, D.wood, p, 8, 0.4, 0.5, 0.8); this.kill(t); } else if (kind === LIQUOR) { S.glass(); const p = here().setY(Math.max(0.02, here().y)); if (side < 0) { fx.burst(C, D.dark, p, 11, 0.5, 0.5, 0.9); fx.burst(C, D.light, p, 5, 0.4, 0.4, 0.7); fx.snow(p, 26, 0.35, 0.3); fx.kick(0.002); this.hop(p, 0.3); } this.kill(t); } else if (kind === FEATHER) { fx.snow(here(), 26, 0.22, 0.12); S.lift(FEATHER); this.kill(t); } break;
      case 'scrape': S.scrape(); break;
      case 'ignite': S.ignite(); this.burning = t; this.flameTo = 1; this.lit.value = 0.4; fx.snow(t.tip(STICK_HEAD), 12, 0.25, 0.3, 0.7); G.flash(0.03); break;
      case 'reveal': commit(); if (side > 0) { this.haunt(G.state); S.glint(); } break;
      case 'snuff': this.flameTo = 0; this.burning = null; S.snuff(false); fx.snow(t.tip(STICK_HEAD), 10, 0.06, 0.25, 0.8); break;
      case 'squeeze': S.squeeze(); break;
      case 'crush': { S.ice(); S.frost(); const p = here(); p.y += 0.015; fx.burst(C, D.ice, p, 12, 0.32, 0.15, 0.85); fx.snow(p, 90, 0.32, 0.10, 1.2); fx.stop(0.05); fx.kick(0.002); this.kill(t); commit(); const m = G.men.find((q) => q.sq === to); if (m) { m.v += 0.10; m.vx += 6; } break; }
      case 'stitch': { if (!this.sew) this.gather(side, T, t); const w = this.sew!; w.to = Math.min(1, w.to + 0.34); w.loops.push(t.tip(EYE)); S.stitch(w.loops.length); fx.kick(0.0008); break; }
      case 'knot': { const w = this.sew; if (w) for (const h of w.sh) G.root.remove(h.m); this.sew = null; this.thread.line.visible = false; const m = G.add(P, side, to); m.v = 0.16; S.land(P, 1); S.shimmer(); fx.snow(T, 34, 0.35, 0.35); fx.slam(T.x, T.z, 0.4); commit(); break; }
      case 'uncork': S.cork(); { const c = t.g.getObjectByName('cork'); if (c) c.visible = false; fx.burst([C[0]], D.light, here().setY(here().y + 0.07), 1, 0.25, 1.1, 0.8); } fx.snow(here().setY(here().y + 0.06), 6, 0.10, 0.5, 0.6); break;
      case 'gulp': S.gulp(); if (side > 0) { this.woozy = Math.max(this.woozy, 0.35); fx.kick(0.0012); } break;
      case 'drunk': { S.gulp(); S.woozy(); commit(); this.drunk = 1; if (side > 0) this.woozy = 1; const m = G.men.find((q) => q.sq === to); if (m) { m.v += 0.16; m.vx += 9; fx.snow(T, 18, 0.18, 0.5); } break; }
      case 'show': if (t.glass) { this.mir = { u: t.glass, side, t: 0, th: t, crack: 0 }; S.glint(); } break;
      case 'crack': S.hairline(); if (this.mir) this.mir.crack = 1; fx.kick(0.0010); break;
      case 'burst': { S.glass(); fx.stop(0.05); fx.kick(0.003); const p = here(), q = V(0.026, 0.009, 0).applyQuaternion(t.g.quaternion).add(p); fx.burst(C, D.ice, q, 16, 0.5, 0.35, 0.9); fx.burst(C, D.brass, q, 5, 0.3, 0.3, 0.8); fx.snow(q, 40, 0.4, 0.2, 0.8); G.flash(0.04); this.mir = null; this.kill(t); break; }
      case 'call': { S.caw(); const i = me01(side), used = new Set(this.lists[i].map((q) => q.slot)), slot = [0, 1, 2, 3].find((q) => !used.has(q)) ?? 3, p = places(this.wide)[i ? 'his' : 'mine'][slot]; this.crow.fly(prey!, V(p[0], 0, p[1]), side, { flap: () => S.flap(), grab: () => { commit(); fx.snow(prey!.home, 22, 0.3, 0.3); S.pick(2); S.flap(); }, drop: () => { const n = this.make(prey!.kind, side), y = prey!.g.position.y; n.slot = slot; this.seat(n, i); this.lists[i].push(n); n.drop(); n.nudge(0); n.g.position.y = y; this.kill(prey!); S.land(2, 0.5); fx.snow(n.home, 18, 0.25, 0.25); } }); break; }
    }
  }
  /** 흩어져 있던 폰의 파편이 모인다 */
  private gather(side: 1 | -1, T: V3T, th: Thing) { const sh = this.G.models.shards[P].map((s, i) => { const m = new THREE.Mesh(s.geo, pieceMat(side, ID.debris)); m.layers.enable(1); m.frustumCulled = false; const a = i * 2.4 + 0.5, r = 0.055 + 0.05 * ((i * 37) % 10) / 10, o = V(T.x + Math.sin(a) * r, T.y + 0.004, T.z + Math.cos(a) * r); m.position.copy(o); this.G.root.add(m); return { m, a: o, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 1.7, i * 2.3, i)), c: s.c.clone().add(T) }; }); this.sew = { sh, k: 0, to: 0, at: T.clone(), loops: [], th }; }
  // ---- 매 프레임
  update(real_: number, dt: number, time: number) {
    const G = this.G, S = this.S; const tick = (k: number) => S.tick(k); if (this.run) { const r = this.run; r.t += dt; r.th.pose(r.tr.at(Math.min(r.t, r.tr.dur))); for (const b of r.tr.beats) if (!b.done && r.t >= b.t) { b.done = true; r.fire(b.k); } if (r.t >= r.tr.dur && this.run === r) { this.run = null; r.done(); } }
    for (const t of [...this.lists[0], ...this.lists[1], this.bell]) t.update(dt, time, tick); for (const l of this.loose) { l.k += dt / 0.22; l.t.g.scale.setScalar(Math.max(0.001, 1 - smooth(l.k))); if (l.k >= 1) { G.fx.snow(l.t.home, 14, 0.18, 0.2); this.kill(l.t); } } this.loose = this.loose.filter((l) => l.k < 1);
    if (this.glassT) { const g = this.glassT; g.fill = Math.max(0.04, g.fill - dt / 26); g.update(dt, time, tick); } if (this.run?.th.kind === HOURGLASS) this.run.th.update(dt, time, tick);
    if (this.crow.update(dt) && this.end) { const e = this.end; this.end = null; e(); }
    if (this.ghost && !this.ghost.update(real_)) this.unghost(true);
    // 성냥불
    if (this.burning) this.fireP.copy(this.burning.tip(STICK_HEAD)); this.lit.value += (this.flameTo - this.lit.value) * (1 - Math.exp(-dt * (this.flameTo ? 9 : 16))); const L = this.lit.value, fl = 1 + 0.07 * Math.sin(time * 13) + 0.05 * Math.sin(time * 29 + 1); this.flame.visible = L > 0.02; this.flame.position.copy(this.fireP).setY(this.fireP.y - 0.004); this.flame.scale.setScalar(1.05); this.fire = L * fl; shared.uCandleP.value[2].copy(this.fireP).y += 0.02; shared.uCandleI.value[2] = L * 1.5 * fl;
    // 꿰매기: 파편이 바늘땀마다 한 겹씩 당겨진다
    if (this.sew) { const w = this.sew; w.k += (w.to - w.k) * (1 - Math.exp(-dt * 13)); w.sh.forEach((h, i) => { const e = smooth(Math.max(0, Math.min(1, w.k * 1.5 - (i / w.sh.length) * 0.5))); h.m.position.lerpVectors(h.a, h.c, e); h.m.position.y += Math.sin(e * Math.PI) * 0.035; h.m.quaternion.copy(h.q).slerp(new THREE.Quaternion(), e); }); }
    const nd = this.run?.th.kind === NEEDLE ? this.run.th : this.sew?.th; if (nd && nd.acting) this.thread.set(nd.g.position.clone().add(V(0.012, 0.026, 0.006)), this.sew?.loops ?? [], nd.tip(EYE), 1); else this.thread.line.visible = false;
    // 거울에 비친 맞은편
    if (this.mir) { const m = this.mir, u = m.u; m.t += dt; u.uMir.value = smooth(m.t / 0.12); if (m.crack) { m.crack += dt / 0.13; u.uCrack.value = Math.min(1, m.crack - 1 + 0.15); } const vis = m.th.g.visible; m.th.g.visible = false; const t = m.side > 0 ? G.hooks.mirror(V(0.02, 0.60, -0.10), V(0, 0.60, -0.86), 27) : G.hooks.mirror(V(-0.10, 0.36, -0.42), V(0.0, 0.02, 0.12), 44); m.th.g.visible = vis; u.tMir.value = t; (u.uFace.value as THREE.Vector2).set(m.side > 0 ? -1 : 1, 0); }
    for (const p of this.pits.values()) if (p.k < 1) p.k = Math.min(1, p.k + dt * 6);
    const s = G.state, still = s.extra > 0 || (s.moved > 0 && !s.winner) ? 1 : 0; this.frozen += (still - this.frozen) * (1 - Math.exp(-real_ * (still ? 26 : 2.2))); const wz = this.drunk && s.wild >= 0 && s.turn > 0 ? 0.30 : 0; this.woozy += (wz - this.woozy) * (1 - Math.exp(-real_ * 0.9)); }
}
