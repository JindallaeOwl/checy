import * as THREE from 'three';
import { chain, FINGERS, mixPose, RELAX, type HandPose, type V } from '../hand/rig';
import { BASE, solveJoints } from './body';
import { blend, forearm, wrist } from './wrist';
/** 왕의 몸짓. 자세마다 두 손, 팔꿈치, 허리, 고개를 시간의 함수로 정하고, 어느 순간에 끊겨도 지금 있는 자리에서 다음 자세로 이어진다. */
export type GestureName = 'invite' | 'crystal' | 'table' | 'pray' | 'loom' | 'halt' | 'clap';
type Two<T> = [T, T];
export interface Frame { w: Two<V>; q: Two<THREE.Quaternion>; f: Two<HandPose>; /** 팔꿈치가 향하는 쪽 */ el: Two<V>; lean: number; twist: number; push: Two<number>; pitch: number; yaw: number; roll: number; /** 손 위의 결정 0..1 */ gem: number }
/** 손가락이 향하는 쪽과 손등이 향하는 쪽으로 손을 세운다. 왼손도 오른손 틀로 준다(엄지는 저절로 뒤집힌다) */
export function aim(fingers: V, back: V) { const z = new THREE.Vector3(...fingers).normalize(), y = new THREE.Vector3(...back); y.addScaledVector(z, -y.dot(z)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z)); }
export const REST_Q = [0, 1].map((s) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0.30, s ? -0.55 : 0.55, 0, 'YXZ'))) as Two<THREE.Quaternion>;
export const REST: Frame = { w: [[...BASE.hand[0]], [...BASE.hand[1]]], q: REST_Q, f: [RELAX, RELAX], el: [[...BASE.elbow[0]], [...BASE.elbow[1]]], lean: 0, twist: 0, push: [0, 0], pitch: 0, yaw: 0, roll: 0, gem: 0 };
// ---- 손 모양. [벌림, 뿌리, 둘째, 끝]
/** 맞댄 두 손: 손목부터 손끝까지 가운데 면에 닿게 맞춘 값(tests/touch). 손을 다시 빚으면 함께 맞춘다 */
const FLAT: HandPose = [[0.60, -0.70, 0.35, 0.28], [-0.015, -0.134, 0.035, 0], [0, -0.128, 0.035, 0], [0.015, -0.128, 0.035, 0], [0.05, -0.144, 0.035, 0]];
const OPEN: HandPose = [[-0.10, -0.05, 0.10, 0.12], [0.06, 0.10, 0.16, 0.10], [0.01, 0.18, 0.24, 0.14], [-0.03, 0.26, 0.32, 0.18], [-0.08, 0.32, 0.38, 0.22]];
const CUP: HandPose = [[0.02, -0.02, 0.18, 0.18], [0.08, 0.24, 0.30, 0.18], [0.01, 0.30, 0.34, 0.20], [-0.05, 0.32, 0.36, 0.22], [-0.12, 0.34, 0.38, 0.24]];
const JAW: HandPose = [[-0.12, -0.22, 0.10, 0.16], [0.05, 0.12, 0.30, 0.18], [0, 0.95, 1.25, 0.60], [-0.01, 1.12, 1.35, 0.66], [-0.02, 1.20, 1.38, 0.70]];
const WRAP: HandPose = [[0.12, 0.05, 0.20, 0.18], [0.02, 0.24, 0.34, 0.20], [0, 0.28, 0.40, 0.24], [-0.01, 0.32, 0.44, 0.26], [-0.03, 0.36, 0.46, 0.28]];
/** 체중을 실어 짚은 손: 손끝이 눌려 끝마디가 살짝 젖혀진다. 뿌리 굽힘은 손바닥과 손끝이 함께 탁자에 닿게 맞춘 값(tests/plant) */
const PRESS: HandPose = [[-0.10, -0.357, 0.06, 0], [0.13, -0.024, 0.16, -0.10], [0.03, -0.049, 0.168, -0.10], [-0.07, -0.078, 0.176, -0.10], [-0.18, -0.121, 0.184, -0.10]];
const STOP: HandPose = [[-0.05, -0.05, 0.02, 0.04], [0.03, -0.02, 0.05, 0.04], [0, -0.04, 0.04, 0.04], [-0.02, -0.01, 0.06, 0.05], [-0.05, 0.02, 0.08, 0.06]];
const CLAP: HandPose = [[0.20, -0.50, 0.20, 0.16], [0, -0.105, 0.10, 0.06], [0, -0.107, 0.10, 0.06], [0, -0.125, 0.11, 0.07], [0, -0.165, 0.12, 0.08]];
// ---- 자세
const mir = (v: V): V => [-v[0], v[1], v[2]], both = (w: V, f: V, b: V, e: V, h: HandPose): Pick<Frame, 'w' | 'q' | 'f' | 'el'> => ({ w: [w, mir(w)], q: [aim(f, b), aim(mir(f), mir(b))], f: [h, h], el: [e, mir(e)] });
/** 손바닥을 탁자에 붙인 손의 방향. 안쪽으로 돌린 각도, 손끝을 숙인 각도, 새끼 쪽으로 기운 각도 */
const palmDown = (yaw: number, pitch: number, roll: number): [V, V] => { const Y = new THREE.Vector3(0, 1, 0); return [[0, -Math.sin(pitch), Math.cos(pitch)], [Math.sin(roll), Math.cos(roll), 0]].map((v) => new THREE.Vector3(...v).applyAxisAngle(Y, yaw).toArray() as V) as [V, V]; };
const st = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, ten = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * t * (10 + t * (6 * t - 15)); };
const off = (v: V, x: number, y: number, z: number): V => [v[0] + x, v[1] + y, v[2] + z];
export type Cue = 'clap' | 'gem' | 'poof';
interface Gesture { /** 자세에 드는 시간 */ in: number; /** 머무는 시간. 정하지 않으면 다음 지시까지 */ hold?: number; at(t: number): Frame; cues?: { t: number; k: Cue }[] }
const CLAPS = [0.98, 1.86, 2.78], G: Record<GestureName, Gesture> = {
  // 여유
  invite: { in: 0.85, hold: 1.65, at: (t) => { const k = ten((t - 0.62) / 0.75), a: V = [-0.120 - 0.075 * k, 0.225 + 0.016 * Math.sin(k * Math.PI) - 0.010 * k, -0.560 + 0.105 * k]; return { ...REST, w: [a, REST.w[1]], q: [aim([0.34 - 0.27 * k, 0.16 - 0.06 * k, 0.92 + 0.08 * k], [-0.24 - 0.04 * k, -0.78, -0.52]), REST_Q[1]], f: [mixPose(WRAP, OPEN, st((t - 0.35) / 0.6)), RELAX], el: [[-0.55, -1, 0], REST.el[1]], lean: 0.05 * k, twist: 0.05 * k, pitch: 0.07 * Math.sin(st((t - 0.7) / 0.9) * Math.PI), roll: -0.03 * k }; } },
  crystal: { in: 0.95, hold: 7, cues: [{ t: 0.9, k: 'gem' }, { t: 7.75, k: 'poof' }], at: (t) => { const c = st((t - 7.55) / 0.22), u = 0.004 * Math.sin(t * 1.3); return { ...REST, w: [[-0.205, 0.225 + u, -0.560], REST.w[1]], q: [aim([0.26, 0.22 + 0.02 * Math.sin(t * 0.9), 0.94], [-0.22, -0.85, -0.46]), REST_Q[1]], f: [mixPose(CUP, mixPose(CUP, JAW, 0.85), c), RELAX], el: [[-0.30, -1, 0.08], REST.el[1]], lean: 0.02, pitch: 0.10, yaw: -0.10, gem: st((t - 0.9) / 0.9) * (1 - st((t - 7.62) / 0.16)) }; } },
  table: { in: 0.85, at: (t) => { const p = (a: number) => 0.05 * Math.max(0, Math.sin(t * 6.2 + a)) * st((Math.sin(t * 0.72) - 0.72) / 0.12), F: HandPose = PRESS.map((c, i) => (i ? [c[0], c[1] - 3.4 * p(-i * 0.85), c[2], c[3]] : c)) as HandPose; const b = both([-0.258, 0.0246, -0.470], ...palmDown(0.52, 0.12, -0.06), [-1, 0.02, -0.40], PRESS); return { ...REST, ...b, f: [F, PRESS], lean: 0.07, push: [0.02, 0.02], pitch: -0.05 }; } },
  // 고민
  pray: { in: 0.95, at: (t) => { const u = 0.003 * Math.sin(t * 1.1); return { ...REST, ...both([-0.0279, 0.300 + u, -0.580], [0.20, 1, -0.14], [-1, 0, 0], [-1, -0.62, 0.05], FLAT), lean: 0.075, pitch: 0.36 + 0.012 * Math.sin(t * 0.8) }; } },
  // 불리
  loom: { in: 0.95, at: (t) => { const u = 0.010 * Math.sin(t * 0.9); return { ...REST, ...both([-0.272, 0.0246, -0.470], ...palmDown(0.68, 0.12, -0.06), [-1, 0.35, -0.50], PRESS), lean: 0.40 + u, push: [0.045, 0.045], pitch: -0.20, yaw: 0.015 * Math.sin(t * 0.6) }; } },
  // 큰 기물을 잡고
  halt: { in: 0.72, hold: 2.1, at: (t) => { const k = Math.exp(-t * 3.2) * Math.sin(t * 9) * 0.012; return { ...REST, w: [[-0.262, 0.470, -0.600 + k], REST.w[1]], q: [aim([-0.05, 1, 0.02 + k * 3], [0.10, 0.03, -1]), REST_Q[1]], f: [STOP, RELAX], el: [[-0.62, -1, 0.12], REST.el[1]], lean: -0.012, twist: 0.05, push: [0.02, 0], pitch: 0.03, yaw: 0, roll: 0.02 }; } },
  clap: { in: 0.8, hold: 2.75, cues: CLAPS.map((t) => ({ t, k: 'clap' as const })), at: (t) => { // 느리게 벌렸다가 빠르게 마주친다. 부딪힌 뒤 잠깐 머문다
    let gap = 1; for (let i = 0; i < CLAPS.length; i++) { const d = t - CLAPS[i]; if (d >= -0.17 && d < 0) gap = 1 - Math.pow(1 + d / 0.17, 2.6); else if (d >= 0) gap = i === CLAPS.length - 1 ? 0.55 * ten((d - 0.25) / 0.5) : ten((d - 0.12) / 0.52); }
    const x = 0.0268 + 0.067 * gap, u = 0.012 * gap; return { ...REST, w: [[-x, 0.300 + u, -0.590], [x, 0.288 - u * 0.4, -0.585]], q: [aim([0.16 - 0.22 * gap, 0.80, 0.62], [-1, 0.05, 0.1]), aim([-0.16 + 0.22 * gap, 0.62, 0.80], [1, 0.05, 0.1])], f: [CLAP, CLAP], el: [[-1, -0.70, 0], [1, -0.70, 0]], lean: 0.03, pitch: 0.05 - 0.02 * gap, roll: 0.035 }; } },
};
export const GESTURES = Object.keys(G) as GestureName[];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, mixV = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const low = (v: V) => v[1] < 0.0 && v[2] < -0.50, flat = (v: V) => v[1] >= 0 && v[1] < 0.24 && v[2] > -0.54, /** 자세 쪽 끝에서 다가오는 방향: 탁자에는 위에서 내려앉고, 얼굴에는 앞에서 다가간다 */ near = (p: V, sx: number): V => (flat(p) ? [p[0], Math.max(p[1], 0.21), p[2] - 0.085] : p[2] < -0.62 ? [p[0] + sx * 0.03, p[1] - 0.05, p[2] + 0.085] : [p[0] + sx * (Math.abs(p[0]) < 0.04 ? 0.10 : Math.abs(p[0]) < 0.12 ? 0.055 : 0.02), p[1] + 0.03, p[2] - 0.05]);
/** 손끝을 아래로 늘어뜨린 손 */
export const DOWN = [aim([0.25, -1, 0.35], [-0.1, 0.35, 1]), aim([-0.25, -1, 0.35], [0.1, 0.35, 1])];
/** 무릎과 탁자 위를 오갈 때는 몸 쪽으로 당겨 세로로 빼야 손가락이 탁자를 뚫지 않는다 */
function way(s: 0 | 1, a: V, b: V, t: number): V {
  const sx = s ? 1 : -1, la = low(a), lb = low(b), up = (p: V): V => [sx * Math.max(0.085, Math.min(0.20, Math.abs(p[0]) * 0.6 + 0.05)), flat(p) ? 0.21 : 0.085, flat(p) ? -0.690 : -0.655]; let c1: V, c2: V;
  if (la && !lb) { c1 = up(b); c2 = near(b, sx); } else if (lb && !la) { c1 = near(a, sx); c2 = up(a); } else { const h = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 0.18, up2 = (p: V) => (flat(p) ? 0.10 : 0), fz = (p: V) => (p[2] < -0.62 ? 0.06 : 0); c1 = off(mixV(a, b, 0.3), sx * h * 0.6, h + up2(a), fz(a) - h * 0.3); c2 = off(mixV(a, b, 0.7), sx * h * 0.6, h + up2(b), fz(b) - h * 0.3); }
  const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1, 2].map((i) => a[i] * k[0] + c1[i] * k[1] + c2[i] * k[2] + b[i] * k[3]) as V;
}
const bone = (s: 0 | 1, F: Frame) => forearm(solveJoints({ ...BASE, lean: F.lean, twist: F.twist, push: F.push, hand: F.w, elbow: F.el }), s);
/** 손목의 비틂은 팔뚝에서 본 각도로 곧장 이어 가고(사람이 못 도는 쪽으로 돌지 않게), 꺾임만 손끝을 늘어뜨린 자세를 거친다 */
const turn = (s: 0 | 1, a: Frame, b: Frame, now: Frame, t: number) => {
  const Fa = bone(s, a), Fb = bone(s, b), F = bone(s, now), A = wrist(Fa, a.q[s]), B = wrist(Fb, b.q[s]); if (low(a.w[s]) === low(b.w[s])) return blend(F, A, B, t);
  if (flat(b.w[s])) t = Math.min(1, t * 1.3); else if (flat(a.w[s])) t = Math.max(0, t * 1.2 - 0.2); const D = wrist(F, DOWN[s]).bend, m = A.bend.clone().slerp(D, t).slerp(D.clone().slerp(B.bend, t), t); return blend(F, { bend: m, twist: A.twist }, { bend: m, twist: B.twist }, t);
};
/** 손가락이 탁자를 얼마나 파고드는가 */
export function dig(s: 0 | 1, w: V, q: THREE.Quaternion, f: HandPose) { let d = 0; const p = new THREE.Vector3(); for (let i = 0; i < 5; i++) chain(i, f[i]).p.forEach((c, k) => { if (!k) return; p.set(s ? -c[0] : c[0], c[1], c[2]).applyQuaternion(q); const y = w[1] + p.y, z = w[2] + p.z, r = FINGERS[i].r[k]; if (z > -0.512 - r && y < r && y > -0.09) d = Math.max(d, Math.min(r - y, z + 0.512 + r)); }); return d; }
/** 오가는 도중 손가락이 탁자 앞턱이나 상판에 걸리면, 덜 움직여도 되는 쪽(위나 몸 쪽)으로 손목을 비켜 준다 */
export function clear(s: 0 | 1, w: V, q: THREE.Quaternion, f: HandPose): V {
  const o: V = [w[0], w[1], w[2]], p = new THREE.Vector3();
  for (let pass = 0; pass < 2; pass++) { let up = 0, back = 0; for (let i = 0; i < 5; i++) { const c = chain(i, f[i]).p; for (let k = 1; k < 4; k++) { p.set(s ? -c[k][0] : c[k][0], c[k][1], c[k][2]).applyQuaternion(q); const y = o[1] + p.y, z = o[2] + p.z, r = FINGERS[i].r[k]; if (z > -0.512 - r && y < r && y > -0.09) { up = Math.max(up, r - y); back = Math.max(back, z + 0.512 + r); } } } if (!up) break; if (up < back) o[1] += up; else o[2] -= back; }
  return o;
}
/** 무릎에서 두 손을 모으고 있는 기본 자세와 몸짓 사이를 오간다 */
export class Gesturer {
  name: GestureName | null = null; /** 지금 자세를 시작한 뒤 흐른 시간 */ t = 9; frame: Frame = REST; private from: Frame = REST; private vel: Two<V> = [[0, 0, 0], [0, 0, 0]]; private dur = 0.75;
  get resting() { return !this.name && this.t >= this.dur + 0.1; }
  /** now 는 지금 화면에 나온 몸. 그 자리와 속도에서 이어 간다 */
  play(n: GestureName | null, now: Frame = this.frame, vel: Two<V> = [[0, 0, 0], [0, 0, 0]], quick = 1) { if (n === this.name && !n) return; this.name = n; this.t = 0; this.from = now; this.vel = vel; this.dur = (n ? G[n].in : 0.80) * quick; }
  /** 하던 것을 끊고 지금 몸에서 기본 자세로 돌아간다 */
  cut(now: Frame) { this.name = null; this.t = 0; this.from = now; this.vel = [[0, 0, 0], [0, 0, 0]]; this.dur = 0.80; }
  step(dt: number, cue: (k: Cue) => void): Frame {
    const a = this.t, g = this.name ? G[this.name] : null; this.t += dt; for (const c of g?.cues ?? []) if (a < c.t && this.t >= c.t) cue(c.k);
    if (g?.hold !== undefined && this.t > g.in + g.hold) { this.play(null, this.frame); return this.frame; }
    const B = g ? g.at(this.t) : REST, A = this.from, k = this.t / this.dur; if (k >= 1.12) return (this.frame = B);
    // 몸이 먼저 움직이고 손이 따르고 고개가 늦게 멎는다. 두 손도 살짝 어긋난다
    const body = ten(k * 1.12), head = ten(k * 0.93), hand = [ten(k * 1.0), ten(k * 1.06 - 0.06)], v = this.t * Math.exp(-this.t * 11), n = (p: 'pitch' | 'yaw' | 'roll') => lerp(A[p], B[p], head);
    const two = <T>(f: (s: 0 | 1, e: number) => T): Two<T> => [f(0, hand[0]), f(1, hand[1])];
    const lean = lerp(A.lean, B.lean, body), twist = lerp(A.twist, B.twist, body), push = two((s) => lerp(A.push[s], B.push[s], body)), el = two((s, e) => mixV(A.el[s], B.el[s], e)), path = two((s, e) => way(s, A.w[s], B.w[s], e)), mid: Frame = { ...B, w: path, el, lean, twist, push };
    const q = two((s, e) => turn(s, A, B, mid, e)), f = two((s) => mixPose(A.f[s], B.f[s], ten(k * 1.45 - 0.05)));
    return (this.frame = { q, f, w: two((s) => { const p = path[s]; return clear(s, off(p, this.vel[s][0] * v, this.vel[s][1] * v, this.vel[s][2] * v), q[s], f[s]); }), el, lean, twist, push, pitch: n('pitch'), yaw: n('yaw'), roll: n('roll'), gem: B.gem ? B.gem : A.gem * Math.max(0, 1 - this.t * 5) });
  }
}
