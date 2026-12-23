import { BASE, bodyDist, colliders, frontZ, solveJoints, type V3 } from './body';
import { ClothBuilder, type Garment } from './cloth';
/** 옷본. 겉옷은 앞뒤판을 꿰맨 T자, 두건은 네모난 천 한 장, 속옷은 허리띠로 조인 통옷. */
export const COAT = { side: 0.262, sleeve: 0.90, arm: 0.29, len: 0.76, cuff: 0.44, neck: 0.082 };
/** 앞섶 가장자리: 목에서 시작해 가슴에서 벌어진다 */
export const edgeU = (v: number) => { const t = Math.min(1, v / 0.17); return COAT.neck + 0.068 * t * t * (3 - 2 * t) + 0.018 * Math.max(0, v - 0.17); };
export const VEIL = { w: 1.36, d: 0.90 };
export const BELTS = [{ y: 0.138, h: 0.020 }, { y: 0.062, h: 0.022 }];
type Fold = { stretch: number; shear: number; bend: number };
/** 격자 천 조각의 봉제: 구조, 전단, 굽힘 제약과 삼각형을 만든다. id(i,j) 가 같은 입자를 돌려주면 그 자리가 솔기다. */
function sew(b: ClothBuilder, g: Garment, nu: number, nv: number, id: (i: number, j: number) => number, rest: (i: number, j: number) => [number, number], f: Fold, flip = false, stiff?: (i: number, j: number) => number) {
  const L = (i: number, j: number, k: number, l: number, s: number) => { const a = rest(i, j), c = rest(k, l), r = Math.hypot(a[0] - c[0], a[1] - c[1]); if (r > 1e-5) b.link(id(i, j), id(k, l), r, s); };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const bk = Math.max(f.bend, stiff?.(i, j) ?? 0);
    if (i < nu) L(i, j, i + 1, j, f.stretch); if (j < nv) L(i, j, i, j + 1, f.stretch);
    if (i < nu && j < nv) { L(i, j, i + 1, j + 1, f.shear); L(i + 1, j, i, j + 1, f.shear); }
    if (i < nu - 1) L(i, j, i + 2, j, bk); if (j < nv - 1) { L(i, j, i, j + 2, bk); g.warp.push([id(i, j), id(i, j + 2)]); }
    if (i < nu && j < nv) { const p = id(i, j), q = id(i + 1, j), r = id(i + 1, j + 1), s = id(i, j + 1), T = (i + j) % 2 ? [p, s, q, q, s, r] : [p, s, r, p, r, q]; if (flip) for (let t = 0; t < 6; t += 3) g.tri.push(T[t], T[t + 2], T[t + 1]); else g.tri.push(...T); }
  }
}
export function buildClothes(h = 0.0125) {
  const b = new ClothBuilder(), cs = colliders(solveJoints(BASE));
  const begin = (name: string): Garment => ({ name, start: b.off.length, count: 0, tri: [], uv: [], warp: [] }), end = (g: Garment) => { g.count = b.off.length - g.start; b.garments.push(g); };
  const onBody = (x: number, y: number, off: number): V3 => [x, y, frontZ(cs, x, y, off)];
  // ================= 속옷(튜닉): 가슴은 심을 넣어 평평, 허리띠 위에서만 천이 남아 처진다
  {
    const g = begin('tunic'), A = 1.75, nu = Math.round(0.60 / h), top = 0.545, bot = -0.16, nv = Math.round(0.80 / h), ids: number[][] = [];
    const yOf = (t: number) => top + (bot - top) * t;
    // 세로로 천이 얼마나 남는지: 가슴 0, 첫 띠 바로 위 20%, 띠 사이 20%
    const slack = (y: number) => 1 + 0.38 * Math.exp(-(((y - 0.218) / 0.045) ** 2)) + 0.18 * Math.exp(-(((y - 0.100) / 0.018) ** 2)) + 0.18 * Math.exp(-(((y + 0.03) / 0.03) ** 2));
    const vv = [0]; for (let j = 1; j <= nv; j++) vv.push(vv[j - 1] + ((top - bot) / nv) * slack(yOf((j - 0.5) / nv)));
    const ring = (a: number, y: number, o: number): V3 => { // 몸 둘레를 각도로 더듬는다
      let r = 0.35; const c = [0, -0.868]; for (let k = 0; k < 40; k++) { const d = bodyDist(cs, c[0] + Math.sin(a) * r, y, c[1] + Math.cos(a) * r, (p) => p === 0) - o; if (Math.abs(d) < 2e-4) break; r -= d * 0.85; } return [Math.sin(a) * r, y, c[1] + Math.cos(a) * r]; };
    const pts: V3[][] = [];
    for (let j = 0; j <= nv; j++) { ids.push([]); pts.push([]); const y = yOf(j / nv);
      for (let i = 0; i <= nu; i++) {
        const a = (i / nu * 2 - 1) * A, belt = BELTS.some((q) => Math.abs(y - q.y) < 0.014), p = ring(a, y, belt ? 0.004 : 0.010), wob = 0.004 * Math.sin(a * 5 + j * 0.9) + 0.003 * Math.sin(a * 11 - j * 0.5);
        if (!belt && y < 0.27) p[2] += 0.006 + wob;
        pts[j].push(p); const id = b.point(p, 0.006, { mask: 1, fric: 0.25 }); if (belt) b.off[id] = 0.003; ids[j].push(id); g.uv.push(p[0], y);
        if (!belt && y > 0.155 && y < 0.275 && Math.abs(a) < 1.2) { // 허리띠 위로 남은 천이 활처럼 겹쳐 처지는 주름
          let f = 0; const X = p[0] / 0.16; [[0.166, 0.014, 0.2], [0.200, 0.022, -0.3], [0.240, 0.022, 0.2]].forEach(([y0, arc, sk], n) => { const q = y - y0 - arc * (1 - X * X) * 0.8 - sk * p[0] * 0.18 + 0.012; f += (q > 0 ? Math.exp(-((q / 0.013) ** 2)) : Math.exp(-((q / 0.0045) ** 2))) * (0.024 - n * 0.005); });
          b.pins.push({ i: id, bind: 0, p: [p[0], y, p[2] + f * Math.min(1, (y - 0.155) / 0.01)], k: 0.10 }); }
        const stiff = Math.abs(p[0]) < 0.072 && y > 0.262 && y < 0.55, yoke = y > 0.33;
        if (belt || j === 0 || i === 0 || i === nu || j === nv) b.pins.push({ i: id, bind: 0, p, k: 0.9 });
        else if (stiff || yoke) b.pins.push({ i: id, bind: 0, p, k: 0.25 });
      } }
    const arc = pts.map((row) => { const s = [0]; for (let i = 1; i <= nu; i++) s.push(s[i - 1] + Math.hypot(row[i][0] - row[i - 1][0], row[i][2] - row[i - 1][2]) * 1.02); const m = s[nu] / 2; return s.map((q) => q - m); });
    sew(b, g, nu, nv, (i, j) => ids[j][i], (i, j) => [arc[Math.min(nv, j)][i], vv[j]], { stretch: 0.95, shear: 0.25, bend: 0.02 }, false, (i, j) => (Math.abs(pts[j][i][0]) < 0.075 && yOf(j / nv) > 0.262 ? 0.6 : 0));
    // 줄마다 둘레가 달라 전단이 과하게 걸리지 않도록 세로 길이는 곧은 실 기준으로 다시 잰다
    end(g);
  }
  // ================= 겉옷
  {
    const g = begin('coat'), C = COAT, nArm = Math.round(C.arm / h), nLen = Math.round(C.len / h), nF = Math.round((C.side - C.neck - 0.03) / h), nB = Math.round((C.side * 2) / h / 2) * 2, nS = Math.round((C.sleeve - C.side) / h);
    const V = (j: number) => (j / nLen) * C.len, vArm = V(nArm), keys = new Map<string, number>();
    const get = (k: string, mk: () => number, uv: [number, number], pan = 0) => { let q = keys.get(k); if (q === undefined) { q = mk(); keys.set(k, q); g.uv.push(...uv); b.panel[q] = pan; } return q; };
    const axisY = 0.446, axisZ = -0.872, topY = 0.560;
    const width = (u: number) => { const t = (u - C.side) / (C.sleeve - C.side); return vArm + (C.cuff - vArm) * Math.pow(Math.max(0, t), 1.5); };
    const sleeveP = (sx: number, u: number, v: number, fr: number): V3 => { const w = width(u), r = w / Math.PI, a = (Math.PI * v) / w; return [sx * u, axisY + 0.012 + r * Math.cos(a), axisZ + fr * r * Math.sin(a)]; };
    const bodyP = (sx: number, u: number, v: number, fr: number): V3 => {
      const e = Math.min(1, u / C.side), rz = 0.165 * Math.sqrt(Math.max(0, 1 - e ** 4)) * Math.sqrt(Math.min(1, v / 0.10)); const S = v <= vArm ? sleeveP(sx, C.side, v, fr) : null, k = e ** 6;
      const p: V3 = [sx * u, topY - 0.02 * e - v, axisZ + fr * (rz + 0.004)]; return S ? [p[0], p[1] + (S[1] - p[1]) * k, p[2] + (S[2] - p[2]) * k] : p; };
    const code = (s: number, fr: number) => (s < 0 ? 1 : 2) * fr;
    const body = (sx: number, fr: number, tag: string, i: number, j: number, u: number) => {
      const seam = j === 0 && u >= C.neck - 1e-6, side = i === 1e3, arm = side && j <= nArm, k = seam ? `T${sx}:${u.toFixed(4)}` : side ? (arm ? (j === nArm ? `P${sx}` : `A${sx}${fr}${j}`) : `D${sx}${j}`) : `${tag}${i}:${j}`;
      return get(k, () => b.point(bodyP(sx, u, V(j), fr), 0.013, { mask: arm || seam ? 1 | (sx < 0 ? 4 : 8) : 1, side: arm && j && j < nArm ? code(sx, fr) : 0 }), [sx * u, V(j)], seam || k[0] === 'D' || k[0] === 'P' ? 0 : fr);
    };
    const F = { stretch: 0.95, shear: 0.22, bend: 0.09 }, shoulder: number[] = []; for (let i = 0; i <= nF; i++) shoulder.push(C.neck + ((C.side - C.neck) * i) / nF);
    for (const sx of [-1, 1]) {
      // 앞판 한 쪽: 앞섶 곡선에서 옆솔기까지
      const U = (i: number, j: number) => { const e = edgeU(V(j)); return e + ((C.side - e) * i) / nF; };
      const id = (i: number, j: number) => body(sx, 1, 'F' + sx, i === nF ? 1e3 : i, j, j === 0 ? shoulder[i] : U(i, j));
      sew(b, g, nF, nLen, id, (i, j) => [j === 0 ? shoulder[i] : U(i, j), V(j)], F, sx < 0, (i) => (i <= 2 ? 0.5 : 0));
      for (let j = 0; j <= nLen; j++) { const v = V(j), y = topY - 0.004 - v; if (y > 0.31) for (const i of [0, 1, 2]) { const u = U(i, j); b.pins.push({ i: id(i, j), bind: 0, p: onBody(sx * u, Math.min(y, 0.548 - (u - C.neck) * 0.25), 0.017), k: y > 0.33 ? 0.35 : 0.1 }); } else if (j % 4 === 0 && y > -0.1) b.pins.push({ i: id(0, j), bind: 0, p: onBody(sx * (edgeU(v) + 0.004), y, 0.022), k: 0.03 }); }
      // 소매 앞판, 뒤판
      for (const fr of [1, -1]) {
        const Us = (i: number) => C.side + ((C.sleeve - C.side) * i) / nS, sid = (i: number, j: number) => {
          if (i === 0) return body(sx, fr, '', 1e3, j, C.side); const u = Us(i), v = (width(u) * j) / nArm, k = j === 0 ? `S${sx}t${i}` : j === nArm ? `S${sx}u${i}` : `S${sx}${fr}${i}:${j}`;
          return get(k, () => b.point(sleeveP(sx, u, v, fr), 0.010, { mask: 1 | (sx < 0 ? 4 : 8), side: j && j < nArm ? code(sx, fr) : 0, st: u - 0.228 }), [sx * u, v], j && j < nArm ? fr : 0); };
        sew(b, g, nS, nArm, sid, (i, j) => [Us(i), (width(Us(i)) * j) / nArm], F, (sx < 0) !== (fr < 0), (i) => (i >= nS - 1 ? 0.3 : 0));
      }
    }
    // 뒤판
    const half = nB / 2, neckN = Math.round(C.neck / h), Ub = (i: number) => { const a = Math.abs(i - half); return a <= neckN ? (C.neck * a) / neckN : shoulder[0] + ((C.side - C.neck) * (a - neckN)) / (half - neckN); };
    const snap = (u: number) => shoulder.reduce((p, q) => (Math.abs(q - u) < Math.abs(p - u) ? q : p));
    const bid = (i: number, j: number) => { const s = i < half ? -1 : 1, a = Math.abs(i - half), u = j === 0 && a >= neckN ? snap(Ub(i)) : Ub(i); return body(s, -1, i === half ? 'Bc' : 'B' + s, a === half ? 1e3 : a, j, u); };
    sew(b, g, nB, nLen, bid, (i, j) => [(i < half ? -1 : 1) * Ub(i), V(j)], F, true);
    for (let i = half - neckN; i <= half + neckN; i++) { const s = i < half ? -1 : 1, u = Ub(i); b.pins.push({ i: bid(i, 0), bind: 0, p: [s * u, 0.565 - u * 0.12, -0.868 - 0.075 * Math.sqrt(Math.max(0, 1 - (u / 0.1) ** 2))], k: 0.6 }); }
    end(g);
  }
  // ================= 두건
  {
    const g = begin('veil'), nu = Math.round(VEIL.w / h / 2) * 2, nv = Math.round(VEIL.d / h), s0 = b.off.length;
    const S = (i: number) => (i / nu - 0.5) * VEIL.w, T = (j: number) => (j / nv) * VEIL.d;
    // 앞자락의 길: 이마 위 → 관자놀이 → 턱 옆 → 가슴
    const path: [number, V3][] = [[0.150, [0.0905, 0.742, -0.790]], [0.24, [0.0945, 0.655, -0.764]], [0.33, [0.0920, 0.565, -0.742]], [0.42, [0.0850, 0.475, -0.722]], [0.52, [0.0810, 0.380, -0.700]], [0.68, [0.0800, 0.235, -0.690]]];
    const front = (s: number): V3 => { const a = Math.abs(s), k = Math.sign(s) || 1; if (a < 0.15) { const q = (a / 0.15) * 1.50; return [k * Math.sin(q) * 0.0895, 0.734 + Math.cos(q) * 0.1125, -0.803 + 0.013 * Math.sin(q)]; }
      let i = 1; while (i < path.length - 1 && a > path[i][0]) i++; const [a0, p] = path[i - 1], [a1, q] = path[i], t = (a - a0) / (a1 - a0); return [k * (p[0] + (q[0] - p[0]) * t), p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; };
    // 옷을 입히는 손: 옆자락을 어깨 위로 펼쳐 얹었다가 놓는다(굽는 동안에만 작동).
    // s 는 정수리에서 내려온 길이, 세 곡선은 각각 앞자락 / 어깨 위 / 어깨 뒤에서 천이 지나갈 자리
    const side: [number, V3][] = [[0.15, [0.100, 0.72, -0.850]], [0.24, [0.112, 0.64, -0.852]], [0.33, [0.128, 0.575, -0.850]], [0.43, [0.200, 0.545, -0.848]], [0.53, [0.285, 0.490, -0.842]], [0.68, [0.325, 0.360, -0.825]]];
    const rear: [number, V3][] = [[0.15, [0.085, 0.66, -0.955]], [0.33, [0.125, 0.555, -0.965]], [0.53, [0.260, 0.485, -0.965]], [0.68, [0.305, 0.350, -0.955]]];
    const on = (P: [number, V3][], a: number): V3 => { let i = 1; while (i < P.length - 1 && a > P[i][0]) i++; const [a0, p] = P[i - 1], [a1, q] = P[i], t = Math.max(0, (a - a0) / (a1 - a0)); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; };
    const cape = (s: number, t: number, id: number) => {
      const a = Math.abs(s), k = Math.sign(s); if (a < 0.17 || t < 0.05 || t > 0.52) return;
      const A = on(path, a), B = on(side, a), C = on(rear, a), u = t < 0.29 ? t / 0.29 : 1 + (t - 0.29) / 0.23;
      const m = (c: number) => (u < 1 ? A[c] + (B[c] - A[c]) * u : B[c] + (C[c] - B[c]) * (u - 1)); const x = m(0); let y = m(1), z = m(2);
      for (let n = 0; n < 40 && bodyDist(cs, x, y, z, (p) => p !== 1) < 0.030; n++) { y += 0.003; z += u < 1 ? 0.004 * (1 - u) : 0; }
      // 주름의 씨앗: 앞자락과 어깨 천 사이의 깊은 골, 목에서 어깨로 퍼지는 물결. 놓아주면 물리가 자연스럽게 다듬는다
      const low = Math.min(1, Math.max(0, (a - 0.26) / 0.14)), dir = Math.min(1, u); const ph = s > 0 ? 0.8 : 0, wave = Math.sin((t - 0.02) * 52 + ph + a * 3) * 0.020 * low * Math.min(1, (t - 0.05) / 0.08);
      z -= 0.034 * low * Math.exp(-(((t - 0.105) / 0.022) ** 2)); z += wave * (1 - dir * 0.6) + 0.012 * low * Math.exp(-(((t - 0.165) / 0.03) ** 2)); y += wave * dir;
      b.guides.push({ i: id, bind: 0, p: [k * x, y, z], k: 0.06 }); };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = S(i), t = T(j), id = b.point([s, 0.885 + 0.004 * Math.sin(i * 0.7) - Math.max(0, t - 0.185), -0.80 - Math.min(t, 0.185) + 0.003 * Math.sin(j * 0.8)], Math.hypot(s, Math.max(0, t - 0.2)) < 0.22 ? 0.004 : 0.016, { mask: 15, fric: 0.5, m: 0.6 }); g.uv.push(s, t);
      if (Math.abs(s) < 0.15 && t < 0.03) { const p = front(s); b.pins.push({ i: id, bind: 1, p: [p[0], p[1] + t * 0.15, p[2] - t], k: 0.5 }); }
      else if (Math.abs(s) < 0.10 && t < 0.10) b.pins.push({ i: id, bind: 1, p: [front(s)[0], front(s)[1] + 0.004, front(s)[2] - t], k: 0.1 });
      else if (t < 0.012 && Math.abs(s) >= 0.15) { const p = front(s); b.pins.push({ i: id, bind: Math.abs(s) < 0.30 ? 1 : 0, p, k: 0.10 }); }
      cape(s, t, id);
    }
    sew(b, g, nu, nv, (i, j) => s0 + j * (nu + 1) + i, (i, j) => [S(i), T(j)], { stretch: 0.95, shear: 0.18, bend: 0.045 }, true, (i, j) => (j <= 1 || i <= 1 || i >= nu - 1 ? 0.12 : 0));
    end(g);
  }
  return b;
}
