import * as THREE from 'three';
import { smax, smin, type SDF } from '../model/sdf';
import { model } from '../model/store';
import { vnoise } from '../render/noise';
import { chain, cross, dot, FINGERS, sub, tendons, thumbAxis, unit, type HandPose, type V } from './rig';
const { hypot, max, min, abs, sin, exp } = Math;
const ss = (a: number, b: number, x: number) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export interface ArmSpec { name: string; up: number; fore: number }
export const KINGARM: ArmSpec = { name: 'arm_k', up: 0.355, fore: 0.325 };
const cap = (x: number, y: number, z: number, a: V, b: V, ra: number, rb: number) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = max(0, min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return hypot(px - bx * t, py - by * t, pz - bz * t) - ra - (rb - ra) * t; };
const REST = FINGERS.map((_, f) => chain(f, [0, 0, 0, 0]).p);
/** 세모꼴 얇은 막까지의 거리 */
const sheet = (x: number, y: number, z: number, A: V, B: V, C: V) => {
  const p: V = [x, y, z], n = unit(cross(sub(B, A), sub(C, A))), E: [V, V][] = [[A, B], [B, C], [C, A]]; let inside = true, m = 1;
  for (const [a, b] of E) { const e = sub(b, a), q = sub(p, a); if (dot(cross(e, q), n) < 0) inside = false; const t = max(0, min(1, dot(q, e) / dot(e, e))); m = min(m, hypot(q[0] - e[0] * t, q[1] - e[1] * t, q[2] - e[2] * t)); }
  return inside ? abs(dot(sub(p, A), n)) : m;
};
const mix = (P: [number, number][], t: number) => { let i = 0; while (i < P.length - 2 && t > P[i + 1][0]) i++; const [a, x] = P[i], [b, y] = P[i + 1], k = max(0, min(1, (t - a) / (b - a))); return x + (y - x) * k * k * (3 - 2 * k); };
const bump = (x: number, w: number) => exp(-((x / w) ** 2));
/** 손가락의 좌표계: 뻗은 쪽, 옆, 손등 쪽 */
const FRAMES = FINGERS.map((F, f) => { const d = F.dir, s = f ? unit(cross([0, 1, 0], d)) : thumbAxis(d); return { d, s, u: cross(d, s), L: F.l[0] + F.l[1] + F.l[2] }; });
/** 손가락 하나. 납작하고 모서리가 둥근 단면이 뼈를 따라 가늘어지다 마디에서만 불거진다. 위는 뼈, 아래는 살 */
function finger(f: number, x: number, y: number, z: number) {
  const F = FINGERS[f], { d, s, u, L } = FRAMES[f], q: V = [x - F.base[0], y - F.base[1], z - F.base[2]], t = dot(q, d), a = dot(q, s), b = dot(q, u), [l0, l1] = F.l, j1 = l0, j2 = l0 + l1, r = F.r, end = L + r[3], back = f ? 0.034 : 0.010, c = max(-back, min(L, t));
  // 옆 폭, 손등 쪽 높이, 손바닥 쪽 높이
  let w = mix([[-back, r[0] * 0.55], [0, r[0]], [l0 * 0.55, r[1] * 0.95], [j1, r[1] * 1.03], [j1 + l1 * 0.5, r[2] * 0.97], [j2, r[2] * 1.01], [j2 + F.l[2] * 0.55, r[3] * 1.10], [L, r[3] * 0.96]], c);
  let up = mix([[-back, r[0] * 0.40], [-back * 0.45, r[0] * 0.82], [0, r[0] * 1.02], [l0 * 0.55, r[1] * 0.86], [j1, r[1] * 0.92], [j1 + l1 * 0.5, r[2] * 0.84], [j2, r[2] * 0.84], [L, r[3] * 0.66]], c);
  let dn = mix([[-back, r[0] * 0.5], [0, r[0] * 0.95], [l0 * 0.5, r[1] * 1.04], [j1, r[1] * 0.90], [j1 + l1 * 0.5, r[2] * 0.95], [j2, r[2] * 0.88], [j2 + F.l[2] * 0.6, r[3] * 1.06], [L, r[3] * 0.92]], c);
  up += 0.0010 * bump(t - j1, 0.0062) - 0.0004 * (bump(t - j1 + 0.0040, 0.0016) + bump(t - j1 - 0.0036, 0.0016)) * bump(a, r[1] * 0.7) + 0.0004 * bump(t - j2, 0.0042); dn -= 0.0006 * bump(t - j1, 0.0024) + 0.0005 * bump(t - j2, 0.0022);
  if (!f) { w += 0.0012 * bump(t - j1, 0.008); up += 0.0008 * bump(t - j1, 0.007); }
  // 얇은 장갑 밑의 손톱: 끝마디 등이 평평하게 눌리고 뿌리에 턱이 진다
  { const n = t - (L - r[3] * 0.75); up -= 0.0007 * ss(-0.0008, 0.0008, n) * (1 - ss(0.55, 0.80, abs(a) / w)); }
  const from = L - r[3] * 0.75, over = max(0, t - from) / (end - from), under = max(0, -back - t) / 0.006; // 끝은 둥근 공이 아니라 네모진 듯 다문다
  const k = (Math.pow(abs(a) / w, 2.6) + Math.pow(abs(b) / (b > 0 ? up : dn), 2.6) + Math.pow(over, 2.6) + Math.pow(under, 2.6)) ** (1 / 2.6); return (k - 1) * min(w, (up + dn) / 2);
}
/** 손바닥: 손목에서 부채처럼 벌어지는 얇은 판. 손등은 뼈마디 사이가 살짝 꺼지고 손바닥에는 엄지와 새끼 두덩이 있다 */
function palm(x: number, y: number, z: number) {
  const zz = max(-0.012, min(0.104, z)), l = mix([[-0.012, 0.0215], [0.018, 0.0285], [0.050, 0.0345], [0.090, 0.0385]], zz), r = mix([[-0.012, 0.0215], [0.018, 0.0290], [0.050, 0.0365], [0.086, 0.0385]], zz), cx = (l - r) / 2, w = (l + r) / 2, a = x - cx, aa = min(a * a, 0.0018);
  const top = mix([[-0.012, 0.0125], [0.020, 0.0135], [0.060, 0.0115], [0.092, 0.0095], [0.104, 0.0060]], zz) - 2.6 * aa, bot = mix([[-0.012, 0.0125], [0.020, 0.0145], [0.055, 0.0105], [0.085, 0.0110], [0.104, 0.0062]], zz) - 1.2 * aa;
  let g = 0; for (let f = 1; f < 4; f++) { const m = (FINGERS[f].base[0] + FINGERS[f + 1].base[0]) / 2 * (0.45 + 0.55 * min(1, zz / 0.088)); g += bump(x - m, 0.0042); } // 손허리뼈 사이의 골
  const h = y > 0 ? max(0.004, top - 0.0013 * g * ss(0.030, 0.078, z)) : max(0.004, bot), p = 2.5, k = (Math.pow(abs(a) / w, p) + Math.pow(abs(y) / h, p)) ** (1 / p), d = (k - 1) * (top + bot) * 0.5;
  const front = 0.1015 - 9.5 * (x - 0.008) * (x - 0.008); return smax(smax(d, z - front, 0.007), -0.016 - z, 0.012);
}
/** 얇은 장갑을 낀 여윈 손과 팔을 한 덩어리로 빚는다 */
function armSDF(s: ArmSpec): SDF {
  return (x, y, z) => {
    let d = 1;
    if (z > -0.056) {
      d = palm(x, y, z);
      d = smin(d, cap(x, y, z, [0.015, -0.0085, 0.010], [0.034, -0.0125, 0.042], 0.0120, 0.0112), 0.012);                                     // 엄지두덩
      d = smin(d, cap(x, y, z, [-0.021, -0.0065, 0.010], [-0.0295, -0.0040, 0.060], 0.0105, 0.0085), 0.010);                                 // 새끼두덩
      { const A: V = [0.024, -0.007, 0.036], B: V = [0.034, -0.006, 0.066], C: V = [0.0445, -0.0165, 0.0475]; d = smin(d, sheet(x, y, z, A, B, C) - 0.0046, 0.014); } // 엄지와 검지 사이의 물갈퀴
      for (let f = 0; f < 5; f++) d = smin(d, finger(f, x, y, z), f ? 0.0060 : 0.012);
      for (let f = 1; f < 5; f++) { const P = FINGERS[f].base, k = f === 4 ? 0.88 : 1; d = smin(d, hypot((x - P[0]) / 0.80, y - P[1] - 0.0042, (z - P[2] + 0.003) / 1.6) - 0.0064 * k, 0.0085); } // 주먹 뼈마디
      d = smin(d, hypot(x + 0.0185, (y - 0.0085) * 1.1, (z + 0.012) * 0.8) - 0.0088, 0.010);                                                 // 새끼 쪽 손목뼈
    }
    // 손목에서 팔꿈치까지: 근육이 붙은 굵기 변화
    const F = s.fore, a = -z / F, prof = (t: number) => 0.0225 + 0.0125 * Math.pow(max(0, min(1, t)), 0.7) + 0.006 * exp(-(((t - 0.62) / 0.25) ** 2));
    const end = -F * 0.62, zc = max(end, min(0.004, z)); let r = z > -F ? prof(a) : 0.0415 + 0.009 * min(1, (-z - F) / 0.16);
    r += 0.0022 * (vnoise(z * 38 + x * 14, y * 26, 3) - 0.5) * 2; const k = vnoise(z * 70, Math.atan2(x, y) * 1.3 + 9, 6);
    r += 0.0016 * sin(z * 260 + 5 * vnoise(x * 24 + 3, y * 24 + z * 16, 9)) * (0.25 + k) * (0.35 + 0.65 * (1 - ss(-0.030, -0.008, z)) * ss(-0.085, -0.068, z)); // 손목과 팔꿈치에 몰리는 가죽 주름
    const flat = 1 - ss(-0.055, -0.005, z); let arm = hypot(x * (0.88 + 0.12 * flat), y * (1.24 - 0.24 * flat), z - zc) - r; // 손목은 납작하다
    arm = smin(arm, smax(hypot(x, y) - r - 0.0030, abs(z + 0.052) - 0.0036, 0.002), 0.0015);
    return smin(d, arm, 0.014) + (vnoise(x * 210, y * 210 + z * 170, 2) - 0.5) * 0.0004;
  };
}
/** 뼈: 0 위팔 1 아래팔 2 손 3+3f+k 손가락 마디 */
const NB = 18;
const pivots = (s: ArmSpec): V[] => [[0, 0, -(s.fore + s.up)], [0, 0, -s.fore], [0, 0, 0], ...FINGERS.flatMap((_, f) => REST[f].slice(0, 3))];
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
export const armModel = (s: ArmSpec) => model(s.name, armSDF(s), { min: [-0.075, -0.066, -s.fore * 0.62 - 0.045], max: [0.105, 0.066, 0.198], cell: [0.0026, 0.0026, 0.0028], aoScale: 0.010 });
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
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uTendon?.value.set(...tendons(pose)); this.mesh.skeleton.update(); this.mesh.userData.rev = ((this.mesh.userData.rev as number | undefined) ?? 0) + 1;
  }
  /** 뼈가 지난번보다 가장 많이 움직인 거리. 이번 자리를 was 에 적어 둔다 */
  moved(was: Float32Array, at: number) { let d = 0; this.bones.forEach((b, i) => { for (let k = 0; k < 3; k++) { const v = b.matrixWorld.elements[12 + k], j = at + i * 3 + k; d = Math.max(d, Math.abs(v - was[j])); was[j] = v; } }); return d; }
  /** 이 팔의 그림자가 탁자 높이에서 내 쪽으로 어디까지 오는가. 팔뚝은 팔꿈치 쪽 4분의 1이 없다 */
  farthest(L: THREE.Vector3) { const at = (b: number) => { const e = this.bones[b].matrixWorld.elements; return e[14] - (L.z * e[13]) / L.y; }, w = at(2); let z = w + (at(1) - w) * 0.76; for (let b = 2; b < NB; b++) z = Math.max(z, at(b)); return z; }
}
