import { BASE, bodyDist, colliders, FORE, hit, lerpPose, type Col, solveJoints, type Pose, type V3 } from './body';
import { Cloth, hypot3 } from './cloth';
import { buildClothes } from './garments';
import { armFrames, setPins } from './drape';
import { skin, skinMats, skinWeights } from './skin';
/** 게임 중 천. 성긴 천을 실제로 풀고, 그 움직임을 구워 둔 고운 주름에 얹는다. */
export interface KingData { pos: Int16Array; uv: Int16Array; panel: Uint8Array; tri: Uint16Array; warp: Uint16Array }
export class LiveCloth {
  readonly c: Cloth; private c0?: Float32Array; private hold = new Float32Array(0); private wc: Float32Array; private wf: Float32Array; private now: Float32Array; private was: Float32Array; private fine: Float32Array; private rest: Float32Array; private wi: Uint16Array; private ww: Float32Array; readonly n: number;
  constructor(private d: KingData, h = 0.031) {
    const n = (this.n = d.pos.length / 3), rest = (this.rest = Float32Array.from(d.pos, (q) => q / 25000)), B = buildClothes(h), c = (this.c = new Cloth(B)), K = 4;
    const cu = c.garments.flatMap((g) => g.uv), cp = new Uint8Array(c.n); c.garments.forEach((g, k) => { for (let i = g.start; i < g.start + g.count; i++) cp[i] = k * 4 + (k === 1 ? (B.panel[i] ?? 0) + 1 : 0); });
    const ok = (a: number, b: number) => a >> 2 === b >> 2 && (a >> 2 !== 1 || (a & 3) === 1 || (b & 3) === 1 || a === b);
    const rank = (U: (i: number) => number, N: number) => { const o = Uint32Array.from({ length: N }, (_, i) => i), k = Float64Array.from({ length: N }, (_, i) => U(i)); o.sort((a, b) => k[a] - k[b]); return { o, k: Float64Array.from(o, (i) => k[i]) }; };
    // u 로 줄 세워 두고 양옆으로 넓혀 가며 찾는다. 거리가 같으면 번호가 앞선 점
    const near = (u: number, v: number, p: number, R: { o: Uint32Array; k: Float64Array }, V: (i: number) => number, P: Uint8Array, k: number) => { const id: number[] = [], ds: number[] = [], { o, k: K } = R, N = o.length; let a = 0, b = N; while (a < b) { const m = (a + b) >> 1; if (K[m] < u) a = m + 1; else b = m; } let l = a - 1, r = a;
      while (l >= 0 || r < N) { const dl = l >= 0 ? u - K[l] : Infinity, dr = r < N ? K[r] - u : Infinity, du = Math.min(dl, dr); if (ds.length === k && du * du > ds[k - 1]) break; const i = dl < dr ? o[l--] : o[r++]; if (!ok(p, P[i])) continue; const e = du ** 2 + (V(i) - v) ** 2; let j = ds.length; while (j && (ds[j - 1] > e || (ds[j - 1] === e && id[j - 1] > i))) j--; if (j < k) { ds.splice(j, 0, e); id.splice(j, 0, i); if (ds.length > k) { ds.pop(); id.pop(); } } } const w = ds.map((q) => 1 / (q + 1e-6)), s = w.reduce((a, b) => a + b, 0); return { id, w: w.map((q) => q / s) }; };
    const fu = (i: number) => d.uv[i * 2] / 30000, fv = (i: number) => d.uv[i * 2 + 1] / 30000;
    const RF = rank(fu, n), RC = rank((j) => cu[j * 2], c.n); for (let i = 0; i < c.n; i++) { const q = near(cu[i * 2], cu[i * 2 + 1], cp[i], RF, fv, d.panel, 3); for (let k = 0; k < 3; k++) { let s = 0; q.id.forEach((j, m) => (s += rest[j * 3 + k] * q.w[m])); c.x[i * 3 + k] = s; } }
    this.wi = new Uint16Array(n * K); this.ww = new Float32Array(n * K);
    for (let i = 0; i < n; i++) { const q = near(fu(i), fv(i), d.panel[i], RC, (j) => cu[j * 2 + 1], cp, K); q.id.forEach((j, m) => { this.wi[i * K + m] = j; this.ww[i * K + m] = q.w[m]; }); }
    this.wc = new Float32Array(c.n * 6); this.wf = new Float32Array(n * 6); this.now = c.x.slice(); this.was = c.x.slice(); this.fine = rest.slice(); c.over = true;
    for (let i = 0; i < n; i++) this.wf.set(skinWeights(d.panel[i] >> 2, fu(i), fv(i), [rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]]), i * 6);
    for (let i = 0; i < c.n; i++) this.wc.set(skinWeights(cp[i] >> 2, cu[i * 2], cu[i * 2 + 1], [c.x[i * 3], c.x[i * 3 + 1], c.x[i * 3 + 2]]), i * 6);
    // 구워 둔 모양이 곧 평형이 되도록 길이, 고정점, 접촉 여유를 거기에 맞춘다
    const x = c.x; for (let k = 0; k < c.cr.length; k++) { const a = c.ci[k * 2] * 3, b = c.ci[k * 2 + 1] * 3; c.cr[k] = Math.max(1e-4, Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2])); }
    c.pins = c.pins.map((p) => ({ ...p, p: [x[p.i * 3], x[p.i * 3 + 1], x[p.i * 3 + 2]] as V3, k: Math.max(p.k, 0.05) })); c.h = 1 / 120; c.st.fill(-1); c.damp = 0.97;
    const cs = colliders(solveJoints(BASE)); for (let i = 0; i < c.n; i++) c.off[i] = Math.min(c.off[i], bodyDist(cs, x[i * 3], x[i * 3 + 1], x[i * 3 + 2], (p) => !!(c.mask[i] & (1 << p))));
    for (let k = 0; k < 90; k++) this.step(BASE);
    // 충돌과 봉제가 서로 밀어 쉬지 못하고 떠는 점을 찾아, 평균 자리에 더 세게 붙든다
    const M = 60, sum = new Float32Array(c.n * 3), path = new Float32Array(c.n), o = c.x.slice(); for (let k = 0; k < M; k++) { this.step(BASE); for (let i = 0; i < c.n; i++) { const a = i * 3; path[i] += Math.hypot(c.x[a] - o[a], c.x[a + 1] - o[a + 1], c.x[a + 2] - o[a + 2]) / M; for (let q = 0; q < 3; q++) sum[a + q] += c.x[a + q] / M; } o.set(c.x); }
    this.hold = path.map((p) => { const t = Math.max(0, Math.min(1, (p - 0.00025) / 0.0009)); return t * t * (3 - 2 * t) * 0.75; });
    for (let it = 0; it < 1; it++) { const h2 = this.hold.slice(); for (let k = 0; k < c.cr.length; k++) { const i = c.ci[k * 2], j = c.ci[k * 2 + 1]; h2[i] = Math.max(h2[i], this.hold[j] * 0.5); h2[j] = Math.max(h2[j], this.hold[i] * 0.5); } this.hold = h2; }
    const stiff = c.ck.reduce((a, b) => Math.max(a, b), 0) * 0.9, L: number[] = []; for (let k = 0; k < c.cr.length; k++) if (c.ck[k] >= stiff) { const i = c.ci[k * 2], j = c.ci[k * 2 + 1], r = Math.hypot(cu[i * 2] - cu[j * 2], cu[i * 2 + 1] - cu[j * 2 + 1]); L.push(i, j, 1.45 * Math.max(0.006, c.cr[k], r < 0.06 ? r : 0)); } this.lim = new Float32Array(L);
    c.x.set(sum); c.v.fill(0); this.c0 = sum; this.now.set(sum); this.was.set(sum);
  }
  step(p: Pose) { const j = solveJoints(p);
    if (this.c0) { // 몸이 움직인 만큼 옷도 함께 실어 나른다. 나머지 8%가 관성으로 뒤처져 펄럭인다
      const t = this.was; this.was = this.now; this.now = t; skin((this.mats = skinMats(j)), this.wc, this.c0, this.now); const x = this.c.x, a = this.now, b = this.was; for (let i = 0; i < x.length; i++) x[i] += (a[i] - b[i]) * 0.92; }
    setPins(this.c, j); this.c.step(colliders(j), armFrames(j)); if (this.c0) { const x = this.c.x, r = this.now, m = this.memory + 0.010 * Math.min(1, Math.max(...[0, 1].map((s) => Math.hypot(p.hand[s][0] - BASE.hand[s][0], p.hand[s][1] - BASE.hand[s][1], p.hand[s][2] - BASE.hand[s][2]))) / 0.35); const up = [0, 1].map((s) => { const t = Math.max(0, Math.min(1, ((j.wr[s][1] - j.el[s][1]) / FORE - 0.15) / 0.55)); return 0.96 * t * t * (3 - 2 * t); }); // 팔을 세우면 소매는 구운 주름을 잊고 제 무게로 늘어진다
      for (let i = 0; i < this.c.n; i++) { const w = this.wc, k = (m + this.hold[i]) * (1 - Math.min(1, 1.6 * w[i * 6 + 3]) * up[0]) * (1 - Math.min(1, 1.6 * w[i * 6 + 5]) * up[1]); for (let q = i * 3; q < i * 3 + 3; q++) x[q] += (r[q] - x[q]) * k; } } }
  /** 게임의 한 걸음(1/24초) */
  tick(a: Pose, b: Pose, t: number, w: number, calm: number, out: ArrayBuffer) { const n = this.n, g = 1 - calm; this.c.wind = [(-0.25 - 2.6 * w) * (1 + 0.6 * Math.sin(t * 0.9)) * g, 0.1 * g, 0.25 * Math.sin(t * 0.7) * g]; for (let k = 1; k <= 5; k++) this.step(lerpPose(a, b, k / 5)); this.limit(); this.arms = colliders(solveJoints(b)).filter((q) => q.part > 1); this.write(new Float32Array(out, 0, n * 3), new Float32Array(out, n * 12, n * 3), new Float32Array(out, n * 24, n * 3)); }
  /** 실이 옷본보다 1.45배 넘게 늘어나면 당겨 온다. 빠르게 뻗을 때 천이 뾰족하게 튀는 것을 막는다 */
  private limit() { const { x, w } = this.c, L = this.lim, m = L.length / 3; for (let it = 0; it < 6; it++) for (let e = 0; e < m; e++) { const q = (it & 1 ? m - 1 - e : e) * 3, i = L[q], j = L[q + 1], s = w[i] + w[j]; if (!s) continue; const a = i * 3, b = j * 3, dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l <= L[q + 2]) continue; const f = (l - L[q + 2]) / (l * s), fi = f * w[i], fj = f * w[j]; x[a] -= dx * fi; x[a + 1] -= dy * fi; x[a + 2] -= dz * fi; x[b] += dx * fj; x[b + 1] += dy * fj; x[b + 2] += dz * fj; } }
  private lim = new Float32Array(0); private arms: Col[] = [];
  private mats = skinMats(solveJoints(BASE));
  /** 비단의 형태 기억: 기본 자세에서 돌풍이 지나가면 가라앉은 주름으로 천천히 돌아온다 */ memory = 0.0015;
  /** 고운 천의 위치, 노멀, 세로실 방향을 채운다 */
  write(P: Float32Array, N: Float32Array, W: Float32Array) {
    const { n, wi, ww } = this, c0 = this.now, x = this.c.x, T = this.d.tri, w2 = this.d.warp, rest = this.fine; skin(this.mats, this.wf, this.rest, rest);
    for (let i = 0; i < n; i++) { let a = 0, b = 0, c = 0; for (let k = i * 4; k < i * 4 + 4; k++) { const j = wi[k] * 3, w = ww[k]; a += (x[j] - c0[j]) * w; b += (x[j + 1] - c0[j + 1]) * w; c += (x[j + 2] - c0[j + 2]) * w; } P[i * 3] = rest[i * 3] + a; P[i * 3 + 1] = rest[i * 3 + 1] + b; P[i * 3 + 2] = rest[i * 3 + 2] + c; }
    // 마지막 안전장치: 아주 빠른 동작에서도 팔 안으로 들어간 점은 팔 겉으로 밀어낸다
    if (this.arms.length) for (let i = 0; i < n; i++) { const u = this.d.uv[i * 2]; if (this.d.panel[i] >> 2 !== 1 || Math.abs(u) < 9000) continue; const s = u < 0 ? 2 : 3; for (const q of this.arms) { if (q.part !== s) continue; const h = hit(q, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), e = -0.010 - h[0]; if (e > 0) { P[i * 3] += h[1] * e; P[i * 3 + 1] += h[2] * e; P[i * 3 + 2] += h[3] * e; } } }
    meshNormals(P, N, T); for (let i = 0; i < n; i++) { const a = w2[i * 2] * 3, b = w2[i * 2 + 1] * 3; W[i * 3] = P[b] - P[a]; W[i * 3 + 1] = P[b + 1] - P[a + 1]; W[i * 3 + 2] = P[b + 2] - P[a + 2]; }
  }
}
export function meshNormals(x: Float32Array, N: Float32Array, T: Uint16Array) {
  N.fill(0); for (let t = 0; t < T.length; t += 3) { const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz; }
  for (let i = 0; i < N.length; i += 3) { const l = hypot3(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
}
/** 기본 자세의 생기: 숨, 아주 느린 고개 */
export function idlePose(t: number): Pose { const b = Math.sin(t * 1.05) * 0.5 + 0.5; return { ...BASE, breath: b * b * (3 - 2 * b), headPitch: BASE.headPitch + 0.010 * Math.sin(t * 0.52), headYaw: 0.016 * Math.sin(t * 0.31 + 1), headRoll: 0.006 * Math.sin(t * 0.23), lean: 0.004 * Math.sin(t * 0.4) }; }
