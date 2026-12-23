/** 왕의 뼈대와 충돌체. 단위 m, 탁자 윗면이 y=0, 왕은 +z(플레이어 쪽)를 본다. 옷 안에 있어 화면에는 나오지 않는다. */
export type V3 = [number, number, number];
export interface Pose { lean: number; breath: number; headPitch: number; headYaw: number; headRoll: number; hand: [V3, V3]; elbow: [V3, V3] /** 팔꿈치가 향하는 쪽 */; /** 몸통 비틀기(+면 왕의 오른팔이 앞으로) */ twist?: number; /** 어깨를 앞으로 내민 정도(m) */ push?: [number, number] }
export const FACE: V3 = [0, 0.688, -0.805], NECK: V3 = [0, 0.565, -0.862];
export const BASE: Pose = { lean: 0, breath: 0, headPitch: 0.02, headYaw: 0, headRoll: 0, hand: [[-0.045, -0.095, -0.700], [0.045, -0.095, -0.700]], elbow: [[-1, -0.15, 0.12], [1, -0.15, 0.12]] };
export const TPOSE: Pose = { ...BASE, hand: [[-0.93, 0.45, -0.86], [0.93, 0.45, -0.86]], elbow: [[0, 0, -1], [0, 0, -1]] };
export const UP = 0.355, FORE = 0.325;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a: V3) => Math.hypot(...a), dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mad = (a: V3, b: V3, t: number): V3 => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t], norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const n = (x: number, y: number) => x + (y - x) * t, v = (x: V3, y: V3): V3 => [n(x[0], y[0]), n(x[1], y[1]), n(x[2], y[2])];
  return { lean: n(a.lean, b.lean), breath: n(a.breath, b.breath), headPitch: n(a.headPitch, b.headPitch), headYaw: n(a.headYaw, b.headYaw), headRoll: n(a.headRoll, b.headRoll), hand: [v(a.hand[0], b.hand[0]), v(a.hand[1], b.hand[1])], elbow: [v(a.elbow[0], b.elbow[0]), v(a.elbow[1], b.elbow[1])], twist: n(a.twist ?? 0, b.twist ?? 0), push: [n(a.push?.[0] ?? 0, b.push?.[0] ?? 0), n(a.push?.[1] ?? 0, b.push?.[1] ?? 0)] };
}
export interface Joints { sh: [V3, V3]; el: [V3, V3]; wr: [V3, V3]; headM: number[] /* 3x3 행 우선 */; lean: number; breath: number; twist: number }
/** 상체 기울임: 골반을 축으로 돌린다 */
export const PIVOT: V3 = [0, -0.12, -0.88];
export function chestXf(p: V3, lean: number, breath = 0, twist = 0): V3 {
  const c = Math.cos(lean), s = Math.sin(lean), y = p[1] - PIVOT[1], z = p[2] - PIVOT[2], b = breath * Math.max(0, Math.min(1, (p[1] - 0.05) / 0.35));
  if (twist) { const k = twist * Math.max(0, Math.min(1, (p[1] + 0.12) / 0.45)), C = Math.cos(k), S = Math.sin(k), X = p[0], Z = z, zz = Z * C - X * S; return [(X * C + Z * S) * (1 + b * 0.012), PIVOT[1] + y * c - zz * s + b * 0.0045, PIVOT[2] + zz * c + y * s + b * 0.0035]; }
  return [p[0] * (1 + b * 0.012), PIVOT[1] + y * c - z * s + b * 0.0045, PIVOT[2] + z * c + y * s + b * 0.0035];
}
export function headXf(p: V3, j: Joints): V3 { // 목을 축으로 회전 후 상체를 따라간다
  const d = sub(p, NECK), m = j.headM, q: V3 = [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[3] * d[0] + m[4] * d[1] + m[5] * d[2], m[6] * d[0] + m[7] * d[1] + m[8] * d[2]];
  return mad(chestXf(NECK, j.lean, j.breath, j.twist), q, 1);
}
export function solveJoints(p: Pose): Joints {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(p.headPitch + p.lean * 0.3), Math.sin(p.headPitch + p.lean * 0.3), Math.cos(p.headYaw), Math.sin(p.headYaw), Math.cos(p.headRoll), Math.sin(p.headRoll)];
  const headM = [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx];
  const j: Joints = { sh: [[0, 0, 0], [0, 0, 0]], el: [[0, 0, 0], [0, 0, 0]], wr: [[0, 0, 0], [0, 0, 0]], headM, lean: p.lean, breath: p.breath, twist: p.twist ?? 0 };
  for (const s of [0, 1] as const) {
    const S = chestXf([s ? 0.228 : -0.228, 0.446, -0.872 + (p.push?.[s] ?? 0)], p.lean, p.breath, p.twist); let d = sub(p.hand[s], S), L = len(d); const m = (UP + FORE) * 0.998; if (L > m) { d = mad([0, 0, 0], d, m / L); L = m; }
    const u = norm(d), a = (UP * UP - FORE * FORE + L * L) / (2 * L), h = Math.sqrt(Math.max(0, UP * UP - a * a)), e = p.elbow[s], q = norm(mad(e, u, -dot(e, u)));
    j.sh[s] = S; j.el[s] = mad(mad(S, u, a), q, h); j.wr[s] = mad(S, d, 1);
  }
  return j;
}
/** 충돌체: 둥근 원뿔(양 끝 반지름이 다른 캡슐)과 타원체 */
export interface Col { k: 0 | 1; a: V3; b: V3; ra: number; rb: number; r?: V3; part: number /* 0 몸 1 머리 2 왼팔 3 오른팔 */ }
export function colliders(j: Joints): Col[] {
  const c = (p: V3) => chestXf(p, j.lean, j.breath, j.twist), b = 1 + j.breath * 0.018, out: Col[] = [];
  const E = (p: V3, r: V3, part = 0) => out.push({ k: 1, a: part === 1 ? headXf(p, j) : c(p), b: p, ra: 0, rb: 0, r, part });
  const C = (a: V3, q: V3, ra: number, rb: number, part = 0) => out.push({ k: 0, a, b: q, ra, rb, part });
  E([0, 0.325, -0.872], [0.215 * b, 0.215, 0.132 * b]); E([0, 0.09, -0.868], [0.195, 0.24, 0.138]); E([0, -0.13, -0.87], [0.215, 0.13, 0.15]);
  for (const s of [-1, 1]) { C(c([0, 0.525, -0.868]), c([s * 0.205, 0.450, -0.874]), 0.066, 0.064); C([s * 0.095, -0.17, -0.85], [s * 0.15, -0.175, -0.47], 0.092, 0.075); }
  C(c([0, 0.47, -0.868]), c([0, 0.60, -0.855]), 0.068, 0.060);
  E([0, 0.728, -0.852], [0.0925, 0.128, 0.112], 1); E([0, 0.648, -0.815], [0.074, 0.080, 0.075], 1);
  for (const s of [0, 1] as const) { C(j.sh[s], j.el[s], 0.063, 0.052, 2 + s); C(j.el[s], j.wr[s], 0.052, 0.036, 2 + s); }
  return out;
}
const G = [0, 0, 0, 0];
/** 가장 가까운 충돌체까지 거리와 바깥 방향. 결과는 재사용 배열 [d,nx,ny,nz] */
export function hit(c: Col, x: number, y: number, z: number): number[] {
  if (c.k === 1) {
    const r = c.r!, px = x - c.a[0], py = y - c.a[1], pz = z - c.a[2], ax = px / r[0], ay = py / r[1], az = pz / r[2], k0 = Math.hypot(ax, ay, az) || 1e-6, gx = ax / r[0], gy = ay / r[1], gz = az / r[2], k1 = Math.hypot(gx, gy, gz) || 1e-6;
    G[0] = (k0 * (k0 - 1)) / k1; G[1] = gx / k1; G[2] = gy / k1; G[3] = gz / k1; return G;
  }
  const bx = c.b[0] - c.a[0], by = c.b[1] - c.a[1], bz = c.b[2] - c.a[2], px = x - c.a[0], py = y - c.a[1], pz = z - c.a[2], t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  const dx = px - bx * t, dy = py - by * t, dz = pz - bz * t, l = Math.hypot(dx, dy, dz) || 1e-6; G[0] = l - (c.ra + (c.rb - c.ra) * t); G[1] = dx / l; G[2] = dy / l; G[3] = dz / l; return G;
}
export const bodyDist = (cs: Col[], x: number, y: number, z: number, parts = (_: number) => true) => { let d = 9; for (const c of cs) if (parts(c.part)) d = Math.min(d, hit(c, x, y, z)[0]); return d; };
/** 앞(+z)에서 뒤로 더듬어 몸 표면에서 off 만큼 떨어진 z */
export function frontZ(cs: Col[], x: number, y: number, off: number, parts = (p: number) => p === 0) { let z = -0.4; for (let i = 0; i < 60; i++) { const d = bodyDist(cs, x, y, z, parts) - off; if (d < 0.0003 || z < -0.95) break; z -= d * 0.8; } return z; }
