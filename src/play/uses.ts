import * as THREE from 'three';
import { FIST, GRASP, solveFist, solveWrap, solveGrip, TILT, type HandPose } from '../hand/rig';
import { FEATHER, HAMMER, HOURGLASS, ICE, LIQUOR, MATCH, MIRROR, NEEDLE } from '../game/items';
import { BOARD_TOP } from '../scene/table';
import { clamp01, inPow, outPow, smooth, type V3T } from './motion';
/** 물건마다의 전용 동작. 내가 쓰면 물건이 스스로, 왕이 쓰면 왕의 손이 같은 궤적을 따라간다. */
export type UseBeat = 'lift' | 'flip' | 'hush' | 'slam' | 'smash' | 'spent' | 'scrape' | 'ignite' | 'reveal' | 'snuff' | 'squeeze' | 'crush' | 'stitch' | 'knot' | 'uncork' | 'gulp' | 'drunk' | 'show' | 'crack' | 'burst' | 'call';
/** 자세의 다섯 수: 앞뒤로 젖힘 a, 옆으로 굴림 b, 방향 c, 자루 둘레로 돌림 d, 바늘을 곧추세움 v */
export type Turn = [a: number, b: number, c: number, d: number, v: number];
export interface Spot { /** 잡은 자리 */ p: V3T; e: Turn }
export interface UseTrack { dur: number; at(t: number): Spot; beats: { t: number; k: UseBeat; done?: boolean }[]; /** 고개를 뒤로 젖힘 */ head?: (t: number) => number }
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), R = (ax: V3T, a: number) => new THREE.Quaternion().setFromAxisAngle(ax, a);
export const NA = new THREE.Vector3(-0.0215, 0.0030, 0.0110), NB = new THREE.Vector3(0.0200, 0.0560, -0.0040);
const UPRIGHT = new THREE.Quaternion().setFromUnitVectors(NB.clone().sub(NA).normalize(), Y);
export const turnQ = (e: Turn) => { const q = R(X, e[0]).multiply(R(Z, e[1])).multiply(R(Y, e[2])).multiply(R(X, e[3])); return e[4] ? q.multiply(new THREE.Quaternion().slerp(UPRIGHT, e[4])) : q; };
/** 움직이는 부분의 잡는 자리. 성냥은 성냥개비만, 실과 바늘은 바늘만 움직인다 */
export const STICK_REST = { p: new THREE.Vector3(0, 0.0195, 0), yaw: 0.5 }, STICK_GRIP = new THREE.Vector3(-0.026, 0, 0), STICK_HEAD = new THREE.Vector3(0.036, 0.003, 0), EYE = NA.clone().lerp(NB, 0.95), NEEDLE_GRIP = NA.clone().lerp(NB, 0.80);
export interface Ctx { side: 1 | -1; /** 놓여 있던 때 */ rest: Spot; /** 목표 칸의 가운데 */ to: V3T | null; /** 왕의 다음 수(성냥) */ path?: [V3T, V3T]; /** 눈앞(내가 쓸 때) 또는 입가(왕이 쓸 때) */ face: V3T; /** 탁자에 놓인 자리 */ home: V3T; yaw: number; /** 골라 둔 물건은 떠 있다. 내려놓을 때는 그만큼 더 내려와야 탁자에 닿는다 */ raised?: number }
export function useTrack(kind: number, c: Ctx): UseTrack {
  const me = c.side > 0, f = me ? -1 : 1, k: { t: number; p: V3T; e: Turn; ease: (t: number) => number; arc: number }[] = [], beats: UseTrack['beats'] = [], r = c.rest, down = r.p.clone().setY(r.p.y - (c.raised ?? 0)); let t = 0, e: Turn = [...r.e];
  const go = (d: number, p: V3T, n: Partial<Record<0 | 1 | 2 | 3 | 4, number>> = {}, ease: (t: number) => number = smooth, arc = 0) => { t += d; e = [...e]; for (const q in n) e[+q as 0] = n[+q as 0]!; k.push({ t, p, e, ease, arc }); }, beat = (q: UseBeat, dt = 0) => beats.push({ t: Math.max(0, t + dt), k: q }), up = (p: V3T, h: number, dx = 0, dz = 0) => p.clone().add(new THREE.Vector3(dx, h, dz)), hit = (p: number) => (x: number) => inPow(x, p), T = c.to; let head: UseTrack['head']; beat('lift');
  switch (kind) {
    case HOURGLASS: go(0.15, up(r.p, 0.030), { 1: -0.16 }, outPow); beat('flip'); if (me) { go(0.15, up(r.p, 0.105), { 1: Math.PI * 0.5 }, (x) => x * x * (2 - x)); go(0.14, up(r.p, 0.120), { 1: Math.PI }, outPow); } else go(0.46, up(r.p, 0.120), { 1: Math.PI }); go(0.09, up(r.p, 0.132), { 0: f * -0.10 }, outPow); beat('hush', -0.05); go(0.085, down, { 0: 0 }, hit(3)); beat('slam'); go(0.16, down.clone()); break;
    case HAMMER: { const S = T!.clone().setY(BOARD_TOP), face = new THREE.Vector3(0.088, 0.0047, 0.0335), at = (a: number, spin: number, off: number) => { const q = turnQ([a, Math.PI / 2, 0, spin, 0]); return S.clone().setY(S.y + off).sub(face.clone().applyQuaternion(q)); }, sp = me ? Math.PI : 0, A = f * 1.52; // 머리가 칸의 한가운데를 때리도록 자루의 자리를 거꾸로 푼다
      const g = at(A, sp, 0); go(0.10, up(r.p, 0.020), { 1: 0.10 }, outPow); go(0.24, new THREE.Vector3(g.x, g.y + 0.115, g.z - f * 0.020), { 0: f * -0.25, 1: Math.PI / 2, 2: 0, 3: sp }, smooth, 0.03); go(0.17, new THREE.Vector3(g.x, g.y + 0.160, g.z - f * 0.050), { 0: f * -0.80 }, outPow); beat('hush', -0.06); go(0.085, g, { 0: A }, hit(3)); beat('smash'); go(0.05, g.clone()); go(0.13, up(g, 0.030, 0, -f * 0.008), { 0: f * 1.15 }, outPow); beat('spent'); go(0.04, up(g, 0.030, 0, -f * 0.008)); break; }
    case MATCH: { const box = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyAxisAngle(Y, c.yaw).add(c.home), sd = me ? 1 : -1; go(0.13, box(-0.050, 0.034, sd * 0.012), { 1: -0.28, 2: c.yaw }, outPow); go(0.09, box(-0.066, 0.027, sd * 0.022), {}, outPow); beat('scrape'); go(0.095, box(-0.004, 0.024, sd * 0.022), {}, (x) => x * x); beat('ignite'); go(0.12, box(0.030, 0.060, sd * 0.030), { 1: 0.45 }, outPow);
      const P = c.path, aim = (p: V3T) => up(p, 0.108, -0.040, -f * 0.044), fc = me ? 0.85 : -0.45; if (P) { go(0.24, aim(P[0]), { 0: me ? 0.30 : -0.30, 1: 0.10, 2: fc }, smooth, 0.02); beat('reveal'); go(0.40, aim(P[1]), {}, smooth, 0.015); go(0.20, up(aim(P[1]), 0.004)); } else { go(0.30, new THREE.Vector3(-0.150, 0.112, -0.045), { 0: -0.30, 1: 0.30, 2: -0.70 }, smooth, 0.05); beat('reveal'); go(0.52, new THREE.Vector3(0.030, 0.108, 0.020), {}, smooth); go(0.12, new THREE.Vector3(0.036, 0.112, 0.016)); } beat('snuff'); go(0.10, up(k[k.length - 1].p, 0.012), {}, outPow); break; }
    case ICE: { const h = up(T!, 0.150); go(0.12, up(r.p, 0.045), { 0: -0.1 * f }, outPow); go(me ? 0.25 : 0.31, h, { 0: 0, 2: r.e[2] + 0.9 }, smooth, 0.03); beat('squeeze'); go(0.10, up(h, 0.010), {}, outPow); for (let i = 0; i < 4; i++) go(0.030, up(h, 0.010, (i % 2 ? 1 : -1) * 0.0022, (i & 2 ? 1 : -1) * 0.0014)); beat('hush', -0.03); go(0.045, up(h, -0.012), {}, hit(2)); beat('crush'); go(0.26, up(h, 0.004), {}, outPow); break; }
    case NEEDLE: { go(0.12, up(r.p, 0.050), { 4: 0.6 }, outPow); go(0.20, up(T!, 0.125, -0.020), { 1: -0.35, 4: 1 }, smooth, 0.03); for (let i = 0; i < 3; i++) { const s = i % 2 ? -1 : 1; go(0.085, up(T!, 0.050 + i * 0.008, s * 0.006, f * -0.010), { 1: s * -0.30 }, hit(2)); beat('stitch'); go(0.115, up(T!, 0.118, -s * 0.028, 0.012), { 1: s * 0.45 }, outPow); } go(0.10, up(T!, 0.150, 0.010), { 1: 0 }, outPow); beat('knot'); go(0.12, up(T!, 0.135)); break; }
    case LIQUOR: { const L = me ? 1 : -1; go(0.13, up(r.p, 0.035), { 0: 0 }, outPow); beat('uncork'); go(me ? 0.24 : 0.34, c.face.clone().add(new THREE.Vector3(0, -0.018, 0)), { 0: L * (me ? 0.55 : 0.90), 1: me ? 0 : -0.30, 2: me ? 0 : SPIN }, smooth, me ? 0 : 0.02); const t0 = t; go(0.14, c.face.clone(), { 0: L * (me ? 1.85 : 1.55) }, smooth); beat('gulp', -0.02); go(0.16, up(c.face, 0.004), { 0: L * (me ? 1.98 : 1.68) }); beat('gulp'); go(0.15, up(c.face, 0.008), { 0: L * (me ? 2.08 : 1.78) }); beat('drunk'); const t1 = t; if (me) { go(0.14, up(c.face, -0.10), { 0: 0.8, 1: 0.6 }, hit(2)); go(0.10, up(c.face, -0.34), { 0: 0.2, 1: 1.3 }, (x) => x); } else { go(0.22, up(r.p, 0.05), { 0: 0, 1: 0, 2: r.e[2] }, smooth); go(0.075, down, {}, hit(3)); } beat('spent'); go(0.06, k[k.length - 1].p.clone()); head = (x) => 0.34 * smooth((x - t0 + 0.05) / 0.22) * (1 - smooth((x - t1) / 0.24)); break; }
    case MIRROR: go(0.12, up(r.p, 0.030), { 1: 0.2 }, outPow); go(0.28, c.face.clone(), { 0: 0, 1: Math.PI / 2, 2: 0, 3: Math.PI / 2 }, smooth, 0.02); beat('show'); go(0.42, up(c.face, 0.004), { 1: Math.PI / 2 + 0.05 }); beat('crack'); go(0.16, up(c.face, 0.005)); beat('hush', -0.05); beat('burst'); go(0.10, up(c.face, -0.006), {}, outPow); break;
    case FEATHER: { const h = me ? c.face.clone() : up(r.p, 0.17, 0.06, -0.02); const w = me ? 0 : 0.50, y = me ? r.e[2] : -0.35; go(0.14, up(r.p, 0.055), { 1: 0.6 - w * 0.6 }, outPow); go(0.22, h, { 1: 1.15 - w, 2: y, 3: 1.2 }, smooth); go(0.13, up(h, 0.020, 0.030), { 1: 0.65 - w * 0.6, 3: 1.9 }); beat('call'); go(0.15, up(h, 0.028, -0.025), { 1: 1.35 - w, 3: 2.8 }); go(0.13, up(h, 0.05, 0.010), { 1: 0.9 - w, 3: 3.6 }, outPow); beat('spent'); go(0.08, up(h, 0.05, 0.010)); break; }
  }
  const at = (x: number): Spot => { let i = 0; while (i < k.length - 1 && x > k[i].t) i++; const n = k[i], t0 = i ? k[i - 1].t : 0, p0 = i ? k[i - 1].p : r.p, e0 = i ? k[i - 1].e : r.e, u = n.ease(clamp01((x - t0) / Math.max(1e-4, n.t - t0))), p = p0.clone().lerp(n.p, u); if (n.arc) p.y += Math.sin(clamp01(u) * Math.PI) * n.arc; return { p, e: e0.map((q, j) => q + (n.e[j] - q) * u) as Turn }; };
  return { dur: t, at, beats, head };
}
/** 왕이 쥐는 법. 손의 자리는 물건에서 거꾸로 푼다(왕의 오른손) */
export interface Hold { /** 팔꿈치를 이 각도에 고정한다. 빠르게 휘두르는 물건은 팔꿈치까지 따로 돌리면 소매가 뭉친다 */ steady?: number; /** 굵은 물건은 [손등 쪽, 위] 로 이만큼 비켜 갔다가 감싸며 내려온다. 곧장 가면 손가락이 물건을 뚫는다 */ round?: [number, number]; open: HandPose; shut: HandPose; hand(s: Spot, open: number): { w: V3T; q: THREE.Quaternion } }
const UPH = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Y, new THREE.Vector3(-1, 0, 0), Z)), DNH = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), X, Z));
const fist = (r: number, q: (e: Turn) => THREE.Quaternion, high = 0): Hold => { const c = new THREE.Vector3(...FIST(r)); c.x -= high; return { shut: solveFist(r), open: solveFist(r, 0.022), hand: (s, o) => { const h = q(s.e); return { q: h, w: s.p.clone().sub(c.clone().setY(c.y - o * 0.6).applyQuaternion(h)) }; } }; };
const pinch = (r: number, k = 0.3): Hold => ({ shut: solveGrip(r), open: solveGrip(r, 0.012), hand: (s, o) => { const q = R(X, s.e[0] * k).multiply(R(Y, Math.atan2(s.p.x + 0.16, s.p.z + 0.95) * 0.8)).multiply(R(Z, s.e[1] * k * 0.6)).multiply(R(X, TILT - 0.12)); return { q, w: s.p.clone().add(new THREE.Vector3(0, o * 0.4, 0)).sub(new THREE.Vector3(...GRASP).applyQuaternion(q)) }; } });
const turn = (e: Turn, ka = 1) => R(X, e[0] * ka).multiply(R(Z, e[1]));
/** 병은 놓인 채로는 손목이 곧은 쪽에서 잡고, 입으로 가는 동안 손과 함께 돈다. SPIN 은 입에 댔을 때 병이 돌아가 있는 각도 */
const SPIN = 0.85;
/** 새끼손가락이 탁자에 눌리지 않게 잡는 자리보다 높이 쥔다 */ const HIGH = 0.007;
/** 손의 x 자리에서 본 술병의 굵기. 배는 굵고 어깨에서 좁아져 목이 된다 */
const FLASK = (x: number) => { const h = 0.037 + HIGH + x, k = (a: number, b: number) => smooth(clamp01((h - a) / (b - a))); return 0.0368 - 0.0195 * k(0.046, 0.088); };
export const HOLDS: Record<number, Hold> = {
  [HOURGLASS]: fist(0.0205, (e) => turn(e).multiply(DNH).multiply(R(X, -0.15))),
  [HAMMER]: { ...fist(0.0072, (e) => turn(e, 0.60).multiply(R(Y, e[2])).multiply(R(X, 1.10))), steady: 0 },
  [MATCH]: pinch(0.0022, 0.2), [ICE]: pinch(0.0200), [NEEDLE]: pinch(0.0022, 0.8),
  [LIQUOR]: { ...fist(0.0325, (e) => turn(e).multiply(UPH).multiply(R(X, 0.80 + e[2] - SPIN)), HIGH), round: [0.10, 0.09], shut: solveWrap(FLASK, 0.0325), open: solveWrap(FLASK, 0.0325, 0.018) },
  [MIRROR]: fist(0.0055, (e) => turn(e).multiply(R(Y, e[2])).multiply(R(X, e[3] + 1.05 * (1 - e[3] / 1.571)))),
  [FEATHER]: pinch(0.0022, 0.3),
};
