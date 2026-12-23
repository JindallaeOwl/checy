import * as THREE from 'three';
import { box, lathe, smax, smin, type SDF } from '../model/sdf';
import { model } from '../model/store';
import { vnoise } from '../render/noise';
import { BASE, bodyDist, colliders, FACE, solveJoints } from './body';
import { BELTS } from './garments';
import { maskDist, maskHeight } from './mask';
const { sin, cos, abs, hypot, max, min, exp, PI } = Math;
const ell = (x: number, y: number, z: number, a: number, b: number, c: number) => { const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1; };
const cone = (x: number, y: number, z: number, a: number[], b: number[], ra: number, rb: number) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = max(0, min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return hypot(px - bx * t, py - by * t, pz - bz * t) - ra - (rb - ra) * t; };
const G = (x: number, m: number, s: number) => exp(-(((x - m) / s) ** 2));

/** 이마 띠와 속모자, 턱을 감싼 천: 팽팽한 면과 눌린 주름까지 한 덩어리 */
const capSDF: SDF = (x, y, z) => {
  const skull = ell(x, y - 0.046, z + 0.050, 0.0915, 0.1185, 0.1090), a = Math.atan2(x, z + 0.05);
  const yb = y - 0.070 - 0.004 * cos(a * 2);
  let d = skull - 0.0012 + 0.0016 * sin(y * 210 + x * 40 + 3 * vnoise(x * 30, y * 30, 3)) * max(0, 1 - max(0, y - 0.13) * 30) * G(yb, 0.030, 0.03);
  d = max(d, -(yb - 0.004));
  // 두 겹으로 접어 감은 이마 띠
  const band = (c: number, h: number, t: number) => smax(skull - t - 0.0012 * sin(a * 7 + c * 400), abs(yb - c - 0.0016 * sin(a * 3.1 + c * 90)) - h, 0.0028);
  return smin(smin(d, band(0.0035, 0.0066, 0.0118), 0.0006), band(0.0178, 0.0060, 0.0088), 0.0006);
};
const wimpleSDF: SDF = (x, y, z) => {
  // 턱 밑에서 귀 쪽으로 올라가는 U자 천 + 목을 감은 겹
  const neck = hypot(x * 0.95, z + 0.052 - (y + 0.10) * -0.10) - 0.0625 - max(0, -0.115 - y) * 0.25, face = ell(x, y + 0.012, z + 0.030, 0.0890, 0.118, 0.092);
  let d = smin(neck, face, 0.030);
  const u = y + 0.085 + 0.055 * (1 - (x / 0.085) ** 2) * 0.55 - 0.012, f = u * 1 + 0.004 * vnoise(x * 22 + 5, y * 22, 8);
  d += 0.0030 * sin(f * 400 + x * 14) * (0.5 + 0.5 * vnoise(x * 18, y * 26, 4)) - 0.0012 * sin(f * 190 - x * 25);
  return max(d, z - maskHeight(x, max(-0.106, y)) + 0.010 + 60 * max(0, -0.112 - y) * -1, y + 0.012 - abs(x) * 0.35, -(y + 0.165), -(z + 0.085));
};
const CS = () => colliders(solveJoints(BASE));
/** 허리띠: 몸 둘레를 따라 굽은 가죽띠에 은판, 원형 장식, 구슬을 돋을새김 */
export const beltArch = (x: number) => 0.012 * (1 - (x / 0.16) ** 2);
function beltSDF(): SDF {
  const cs = CS().filter((c) => c.part === 0);
  return (x, y0, z) => {
    const y = y0 - beltArch(x), body = bodyDist(cs, x, y0, z) - 0.0125; let d = 1; if (abs(body) > 0.05) return abs(body) - 0.03;
    const a = Math.atan2(x, z + 0.868);
    BELTS.forEach((B, i) => {
      const v = y - B.y; if (abs(v) > B.h + 0.03) { d = min(d, abs(v) - B.h); return; }
      let h = 0.0036; const s = a * 0.165; // 띠를 따라간 길이
      h += 0.0022 * G(abs(v), B.h - 0.0022, 0.0016);                                // 위아래 테두리 줄
      const cell = 0.034, off = i ? 0.017 : 0, q = s + off - Math.round((s + off) / cell) * cell, r = hypot(q, v);
      if (abs(s) > 0.026 || i) { h += 0.0034 * G(r, 0.0078, 0.0016) + 0.0038 * G(r, 0, 0.0030);      // 원형 장식
        const e = abs(q) - cell / 2; h += 0.0030 * G(hypot(e, abs(v) - 0.0065), 0, 0.0021) + 0.0016 * G(e, 0, 0.0014); }
      if (!i) h += 0.0042 * smoothBox(abs(s) - 0.021, abs(v) - B.h + 0.001) - 0.0026 * G(hypot(s, v), 0.0088, 0.0016) + 0.003 * G(hypot(s, v), 0, 0.0035); // 가운데 은판
      if (i) { const t = abs(s - 0.012); h += 0.0045 * smoothBox(t - 0.0150, abs(v) - B.h - 0.002) - 0.0040 * smoothBox(t - 0.0100, abs(v) - B.h + 0.006); } // 버클
      d = min(d, smax(body - h, abs(v) - B.h - (i ? 0.002 * smoothBox(abs(s - 0.012) - 0.015, 0) : 0), 0.002));
    });
    return max(d, -body - 0.004, abs(a) - 1.45);
  };
}
const smoothBox = (dx: number, dy: number) => { const d = max(dx, dy); return max(0, min(1, 0.5 - d / 0.0022)); };

const HW = 0.50, TOPY = 0.40, ZB = -1.085;
const finial = lathe([[0, 0], [0.026, 0], [0.028, 0.006], [0.014, 0.014], [0.011, 0.028], [0.020, 0.036], [0.013, 0.044], [0.024, 0.056], [0.036, 0.078], [0.038, 0.098], [0.030, 0.124], [0.016, 0.143], [0.004, 0.153], [0, 0.154]]);
/** 낮고 넓은 등받이 의자 */
const chairSDF: SDF = (x0, y, z) => {
  const x = abs(x0), sag = 0.018 * (1 - (x / HW) ** 2), curve = -0.035 * (1 - (x / HW) ** 2);
  let d = box(x, y - (TOPY + 0.03) / 2 + 0.16, z - ZB - curve, HW - 0.02, (TOPY + 0.03) / 2 + 0.14 - sag, 0.014, 0.010);
  d += 0.0025 * vnoise(x0 * 14, y * 14, 5);
  let post = smax(box(x - HW, y + 0.10, z - ZB, 0.026, TOPY + 0.10, 0.026, 0.007), -(hypot(abs(x - HW) - 0.030, abs(z - ZB) - 0.030) - 0.012), 0.004);
  post = smin(post, box(x - HW, y - TOPY + 0.018, z - ZB, 0.034, 0.012, 0.034, 0.006), 0.006);
  d = smin(d, post, 0.010);
  // 팔걸이: 앞이 둥글게 말린 가죽 받침
  const az = z + 0.80, arm = box(x - HW, y + 0.012, az, 0.034, 0.014, 0.285, 0.010), roll = hypot(y + 0.028, z + 0.525) - 0.034;
  d = smin(d, smin(arm, smax(roll, abs(x - HW) - 0.036, 0.006), 0.010), 0.005);
  return smin(d, cone(x, y, z, [HW, 0, -0.53], [HW, -0.70, -0.55], 0.024, 0.028), 0.02);
};
const studSDF: SDF = (x0, y, z) => { // 놋쇠 못과 솔방울 기둥 장식
  const x = abs(x0); let d = 1; const k = Math.round((y - 0.33) / 0.034) * 0.034 + 0.33;
  if (k < 0.38) d = hypot(x - HW + 0.040, y - k, (z - ZB - 0.010) * 1.2) - 0.0075;
  const X = Math.round(x / 0.036) * 0.036, sag = 0.018 * (1 - (X / HW) ** 2), cv = -0.035 * (1 - (X / HW) ** 2); if (X < HW - 0.05) d = min(d, hypot(x - X, y - (TOPY + 0.003 - sag), (z - ZB - cv - 0.012) * 1.2) - 0.0072);
  const Y = y - TOPY, r = hypot(x - HW, z - ZB), a = Math.atan2(x - HW, z - ZB); let f = finial(r, Y);
  if (Y > 0.048) { const u = a * 4 / PI, v = (Y - 0.05) / 0.0165, s1 = (u + v) / 1, s2 = (u - v) / 1; f -= 0.0050 * (1 - max(abs(s1 - Math.round(s1)), abs(s2 - Math.round(s2))) * 2) * G(Y, 0.095, 0.05); } // 비늘
  return min(d, f);
};
// ---- 화로
export const FIRE: [number, number, number] = [0.70, 0.330, -1.30];
const bowl = lathe([[0, -0.74], [0.115, -0.74], [0.115, -0.71], [0.055, -0.685], [0.030, -0.64], [0.026, -0.42], [0.040, -0.40], [0.040, -0.375], [0.024, -0.355], [0.021, -0.02], [0.034, 0.005], [0.034, 0.028], [0.020, 0.045], [0.030, 0.095], [0.075, 0.150], [0.118, 0.185], [0.130, 0.225], [0.141, 0.232], [0.141, 0.248], [0.122, 0.248], [0.108, 0.210], [0, 0.205]]);
const brazierSDF: SDF = (x, y, z) => { const X = x - FIRE[0], Z = z - FIRE[2], r = hypot(X, Z), a = Math.atan2(X, Z); let d = bowl(r - (y > 0.09 && y < 0.225 ? 0.0045 * abs(cos(a * 8)) : 0), y); const c = (Math.round(a / (PI / 4)) * PI) / 4; d = smin(d, hypot(X - sin(c) * 0.138, (y - 0.262) * 0.7, Z - cos(c) * 0.138) - 0.0095, 0.006); return d * 0.85; };
const coalSDF: SDF = (x, y, z) => { const X = x - FIRE[0], Z = z - FIRE[2]; return max(hypot(X, (y - 0.19) * 1.7, Z) - 0.105 + 0.05 * (vnoise(X * 40 + 9, Z * 40 + y * 30, 2) - 0.5), 0.2 - y); };

export function makeSolids() {
  const F = FACE, at = (f: SDF): SDF => (x, y, z) => f(x - F[0], y - F[1], z - F[2]);
  const b = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number | [number, number, number], ao = 0.02) => ({ min: [x0, y0, z0] as [number, number, number], max: [x1, y1, z1] as [number, number, number], cell: (typeof c === 'number' ? [c, c, c] : c) as [number, number, number], aoScale: ao });
  return {
    mask: model('k_mask', at(maskDist), b(-0.095, 0.095, F[1] - 0.115, F[1] + 0.10, F[2] - 0.006, F[2] + 0.10, 0.0026, 0.014)),
    cap: model('k_cap', at(capSDF), b(-0.105, 0.105, F[1] + 0.055, F[1] + 0.175, F[2] - 0.12, F[2] + 0.075, 0.0036, 0.012)),
    wimple: model('k_wimple', at(wimpleSDF), b(-0.105, 0.105, F[1] - 0.17, F[1] + 0.03, F[2] - 0.09, F[2] + 0.085, 0.0034, 0.014)),
    belts: model('k_belts', beltSDF(), b(-0.21, 0.21, 0.018, 0.168, -0.88, -0.68, [0.0032, 0.0022, 0.0032], 0.006)),
    chair: model('k_chair', chairSDF, b(-0.56, 0.56, -0.16, TOPY + 0.02, -1.14, -0.47, [0.0125, 0.0125, 0.0095], 0.05)),
    studs: model('k_studs', studSDF, b(-0.545, 0.545, -0.06, TOPY + 0.17, -1.14, -1.03, [0.0050, 0.0046, 0.0050], 0.012)),
    brazier: model('k_brazier', brazierSDF, b(FIRE[0] - 0.16, FIRE[0] + 0.16, -0.745, 0.29, FIRE[2] - 0.16, FIRE[2] + 0.16, [0.0085, 0.0085, 0.0085], 0.03)),
    coal: model('k_coal', coalSDF, b(FIRE[0] - 0.125, FIRE[0] + 0.125, 0.19, 0.275, FIRE[2] - 0.125, FIRE[2] + 0.125, 0.0075, 0.03)),
  } satisfies Record<string, THREE.BufferGeometry>;
}
