import * as THREE from 'three';
import { smax, smin, type SDF } from '../model/sdf';
import { model } from '../model/store';
import { vnoise } from '../render/noise';
import { chain, cross, dot, FINGERS, sub, unit, type HandPose, type V } from './rig';
const { hypot, max, min, abs, sin, exp } = Math;
export interface ArmSpec { name: string; up: number; fore: number }
export const KINGARM: ArmSpec = { name: 'arm_k', up: 0.355, fore: 0.325 };
const cap = (x: number, y: number, z: number, a: V, b: V, ra: number, rb: number) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = max(0, min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return hypot(px - bx * t, py - by * t, pz - bz * t) - ra - (rb - ra) * t; };
const REST = FINGERS.map((_, f) => chain(f, [0, 0, 0, 0]).p);
/** 장갑 낀 손과 팔을 한 덩어리로 빚는다 */
function armSDF(s: ArmSpec): SDF {
  return (x, y, z) => {
    let d = 1;
    if (z > -0.03) {
      // 손바닥: 엄지두덩과 새끼두덩이 있는 얕은 접시
      const w = 0.0335 + 0.010 * min(1, max(0, z) / 0.07), t = 0.0135 + 0.002 * (1 - min(1, abs(z - 0.03) / 0.05)), zz = max(0, abs(z - 0.043) - 0.040), q = hypot(max(0, abs(x) - w + 0.013) , 0);
      d = hypot(q, max(0, abs(y - 0.001 + 0.10 * x * x / 0.04) - 0.004), zz) - t; d = smin(d, cap(x, y, z, [0.016, -0.008, 0.012], [0.032, -0.013, 0.045], 0.0135, 0.0125), 0.012); d = smin(d, cap(x, y, z, [-0.024, -0.007, 0.012], [-0.030, -0.005, 0.062], 0.012, 0.0105), 0.010);
      for (let f = 0; f < 5; f++) { const F = FINGERS[f], P = REST[f]; let g = cap(x, y, z, P[0], P[1], F.r[0], F.r[1]); g = smin(g, cap(x, y, z, P[1], P[2], F.r[1] * 1.03, F.r[2]), 0.003); g = smin(g, cap(x, y, z, P[2], P[3], F.r[2] * 1.03, F.r[3]), 0.003);
        for (let k = 1; k < 3; k++) { const e = hypot(x - P[k][0], z - P[k][2]); g -= 0.0010 * exp(-((e / 0.007) ** 2)) * (y > P[k][1] ? 1 : -0.6); }                     // 마디의 볼록함과 안쪽 주름
        g += 0.0007 * max(0, 1 - abs(abs(sub([x, y, z], P[0]).reduce((a, q, i) => a + q * F.dir[i], 0) - F.l[0] * 0.55) - 0.002) / 0.0012) * 0.6;      // 가죽 이음 땀
        d = smin(d, g, f ? 0.0075 : 0.011); }
      for (let f = 1; f < 5; f++) { const P = REST[f][0]; d = smin(d, hypot((x - P[0]) * 1.0, (y - P[1] - 0.0050) * 1.25, (z - P[2] + 0.001) * 0.85) - FINGERS[f].r[0] * 0.92, 0.006); }  // 손등 뼈마디
      if (y > 0 && z > 0.01 && z < 0.085) for (let f = 1; f < 5; f++) { const P = REST[f][0], t2 = z / P[2], cx = P[0] * (0.45 + 0.55 * t2); d -= 0.0011 * exp(-(((x - cx) / 0.0034) ** 2)) * min(1, (z - 0.01) / 0.02) ; }                     // 힘줄
    }
    // 손목에서 팔꿈치까지: 근육이 붙은 굵기 변화
    const F = s.fore, a = -z / F, prof = (t: number) => 0.0225 + 0.0125 * Math.pow(max(0, min(1, t)), 0.7) + 0.006 * exp(-(((t - 0.62) / 0.25) ** 2));
    const end = -F * 0.62, zc = max(end, min(0.004, z)); let r = z > -F ? prof(a) : 0.0415 + 0.009 * min(1, (-z - F) / 0.16);
    r += 0.0022 * (vnoise(z * 38 + x * 14, y * 26, 3) - 0.5) * 2; const k = vnoise(z * 70, Math.atan2(x, y) * 1.3 + 9, 6);
    r += 0.0016 * sin(z * 260 + 5 * vnoise(x * 24 + 3, y * 24 + z * 16, 9)) * (0.25 + k) * (z < -0.012 && z > -0.075 ? 1 : 0.35); // 손목과 팔꿈치에 몰리는 가죽 주름
    let arm = hypot(x * (z > -0.05 ? 0.86 + 0.14 * min(1, -min(0, z) / 0.05) : 1), y, z - zc) - r;
    arm = smin(arm, smax(hypot(x, y) - r - 0.0030, abs(z + 0.052) - 0.0036, 0.002), 0.0015);
    return smin(d, arm, 0.016) + (vnoise(x * 210, y * 210 + z * 170, 2) - 0.5) * 0.0004;
  };
}
/** 뼈: 0 위팔 1 아래팔 2 손 3+3f+k 손가락 마디 */
const NB = 18;
const pivots = (s: ArmSpec): V[] => [[0, 0, -(s.fore + s.up)], [0, 0, -s.fore], [0, 0, 0], ...FINGERS.flatMap((_, f) => REST[f].slice(0, 3))];
const ss = (a: number, b: number, x: number) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function weights(s: ArmSpec, P: ArrayLike<number>, n: number, T: ArrayLike<number>) {
  const I = new Uint16Array(n * 4), W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const q: V = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; let bf = -1, bd = 1, along = 0;
    for (let f = 0; f < 5; f++) { const F = FINGERS[f], t = dot(sub(q, F.base), F.dir), T = F.l[0] + F.l[1] + F.l[2], c = max(0, min(T, t)), e = hypot(...sub(q, [F.base[0] + F.dir[0] * c, F.base[1] + F.dir[1] * c, F.base[2] + F.dir[2] * c])) - F.r[0]; if (e < bd) { bd = e; bf = f; along = t; } }
    const F = FINGERS[bf], j1 = F.l[0], j2 = F.l[0] + F.l[1], in0 = ss(bf ? -0.010 : -0.016, bf ? 0.010 : 0.018, along) * (1 - ss(0.004, 0.014, bd)), b = 3 + bf * 3;
    if (in0 > 0) { const w2 = ss(j2 - 0.0055, j2 + 0.0055, along), w1 = ss(j1 - 0.006, j1 + 0.006, along) * (1 - w2), w0 = (1 - w1 - w2) * in0; const o = w1 + w2 > 0.999 ? [[b + 1, w1], [b + 2, w2], [b, w0]] : [[2, max(0, 1 - w0 - w1 - w2)], [b, w0], [b + 1, w1 + w2]]; o.forEach(([k, w], m) => { I[i * 4 + m] = k; W[i * 4 + m] = w; }); }
    else { const w = ss(-0.024, 0.008, q[2]), e = ss(-s.fore - 0.030, -s.fore + 0.030, q[2]); I.set([2, 1, 0, 0], i * 4); W.set([w, (1 - w) * e, (1 - w) * (1 - e), 0], i * 4); }
    const S = W[i * 4] + W[i * 4 + 1] + W[i * 4 + 2]; for (let k = 0; k < 3; k++) W[i * 4 + k] /= S;
  }
  // 이웃끼리 섞어 손가락 사이 물갈퀴와 엄지두덩이 찢어지지 않게 한다. 같은 자리의 점은 하나로 본다
  const id = new Map<string, number>(), at = new Int32Array(n); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((q) => Math.round(P[i * 3 + q] * 4e3)).join(); let q = id.get(k); if (q === undefined) id.set(k, (q = id.size)); at[i] = q; }
  const m = id.size; let A = new Float32Array(m * NB); const c = new Float32Array(m); for (let i = 0; i < n; i++) { c[at[i]]++; for (let k = 0; k < 4; k++) A[at[i] * NB + I[i * 4 + k]] += W[i * 4 + k]; } for (let i = 0; i < m; i++) for (let k = 0; k < NB; k++) A[i * NB + k] /= c[i];
  for (let it = 0; it < 5; it++) { const B = A.slice(), d = new Float32Array(m).fill(1); for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = at[T[t + e]], b = at[T[t + (e + 1) % 3]]; if (a === b) continue; d[a]++; d[b]++; for (let k = 0; k < NB; k++) { B[a * NB + k] += A[b * NB + k]; B[b * NB + k] += A[a * NB + k]; } } for (let i = 0; i < m; i++) for (let k = 0; k < NB; k++) B[i * NB + k] /= d[i]; A = B; }
  for (let i = 0; i < n; i++) { const o = Array.from({ length: NB }, (_, k) => k).sort((x, y) => A[at[i] * NB + y] - A[at[i] * NB + x]).slice(0, 4), S = o.reduce((s2, k) => s2 + A[at[i] * NB + k], 0); o.forEach((k, q) => { I[i * 4 + q] = k; W[i * 4 + q] = A[at[i] * NB + k] / S; }); }
  return { I, W };
}
export const armModel = (s: ArmSpec) => model(s.name, armSDF(s), { min: [-0.075, -0.066, -s.fore * 0.62 - 0.045], max: [0.105, 0.066, 0.198], cell: [0.0034, 0.0034, 0.0036], aoScale: 0.012 });
export class Arm {
  readonly mesh: THREE.SkinnedMesh; private bones: THREE.Bone[]; private m = new THREE.Matrix4(); private hand = new THREE.Matrix4(); private flip: number;
  constructor(readonly spec: ArmSpec, mat: THREE.Material, left = false) {
    let g = armModel(spec).clone(); const n = g.attributes.position.count, { I, W } = weights(spec, g.attributes.position.array, n, g.index!.array); this.flip = left ? -1 : 1;
    g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
    this.bones = Array.from({ length: NB }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    this.mesh = new THREE.SkinnedMesh(g, mat); this.mesh.frustumCulled = false; mat.side = THREE.DoubleSide;
    this.mesh.bind(new THREE.Skeleton(this.bones, pivots(spec).map((p) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))), new THREE.Matrix4());
  }
  /** S 어깨, E 팔꿈치, Wr 손목, q 손의 방향(왼손도 오른손 기준으로 준다), pose 손가락 */
  set(S: V, E: V, Wr: V, q: THREE.Quaternion, pose: HandPose) {
    const b = this.bones, mir = new THREE.Matrix4().makeScale(this.flip, 1, 1), up = unit(cross(sub(E, S), sub(Wr, E)));
    this.hand.compose(new THREE.Vector3(...Wr), q, new THREE.Vector3(1, 1, 1)).multiply(mir); b[2].matrixWorld.copy(this.hand);
    // 아래팔은 손등 쪽을 따라 반쯤 비틀려 손목이 꼬이지 않는다
    const back = new THREE.Vector3(0, 1, 0).applyQuaternion(q), seg = (o: V, z: V, hint: V) => { const x = unit(cross(hint, z)), y = cross(z, x); return this.m.set(x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2], 0, 0, 0, 1).clone().multiply(mir); };
    b[1].matrixWorld.copy(seg(E, unit(sub(Wr, E)), [back.x, back.y, back.z])); b[0].matrixWorld.copy(seg(S, unit(sub(E, S)), Math.abs(up[1]) > 0.2 ? (up[1] > 0 ? up : [-up[0], -up[1], -up[2]]) : [0, 1, 0]));
    for (let f = 0; f < 5; f++) { const c = chain(f, pose[f]); for (let k = 0; k < 3; k++) { const M = new THREE.Matrix4(); for (const [ax, a] of c.rots[k]) M.premultiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...ax), a)); M.setPosition(...c.p[k]); b[3 + f * 3 + k].matrixWorld.multiplyMatrices(this.hand, M); } }
    this.mesh.skeleton.update(); this.mesh.userData.rev = ((this.mesh.userData.rev as number | undefined) ?? 0) + 1;
  }
}
