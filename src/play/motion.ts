import * as THREE from 'three';
import { GRASP, TILT, type V } from '../hand/rig';
import { BASE } from '../king/body';
import { GRIP } from '../scene/pieces';
import { B, K, N, P, Q, R } from '../game/chess';
/** 기물의 궤적과 그에 딸린 손의 자리. 모든 움직임에 예비동작, 타격, 여운이 있다. */
export type V3T = THREE.Vector3;
const Y = new THREE.Vector3(0, 1, 0);
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t)), smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); }, outBack = (t: number) => { t = clamp01(t) - 1; return 1 + 2.4 * t * t * t + 1.4 * t * t; }, inPow = (t: number, p = 3) => Math.pow(clamp01(t), p), outPow = (t: number, p = 3) => 1 - Math.pow(1 - clamp01(t), p);
/** 기물 자리에서 왕의 손목 자리를 거꾸로 푼다. s 는 왕의 팔(0 오른팔, 1 왼팔) */
export function handFor(s: 0 | 1, base: V3T, tilt: THREE.Quaternion, type: number, open = 0) {
  const flip = s ? -1 : 1, sh = s ? 0.228 : -0.228;
  const yaw = Math.atan2(base.x - sh * 0.7, base.z + 0.95) * 0.85;
  const q = tilt.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(TILT - 0.10 * smooth((base.z + 0.1) / 0.3), yaw, 0, 'YXZ')));
  const grip = new THREE.Vector3(0, GRIP[type].y + open * 0.4, 0).applyQuaternion(tilt).add(base), w = grip.sub(new THREE.Vector3(GRASP[0] * flip, GRASP[1], GRASP[2]).applyQuaternion(q)); return { w, q };
}
export const kingRest = (s: 0 | 1) => new THREE.Vector3(...(BASE.hand[s] as V));
/** 왕의 손이 무릎에서 탁자 위로 나오는 길: 몸 쪽으로 들어 올린 뒤 탁자 모서리를 넘어간다 */
export function KING_WAYS(s: 0 | 1, a: V3T, b: V3T, t: number, rise = 0) {
  const sx = s ? 1 : -1, low = a.y < 0.10 && a.z < -0.5, p1 = low ? new THREE.Vector3(sx * 0.17, 0.11 + 0.5 * Math.max(0, a.y + 0.095), -0.610) : a.z < -0.6 ? new THREE.Vector3(a.x + sx * 0.05, a.y - 0.02, a.z + 0.13) : a.clone().lerp(b, 0.3).setY(Math.max(a.y, b.y) + 0.03), lift = rise * 1.5, p2 = new THREE.Vector3(b.x * 0.75 + sx * 0.05, b.y + 0.07, Math.min(b.z - 0.05, -0.33) * 0.55 + b.z * 0.45 - 0.05); p1.y += lift; p1.z -= rise * 0.55;
  const u = 1 - t, u2 = u * u, t2 = t * t; return a.clone().multiplyScalar(u2 * u).addScaledVector(p1, 3 * u2 * t).addScaledVector(p2, 3 * u * t2).addScaledVector(b, t2 * t);
}
export type Beat = 'hit' | 'land' | 'swing' | 'beam' | 'split' | 'slash' | 'collapse' | 'hush';
export interface Pose1 { p: V3T; q: THREE.Quaternion }
export interface Strike { dur: number; at(t: number): Pose1; beats: { t: number; k: Beat; done?: boolean }[] }
type Key = [t: number, p: V3T, tilt: number, ease: (t: number) => number];
/** a 현재 자리(들고 있는 높이), to 놓을 칸, cap 잡을 기물의 칸(없으면 그냥 내려찍기) */
export function strike(type: number, a: Pose1, to: V3T, cap: V3T | null, from: V3T): Strike {
  const dir = (cap ?? to).clone().sub(from).setY(0); if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1); dir.normalize(); const axis = new THREE.Vector3().crossVectors(Y, dir), k: Key[] = [], beats: Strike['beats'] = []; let t = 0;
  const T = cap ?? to, go = (d: number, p: V3T, tilt: number, e: (t: number) => number = smooth) => { t += d; k.push([t, p, tilt, e]); return t; }, off = (d: number, h: number) => T.clone().addScaledVector(dir, d).setY(T.y + h), beat = (q: Beat, dt = 0) => beats.push({ t: t + dt, k: q });
  const far = a.p.distanceTo(T), fly = Math.min(0.24, 0.07 + far * 0.45), land = (h = 0.055) => { go(0.10, to.clone().setY(to.y + h), -0.10, outPow); go(0.085, to.clone(), 0, (x) => inPow(x, 3)); beat('land'); go(0.05, to.clone(), 0); };
  if (!cap) { go(fly, to.clone().setY(to.y + 0.060), 0.10); go(0.075, to.clone().setY(to.y + 0.078), -0.14, outPow); go(0.085, to.clone(), 0, (x) => inPow(x, 3)); beat('land'); go(0.05, to.clone(), 0); }
  else switch (type) {
    case P: go(fly, off(-0.056, 0.016), 0.06); go(0.12, off(-0.074, 0.020), -0.42, outPow); beat('hush', -0.02); go(0.070, off(-0.020, 0.010), 0.50, (x) => inPow(x, 3)); beat('hit'); go(0.11, off(0.010, 0.012), 0.24, outPow); land(0.020); break;       // 둔탁한 찌르기
    case N: go(fly + 0.03, off(-0.045, 0.080), -0.30); go(0.16, off(-0.010, 0.150), -0.72, outPow); beat('hush', -0.02); go(0.080, off(0, 0.008), 0.18, (x) => inPow(x, 3)); beat('hit'); go(0.09, off(0, 0.045), -0.25, outPow); go(0.07, to.clone(), 0, (x) => inPow(x, 2)); beat('land'); go(0.05, to.clone(), 0); break; // 뛰어올라 두 번 짓밟기
    case B: go(fly, off(-0.075, 0.062), -0.10); go(0.13, off(-0.085, 0.072), -0.62, outPow); beat('swing'); go(0.055, off(-0.050, 0.050), 0.62, (x) => inPow(x, 2)); beat('beam'); go(0.15, off(-0.048, 0.052), 0.52, outPow); beat('split'); go(0.10, off(-0.030, 0.060), 0.1); land(); break; // 빛줄기 절단
    case R: go(fly, off(-0.125, 0.006), 0); go(0.13, off(-0.150, 0.004), -0.16, outPow); beat('hush', -0.02); go(0.095, off(-0.026, 0.002), 0.12, (x) => inPow(x, 2.4)); beat('hit'); go(0.13, off(0.020, 0.003), 0.20, outPow); go(0.10, off(0.004, 0.012), -0.05); go(0.06, to.clone(), 0, (x) => inPow(x, 2)); beat('land'); go(0.04, to.clone(), 0); break; // 돌진 분쇄
    case Q: go(fly, off(-0.088, 0.045), 0); go(0.12, off(-0.102, 0.050), -0.34, outPow); beat('slash', 0.018); go(0.036, off(0.070, 0.038), 0.40, (x) => x); go(0.27, off(0.078, 0.040), 0.30, outPow); beat('collapse'); go(0.11, off(0.02, 0.066), 0, smooth); land(0.05); break; // 베고 한 박자 뒤 붕괴
    case K: go(fly + 0.05, off(-0.035, 0.070), -0.12); go(0.34, off(-0.022, 0.142), -0.52, smooth); beat('hush', -0.03); go(0.07, off(-0.020, 0.150), -0.58, outPow); go(0.095, off(0, 0), 0.06, (x) => inPow(x, 4)); beat('hit'); go(0.16, to.clone(), 0, outPow); beat('land', -0.02); break; // 느리고 묵직한 일격
  }
  const q0 = a.q.clone(), at = (time: number): Pose1 => { let i = 0; while (i < k.length - 1 && time > k[i][0]) i++; const [t1, p1, r1, e] = k[i], t0 = i ? k[i - 1][0] : 0, p0 = i ? k[i - 1][1] : a.p, f = e(clamp01((time - t0) / Math.max(1e-4, t1 - t0))), q1 = new THREE.Quaternion().setFromAxisAngle(axis, r1), qs = i ? new THREE.Quaternion().setFromAxisAngle(axis, k[i - 1][2]) : q0; const p = p0.clone().lerp(p1, f); if (i === 0) p.y += Math.sin(f * Math.PI) * 0.02; return { p, q: qs.slerp(q1, f) }; };
  return { dur: t, at, beats };
}

/** 들고 흔들 때의 느낌. 정해 둔 동작이 아니라 움직인 만큼 밀리고 스프링으로 돌아온다 */
export const CARRY = { follow: 19, rise: 16, stiff: 190, damp: 12, /** 1m 움직일 때 더해지는 각속도 */ push: 60, /** 보이는 기울기의 상한 */ max: 1.05 };
export class Carry {
  /** 똑바로 섰을 때의 밑면 자리 */ readonly p = new THREE.Vector3(); private a = new THREE.Vector2(); private w = new THREE.Vector2();
  start(p: V3T, kick = 0) { this.p.copy(p); this.a.set(0, 0); this.w.set(kick, 0); }
  get angle() { return this.a.length(); } get spin() { return this.w.length(); }
  /** 목표로 지수 감쇠로 따라가며, 옮겨 간 거리만큼 각속도에 힘을 준다. 주사율이 달라도 결과가 같도록 잘게 나눈다 */
  step(to: V3T, dt: number, push = CARRY.push) {
    const n = Math.max(1, Math.ceil(dt * 480)), h = dt / n, kf = 1 - Math.exp(-h * CARRY.follow), ky = 1 - Math.exp(-h * CARRY.rise), { p, a, w } = this;
    for (let i = 0; i < n; i++) {
      const dx = (to.x - p.x) * kf, dz = (to.z - p.z) * kf; p.x += dx; p.z += dz; p.y += (to.y - p.y) * ky;
      w.x += dz * push; w.y -= dx * push; w.x += (-CARRY.stiff * a.x - CARRY.damp * w.x) * h; w.y += (-CARRY.stiff * a.y - CARRY.damp * w.y) * h; a.addScaledVector(w, h);
    }
  }
  /** 머리께(grip)를 잡고 있으므로 아래쪽이 뒤로 끌린다 */
  pose(grip: number, p: V3T, q: THREE.Quaternion) {
    const m = this.a.length(), t = CARRY.max * Math.tanh(m / CARRY.max); if (m > 1e-6) q.setFromAxisAngle(new THREE.Vector3(this.a.x / m, 0, this.a.y / m), t); else q.identity();
    p.set(0, -grip, 0).applyQuaternion(q).add(this.p); p.y += grip;
  }
}
