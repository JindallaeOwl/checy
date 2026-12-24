import * as THREE from 'three';
import { box, lathe, smax, smin, type SDF } from '../model/sdf';
import { model } from '../model/store';
import { vnoise } from '../render/noise';
import { SQ } from './table';
import { cap, cut, ell, rnd, rough, ss, type P3 } from './things';
/** 체스판이 산길로 변할 때 쓰는 것들: 칸을 받치는 돌기둥, 눈, 나무, 그리고 길에 놓이는 물건. 원점은 바닥 가운데 */
const { sin, cos, abs, hypot, max, min, PI, atan2, round, floor } = Math;
export const PILLAR = 0.19;
// ---- 돌기둥: 갈라진 바위. 윗면은 칸과 맞고, 아래로 갈수록 켜마다 들고 난다
const pillar = (v: number): SDF => {
  const cuts = Array.from({ length: 9 }, (_, i) => { const a = rnd(v * 31 + i) * 6.283, tilt = (rnd(v * 17 + i * 3) - 0.5) * 0.9, n: P3 = [cos(a) * cos(tilt), sin(tilt), sin(a) * cos(tilt)]; return { n, y: -0.012 - PILLAR * ((i + rnd(v + i * 7)) / 9), d: SQ * (0.40 + 0.10 * rnd(v * 5 + i)) }; });
  return (x, y, z) => { const h = SQ / 2 - 0.0008, row = floor((y + 0.4) / 0.021 + vnoise(x * 24 + v * 3, z * 24, 5) * 0.8), k = rnd(row * 7 + v * 13), in_ = 0.0012 + 0.0042 * k * ss(-0.004, -0.018, y), sx = (rnd(row * 3 + v) - 0.5) * 0.003, sz = (rnd(row * 5 + v) - 0.5) * 0.003;
    let d = box(x - sx, y + PILLAR / 2, z - sz, h - in_, PILLAR / 2, h - in_, 0.003); for (const c of cuts) d = smax(d, abs(y - c.y) < 0.05 ? x * c.n[0] + (y - c.y) * c.n[1] + z * c.n[2] - c.d : -1, 0.0015); // 비스듬히 떨어져 나간 면
    const crack = abs(vnoise(x * 46 + z * 40 + v * 9, y * 26, 8) - 0.5); d += 0.0016 * (1 - ss(0, 0.05, crack)); return d + (vnoise(x * 130 + y * 50, z * 130 + y * 70, 9) - 0.5) * 0.0012; };
};
// ---- 눈: 칸을 덮고 가장자리로 흘러넘치는 덩어리
const snowcap = (v: number): SDF => (x, y, z) => { const e = 0.0305 + 0.004 * (vnoise(atan2(x, z) * 2.2 + v * 9, v, 3) - 0.3), m = Math.pow(Math.pow(abs(x), 5) + Math.pow(abs(z), 5), 0.2), u = m / e, top = 0.0125 * Math.sqrt(max(0, 1 - u * u * u)) * (0.72 + 0.65 * vnoise(x * 46 + v * 5, z * 46, 6)), lip = -0.0055 - 0.006 * vnoise(atan2(x, z) * 3 + v * 4, 7, 2);
  let d = max((y - top) * 0.75, m - e, lip - y); d = max(d, -max(m - 0.0285, y - 0.0002)); return d + (vnoise(x * 150, z * 150, 5) - 0.5) * 0.0007; };
// ---- 전나무: 층층이 늘어진 가지마다 눈이 얹혔다
const fir = (v: number, h: number): SDF => (x, y, z) => {
  const lean = 0.003 * sin(y * 30 + v), X = x - lean, r = hypot(X, z), a = atan2(X, z), t = y / h; let d = max(r - 0.0030 * (1 - t * 0.6), y - h * 0.9, -0.002 - y);
  const n = 4; for (let i = 0; i < n; i++) { const y0 = h * (0.15 + 0.68 * (i / n)), R = (0.0225 - 0.0046 * i) * (0.92 + 0.16 * rnd(v * 7 + i)), m = 7 - (i >> 1), ph = rnd(v * 3 + i) * 6.283, lobe = 0.5 + 0.5 * cos(a * m + ph + 1.1 * sin(a * 2 + i)), rr = R * (0.74 + 0.26 * lobe), u = r / rr, H = h * 0.33, top = y0 + H * (1 - Math.pow(min(1, u), 0.72)) - 0.0035 * u * u, bot = y0 + 0.0060 * (1 - u) - 0.0050 * u * u - 0.0016 * lobe; d = smin(d, max((y - top) * 0.62, (bot - y) * 0.8, (r - rr) * 0.8), 0.0012); }
  return d + (vnoise(x * 180, z * 180 + y * 160, 6) - 0.5) * 0.0012; };
// ---- 모루: 뿔과 허리, 닳은 때림면, 나무 그루터기
const anvil: SDF = (x, y, z) => {
  const Y = y - 0.0165, w = 0.0098 - 0.0040 * Math.exp(-(((Y - 0.0095) / 0.0060) ** 2)), l = 0.0135 - 0.0052 * Math.exp(-(((Y - 0.0095) / 0.0065) ** 2)); let d = box(x, Y - 0.0100, z, l, 0.0100, w, 0.0015);
  d = smin(d, box(x + 0.0020, Y - 0.0225, z, 0.0165, 0.0050, 0.0088, 0.0012), 0.004); const hx = (x - 0.0140) / 0.0185, hr = 0.0066 * Math.sqrt(max(0, 1 - max(0, min(1, hx)))) + 0.0004; d = smin(d, max(hypot((Y - 0.0232 - 0.0022 * max(0, hx) ** 2) * 1.15, z) - hr, x - 0.0330, 0.010 - x), 0.0035);
  d = smax(d, -box(x + 0.0140, Y - 0.0285, z, 0.0017, 0.006, 0.0017), 0.0006); d = smax(d, -(hypot(x - 0.004, (Y - 0.0330) * 1) - 0.0060), 0.002); // 네모 구멍과 닳은 자리
  const r = hypot(x, z), a = atan2(x, z), bark = 0.0225 + 0.0011 * sin(a * 9 + sin(a * 4)) + 0.0010 * vnoise(a * 9, y * 90, 3); let s = max(r - bark - 0.0020 * ss(0.006, 0, y), abs(y - 0.0080) - 0.0085); s = smax(s, -max(abs(a - 0.7) * r - 0.0009, 0.010 - r), 0.0008); if (y > 0.015) s += 0.0004 * sin(r * 2600);
  return min(d, s) + rough(x, y, z, 170, 0.0007); };
// ---- 돌그릇: 이끼 낀 받침 위에 얹힌 얕은 그릇. 둘레에 갈고리 무늬
const bowlP = lathe([[0, 0], [0.0185, 0], [0.0190, 0.0030], [0.0150, 0.0050], [0.0098, 0.0085], [0.0082, 0.0140], [0.0100, 0.0190], [0.0180, 0.0225], [0.0232, 0.0285], [0.0243, 0.0345], [0.0212, 0.0352], [0.0196, 0.0300], [0.0120, 0.0262], [0, 0.0250]]);
const bowl: SDF = (x, y, z) => { const r = hypot(x, z), a = atan2(x, z), n = 9, q = (a / (2 * PI)) * n, u = q - round(q); let d = bowlP(r * (1 + 0.012 * sin(a * 3 + 1)), y); const g = min(hypot(u * 0.0145, y - 0.0308) - 0.0024, max(abs(u * 0.0145 - 0.0022) - 0.0007, abs(y - 0.0295) - 0.0022)); if (r > 0.019) d += 0.0010 * max(0, 1 - abs(g) / 0.0007); d = smax(d, -(hypot(x - 0.021, y - 0.0360, z - 0.010) - 0.0042), 0.001); return d + rough(x, y, z, 120, 0.0011); };
// ---- 모닥불: 둘러 쌓은 돌 안에 엇갈려 세운 장작
const stones = Array.from({ length: 9 }, (_, i) => ({ f: cut(200 + i * 13, 9, 0.0058 + 0.0014 * rnd(i), 1.05, 0.72, 0.95), a: (i / 9) * 6.283 + rnd(i + 4) * 0.2 }));
const logs = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * 6.283 + rnd(i) * 0.4, l = 0.0165 + 0.003 * rnd(i + 7); return { a: [sin(a) * l, 0.0032, cos(a) * l] as P3, b: [-sin(a) * 0.0030, 0.0215 + 0.005 * rnd(i + 3), -cos(a) * 0.0030] as P3, r: 0.0030 + 0.0008 * rnd(i + 12) }; });
const pyre: SDF = (x, y, z) => { let d = 1; for (const s of stones) d = min(d, s.f(x - sin(s.a) * 0.0215, y - 0.0032, z - cos(s.a) * 0.0215)); for (const l of logs) { const bx = l.b[0] - l.a[0], bz = l.b[2] - l.a[2], u = atan2(x * bz - z * bx, y - 0.01); d = min(d, cap(x, y, z, l.a, l.b, l.r + 0.0004 * sin(u * 5), l.r * 0.82)); } d = min(d, ell(x, y, z, 0.0155, 0.0036, 0.0155) + 0.0012 * vnoise(x * 300, z * 300, 3)); return max(d, -y) + rough(x, y, z, 210, 0.0010); };
// ---- 등불: 네 기둥에 지붕을 얹은 쇠 등. 유리 안에서 불이 탄다
const roofP = lathe([[0, 0.0400], [0.0165, 0.0400], [0.0172, 0.0418], [0.0120, 0.0452], [0.0060, 0.0500], [0.0050, 0.0530], [0, 0.0540]]);
const lampFrame: SDF = (x, y, z) => { const ax = abs(x), az = abs(z), r = hypot(x, z), a = atan2(x, z); let d = box(x, y - 0.0028, z, 0.0142, 0.0028, 0.0142, 0.0012); d = smin(d, box(x, y - 0.0070, z, 0.0118, 0.0018, 0.0118, 0.0008), 0.0015); d = min(d, max(hypot(ax - 0.0112, az - 0.0112) - 0.0015, abs(y - 0.0235) - 0.0175)); d = min(d, max(min(abs(ax - 0.0112), abs(az - 0.0112)) - 0.0008, abs(y - 0.0235) - 0.0007, max(ax, az) - 0.0118)); // 가로대
  d = min(d, roofP(max(max(ax, az) * 1.02, r * 0.86), y) - 0.0004); const Y = y - 0.0605; d = min(d, hypot(hypot(x, Y) - 0.0072, z) - 0.0011); d = smin(d, hypot(x, y - 0.0540, z) - 0.0022, 0.001); return d + rough(x, y, z, 190, 0.0005) + 0 * a; };
const lampGlass: SDF = (x, y, z) => box(x, y - 0.0235, z, 0.0104, 0.0165, 0.0104, 0.001);
// ---- 강적의 관: 이가 나간 쇠 관
const crown: SDF = (x, y, z) => { const r = hypot(x, z), a = atan2(x, z), n = 6, q = a - ((2 * PI) / n) * round((a * n) / (2 * PI)), R = 0.0152 + 0.0022 * ss(0.002, 0.014, y), h = 0.0066 + 0.0088 * max(0, 1 - abs(q) * 2.7) * (0.75 + 0.35 * rnd(round((a * n) / (2 * PI)) + 9)); let d = max(abs(r - R) - 0.0013, y - h, -y); d = smin(d, max(abs(r - 0.0152) - 0.0021, abs(y - 0.0022) - 0.0014), 0.0008); d = min(d, hypot(r * sin(q), y - h - 0.0002, r * cos(q) - R - 0.0006) - 0.0016); return d + rough(x, y, z, 260, 0.0005); };
// ---- 정: 옆으로 누운 끌. 손잡이 끝이 망치에 맞아 벌어졌다
const chisel: SDF = (x, y, z) => { const t = (x + 0.034) / 0.030, Y = y - 0.0075; let h = max(hypot(Y, z) - (0.0056 + 0.0016 * sin(max(0, min(1, t)) * PI) + 0.0016 * ss(0.12, 0, t)), abs(x + 0.019) - 0.0150); h = min(h, max(hypot(Y, z) - 0.0070, abs(x + 0.0035) - 0.0021)); const u = (x + 0.002) / 0.040, w = 0.0030 + 0.0042 * ss(0.45, 1, u), th = 0.0030 * (1 - 0.86 * ss(0.40, 1, u)); const b = max(abs(Y) - th, abs(z) - w, -0.002 - x, x - 0.0390 - 0.0008 * sin(z * 900)); return smin(h, b, 0.0014) + rough(x, y, z, 210, 0.0005); };
// ---- 규칙 돌판: 비스듬히 기댄 판에 왕의 규칙이 파여 있다
const seg = (x: number, y: number, a: number[], b: number[]) => { const bx = b[0] - a[0], by = b[1] - a[1], t = max(0, min(1, ((x - a[0]) * bx + (y - a[1]) * by) / (bx * bx + by * by))); return hypot(x - a[0] - bx * t, y - a[1] - by * t); };
const flake = (x: number, y: number) => { const r = hypot(x, y), k = PI / 3, a = atan2(x, y), q = a - k * round(a / k), u = abs(r * sin(q)), v = r * cos(q); return min(seg(u, v, [0, 0], [0, 0.0125]), seg(u, v, [0, 0.0060], [0.0036, 0.0092]), seg(u, v, [0, 0.0098], [0.0022, 0.0118])); };
const broken = (x: number, y: number) => { const X = x, Y = y; let d = max(abs(max(abs(X), abs(Y)) - 0.0108), -(X + Y * 0.6 + 0.014)); d = min(d, seg(X, Y, [0.0108, 0.0108], [0.0030, 0.0040]), seg(X, Y, [0.0030, 0.0040], [0.0046, -0.0014]), seg(X, Y, [0.0046, -0.0014], [-0.0032, -0.0040]), seg(X, Y, [-0.0032, -0.0040], [-0.0060, -0.0108]), seg(X, Y, [0.0046, -0.0014], [0.0108, -0.0046])); return d; };
const slab = (sym: (x: number, y: number) => number): SDF => (x, y, z) => { const c = cos(0.42), s = sin(0.42), Z = z * c + (y - 0.002) * s, Y = (y - 0.002) * c - z * s, cy = Y - 0.0225, e = 0.0010 * vnoise(x * 120, Y * 120, 5); let d = max(box(x, cy, Z, 0.0185, 0.0225, 0.0042, 0.0022), hypot(x * 0.9, cy + 0.010) - 0.0325) + e; d = smax(d, (x * 0.7 + cy * 0.75) - 0.0235, 0.001); d = smax(d, -max(sym(x, cy + 0.0010) - 0.0013, 0.0020 - Z), 0.0006); // 앞면에 파인 무늬
  d = smin(d, max(box(x, y - 0.0025, z + 0.004, 0.0225, 0.0035, 0.0120, 0.002), -y), 0.002); return d + rough(x, y, z, 150, 0.0007); };

const M = (name: string, f: SDF, a: P3, b: P3, c: number | P3, ao = 0.008) => model('pk_' + name, f, { min: a, max: b, cell: typeof c === 'number' ? [c, c, c] : c, aoScale: ao });
export interface PeakModels { pillars: THREE.BufferGeometry[]; caps: THREE.BufferGeometry[]; firs: THREE.BufferGeometry[]; anvil: THREE.BufferGeometry; bowl: THREE.BufferGeometry; pyre: THREE.BufferGeometry; lamp: THREE.BufferGeometry; pane: THREE.BufferGeometry; crown: THREE.BufferGeometry; chisel: THREE.BufferGeometry; slabs: THREE.BufferGeometry[] }
export function makePeak(): PeakModels {
  return {
    pillars: [0, 1, 2].map((v) => M('pillar' + v, pillar(v), [-0.034, -PILLAR - 0.004, -0.034], [0.034, 0.004, 0.034], [0.0068, 0.0084, 0.0068], 0.010)),
    caps: [0, 1].map((v) => M('cap' + v, snowcap(v), [-0.038, -0.013, -0.038], [0.038, 0.019, 0.038], [0.0050, 0.0034, 0.0050], 0.008)),
    firs: [M('fir0', fir(0, 0.058), [-0.026, -0.004, -0.026], [0.026, 0.066, 0.026], 0.0022, 0.007), M('fir1', fir(1, 0.044), [-0.026, -0.004, -0.026], [0.026, 0.052, 0.026], 0.0022, 0.007)],
    anvil: M('anvil', anvil, [-0.026, -0.002, -0.026], [0.036, 0.046, 0.026], [0.0018, 0.0016, 0.0018]), bowl: M('bowl', bowl, [-0.027, -0.002, -0.027], [0.027, 0.038, 0.027], 0.0017), pyre: M('pyre', pyre, [-0.031, -0.002, -0.031], [0.031, 0.032, 0.031], 0.0018),
    lamp: M('lamp', lampFrame, [-0.018, -0.002, -0.018], [0.018, 0.071, 0.018], [0.0014, 0.0014, 0.0014], 0.006), pane: M('pane', lampGlass, [-0.012, 0.005, -0.012], [0.012, 0.042, 0.012], 0.006), crown: M('crown', crown, [-0.020, -0.002, -0.020], [0.020, 0.020, 0.020], 0.0014, 0.005),
    chisel: M('chisel', chisel, [-0.037, -0.001, -0.010], [0.042, 0.017, 0.010], [0.0016, 0.0012, 0.0012], 0.005), slabs: [M('slab0', slab(flake), [-0.025, -0.002, -0.028], [0.025, 0.046, 0.014], 0.0015, 0.004), M('slab1', slab(broken), [-0.025, -0.002, -0.028], [0.025, 0.046, 0.014], 0.0015, 0.004)],
  };
}
