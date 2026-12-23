/** 그림자에만 쓰는 가벼운 메시. 꼭짓점은 그대로 두고 그중 일부만 잇는 삼각형 목록을 만들어서, 보이는 모델도 뼈대도 건드리지 않는다. */
/** 원래 면에서 벗어나도 되는 거리(m). 그림자의 한 점은 탁자에서 2mm, 왕에게서 1.3mm 다 */
export const TOL = 0.0003;
/** 모서리를 접어 가며 줄인다(이차 오차). */
export function lite(P: ArrayLike<number>, X: ArrayLike<number>, tol = TOL): Uint32Array {
  const n = P.length / 3, same = new Map<string, number>(), T = Uint32Array.from(X, (i) => { const k = `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`; if (!same.has(k)) same.set(k, i); return same.get(k)!; }), /* 각진 모서리에서 갈라 둔 꼭짓점은 하나로 본다 */ nt = T.length / 3, live = new Uint8Array(nt).fill(1), gone = new Uint8Array(n), stamp = new Uint32Array(n), at: number[][] = Array.from({ length: n }, () => []), q = new Float64Array(n * 11), lim = tol * tol;
  const nor = (a: number, b: number, c: number, o: number[]) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; o[0] = uy * vz - uz * vy; o[1] = uz * vx - ux * vz; o[2] = ux * vy - uy * vx; const l = Math.hypot(o[0], o[1], o[2]); if (l > 0) { o[0] /= l; o[1] /= l; o[2] /= l; } return l; };
  const plane = (v: number, a: number, b: number, c: number, d: number, w: number) => { const i = v * 11; q[i] += w * a * a; q[i + 1] += w * a * b; q[i + 2] += w * a * c; q[i + 3] += w * a * d; q[i + 4] += w * b * b; q[i + 5] += w * b * c; q[i + 6] += w * b * d; q[i + 7] += w * c * c; q[i + 8] += w * c * d; q[i + 9] += w * d * d; q[i + 10] += w; };
  const N = [0, 0, 0], M = [0, 0, 0], edge = new Map<number, number>();
  for (let t = 0; t < nt; t++) { const [a, b, c] = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]]; if (a === b || b === c || a === c) { live[t] = 0; continue; } const s = nor(a, b, c, N), d = -(N[0] * P[a * 3] + N[1] * P[a * 3 + 1] + N[2] * P[a * 3 + 2]); for (const v of [a, b, c]) { at[v].push(t); plane(v, N[0], N[1], N[2], d, s); } for (const [u, v] of [[a, b], [b, c], [c, a]]) { const k = u < v ? u * n + v : v * n + u; edge.set(k, (edge.get(k) ?? 0) + 1); } }
  const rim = new Uint8Array(n); for (const [k, c] of edge) if (c !== 2) rim[Math.floor(k / n)] = rim[k % n] = 1; // 터진 가장자리는 움직이지 않는다
  /** u 의 면들이 v 로 옮겨 갔을 때 벗어나는 거리의 제곱(면적으로 평균) */
  const cost = (u: number, v: number) => { const i = u * 11, x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; return Math.max(0, q[i] * x * x + 2 * q[i + 1] * x * y + 2 * q[i + 2] * x * z + 2 * q[i + 3] * x + q[i + 4] * y * y + 2 * q[i + 5] * y * z + 2 * q[i + 6] * y + q[i + 7] * z * z + 2 * q[i + 8] * z + q[i + 9]) / (q[i + 10] || 1); };
  // 싼 것부터 꺼내는 더미
  const H: [number, number, number, number][] = [], push = (e: [number, number, number, number]) => { let i = H.length; H.push(e); while (i > 0) { const p = (i - 1) >> 1; if (H[p][0] <= e[0]) break; H[i] = H[p]; i = p; } H[i] = e; }, pop = () => { const top = H[0], e = H.pop()!; if (H.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= e[0]) break; H[i] = H[c]; i = c; } H[i] = e; } return top; };
  const ring = (u: number) => { const s: number[] = []; for (const t of at[u]) if (live[t]) for (let k = 0; k < 3; k++) { const w = T[t * 3 + k]; if (w !== u && !s.includes(w)) s.push(w); } return s; };
  const offer = (u: number) => { if (rim[u]) return; const l: [number, number][] = []; for (const v of ring(u)) { const c = cost(u, v) + 1e-14 * Math.hypot(P[u * 3] - P[v * 3], P[u * 3 + 1] - P[v * 3 + 1], P[u * 3 + 2] - P[v * 3 + 2]); if (c < lim) l.push([c, v]); } l.sort((a, b) => a[0] - b[0]); for (const [c, v] of l) if (fits(u, v)) { push([c, u, v, ++stamp[u]]); return; } };
  /** 면이 뒤집히거나 껍질이 서로 붙으면 안 된다 */
  const fits = (u: number, v: number) => { const ru = ring(u), rv = ring(v); let both = 0; for (const w of ru) if (rv.includes(w)) both++; if (both !== 2) return false; for (const t of at[u]) { if (!live[t]) continue; const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === v || b === v || c === v) continue; if (nor(a, b, c, N) < 1e-14) continue; if (nor(a === u ? v : a, b === u ? v : b, c === u ? v : c, M) < 1e-12 || N[0] * M[0] + N[1] * M[1] + N[2] * M[2] < 0.35) return false; } return true; };
  for (let u = 0; u < n; u++) if (at[u].length) offer(u);
  while (H.length) {
    const [, u, v, own] = pop(); if (gone[u] || stamp[u] !== own) continue; if (gone[v] || !fits(u, v)) { stamp[u]++; offer(u); continue; } // 이웃이 바뀌면 그때마다 다시 고르므로 제 것만 확인하면 된다
    gone[u] = 1; for (const t of at[u]) { if (!live[t]) continue; const i = t * 3; if (T[i] === v || T[i + 1] === v || T[i + 2] === v) { live[t] = 0; continue; } for (let k = 0; k < 3; k++) if (T[i + k] === u) T[i + k] = v; at[v].push(t); }
    for (let k = 0; k < 11; k++) q[v * 11 + k] += q[u * 11 + k]; at[v] = at[v].filter((t) => live[t]); at[u] = []; for (const w of [v, ...ring(v)]) { stamp[w]++; offer(w); }
  }
  const out: number[] = []; for (let t = 0; t < nt; t++) if (live[t]) out.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]); return Uint32Array.from(out);
}
