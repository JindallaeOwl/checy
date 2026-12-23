import { BASE, TPOSE, chestXf, colliders, headXf, lerpPose, solveJoints, type Joints, type Pose, type V3 } from './body';
import { Cloth, H } from './cloth';
import { buildClothes } from './garments';
export function armFrames(j: Joints): [V3[], V3[]] {
  return [0, 1].map((s) => { const A = j.sh[s], B = j.el[s], C = j.wr[s];
    const f = (P: V3, Q: V3): V3 => { const u = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], l = Math.hypot(...u), n = u.map((q) => q / l), d = n[2] * 0.95 + n[1] * 0.3, r = [-n[0] * d, 0.3 - n[1] * d, 0.95 - n[2] * d], m = Math.hypot(...r) || 1; return [r[0] / m, r[1] / m, r[2] / m]; };
    return [A, B, C, f(A, B), f(B, C)]; }) as [V3[], V3[]];
}
export function setPins(c: Cloth, j: Joints) { c.pins.forEach((p, k) => c.pinT.set(p.bind ? headXf(p.p, j) : chestXf(p.p, j.lean, j.breath, j.twist), k * 3)); }
/** 사용자가 고른 겉옷 주름. 옷본 좌표로 찾아 읽으므로 천 격자가 달라도 같은 모양이 나온다 */
export interface CoatDrape { pos: Int16Array; uv: Int16Array; pan: Uint8Array; tri: Uint16Array }
function coatTargets(c: Cloth, panel: number[], d: CoatDrape) {
  const g = c.garments.find((q) => q.name === 'coat')!, out = new Float32Array(g.count * 3), side = (p: number[]) => p.find((q) => q !== 1) ?? 1, nT = d.tri.length / 3, tp = Array.from({ length: nT }, (_, t) => side([0, 1, 2].map((k) => d.pan[d.tri[t * 3 + k]])));
  for (let i = 0; i < g.count; i++) {
    const u = g.uv[i * 2] * 30000, v = g.uv[i * 2 + 1] * 30000, p = (panel[g.start + i] ?? 0) + 1; let best = -1e9, w = [1, 0, 0], T = 0;
    for (let t = 0; t < nT && best < -1e-4; t++) { if (p !== 1 && tp[t] !== 1 && tp[t] !== p) continue; const [a, b, e] = [d.tri[t * 3] * 2, d.tri[t * 3 + 1] * 2, d.tri[t * 3 + 2] * 2], U = d.uv, x1 = U[b] - U[a], y1 = U[b + 1] - U[a + 1], x2 = U[e] - U[a], y2 = U[e + 1] - U[a + 1], D = x1 * y2 - x2 * y1; if (!D) continue;
      const px = u - U[a], py = v - U[a + 1], q = (px * y2 - x2 * py) / D, r = (x1 * py - px * y1) / D, m = Math.min(1 - q - r, q, r); if (m > best) { best = m; w = [1 - q - r, q, r]; T = t; } }
    const k = w.map((q) => Math.max(0, q)), s = k[0] + k[1] + k[2]; for (let n = 0; n < 3; n++) for (let a = 0; a < 3; a++) out[i * 3 + a] += (d.pos[d.tri[T * 3 + n] * 3 + a] / 25000) * (k[n] / s);
  }
  return { start: g.start, out };
}
/** T자로 팔을 벌린 몸에 옷을 입히고, 팔을 내리면서 가라앉힌다 */
export function drape(h?: number, log?: (s: string) => void, chosen?: CoatDrape) {
  const B = buildClothes(h), c = new Cloth(B), ease = (t: number) => t * t * (3 - 2 * t), T = 5.2, K = chosen && coatTargets(c, B.panel, chosen); const lay: [string, string][] = [['veil', 'coat'], ['coat', 'tunic']];
  log?.(`입자 ${c.n}, 제약 ${c.cr.length}`); c.damp = 0.985;
  for (let k = 0, N = Math.round(T / H); k < N; k++) {
    const t = k * H, a = ease(Math.max(0, Math.min(1, (t - 0.25) / 1.6))), mid: Pose = { ...BASE, hand: [[-0.60, 0.02, -0.70], [0.60, 0.02, -0.70]] }, p = a < 0.5 ? lerpPose(TPOSE, mid, a * 2) : lerpPose(mid, BASE, a * 2 - 1), j = solveJoints(p);
    setPins(c, j); c.pinK = Math.min(1, 0.02 + t * 0.8); c.damp = t < 3.4 ? 0.985 : t < 4.4 ? 0.96 : 0.9; c.guideK = t < 0.35 ? 0 : t < 2.0 ? 1 : Math.max(0.16, 1 - (t - 2.0) / 0.8);
    if (k % 12 === 0) { c.normals(); c.relayer(t < 1.0 ? [lay[1]] : lay); }
    // 팔이 다 내려온 뒤 겉옷을 고른 주름으로 옮겨 굳히면, 두건과 안쪽 옷이 그 위에 다시 가라앉는다
    if (K && t > 2.0) { const m = ease(Math.min(1, (t - 2.0) / 0.9)); for (let i = 0; i < K.out.length; i++) { const a = K.start * 3 + i; c.x[a] += (K.out[i] - c.x[a]) * (m >= 1 ? 1 : m * 0.15); c.v[a] = 0; if (m >= 1 && i % 3 === 0) c.w[a / 3] = 0; } }
    c.step(colliders(j), armFrames(j)); if (K && t > 2.9) c.x.set(K.out, K.start * 3);
  }
  for (const g of c.garments) { let vm = 0, m = 0; for (let i = g.start; i < g.start + g.count; i++) if (c.x[i * 3 + 1] > 0) { m++; vm += Math.hypot(c.v[i * 3], c.v[i * 3 + 1], c.v[i * 3 + 2]); } log?.(`${g.name}: 보이는 부분 평균 속도 ${(1000 * vm / m).toFixed(1)} mm/s`); } c.normals(); return { c, panel: B.panel };
}
