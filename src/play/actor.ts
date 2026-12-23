import * as THREE from 'three';
import { mixPose, RELAX, solveGrip, type HandPose, type V } from '../hand/rig';
import { kingNeed, kingReach } from '../hand/reach';
import { idlePose } from '../king/runtime';
import { REST_Q, type Act } from '../king/act';
import { BASE, chestXf } from '../king/body';
import { clear, dig, DOWN, Gesturer, type Cue, type Frame, type GestureName } from '../king/gesture';
import { GRIP } from '../scene/pieces';
import type { Hold, Spot, UseTrack } from './uses';
import { handFor, KING_WAYS, kingRest, smooth, strike, type Beat, type Pose1, type Strike } from './motion';
/** 왕이 기물 하나를 집어 두는 한 번의 동작. 24분의 1초마다 몸 전체를 기물의 궤적에서 거꾸로 푼다. */
export interface Job { type: number; from: THREE.Vector3; to: THREE.Vector3; cap: THREE.Vector3 | null; /** 기물 자세가 화면에 나올 때 */ place: (p: Pose1) => void; beat: (k: Beat) => void; landed: () => void; /** 기물이 아니라 물건을 쓸 때 */ use?: { hold: Hold; track: UseTrack; place: (s: Spot) => void; beat: (k: UseTrack['beats'][0]['k']) => void } }
export const GRIPS: HandPose[] = [RELAX, ...[1, 2, 3, 4, 5, 6].map((t) => solveGrip(GRIP[t].r))], OPENS: HandPose[] = [RELAX, ...[1, 2, 3, 4, 5, 6].map((t) => solveGrip(GRIP[t].r, 0.012))];
const ID4 = new THREE.Quaternion();
/** 덜 숙여도 되는 팔을 쓴다 */
export const pickArm = (from: THREE.Vector3, to: THREE.Vector3): 0 | 1 => { const c = ([0, 1] as const).map((s) => Math.max(...[from, to].map((p) => kingNeed(s, handFor(s, p, ID4, 5).w.toArray() as V))) + (from.x + to.x) * (s ? -0.4 : 0.4)); return c[1] < c[0] ? 1 : 0; };
export const REACH = 0.56, GRAB = 0.11, LIFT = 0.15, BACK = 0.56;
export class KingActor {
  private q: Job[] = []; private s: 0 | 1 = 0; private t = 0; private stage: 'rest' | 'reach' | 'grab' | 'lift' | 'strike' | 'open' | 'back' = 'rest'; private st: Strike | null = null; private wr = new THREE.Vector3(); private wq = new THREE.Quaternion(); private from = new THREE.Vector3(); private fromQ = new THREE.Quaternion();
  private look = new THREE.Vector2(); /** 바라볼 곳 */ gaze: THREE.Vector3 | null = null; /** 고개 숙임(졌을 때) */ bow = 0; private bowed = 0;
  /** 몸짓 */ readonly body = new Gesturer(); /** 고민하거나 불리할 때 1 */ aura = 0; private auraNow = 0; /** 손뼉, 결정이 뜨고 부서지는 순간 */ onCue: (k: Cue, p: THREE.Vector3) => void = () => {}; private wish: GestureName | null = null; private last: Frame = this.body.frame; private vel: [V, V] = [[0, 0, 0], [0, 0, 0]]; private fromEl: V = [0, 0, 0]; private fromV: V = [0, 0, 0];
  /** 몸짓을 시킨다. 기물을 두는 중이면 손을 거두기 시작할 때 이어서 한다 */
  gesture(n: GestureName | null) { if (n === this.body.name && !this.wish) return; if (this.stage === 'back') { this.stage = 'rest'; this.wish = null; this.body.play(n, this.last, this.vel); } else if (this.stage === 'rest' && !this.q.length) { this.wish = null; this.body.play(n, this.last, this.vel); } else this.wish = n; }
  get posing() { return this.wish ?? this.body.name; }
  get idle() { return this.stage === 'rest' && !this.q.length; }
  play(j: Job[]) { this.wish = null; if (this.body.name) this.body.play(null, this.last, this.vel); this.q.push(...j); if (this.stage === 'rest' || this.stage === 'back') this.begin(this.stage === 'back'); }
  private begin(mid = false) { const j = this.q[0]; const s = j.use ? 0 : pickArm(j.from, j.cap ?? j.to); if (mid && s !== this.s) { this.next = true; return; } this.s = s; if (!mid) { const L = this.last; this.wr.set(...L.w[s]); this.wq.copy(L.q[s]); } this.fromEl = this.last.el[s]; this.fromV = mid ? [0, 0, 0] : this.vel[s]; this.from.copy(this.wr); this.fromQ.copy(this.wq); this.fromF = mid ? OPENS[1] : this.last.f[s]; this.stage = 'reach'; this.t = 0; this.rise = this.clearance((k) => this.reachAt(k)); this.plan(); }
  /** 손가락이 탁자 앞턱에 걸리지 않을 만큼만 길을 높인다 */
  private rise = 0; private clearance(at: (k: number) => { w: THREE.Vector3; q: THREE.Quaternion; f: HandPose }) { let best = 0, bd = 1e9; for (let r = 0; r <= 0.2; r += 0.0125) { this.rise = r; let d = 0; for (let k = 0.05; k < 0.9; k += 0.05) { const p = at(k); d = Math.max(d, dig(this.s, p.w.toArray() as V, p.q, p.f)); } if (d < bd - 0.001) { bd = d; best = r; } if (d < 0.003) break; } return best; }
  private shut(j: Job) { return j.use ? j.use.hold.shut : GRIPS[j.type]; } private open(j: Job) { return j.use ? j.use.hold.open : OPENS[j.type]; } private lastOpen: HandPose = OPENS[1];
  /** 잡는 순간의 손 */ private first(j: Job, open: number) { return j.use ? j.use.hold.hand(j.use.track.at(0), open) : handFor(this.s, j.from, ID4, j.type, open); } private final(j: Job, open: number) { return j.use ? j.use.hold.hand(j.use.track.at(j.use.track.dur), open) : handFor(this.s, j.to, ID4, j.type, open); }
  private reachAt(k: number) { const j = this.q[0], g = this.first(j, 0.012), e = smooth(k) * 0.55 + (1 - Math.pow(1 - k, 2.4)) * 0.45 * smooth(k / 0.28), t = k * REACH, v = t * Math.exp(-t * 13) * (1 - k), w = KING_WAYS(this.s, this.from, g.w, e, this.rise); w.x += this.fromV[0] * v; w.y += this.fromV[1] * v; w.z += this.fromV[2] * v; const lap = this.from.y < 0.02 && this.from.z < -0.55 ? smooth(k / 0.16) * (1 - smooth((k - 0.18) / 0.34)) : 0; w.z -= 0.035 * lap; return { w, q: this.fromQ.clone().slerp(g.q, smooth((k - 0.1) / 0.75)).slerp(DOWN[this.s], 0.75 * lap), f: mixPose(this.fromF, this.open(j), smooth((k - 0.10) / 0.7)) }; }
  private backAt(k: number) { const e = smooth(k); return { w: KING_WAYS(this.s, kingRest(this.s), this.from, 1 - e, this.rise), q: this.fromQ.clone().slerp(REST_Q[this.s], smooth((k - 0.15) / 0.8)), f: mixPose(this.lastOpen, RELAX, e) }; }
  private next = false; private fromF: HandPose = RELAX; private e = 0; private need: number[] = []; private clock = 0;
  /** 수 전체를 미리 그려 보고 순간마다 몸이 얼마나 나가 있어야 하는지 적어 둔다. 몸은 앞서 기울고 팔만 빠르다 */
  private plan() { const j = this.q[0], s = this.s; if (j.use) { const { track, hold } = j.use; this.need = []; this.clock = 0; for (let t = 0; t <= REACH + GRAB + track.dur + 0.12; t += 1 / 60) { const u = t - REACH - GRAB; this.need.push(t < REACH * 0.6 ? 0 : kingNeed(s, hold.hand(track.at(Math.max(0, Math.min(track.dur, u))), 0).w.toArray() as V)); } return; } const st = (this.st = strike(j.type, { p: j.from.clone().setY(j.from.y + 0.045), q: ID4.clone() }, j.to, j.cap, j.from)), pre = REACH + GRAB + LIFT; this.need = []; this.clock = 0; const raw = st.at, lim = 0.210; st.at = (t) => { const p = raw(t); p.p.x = Math.max(-lim, Math.min(lim, p.p.x)); p.p.z = Math.min(lim, p.p.z); return p; }; // 보드 끝을 크게 넘겨 휘두르지는 않는다
    for (let t = 0; t <= pre + st.dur + 0.12; t += 1 / 60) { const p = t < pre ? { p: j.from, q: ID4 } : st.at(Math.min(st.dur, t - pre)); this.need.push(t < REACH * 0.6 ? 0 : kingNeed(s, handFor(s, p.p, p.q, j.type).w.toArray() as V)); } }
  private ahead(t: number) { let e = 0; for (let k = Math.max(0, Math.floor((t - 0.34) * 60)); k < Math.min(this.need.length, (t + 0.34) * 60); k++) { const d = Math.abs(k / 60 - t) / 0.34; e = Math.max(e, this.need[k] * (1 - d * d * (3 - 2 * d))); } return e; }
  step(time: number, dt: number): Act {
    const idle = idlePose(time), j = this.q[0], s = this.s, out: (() => void)[] = []; let fingers: HandPose = RELAX, reach: number | null = null; this.t += dt;
    let tip = 0; const grip = (p: THREE.Vector3, q: THREE.Quaternion, open = 0) => handFor(s, p, q, j.type, open);
    if (this.stage === 'reach') { const k = Math.min(1, this.t / REACH), p = this.reachAt(k); this.wr.copy(p.w); this.wq.copy(p.q); fingers = p.f; if (k >= 1) { this.stage = 'grab'; this.t = 0; } }
    else if (this.stage === 'grab') { const k = smooth(this.t / GRAB), g = this.first(j, 0.012 * (1 - k)); this.wr.copy(g.w); this.wq.copy(g.q); fingers = mixPose(this.open(j), this.shut(j), k); if (this.t >= GRAB) { this.stage = j.use ? 'strike' : 'lift'; this.t = 0; } }
    else if (this.stage === 'strike' && j.use) { const { track: st, hold, place, beat } = j.use, t = Math.min(this.t, st.dur), p = st.at(t), g = hold.hand(p, 0); this.wr.copy(g.w); this.wq.copy(g.q); fingers = this.shut(j); tip = st.head?.(t) ?? 0; out.unshift(() => place(p)); for (const b of st.beats) if (!b.done && this.t >= b.t) { b.done = true; out.push(() => beat(b.k)); } if (this.t >= st.dur) { this.stage = 'open'; this.t = 0; out.push(j.landed); } }
    else if (this.stage === 'lift' || this.stage === 'strike') {
      let p: Pose1; if (this.stage === 'lift') { const k = Math.min(1, this.t / LIFT), h = 0.045 * smooth(k); p = { p: j.from.clone().setY(j.from.y + h), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.10 * Math.sin(k * Math.PI)) }; if (k >= 1) { this.stage = 'strike'; this.t = 0; } }
      else { const st = this.st!; p = st.at(Math.min(this.t, st.dur)); for (const b of st.beats) if (!b.done && this.t >= b.t) { b.done = true; out.push(() => j.beat(b.k)); } if (this.t >= st.dur) { this.stage = 'open'; this.t = 0; } }
      const g = grip(p.p, p.q), pp = p; this.wr.copy(g.w); this.wq.copy(g.q); fingers = GRIPS[j.type]; out.unshift(() => j.place(pp)); if ((this.stage as string) === 'open') out.push(j.landed);
    } else if (this.stage === 'open') { const k = smooth(this.t / 0.12), g = this.final(j, 0.012 * k); this.wr.copy(g.w); this.wq.copy(g.q); fingers = mixPose(this.shut(j), this.open(j), k); if (this.t >= 0.12) { this.lastOpen = this.open(j); this.q.shift(); this.t = 0; this.from.copy(this.wr); this.fromQ.copy(this.wq); if (this.q.length && !this.q[0].use && !j.use && pickArm(this.q[0].from, this.q[0].to) === s) this.begin(true); else { this.next = this.q.length > 0; this.stage = 'back'; this.rise = this.clearance((k) => this.backAt(k)); const w = this.wish; if (w && !this.next) this.gesture(w); } } }
    else if (this.stage === 'back') { const k = Math.min(1, this.t / BACK), p = this.backAt(k); this.wr.copy(p.w); this.wq.copy(p.q); fingers = p.f; if (k >= 1) { this.stage = 'rest'; this.t = 0; } }
    if (this.stage !== 'rest') reach = 1; else if (this.next) { this.next = false; this.begin(); }
    if (reach) { this.clock += dt; const W = this.wr.toArray() as V, min = kingNeed(s, W), want = this.stage === 'back' ? min : Math.max(min, this.ahead(this.clock)); this.e = Math.max(min, this.e + Math.max(-dt * 3.2, Math.min(dt * 3.2, want - this.e))); } else this.e = 0;
    const B = this.body.step(dt, (k) => out.push(() => this.onCue(k, gemAt(this.last)))), P = this.stage !== 'rest' ? kingReach(s, this.wr.toArray() as V, this.e) : idle, at = this.q[0] ? this.wr : this.gaze, L = Math.exp(-dt * 6);
    this.auraNow += (this.aura - this.auraNow) * (1 - Math.exp(-dt * (this.aura > this.auraNow ? 3.2 : 4.5)));
    const yaw = at ? Math.atan2(at.x, at.z + 0.85) * 0.75 : 0, pit = at ? Math.atan2(0.62 - at.y, at.z + 0.85) * 0.42 : 0; this.look.set(yaw + (this.look.x - yaw) * L, pit + (this.look.y - pit) * L); this.bowed += (this.bow - this.bowed) * (1 - Math.exp(-dt * 1.6));
    const busy = this.stage !== 'rest', q: Act['q'] = [B.q[0], B.q[1]], f: Act['fingers'] = [B.f[0], B.f[1]], hand: [V, V] = [[...B.w[0]], [...B.w[1]]], el: [V, V] = [[...B.el[0]], [...B.el[1]]], push: [number, number] = [B.push[0], B.push[1]];
    if (busy) { q[s] = this.wq.clone(); f[s] = fingers; hand[s] = P.hand[s] as V; const k = this.stage === 'reach' ? smooth(this.t / 0.45) : 1, a = this.fromEl; el[s] = [0, 1, 2].map((i) => a[i] + (P.elbow[s][i] - a[i]) * k) as V; push[s] = Math.max(push[s], P.push![s]); const o = 1 - s, h = hand[o], c = chestXf(h, P.lean, 0, P.twist ?? 0), y = smooth((h[1] + 0.02) / 0.18); hand[o] = h.map((x, i) => x + (P.hand[o][i] - BASE.hand[o][i]) * (1 - y) + (c[i] - x) * y) as V; hand[o] = clear(o as 0 | 1, hand[o], q[o], f[o]); }
    const lean = P.lean * (busy ? 1 : 0) + B.lean, twist = (P.twist ?? 0) + B.twist, pose = { ...P, hand, elbow: el, push, twist, breath: idle.breath, lean: lean + idle.lean + this.bowed * 0.16, headYaw: idle.headYaw + this.look.x + B.yaw, headRoll: idle.headRoll + B.roll, headPitch: idle.headPitch + this.look.y - (busy ? P.lean * 0.30 : 0) + B.pitch + this.bowed * 0.42 - tip };
    const was = this.last.w; this.vel = [0, 1].map((s2) => hand[s2].map((x, i) => (x - was[s2][i]) / Math.max(1e-3, dt))) as [V, V]; this.last = { w: hand, q, f, el, lean, twist, push, pitch: B.pitch, yaw: B.yaw, roll: B.roll, gem: B.gem };
    return { pose, q, fingers: f, aura: this.auraNow, gem: B.gem > 0.001 ? { p: gemAt(this.last).toArray() as V, k: B.gem } : null, shown: () => out.forEach((g) => g()) };
  }
}
/** 오른손바닥 위, 결정이 뜨는 자리 */
const gemAt = (F: Frame) => new THREE.Vector3(...F.w[0]).add(new THREE.Vector3(0, -0.004, 0.078).applyQuaternion(F.q[0])).add(new THREE.Vector3(0.004, 0.112, 0.012));
