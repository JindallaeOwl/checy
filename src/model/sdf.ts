import * as THREE from 'three';
/** 부호 거리 함수로 빚고 듀얼 컨투어링으로 메시를 굽는 도구. 날 선 모서리가 살아 있고 AO가 정점에 구워진다. */
export type SDF = (x: number, y: number, z: number) => number;
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
export const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r = 0) => {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
/** 회전체: prof 는 (반지름, 높이) 꺾은선. 닫힌 다각형으로 보고 부호 거리를 구한다. */
export function lathe(prof: [number, number][]) {
  return (r: number, y: number) => {
    let d = Infinity, inside = false;
    for (let i = 0, j = prof.length - 1; i < prof.length; j = i++) {
      const [ax, ay] = prof[i], [bx, by] = prof[j], ex = bx - ax, ey = by - ay, wx = r - ax, wy = y - ay;
      const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
      if (!(ax === 0 && bx === 0)) d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
      if (ay > y !== by > y && r < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside ? -d : d;
  };
}
export interface Grid { n: number[]; min: number[]; cell: number[]; cells: Int32Array; bits: Uint8Array; P: number[]; T: number[] }
export interface BakeOpts { min: [number, number, number]; max: [number, number, number]; cell: [number, number, number]; aoScale?: number; occluder?: SDF }
export function bake(f: SDF, o: BakeOpts): THREE.BufferGeometry {
  const n = [0, 1, 2].map((i) => Math.ceil((o.max[i] - o.min[i]) / o.cell[i])), [nx, ny, nz] = n;
  const px = (i: number) => o.min[0] + i * o.cell[0], py = (j: number) => o.min[1] + j * o.cell[1], pz = (k: number) => o.min[2] + k * o.cell[2];
  const sx = nx + 1, sy = ny + 1, id = (i: number, j: number, k: number) => i + sx * (j + sy * k);
  const V = new Float32Array(sx * sy * (nz + 1));
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) V[id(i, j, k)] = f(px(i), py(j), pz(k));
  const h = Math.min(...o.cell) * 0.08;
  const grad = (x: number, y: number, z: number): [number, number, number] => {
    const a = f(x + h, y, z) - f(x - h, y, z), b = f(x, y + h, z) - f(x, y - h, z), c = f(x, y, z + h) - f(x, y, z - h), l = Math.hypot(a, b, c) || 1;
    return [a / l, b / l, c / l];
  };
  const cellV = new Map<number, number>(), P: number[] = [];
  const E = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let s = 0; for (let c = 0; c < 8; c++) if (V[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) s++;
    if (s === 0 || s === 8) continue;
    const pts: number[][] = []; let mx = 0, my = 0, mz = 0;
    for (const e of E) {
      const a = V[id(i + e[0], j + e[1], k + e[2])], b = V[id(i + e[3], j + e[4], k + e[5])];
      if (a < 0 === b < 0) continue;
      let lo = 0, hi = 1; const A = [px(i + e[0]), py(j + e[1]), pz(k + e[2])], B = [px(i + e[3]), py(j + e[4]), pz(k + e[5])];
      const at = (t: number) => A.map((q, m) => q + (B[m] - q) * t);
      for (let q = 0; q < 7; q++) { const m = (lo + hi) / 2, w = at(m); if (f(w[0], w[1], w[2]) < 0 === a < 0) lo = m; else hi = m; }
      const w = at((lo + hi) / 2), g = grad(w[0], w[1], w[2]); pts.push([...w, ...g]); mx += w[0]; my += w[1]; mz += w[2];
    }
    const c = pts.length; let x = mx / c, y = my / c, z = mz / c;
    for (let q = 0; q < 14; q++) {
      let fx = 0, fy = 0, fz = 0;
      for (const w of pts) { const d = (w[0] - x) * w[3] + (w[1] - y) * w[4] + (w[2] - z) * w[5]; fx += w[3] * d; fy += w[4] * d; fz += w[5] * d; }
      x += (fx / c) * 1.4; y += (fy / c) * 1.4; z += (fz / c) * 1.4;
    }
    const cl = (v: number, a: number, s2: number) => Math.max(a, Math.min(a + s2, v));
    cellV.set(id(i, j, k), P.length / 3);
    P.push(cl(x, px(i), o.cell[0]), cl(y, py(j), o.cell[1]), cl(z, pz(k), o.cell[2]));
  }
  const T: number[] = [];
  const quad = (a?: number, b?: number, c?: number, d?: number, flip = false) => {
    if (a === undefined || b === undefined || c === undefined || d === undefined) return;
    if (flip) T.push(a, c, b, a, d, c); else T.push(a, b, c, a, c, d);
  };
  const C = (i: number, j: number, k: number) => cellV.get(id(i, j, k));
  for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const a = V[id(i, j, k)] < 0;
    if (i < nx && j && k && a !== V[id(i + 1, j, k)] < 0) quad(C(i, j - 1, k - 1), C(i, j, k - 1), C(i, j, k), C(i, j - 1, k), !a);
    if (j < ny && i && k && a !== V[id(i, j + 1, k)] < 0) quad(C(i - 1, j, k - 1), C(i - 1, j, k), C(i, j, k), C(i, j, k - 1), !a);
    if (k < nz && i && j && a !== V[id(i, j, k + 1)] < 0) quad(C(i - 1, j - 1, k), C(i, j - 1, k), C(i, j, k), C(i - 1, j, k), !a);
  }
  const pos = new Float32Array(T.length * 3), nor = new Float32Array(T.length * 3), ao = new Float32Array(T.length), S = o.aoScale ?? 0.03, occ = o.occluder ?? f;
  const aoCache = new Map<string, number>();
  for (let t = 0; t < T.length; t += 3) {
    const q = [0, 1, 2].map((m) => [P[T[t + m] * 3], P[T[t + m] * 3 + 1], P[T[t + m] * 3 + 2]]);
    const g = [0, 1, 2].map((m) => (q[0][m] + q[1][m] + q[2][m]) / 3);
    for (let m = 0; m < 3; m++) {
      const [x, y, z] = q[m], w = 0.3; // 삼각형 안쪽에서 노멀을 재서 날 선 모서리가 뭉개지지 않게
      const nn = grad(x + (g[0] - x) * w, y + (g[1] - y) * w, z + (g[2] - z) * w), at = t + m;
      pos.set(q[m], at * 3); nor.set(nn, at * 3);
      const key = T[at] + ',' + nn.map((v) => v.toFixed(1)).join();
      let A = aoCache.get(key);
      if (A === undefined) {
        let s = 0; for (const [d, wt] of [[S * 0.25, 0.4], [S * 0.6, 0.35], [S * 1.3, 0.25]]) s += wt * Math.max(0, Math.min(1, 1 - occ(x + nn[0] * d, y + nn[1] * d, z + nn[2] * d) / d));
        aoCache.set(key, (A = Math.max(0, 1 - s * 1.25)));
      }
      ao[at] = A;
    }
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
  // 저장할 때 쓰는 격자 정보: 정점이 놓인 칸과, 그 칸에서 시작하는 세 모서리의 안팎. 이것만으로 삼각형을 되살린다
  const cells = Int32Array.from(cellV.keys()), bits = Uint8Array.from(cells, (q) => { const a = V[q] < 0, i = q % sx; return +a | (i < nx && a !== V[q + 1] < 0 ? 2 : 0) | (a !== V[q + sx] < 0 ? 4 : 0) | (a !== V[q + sx * sy] < 0 ? 8 : 0); });
  G.userData.grid = { n, min: o.min, cell: o.cell, cells, bits, P, T } satisfies Grid;
  return G;
}
