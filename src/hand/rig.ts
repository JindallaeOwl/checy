/** 손의 뼈대와 쥐기. 화면과 무관한 순수 계산이라 테스트할 수 있다.
 *  오른손 기준: 원점 손목, 손가락 +z, 손바닥 -y, 엄지 +x. 왼손은 x 를 뒤집어 쓴다. */
export type V = [number, number, number];
export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V, b: V): V => add(a, b, -1), len = (a: V) => Math.hypot(...a), dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** 축 k 둘레로 a 만큼 회전 */
export const rot = (v: V, k: V, a: number): V => { const c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = dot(k, v) * (1 - c); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
export interface Finger { base: V; dir: V; l: V; /** 마디 굵기: 뿌리, 첫 마디, 둘째 마디, 끝 */ r: [number, number, number, number] }
export const FINGERS: Finger[] = [
  { base: [0.0215, -0.0090, 0.0230], dir: unit([0.66, -0.26, 0.70]), l: [0.044, 0.034, 0.026], r: [0.0120, 0.0106, 0.0097, 0.0084] },
  { base: [0.0305, 0.0020, 0.0880], dir: unit([0.075, 0, 1]), l: [0.043, 0.027, 0.021], r: [0.0092, 0.0083, 0.0074, 0.0063] },
  { base: [0.0095, 0.0045, 0.0925], dir: unit([0.0, 0, 1]), l: [0.047, 0.030, 0.022], r: [0.0094, 0.0085, 0.0076, 0.0065] },
  { base: [-0.0115, 0.0025, 0.0880], dir: unit([-0.075, 0, 1]), l: [0.043, 0.028, 0.021], r: [0.0090, 0.0081, 0.0072, 0.0062] },
  { base: [-0.0310, -0.0025, 0.0790], dir: unit([-0.165, 0, 1]), l: [0.034, 0.021, 0.019], r: [0.0080, 0.0070, 0.0063, 0.0055] },
];
/** 손가락마다 [벌림, 뿌리 굽힘, 둘째 굽힘, 끝 굽힘]. 엄지는 [안쪽으로 모음, 아래로 내림, 둘째, 끝] */
export type Curl = [number, number, number, number];
export type HandPose = Curl[];
export const RELAX: HandPose = [[0.10, 0.10, 0.22, 0.25], [0.02, 0.30, 0.42, 0.28], [0, 0.36, 0.50, 0.32], [-0.01, 0.42, 0.55, 0.36], [-0.03, 0.46, 0.58, 0.40]];
const X: V = [1, 0, 0], Y: V = [0, 1, 0];
/** 엄지가 굽는 축: 손바닥 가운데를 향한다 */
export const thumbAxis = (d: V): V => unit(cross(d, unit([-0.62, -0.62, 0.48])));
/** 마디 관절 위치 4개와 각 마디의 회전(축, 각) 목록 */
export function chain(f: number, c: Curl): { p: V[]; rots: [V, number][][] } {
  const F = FINGERS[f], p: V[] = [F.base], rots: [V, number][][] = []; let R: [V, number][];
  if (f === 0) R = [[X, c[1]], [Y, -c[0]]]; else R = [[X, c[1]], [Y, c[0]]];
  const ax: V = f === 0 ? thumbAxis(F.dir) : unit(cross(Y, F.dir)); let q = F.base;
  for (let k = 0; k < 3; k++) { if (k) R = [[ax, c[k + 1]], ...R]; rots.push(R); const d = R.reduce((v, [a, t]) => rot(v, a, t), F.dir); q = add(q, d, F.l[k]); p.push(q); }
  return { p, rots };
}
/** 기물을 집는 자리(손 기준)와, 그때 손을 숙인 각도 */
export const GRASP: V = [0.0185, -0.0700, 0.1000], TILT = 0.95;
const UPV: V = [0, Math.cos(TILT), -Math.sin(TILT)];
const MOVES = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [0, 1, -1.6, 0], [0, 0.5, -1, -0.6], [0, 0, 1, -1], [0, 1, 0, -1]];
/** 반지름 r 인 목을 세 손가락으로 집는 자세. open 은 손끝이 떨어진 정도(m) */
export function solveGrip(r: number, open = 0): HandPose {
  const h = (a: number): V => { const fwd: V = unit(cross([1, 0, 0], UPV)); return add([Math.sin(a), 0, 0], fwd, Math.cos(a)); }; // 기물 둘레의 방향. a=0 이 손끝이 가리키는 먼 쪽
  const goal = (f: number, a: number, up: number): V => add(add(GRASP, h(a), r + open + FINGERS[f].r[3] * 0.92), UPV, up), pose = RELAX.map((c) => [...c] as Curl);
  const S = Math.sign(dot(h(0), [0, 0, 1])) || 1, dir = (a: number) => (S > 0 ? a : Math.PI - a);
  const jobs: [number, V][] = [[0, goal(0, dir(2.55), 0.000)], [1, goal(1, dir(0.75), 0.002)], [2, goal(2, dir(-0.35), 0.000)]];
  for (const [f, g] of jobs) {
    const lo: Curl = f === 0 ? [-0.5, -0.6, -0.25, -0.2] : [-0.30, -0.30, 0.05, 0.05], hi: Curl = f === 0 ? [1.1, 1.1, 1.0, 1.1] : [0.30, 1.45, 1.75, 1.15], c = pose[f], home = [...c];
    const cost = (q: Curl) => { const e = len(sub(chain(f, q).p[3], g)); let s = e * e * 1e6; for (let k = 0; k < 4; k++) s += (q[k] - home[k]) ** 2 * 0.06; if (f) s += (q[3] - q[2] * 0.62) ** 2 * 0.4; return s; };
    let step = 0.3, best = cost(c); while (step > 0.0008) { let moved = false; for (const mv of MOVES) for (const s of [1, -1]) { const q = [...c] as Curl; for (let k = 0; k < 4; k++) q[k] = Math.max(lo[k], Math.min(hi[k], q[k] + mv[k] * s * step)); const v = cost(q); if (v < best) { best = v; c.splice(0, 4, ...q); moved = true; } } if (!moved) step *= 0.6; }
  }
  pose[3] = [-0.02, 0.62 + r * 6, 0.95, 0.6]; pose[4] = [-0.05, 0.72 + r * 5, 0.98, 0.62]; return pose;
}
/** 축이 손바닥을 가로지르는(+x) 굵기 r 의 자루를 움켜쥐는 자세와 그 축의 자리. open 은 손가락이 떨어진 정도 */
export const FIST = (r: number): V => [0.004, -(0.0150 + r), 0.0700];
export function solveFist(r: number, open = 0): HandPose {
  const c = FIST(r), pose = RELAX.map((q) => [...q] as Curl), R = r + open;
  for (let f = 0; f < 5; f++) { const lo: Curl = f ? [-0.10, 0.1, 0.05, 0.05] : [-0.5, -0.6, -0.25, -0.2], hi: Curl = f ? [0.10, 1.65, 1.85, 1.25] : [1.1, 1.2, 1.1, 1.1], q = pose[f], F = FINGERS[f], home = f ? [0, 0.9, 1.1, 0.7] : [0.3, 0.6, 0.4, 0.4];
    const cost = (k: Curl) => { const p = chain(f, k).p; let s = 0; for (let j = 1; j < 4; j++) { const e = Math.hypot(p[j][1] - c[1], p[j][2] - c[2]) - R - F.r[j]; s += (e < 0 ? 3 : 1) * e * e * 1e6 * (f ? [0, 0.6, 1, 1][j] : [0, 0.1, 0.5, 1.4][j]); } if (f) { const a = Math.atan2(p[3][2] - c[2], -(p[3][1] - c[1])); s += Math.max(0, a + 0.9) ** 2 * 6 * (1 - Math.min(1, open * 30)); } else { const e = p[3][2] - (c[2] + R * 0.5); s += e * e * 6e4 + (p[3][0] - 0.036) ** 2 * 4e4; } for (let j = 0; j < 4; j++) s += (k[j] - home[j]) ** 2 * 0.10; return s; };
    let step = 0.3, best = cost(q); while (step > 0.001) { let moved = false; for (const mv of MOVES) for (const s of [1, -1]) { const k = [...q] as Curl; for (let j = 0; j < 4; j++) k[j] = Math.max(lo[j], Math.min(hi[j], k[j] + mv[j] * s * step)); const v = cost(k); if (v < best) { best = v; q.splice(0, 4, ...k); moved = true; } } if (!moved) step *= 0.6; } }
  return pose;
}
/** 굵기가 높이마다 다른 병을 감싸 쥔다. rad 는 손의 x 자리마다 병의 굵기. 네 손가락은 저마다 제 높이의 굵기에 붙고, 엄지는 반대쪽으로 돌아가 병을 받친다 */
export function solveWrap(rad: (x: number) => number, r: number, open = 0): HandPose {
  const c = FIST(r), pose = RELAX.map((q) => [...q] as Curl);
  for (let f = 0; f < 5; f++) { const lo: Curl = f ? [-0.10, 0.1, 0.05, 0.05] : [-0.5, -0.6, -0.25, -0.2], hi: Curl = f ? [0.10, 1.65, 1.85, 1.25] : [1.1, 1.2, 1.1, 1.1], F = FINGERS[f], home = f ? [0, 0.9, 1.1, 0.7] : [0.2, 0.9, 0.3, 0.3];
    const cost = (k: Curl) => { const p = chain(f, k).p; let s = 0; for (let j = 1; j < 4; j++) for (const u of [0.5, 1]) { const x = p[j - 1].map((q, i) => q + (p[j][i] - q) * u) as V, w = (f ? [0, 0.4, 1, 1] : [0, 0.4, 1, 1.4])[j], e = Math.hypot(x[1] - c[1], x[2] - c[2]) - rad(x[0]) - open - (F.r[j - 1] * (1 - u) + F.r[j] * u); s += (e < 0 ? 6 : 1) * e * e * 5e5 * w; }
      const a = Math.atan2(p[3][2] - c[2], -(p[3][1] - c[1])); s += f ? Math.max(0, a + 0.5) ** 2 * 3 * (1 - Math.min(1, open * 30)) + (p[3][0] - F.base[0]) ** 2 * 2e4 : Math.max(0, a + 0.35, -1.0 - a) ** 2 * 40 + (p[3][0] - 0.030) ** 2 * 3e4; for (let j = 0; j < 4; j++) s += (k[j] - home[j]) ** 2 * 0.10; return s; };
    let q = pose[f]; if (!f) { let b = Infinity; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) for (const m of [0, 0.5, 1]) { const k: Curl = [-0.5 + i * 0.32, -0.6 + j * 0.36, m, m * 0.6], v = cost(k); if (v < b) { b = v; q = k; } } }
    let step = 0.3, best = cost(q); while (step > 0.001) { let moved = false; for (const mv of MOVES) for (const s of [1, -1]) { const k = [...q] as Curl; for (let j = 0; j < 4; j++) k[j] = Math.max(lo[j], Math.min(hi[j], k[j] + mv[j] * s * step)); const v = cost(k); if (v < best) { best = v; q = k; moved = true; } } if (!moved) step *= 0.6; } pose[f] = q; }
  return pose;
}
/** 손등 힘줄이 도드라지는 정도(검지, 중지, 약지, 새끼). 손가락을 곧게 펴거나 젖히면 서고, 손끝으로 집을 때는 힘이 들어간 손가락만, 힘을 빼거나 주먹을 쥐면 잦아든다 */
export function tendons(p: HandPose): [number, number, number, number] {
  const s = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, W = [0.85, 1, 0.55, 0.32]; // 검지와 중지가 또렷하고 새끼로 갈수록 흐리다
  return W.map((w, i) => { const c = p[i + 1], straight = 1 - s(-0.01, 0.10, c[1]), pinch = s(0.8, 1.3, c[2]) * (1 - s(0.7, 1.1, c[1])); return w * (0.12 + 0.88 * Math.max(straight, pinch)); }) as [number, number, number, number];
}
export const mixPose = (a: HandPose, b: HandPose, t: number): HandPose => a.map((c, i) => c.map((q, k) => q + (b[i][k] - q) * t) as Curl);
/** 두 마디 팔. 뼈 길이는 절대 변하지 않는다. 못 닿으면 손이 모자란 만큼 덜 간다(short). */
export function arm(S: V, T: V, up: number, fore: number, pole: V) {
  let d = sub(T, S), L = len(d); const m = (up + fore) * 0.996, lo = Math.abs(up - fore) + 0.02, short = Math.max(0, L - m); if (L > m) { d = add([0, 0, 0], d, m / L); L = m; } if (L < lo) { d = add([0, 0, 0], L > 1e-6 ? d : [0, 0, 1], lo / Math.max(L, 1e-6)); L = lo; }
  const u = unit(d), a = (up * up - fore * fore + L * L) / (2 * L), h = Math.sqrt(Math.max(0, up * up - a * a)), q = unit(add(pole, u, -dot(pole, u)));
  return { el: add(add(S, u, a), q, h), wr: add(S, d), short };
}
