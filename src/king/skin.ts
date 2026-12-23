import { BASE, chestXf, headXf, solveJoints, type Joints, type V3 } from './body';
/** 옷을 뼈대에 입힌다. 기본 자세에서는 고른 주름 그대로이고, 움직이면 주름째 따라가며 그 위에서 천 물리가 돈다.
 *  뼈: 0 몸통 1 머리 2 오른위팔 3 오른아래팔 4 왼위팔 5 왼아래팔 (왕 기준) */
type M34 = number[];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], un = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 축 셋과 원점 → 3x4 */
const fr = (o: V3, x: V3, y: V3, z: V3): M34 => [x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2]];
const mul = (A: M34, B: M34): M34 => { const r: M34 = []; for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) r.push(A[i * 4] * B[k] + A[i * 4 + 1] * B[4 + k] + A[i * 4 + 2] * B[8 + k] + (k === 3 ? A[i * 4 + 3] : 0)); return r; };
const inv = (A: M34): M34 => { const r: M34 = []; for (let i = 0; i < 3; i++) { r.push(A[i], A[4 + i], A[8 + i], 0); r[i * 4 + 3] = -(A[i] * A[3] + A[4 + i] * A[7] + A[8 + i] * A[11]); } return r; };
/** 팔을 a 방향에서 b 방향으로 돌리는 최소 회전으로 세운 축. 팔이 어디를 향해도 비틀림이 튀지 않는다 */
function swing(z0: V3, x0: V3, z: V3): [V3, V3] { const v = cr(z0, z), c = z0[0] * z[0] + z0[1] * z[1] + z0[2] * z[2], k = 1 / Math.max(0.05, 1 + c), R = (p: V3): V3 => { const w = cr(v, p), u = cr(v, w); return [p[0] + w[0] + u[0] * k, p[1] + w[1] + u[1] * k, p[2] + w[2] + u[2] * k]; }; const x = un(R(x0)), y = cr(z, x); return [un(cr(y, z)), un(y)]; }
/** 아래팔 축을 두고 땅 쪽이 이 틀에서 몇 도인지와, 그 값이 얼마나 믿을 만한지(팔이 곧게 서면 0) */
const hang = (F: [V3, V3], z: V3): [number, number] => { const d: V3 = [z[1] * z[0], z[1] * z[1] - 1, z[1] * z[2]], dot = (a: V3) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2]; return [Math.atan2(dot(F[1]), dot(F[0])), Math.hypot(...d)]; };
const HANG: [number, number] = [NaN, NaN];
const bones = (j: Joints): M34[] => {
  const B = (f: (p: V3) => V3, o: V3): M34 => { const q = f(o), e = 0.05; return fr(q, un(sub(f([o[0] + e, o[1], o[2]]), q)), un(sub(f([o[0], o[1] + e, o[2]]), q)), un(sub(f([o[0], o[1], o[2] + e]), q))); };
  const out = [B((p) => chestXf(p, j.lean, 0, j.twist), [0, 0.40, -0.87]), B((p) => headXf(p, { ...j, breath: 0 }), [0, 0.70, -0.85])];
  for (const s of [0, 1] as const) { const zu = un(sub(j.el[s], j.sh[s])), zf = un(sub(j.wr[s], j.el[s])), x0: V3 = [1, 0, 0], U = swing([0, -1, 0], x0, zu), F = swing(zu, U[0], zf), [ang, sure] = hang(F, zf); if (Number.isNaN(HANG[s])) HANG[s] = ang; else { // 소매 자락은 팔이 어떻게 돌아도 땅으로 늘어진다
      const a = ang - HANG[s], r = Math.atan2(Math.sin(a), Math.cos(a)) * ss(0.2, 0.6, sure), co = Math.cos(r), si = Math.sin(r), [X, Y] = F; F[0] = [0, 1, 2].map((k) => X[k] * co + Y[k] * si) as V3; F[1] = [0, 1, 2].map((k) => Y[k] * co - X[k] * si) as V3; }
    const slip = 0.115 * ss(0.30, 0.92, zf[1]); // 아래팔을 세우면 소맷부리가 팔꿈치 쪽으로 흘러내린다
    out.push(fr(j.sh[s], U[0], U[1], zu), fr([j.el[s][0] - zf[0] * slip, j.el[s][1] - zf[1] * slip, j.el[s][2] - zf[2] * slip], F[0], F[1], zf)); }
  return out;
};
const REST = bones(solveJoints(BASE)).map(inv);
/** 기본 자세 → 지금 자세로 옮기는 행렬 6개 */
export const skinMats = (j: Joints) => bones(j).map((b, i) => mul(b, REST[i]));
/** 옷본 좌표와 기본 자세의 위치로 뼈 가중치를 정한다. garment 0 안쪽 옷 1 겉옷 2 두건 */
export function skinWeights(garment: number, u: number, v: number, x: V3): number[] {
  const w = [1, 0, 0, 0, 0, 0];
  if (garment === 2) { const h = ss(0.535, 0.625, x[1]) * (1 - ss(0.13, 0.20, Math.abs(x[0]))), a = 0.55 * ss(0.17, 0.30, Math.abs(x[0])) * (1 - h); w[1] = h; w[x[0] < 0 ? 2 : 4] = a; w[0] = 1 - h - a; }
  if (garment === 1) { const au = Math.abs(u), lo = ss(0.10, 0.29, v), a = ss(0.185 + 0.055 * lo, 0.300 + 0.12 * lo, au) * (1 - ss(0.27, 0.42, v) * (au < 0.268 ? 1 : 0)), f = ss(0.355 - 0.075, 0.355 + 0.075, au - 0.228), s = u < 0 ? 2 : 4; w[s] = a * (1 - f); w[s + 1] = a * f; w[0] = 1 - a; }
  return w;
}
/** 여러 점을 한꺼번에 옮긴다 */
export function skin(M: M34[], W: Float32Array, src: Float32Array, dst: Float32Array) {
  const n = src.length / 3; for (let i = 0; i < n; i++) { const a = i * 3, x = src[a], y = src[a + 1], z = src[a + 2]; let X = 0, Y = 0, Z = 0; for (let k = 0; k < 6; k++) { const w = W[i * 6 + k]; if (!w) continue; const m = M[k]; X += w * (m[0] * x + m[1] * y + m[2] * z + m[3]); Y += w * (m[4] * x + m[5] * y + m[6] * z + m[7]); Z += w * (m[8] * x + m[9] * y + m[10] * z + m[11]); } dst[a] = X; dst[a + 1] = Y; dst[a + 2] = Z; }
}
