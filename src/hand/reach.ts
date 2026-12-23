import { BASE, chestXf, FORE, UP, type Pose, type V3 } from '../king/body';
import { add, len, sub } from './rig';
/** 손이 닿게 하는 법. 팔은 늘어나지 않으므로 모자란 거리는 몸이 메운다. */
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 왕: 손목이 W 에 닿는 데 필요한 만큼만 허리를 숙이고, 몸통을 틀고, 어깨를 내민다. s 0 = 왕의 오른팔(x<0) */
const LIMIT = (UP + FORE) * 0.955;
/** 몸을 내민 정도 e(0 곧게 앉음, 1 거의 다 숙임)에 따른 자세 */
const bodyAt = (s: 0 | 1, e: number) => { const q = Math.sin((Math.min(1, e) * Math.PI) / 2); return { lean: 0.70 * ss(0, 1, e) * 0.35 + 0.70 * e * 0.65, twist: (s ? -1 : 1) * 0.46 * (q + 0.35 * Math.max(0, e - 1)), push: 0.075 * q }; };
/** 이 자리에 닿는 데 필요한 최소한의 e */
export function kingNeed(s: 0 | 1, W: V3) {
  const sx = s ? 1 : -1, far = (e: number) => { const q = bodyAt(s, e); return len(sub(W, chestXf([sx * 0.228, 0.446, -0.872 + q.push], q.lean, 0, q.twist))); };
  if (far(0) <= LIMIT * 0.90) return 0; let a = 0, b = 1.5; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (far(m) > LIMIT * (0.90 + 0.10 * Math.min(1, m))) a = m; else b = m; } return b;
}
export function kingReach(s: 0 | 1, W: V3, e = kingNeed(s, W)): Pose {
  const sx = s ? 1 : -1, q = bodyAt(s, e), push: [number, number] = [0, 0]; push[s] = q.push; const hand = [[...BASE.hand[0]], [...BASE.hand[1]]] as [V3, V3], elbow = [[...BASE.elbow[0]], [...BASE.elbow[1]]] as [V3, V3];
  hand[s] = W; const up = ss(-0.66, -0.30, W[2]); elbow[s] = [sx, -0.15 + 0.02 * up, 0.12 - 0.42 * up]; { const h = ss(0.36, 0.58, W[1]); elbow[s] = [sx * (1 - 0.45 * h), elbow[s][1] - 0.85 * h, elbow[s][2] + 0.10 * h]; } // 손을 얼굴께로 들면 팔꿈치는 아래로 처진다
  hand[1 - s] = add(hand[1 - s], [0, 0, 0.05 * Math.min(1, e)]);
  return { ...BASE, lean: q.lean, twist: q.twist, push, hand, elbow };
}
