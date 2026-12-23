import * as THREE from 'three';
import { box, lathe, smax, smin, type SDF } from '../model/sdf';
import { model } from '../model/store';
import { vnoise } from '../render/noise';
/** 기물 6종과, 부서질 때 나오는 파편. 원점은 바닥 가운데, 앞은 -z(내 기물 기준 상대 쪽). */
const { sin, cos, abs, hypot, max, min, PI } = Math;
const ell = (x: number, y: number, z: number, a: number, b: number, c: number) => { const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1; };
const cone = (x: number, y: number, z: number, a: number[], b: number[], ra: number, rb: number) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = max(0, min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))); return hypot(px - bx * t, py - by * t, pz - bz * t) - ra - (rb - ra) * t; };
export const HEIGHT = [0, 0.053, 0.073, 0.079, 0.063, 0.092, 0.104], BASE_R = [0, 0.0175, 0.0205, 0.0200, 0.0215, 0.0220, 0.0230];
/** 손끝이 닿는 높이와 그 자리의 반지름 */
export const GRIP: { y: number; r: number }[] = [{ y: 0, r: 0 }, { y: 0.037, r: 0.0105 }, { y: 0.050, r: 0.0120 }, { y: 0.056, r: 0.0105 }, { y: 0.047, r: 0.0150 }, { y: 0.067, r: 0.0115 }, { y: 0.072, r: 0.0125 }];
const foot = (r: number): [number, number][] => [[0, 0], [r, 0], [r + 0.0004, 0.0035], [r - 0.0012, 0.0062], [r - 0.0040, 0.0070], [r - 0.0034, 0.0098], [r - 0.0062, 0.0122]];
const L: Record<number, SDFr> = {
  1: lathe([...foot(0.0172), [0.0076, 0.0175], [0.0062, 0.0245], [0.0068, 0.0280], [0.0116, 0.0298], [0.0112, 0.0322], [0.0062, 0.0338], [0, 0.0338]]),
  3: lathe([...foot(0.0196), [0.0088, 0.020], [0.0064, 0.034], [0.0066, 0.0420], [0.0126, 0.0440], [0.0120, 0.0465], [0.0074, 0.0478], [0.0084, 0.0500], [0.0112, 0.0555], [0.0108, 0.0605], [0.0068, 0.0690], [0.0026, 0.0730], [0, 0.0730]]),
  4: lathe([...foot(0.0211), [0.0128, 0.0190], [0.0112, 0.0300], [0.0118, 0.0400], [0.0160, 0.0432], [0.0163, 0.0600], [0.0112, 0.0600], [0.0110, 0.0515], [0, 0.0515]]),
  5: lathe([...foot(0.0216), [0.0098, 0.022], [0.0068, 0.040], [0.0072, 0.0525], [0.0146, 0.0548], [0.0138, 0.0578], [0.0078, 0.0592], [0.0086, 0.0660], [0.0138, 0.0800], [0.0098, 0.0800], [0.0070, 0.0772], [0, 0.0772]]),
  6: lathe([...foot(0.0226), [0.0108, 0.024], [0.0076, 0.042], [0.0080, 0.0565], [0.0152, 0.0590], [0.0144, 0.0622], [0.0086, 0.0636], [0.0094, 0.0700], [0.0132, 0.0815], [0.0118, 0.0850], [0.0052, 0.0882], [0, 0.0882]]),
};
type SDFr = (r: number, y: number) => number;
const worn = (x: number, y: number, z: number) => (vnoise(x * 150 + y * 60, z * 150 + y * 110, 11) - 0.5) * 0.0007;
/** 받침에 새긴 톱니무늬 띠 */
const gad = (a: number, y: number, n: number, y0: number, w: number, k: number) => k * (0.5 + 0.5 * cos(a * n)) * max(0, 1 - abs(y - y0) / w);
const SDFS: Record<number, SDF> = {
  1: (x, y, z) => { // 두건 쓴 순례자: 고개를 살짝 숙인 둥근 두건
    const r = hypot(x, z), a = Math.atan2(x, z); let d = L[1](r, y) - gad(a, y, 14, 0.0092, 0.003, 0.0005);
    let h = ell(x, y - 0.0420, z + 0.0004, 0.0096, 0.0106, 0.0098); h = smin(h, cone(x, y, z, [0, 0.0470, 0.002], [0, 0.0515, 0.0048], 0.0052, 0.0016), 0.004);
    h = smax(h, -ell(x, y - 0.0405, z + 0.0112, 0.0058, 0.0070, 0.0052), 0.0016); return smin(d, h, 0.0022) + worn(x, y, z); },
  2: (x, y, z) => { // 말: 목이 앞으로 휘고 갈기와 턱, 눈구멍, 귀가 모두 입체
    const X = abs(x), r = hypot(x, z), a = Math.atan2(x, z); let d = lathe2(r, y) - gad(a, y, 16, 0.0092, 0.003, 0.0005);
    let n = cone(X, y, z, [0, 0.014, 0.0040], [0, 0.034, 0.0075], 0.0125, 0.0098); n = smin(n, cone(X, y, z, [0, 0.034, 0.0075], [0, 0.0535, 0.0015], 0.0098, 0.0078), 0.008);
    n = smin(n, cone(X, y, z, [0, 0.0190, -0.0060], [0, 0.030, -0.0020], 0.0092, 0.0070), 0.008);           // 가슴
    let hd = cone(X, y, z, [0, 0.0560, -0.0010], [0, 0.0420, -0.0205], 0.0078, 0.0050); hd = smin(hd, ell(X, y - 0.0490, z + 0.0030, 0.0070, 0.0088, 0.0085), 0.004); // 머리와 턱
    hd = smin(hd, ell(X, y - 0.0408, z + 0.0212, 0.0056, 0.0048, 0.0052), 0.0025); hd = smax(hd, -(hypot(X - 0.0052, y - 0.0415, z + 0.0245) - 0.0014), 0.001); // 주둥이, 콧구멍
    hd = smax(hd, -max(abs(y - 0.0378 - (z + 0.02) * 0.4) - 0.0009, z + 0.0175), 0.0008); // 입
    hd = smax(hd, -ell(X - 0.0072, y - 0.0535, z + 0.0070, 0.0024, 0.0020, 0.0030), 0.0012); hd = smin(hd, ell(X - 0.0052, y - 0.0566, z + 0.0068, 0.0024, 0.0013, 0.0038), 0.0012); // 눈과 눈두덩
    hd = smax(hd, -ell(X - 0.0100, y - 0.0475, z + 0.0150, 0.0030, 0.0036, 0.0075), 0.002); // 볼의 홈
    const ear = smax(cone(X, y, z, [0.0040, 0.0600, 0.0025], [0.0062, 0.0722, 0.0008], 0.0034, 0.0007), -cone(X, y, z, [0.0046, 0.0625, -0.0020], [0.0064, 0.0710, -0.0020], 0.0018, 0.0006), 0.0006);
    let f = smin(smin(n, hd, 0.0055), ear, 0.002);
    const t = max(0, min(1, (y - 0.018) / 0.046)), mz = 0.0145 + 0.0055 * sin(t * 2.6) - 0.012 * t * t, strand = 0.0014 * sin((y * 1.0 + z * 0.9) * 620 + sin(y * 200) * 0.8); // 갈기: 꼬인 가닥
    const mane = hypot(max(0, X - 0.0018), max(0, abs(z - mz) - 0.0032), max(0, y - 0.0655, 0.0175 - y)) - 0.0024 - strand; f = smin(f, mane, 0.0018);
    return smin(d, f, 0.003) + worn(x, y, z) * 0.6; },
  3: (x, y, z) => { // 주교: 두 쪽으로 갈라진 관과 비스듬한 칼자국
    const r = hypot(x, z), a = Math.atan2(x, z); let d = L[3](r, y) - gad(a, y, 16, 0.0092, 0.003, 0.0005) - gad(a, y, 10, 0.0452, 0.002, 0.0006);
    d = smin(d, hypot(r, y - 0.0752) - 0.0036, 0.0012); return smax(d, -max(abs((x + z) * 0.44 - (y - 0.0635) * 0.78) - 0.0013, -(x + z) * 0.7 - 0.001, 0.052 - y), 0.0008) + worn(x, y, z); },
  4: (x, y, z) => { // 성탑: 돌 쌓은 줄눈, 총안, 네 군데 화살 구멍
    const r = hypot(x, z), a = Math.atan2(x, z); let d = L[4](r, y); const k = PI / 3, q = a - k * Math.round(a / k); d = smax(d, -max(abs(r * sin(q)) - 0.0033, 0.0532 - y, 0.004 - r), 0.0008);
    const row = Math.floor((y - 0.0165) / 0.0062), s = (a / (2 * PI)) * 10 + (row & 1) * 0.5, bx = abs(s - Math.round(s)) * 0.0075, by = abs((y - 0.0165) / 0.0062 - Math.round((y - 0.0165) / 0.0062)) * 0.0062;
    if (y > 0.0150 && y < 0.0415) d += 0.0007 * max(0, 1 - min(bx, by) / 0.0009); const h = PI / 2, p = a - h * Math.round(a / h);
    d = smax(d, -box(r * sin(p), y - 0.0480, r * cos(p) - 0.016, 0.0011, 0.0036, 0.004, 0.0004), 0.0006); return d + worn(x, y, z); },
  5: (x, y, z) => { // 여왕: 바깥으로 벌어진 뾰족 관과 구슬
    const r = hypot(x, z), a = Math.atan2(x, z), k = PI / 4, q = a - k * Math.round(a / k); let d = L[5](r, y) - gad(a, y, 18, 0.0092, 0.003, 0.0005) - gad(a, y, 12, 0.0562, 0.002, 0.0007);
    d = smin(d, cone(r * sin(q), y, r * cos(q), [0, 0.0770, 0.0112], [0, 0.0862, 0.0146], 0.0036, 0.0012), 0.0014); d = smin(d, hypot(r * sin(q), y - 0.0868, r * cos(q) - 0.0148) - 0.0019, 0.0006);
    d = smin(d, ell(x, y - 0.0790, z, 0.0082, 0.0072, 0.0082), 0.0016); return smin(d, hypot(r, y - 0.0885) - 0.0034, 0.001) + worn(x, y, z); },
  6: (x, y, z) => { // 왕: 아치를 두른 관 위의 십자가
    const r = hypot(x, z), a = Math.atan2(x, z), k = PI / 2, q = a - k * Math.round(a / k); let d = L[6](r, y) - gad(a, y, 18, 0.0092, 0.003, 0.0005) - gad(a, y, 12, 0.0606, 0.002, 0.0008);
    d = smin(d, max(abs(r * sin(q)) - 0.0016, abs(hypot(r * 0.85, y - 0.0790) - 0.0115) - 0.0013, 0.0800 - y), 0.0012);
    d = smin(d, max(abs(z) - 0.0019, min(max(abs(x) - 0.0019 - abs(y - 0.0975) * 0.10, abs(y - 0.0965) - 0.0078), max(abs(y - 0.0985) - 0.0018 - abs(x) * 0.10, abs(x) - 0.0062))) - 0.0003, 0.0010); return d + worn(x, y, z); },
};
const lathe2 = lathe([...foot(0.0201), [0.0140, 0.0150], [0.0128, 0.0180], [0, 0.0180]]);
const R0 = (n: number) => { let s = n * 7919 + 17; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; };
export interface Shard { geo: THREE.BufferGeometry; /** 기물 원점에서 파편 중심까지 */ c: THREE.Vector3; r: number }
const NF = 9;
/** 파편의 씨앗 점. 보로노이로 쪼개면 조각을 다시 맞췄을 때 원래 기물이 된다 */
export const seeds = (t: number) => { const R = R0(t), out: number[][] = []; for (let i = 0; i < NF; i++) { const y = HEIGHT[t] * ((i + 0.5) / NF) + (R() - 0.5) * 0.004, a = i * 2.4 + R(), q = BASE_R[t] * (i < 3 ? 0.55 : 0.28); out.push([sin(a) * q, y, cos(a) * q]); } return out; };
const shardSDF = (t: number, i: number): SDF => { const S = seeds(t), c = S[i]; return (x, y, z) => { let d = SDFS[t](x, y, z); for (let j = 0; j < NF; j++) { if (j === i) continue; const o = S[j], nx = o[0] - c[0], ny = o[1] - c[1], nz = o[2] - c[2], l = hypot(nx, ny, nz); d = max(d, ((x - (o[0] + c[0]) / 2) * nx + (y - (o[1] + c[1]) / 2) * ny + (z - (o[2] + c[2]) / 2) * nz) / l + 0.0012 * (vnoise(x * 260 + i, (y + z) * 260, 5) - 0.5)); } return d; }; };
export interface PieceModels { whole: THREE.BufferGeometry[]; shards: Shard[][] }
export function makePieces(): PieceModels {
  const whole: THREE.BufferGeometry[] = [], shards: Shard[][] = [];
  for (let t = 1; t <= 6; t++) {
    const w = BASE_R[t] + 0.003, h = HEIGHT[t] + 0.003, c = t === 2 ? 0.00165 : 0.0018; whole[t] = model('piece' + t, SDFS[t], { min: [-w, -0.002, t === 2 ? -0.030 : -w], max: [w, h, w], cell: [c, c * 1.08, c], aoScale: 0.007 });
    shards[t] = []; for (let i = 0; i < NF; i++) { const g = model(`shard${t}_${i}`, shardSDF(t, i), { min: [-w, -0.002, t === 2 ? -0.030 : -w], max: [w, h, w], cell: [0.0036, 0.0036, 0.0036], aoScale: 0.004 }); if (!g.attributes.position?.count) continue; g.computeBoundingSphere(); const s = g.boundingSphere!, m = s.center.clone(); const q = g.clone().translate(-m.x, -m.y, -m.z); shards[t].push({ geo: q, c: m, r: s.radius }); }
  }
  return { whole, shards };
}
