import { BASE, bodyDist, colliders, FORE, hit, type Joints, lerpPose, type Col, solveJoints, type Pose, type V3 } from './body';
import { Cloth, hypot3 } from './cloth';
import { buildClothes } from './garments';
import { armFrames, setPins } from './drape';
import { skin, skinMats, skinWeights } from './skin';
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 풀린 소매가 팔보다 늦게 따라오는 몫, 팔에 붙은 자리에서 자유로이 벗어나는 거리(m) */
const LAG = 0.10, FAR = 0.09, SMOOTH = 7, /** 팔에 닿아 걸쳐진 천이 팔에 얹혀 있는 힘. 없으면 팔을 들 때 소매가 통째로 벗겨진다 */ REST_ON = 0.12, /** 두건을 머리와 어깨에 붙잡는 힘 */ FIRM = 0.15;
/** 게임 중 천. 성긴 천을 실제로 풀고, 그 움직임을 구워 둔 고운 주름에 얹는다. */
export interface KingData { pos: Int16Array; uv: Int16Array; panel: Uint8Array; tri: Uint16Array; warp: Uint16Array }
/** 구운 모양에서 기본 자세에는 팔에 가려 보이지 않는 두 곳만 다듬는다. 팔을 벌리면 등 뒤의 두건 뒷자락이 몸통 옆으로 커튼처럼 삐져나오고, 겉옷 앞섶은 가는 띠로 몰려 보인다 */
export function tuck(P: Float32Array, uv: Int16Array, panel: Uint8Array) {
  for (let i = 0; i < panel.length; i++) { const q = i * 3, g = panel[i] >> 2, y = P[q + 1];
    if (g === 2 && P[q + 2] < -0.86) { const k = ss(0.44, 0.27, y); P[q] *= 1 - 0.72 * k; P[q + 2] += (-1.026 - P[q + 2]) * k; } // 뒷자락은 등 뒤로 모아 등받이 앞에 늘어뜨린다
    else if (g === 1 && Math.abs(uv[i * 2]) < 7900) P[q] += Math.sign(P[q]) * 0.034 * ss(0.165, 0.215, Math.abs(P[q])) * ss(0.36, 0.22, y) * ss(-0.08, 0.03, y); } // 앞섶과 옆솔기는 옆구리를 덮게 넓힌다
  return P; }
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
    // 두건은 머리와 어깨 위에서 붙잡고, 끝단으로 갈수록 풀어 준다
    this.crown = new Float32Array(c.n); for (let i = 0; i < c.n; i++) if (cp[i] >> 2 === 2) this.crown[i] = FIRM * ss(0.03, 0.30, 0.68 - Math.abs(cu[i * 2]));
    this.top = new Float32Array(c.n); for (let i = 0; i < c.n; i++) if (cp[i] >> 2 === 1) this.top[i] = 1 - ss(0.014, 0.040, bodyDist(cs, sum[i * 3], sum[i * 3 + 1], sum[i * 3 + 2], (q) => q === (cu[i * 2] < 0 ? 2 : 3)));
    this.prev = new Float32Array(c.n * 3); this.old = new Float32Array(c.n * 3); this.buzz = new Float32Array(c.n); this.grip = new Float32Array(c.n); this.own = new Float32Array(c.n * 3); this.sleeve = new Float32Array(c.n * 2); for (let i = 0; i < c.n; i++) if (cp[i] >> 2 === 1) for (const s of [0, 1]) this.sleeve[i * 2 + s] = Math.min(1, 1.4 * (this.wc[i * 6 + 2 + s * 2] * 0.5 + this.wc[i * 6 + 3 + s * 2])) * ss(0.24, 0.40, Math.abs(cu[i * 2]));
    { const nb: Set<number>[] = Array.from({ length: n }, () => new Set<number>()), T = d.tri, edge = new Map<number, number>(); for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e], b = T[t + ((e + 1) % 3)], k = Math.min(a, b) * 65536 + Math.max(a, b); nb[a].add(b); nb[b].add(a); edge.set(k, (edge.get(k) ?? 0) + 1); }
      const rim = new Set<number>(), hem = new Map<number, number[]>(); for (const [k, c] of edge) if (c === 1) { const a = Math.floor(k / 65536), b = k % 65536; rim.add(a).add(b); (hem.get(a) ?? hem.set(a, []).get(a)!).push(b); (hem.get(b) ?? hem.set(b, []).get(b)!).push(a); } // 소맷부리는 부리를 따라서만 펴서 오그라들지 않게 한다
      const I: number[] = [], G: number[] = [], N: number[] = [], O = [0]; for (let i = 0; i < n; i++) { if (d.panel[i] >> 2 !== 1) continue; const g = [0, 1].map((s) => Math.min(1, 1.4 * (this.wf[i * 6 + 2 + s * 2] * 0.5 + this.wf[i * 6 + 3 + s * 2])) * ss(0.24, 0.40, Math.abs(fu(i)))); if (g[0] + g[1] < 0.01) continue; I.push(i); G.push(...g); N.push(...(rim.has(i) ? hem.get(i)! : nb[i])); O.push(N.length); }
      this.flowI = Uint32Array.from(I); this.flowW = Float32Array.from(G); this.flowN = Uint32Array.from(N); this.flowO = Uint32Array.from(O); this.flowT = new Float32Array(I.length * 3); }
    this.gap = new Float32Array(n); const veil: number[] = []; for (let i = 0; i < n; i++) if (d.panel[i] >> 2 === 2 && !(rest[i * 3 + 2] < -0.86 && rest[i * 3 + 1] < 0.45)) veil.push(i), this.gap[i] = Math.min(0.005, bodyDist(cs, rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]));
    for (let i = 0; i < n; i++) if (d.panel[i] >> 2 === 2 && rest[i * 3 + 2] < -0.86) { const z = 1 - 0.85 * ss(0.44, 0.27, rest[i * 3 + 1]); for (let k = i * K; k < i * K + K; k++) this.ww[k] *= z; } // 등 뒤로 모은 자락은 조금만 흔들린다
    this.veil = Uint32Array.from(veil); tuck(rest, d.uv, d.panel);
    for (let i = 0; i < n; i++) if (d.panel[i] >> 2 === 2 && rest[i * 3 + 2] < -0.86 && rest[i * 3 + 1] < 0.44) this.wf.set(skinWeights(2, fu(i), fv(i), [rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]]), i * 6); // 등 뒤로 모은 자락은 팔이 아니라 몸통을 따른다
    c.x.set(sum); c.v.fill(0); this.c0 = sum; this.now.set(sum); this.was.set(sum);
  }
  step(p: Pose) { const j = solveJoints(p);
    if (this.c0) { // 몸이 움직인 만큼 옷도 함께 실어 나른다. 나머지 8%가 관성으로 뒤처져 펄럭인다
      const t = this.was; this.was = this.now; this.now = t; skin((this.mats = skinMats(j)), this.wc, this.c0, this.now); const x = this.c.x, a = this.now, b = this.was, S = this.sleeve; this.feel(p); const [f0, f1] = this.free;
      for (let i = 0; i < this.c.n; i++) { const k = 0.92 - LAG * (S[i * 2] * f0 + S[i * 2 + 1] * f1); for (let q = i * 3; q < i * 3 + 3; q++) x[q] += (a[q] - b[q]) * k; } }
    setPins(this.c, j); this.c.step(colliders(j), armFrames(j)); if (this.c0) { const x = this.c.x, r = this.now, m = this.memory + 0.010 * Math.min(1, Math.max(...[0, 1].map((s) => Math.hypot(p.hand[s][0] - BASE.hand[s][0], p.hand[s][1] - BASE.hand[s][1], p.hand[s][2] - BASE.hand[s][2]))) / 0.35); const up = [0, 1].map((s) => { const t = Math.max(0, Math.min(1, ((j.wr[s][1] - j.el[s][1]) / FORE - 0.15) / 0.55)); return 0.96 * t * t * (3 - 2 * t); }); // 팔을 세우면 소매는 구운 주름을 잊고 제 무게로 늘어진다
      const S = this.sleeve, { own, prev, old, buzz, grip } = this, [f0, f1] = this.free, [s0, s1] = this.still, [h0, h1] = this.home;
      for (let i = 0; i < this.c.n; i++) { const w = this.wc, a = S[i * 2], b = S[i * 2 + 1], open = (1 - Math.min(1, 1.6 * w[i * 6 + 3]) * up[0]) * (1 - Math.min(1, 1.6 * w[i * 6 + 5]) * up[1]), tie = 1 - (a * f0 + b * f1), k = (m + this.hold[i] * tie * tie * tie) * open + (REST_ON * this.top[i] + (0.03 + 2 * tie * tie) * (a * h0 * s0 + b * h1 * s1)) * (1 - tie) + this.crown[i]; /* 돌아올 때는 이웃 천에 걸린 점까지 원래 주름 자리로 데려온 뒤 놓는다 */ for (let q = i * 3; q < i * 3 + 3; q++) x[q] += (r[q] - x[q]) * Math.min(1, k);
        if (a + b < 0.01) continue;
        // 풀린 소매: 스스로 가라앉은 자리(own)를 천천히 익혀 두고, 팔이 멈춰 있으면 떨리는 점만 거기에 붙든다. 지나치게 날리면 부드럽게 붙잡는다
        const q = i * 3, rest = (a * s0 * s0 + b * s1 * s1) / (a + b), dx = x[q] - r[q] - 2 * prev[q] + old[q], dy = x[q + 1] - r[q + 1] - 2 * prev[q + 1] + old[q + 1], dz = x[q + 2] - r[q + 2] - 2 * prev[q + 2] + old[q + 2]; buzz[i] += (Math.sqrt(dx * dx + dy * dy + dz * dz) - buzz[i]) * 0.03; if (rest > 0.8 && buzz[i] > 0.0005) grip[i] = Math.min(0.8, grip[i] + 0.004); else if (rest < 0.5) grip[i] *= 0.9;
        const g = Math.max(Math.min(0.85, this.hold[i] + 0.35) * (1 - tie), grip[i]) * rest; let l = 0; for (let e = 0; e < 3; e++) { const d = x[q + e] - r[q + e]; own[q + e] += (d - own[q + e]) * 0.02; x[q + e] += (own[q + e] - d) * g; l += (x[q + e] - r[q + e]) ** 2; }
        for (let e = 0; e < 3; e++) { old[q + e] = prev[q + e]; prev[q + e] = x[q + e] - r[q + e]; } l = Math.sqrt(l); if (l > FAR && tie < 0.999) { const z = (1 - (FAR + FAR * (1 - Math.exp((FAR - l) / FAR))) / l) * open; for (let e = 0; e < 3; e++) x[q + e] += (r[q + e] - x[q + e]) * z; } } } }
  /** 몸을 따라 옮겨진 자리에서 천이 벗어난 만큼만 거른다. 방향이 계속 뒤집히는 떨림은 평균 속도가 0 에 가까워 눌리고, 한쪽으로 흐르는 움직임은 그대로 지나간다 */
  private seen: Float32Array | null = null; private raw = new Float32Array(0); private vel = new Float32Array(0);
  private steady(P: Float32Array, at: Float32Array) {
    const m = P.length; if (!this.seen) { this.seen = new Float32Array(m); this.raw = new Float32Array(m); this.vel = new Float32Array(m); for (let q = 0; q < m; q++) this.seen[q] = this.raw[q] = P[q] - at[q]; return; }
    const { seen: S, raw: R, vel: V } = this; for (let q = 0; q < m; q += 3) { const a = P[q] - at[q], b = P[q + 1] - at[q + 1], c = P[q + 2] - at[q + 2], u = (V[q] += (a - R[q] - V[q]) * 0.3), v = (V[q + 1] += (b - R[q + 1] - V[q + 1]) * 0.3), w = (V[q + 2] += (c - R[q + 2] - V[q + 2]) * 0.3); R[q] = a; R[q + 1] = b; R[q + 2] = c;
      const k = Math.min(1, 0.12 + Math.sqrt(u * u + v * v + w * w) * 80); P[q] = at[q] + (S[q] += (a - S[q]) * k); P[q + 1] = at[q + 1] + (S[q + 1] += (b - S[q + 1]) * k); P[q + 2] = at[q + 2] + (S[q + 2] += (c - S[q + 2]) * k); } }
  /** 풀린 소매는 성긴 천의 각을 고운 천 위에서 펴고, 기본 자세에 맞춰 구운 잔주름은 덜어 낸다. 그래야 비단처럼 흐른다 */
  private flowI = new Uint32Array(0); private flowW = new Float32Array(0); private flowN = new Uint32Array(0); private flowO = new Uint32Array(0); private flowT = new Float32Array(0);
  private flow(P: Float32Array) {
    const { flowI: I, flowW: G, flowN: N, flowO: O, flowT: T } = this, [f0, f1] = this.free, m = I.length; for (let it = 0; it < SMOOTH; it++) {
      for (let u = 0; u < m; u++) { const k = Math.min(1, G[u * 2] * f0 + G[u * 2 + 1] * f1), q = I[u] * 3; if (k < 0.01) { T[u * 3] = P[q]; T[u * 3 + 1] = P[q + 1]; T[u * 3 + 2] = P[q + 2]; continue; } let a = 0, b = 0, c = 0; const s = O[u], e = O[u + 1]; for (let v = s; v < e; v++) { const j = N[v] * 3; a += P[j]; b += P[j + 1]; c += P[j + 2]; } const w = (0.6 * k) / (e - s), z = 1 - 0.6 * k; T[u * 3] = P[q] * z + a * w; T[u * 3 + 1] = P[q + 1] * z + b * w; T[u * 3 + 2] = P[q + 2] * z + c * w; }
      for (let u = 0; u < m; u++) { const q = I[u] * 3; P[q] = T[u * 3]; P[q + 1] = T[u * 3 + 1]; P[q + 2] = T[u * 3 + 2]; } } }
  /** 팔꿈치 안쪽에 뿔처럼 솟은 접힌 꼭대기를 편다 */
  private iron(P: Float32Array) { const { flowI: I, flowN: N, flowO: O, flowT: T, pinch: Z } = this, m = I.length; for (let it = 0; it < 14; it++) { for (let u = 0; u < m; u++) { const k = 0.6 * Z[u]; if (k < 0.01) continue; let a = 0, b = 0, c = 0; const s = O[u], e = O[u + 1], q = I[u] * 3; for (let v = s; v < e; v++) { const j = N[v] * 3; a += P[j]; b += P[j + 1]; c += P[j + 2]; } const w = k / (e - s), z = 1 - k; T[u * 3] = P[q] * z + a * w; T[u * 3 + 1] = P[q + 1] * z + b * w; T[u * 3 + 2] = P[q + 2] * z + c * w; } for (let u = 0; u < m; u++) { if (0.6 * Z[u] < 0.01) continue; const q = I[u] * 3; P[q] = T[u * 3]; P[q + 1] = T[u * 3 + 1]; P[q + 2] = T[u * 3 + 2]; } } }
  /** 굽힌 팔꿈치 안쪽. 위팔의 천과 팔뚝의 천이 서로 뚫고 지나가지 않게 굽힌 각의 한가운데 면으로 가른다. 뒤판까지 건드리면 겨드랑이에 구멍이 나므로 앞판만 옮긴다 */
  private joints: Joints = solveJoints(BASE); private crease = [0.56, 0.56]; /** 팔꿈치 안쪽의 접힌 자리 0..1 */ private pinch = new Float32Array(0);
  crook(P: Float32Array) { if (!this.pinch.length) this.pinch = new Float32Array(this.flowI.length); this.pinch.fill(0);
    const { flowI: I, flowW: G } = this, uv = this.d.uv, pan = this.d.panel; for (const s of [0, 1]) { const f = this.free[s]; if (f < 0.01) continue; const A = this.joints.sh[s], E = this.joints.el[s], C = this.joints.wr[s], la = Math.hypot(E[0] - A[0], E[1] - A[1], E[2] - A[2]), lb = Math.hypot(C[0] - E[0], C[1] - E[1], C[2] - E[2]);
      const a = [0, 1, 2].map((k) => (E[k] - A[k]) / la), b = [0, 1, 2].map((k) => (C[k] - E[k]) / lb), cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], bend = f * ss(0.90, 0.45, cos), ln = Math.sqrt(2 + 2 * cos) || 1, li = Math.sqrt(2 - 2 * cos) || 1, n = [0, 1, 2].map((k) => (a[k] + b[k]) / ln), o = [0, 1, 2].map((k) => (b[k] - a[k]) / li); if (bend < 0.01) continue; let su = 0, sw = 0; const mid = this.crease[s];
      for (let k = 0; k < I.length; k++) { const g = G[k * 2 + s]; if (g < 0.05 || pan[I[k]] === 4) continue; const q = I[k] * 3, u = Math.abs(uv[I[k] * 2]) / 30000; const x = P[q] - E[0], y = P[q + 1] - E[1], z = P[q + 2] - E[2];
        const inn = x * o[0] + y * o[1] + z * o[2], d = x * n[0] + y * n[1] + z * n[2], h = Math.sqrt(x * x + y * y + z * z), near = ss(0.015, 0.045, inn) * ss(0.22, 0.12, h); if (near < 0.01) continue; this.pinch[k] = near * bend * g; { const w = near * Math.max(0, 1 - Math.abs(d) / 0.02); su += w * u; sw += w; }
        const e = (u - mid) * 0.35, need = Math.max(-0.02, Math.min(0.02, e)), off = u > mid ? Math.max(0, need - d) : Math.min(0, need - d); if (off) { const w = Math.max(-0.05, Math.min(0.05, off)) * near * bend * g; P[q] += n[0] * w; P[q + 1] += n[1] * w; P[q + 2] += n[2] * w; } }
      if (sw > 0.5) this.crease[s] += (su / sw - mid) * 0.15; } }
  /** 소매가 팔에서 풀린 정도와 팔이 멈춘 정도(오른팔, 왼팔). 움직움직이면 바로 풀리고, 기본 자세로 돌아와 쉬면 천천히 다시 붙든다 */
  private free = [0, 0]; private still = [1, 1]; private home = [1, 1]; private hand0: V3[] | null = null; private sleeve = new Float32Array(0); private own = new Float32Array(0); private top = new Float32Array(0); /** 팔이 멈췄는데도 부르르 떠는 점만 찾아(바람에 천천히 흔들리는 것은 두고) 평균 자리에 붙든다 */ private prev = new Float32Array(0); private old = new Float32Array(0); private buzz = new Float32Array(0); private grip = new Float32Array(0);
  private feel(p: Pose) { const o = this.hand0 ?? p.hand; for (const s of [0, 1]) { const h = p.hand[s], b = BASE.hand[s], v = Math.hypot(h[0] - o[s][0], h[1] - o[s][1], h[2] - o[s][2]) * 120, away = ss(0.03, 0.12, Math.hypot(h[0] - b[0], h[1] - b[1], h[2] - b[2])), go = Math.max(away, ss(0.05, 0.3, v)), rest = 1 - ss(0.03, 0.2, v); this.home[s] = 1 - away;
    this.free[s] += (go - this.free[s]) * (go > this.free[s] ? 0.12 : 0.012); if (this.free[s] < 0.002 && !go) this.free[s] = 0; this.still[s] += (rest - this.still[s]) * (rest > this.still[s] ? 0.012 : 0.2); } this.hand0 = p.hand; }
  /** 게임의 한 걸음(1/24초) */
  tick(a: Pose, b: Pose, t: number, w: number, calm: number, out: ArrayBuffer) { const n = this.n, g = 1 - calm; this.c.wind = [(-0.25 - 2.6 * w) * (1 + 0.6 * Math.sin(t * 0.9)) * g, 0.1 * g, 0.25 * Math.sin(t * 0.7) * g]; for (let k = 1; k <= 5; k++) this.step(lerpPose(a, b, k / 5)); this.limit(); this.joints = solveJoints(b); this.body = colliders(this.joints); this.arms = this.body.filter((q) => q.part > 1); this.write(new Float32Array(out, 0, n * 3), new Float32Array(out, n * 12, n * 3), new Float32Array(out, n * 24, n * 3)); }
  /** 실이 옷본보다 1.45배 넘게 늘어나면 당겨 온다. 빠르게 뻗을 때 천이 뾰족하게 튀는 것을 막는다 */
  private limit() { const { x, w } = this.c, L = this.lim, m = L.length / 3; for (let it = 0; it < 6; it++) for (let e = 0; e < m; e++) { const q = (it & 1 ? m - 1 - e : e) * 3, i = L[q], j = L[q + 1], s = w[i] + w[j]; if (!s) continue; const a = i * 3, b = j * 3, dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l <= L[q + 2]) continue; const f = (l - L[q + 2]) / (l * s), fi = f * w[i], fj = f * w[j]; x[a] -= dx * fi; x[a + 1] -= dy * fi; x[a + 2] -= dz * fi; x[b] += dx * fj; x[b + 1] += dy * fj; x[b + 2] += dz * fj; } }
  private crown = new Float32Array(0); private gap = new Float32Array(0); private veil = new Uint32Array(0); private lim = new Float32Array(0); private arms: Col[] = []; private body: Col[] = [];
  private mats = skinMats(solveJoints(BASE));
  /** 비단의 형태 기억: 기본 자세에서 돌풍이 지나가면 가라앉은 주름으로 천천히 돌아온다 */ memory = 0.0015;
  /** 고운 천의 위치, 노멀, 세로실 방향을 채운다 */
  write(P: Float32Array, N: Float32Array, W: Float32Array) {
    const { n, wi, ww } = this, c0 = this.now, x = this.c.x, T = this.d.tri, w2 = this.d.warp, rest = this.fine; skin(this.mats, this.wf, this.rest, rest);
    for (let i = 0; i < n; i++) { let a = 0, b = 0, c = 0; for (let k = i * 4; k < i * 4 + 4; k++) { const j = wi[k] * 3, w = ww[k]; a += (x[j] - c0[j]) * w; b += (x[j + 1] - c0[j + 1]) * w; c += (x[j + 2] - c0[j + 2]) * w; } P[i * 3] = rest[i * 3] + a; P[i * 3 + 1] = rest[i * 3 + 1] + b; P[i * 3 + 2] = rest[i * 3 + 2] + c; }
    if (this.free[0] + this.free[1] > 0.01) { this.crook(P); this.flow(P); this.iron(P); }
    this.steady(P, rest);
    // 마지막 안전장치: 아주 빠른 동작에서도 팔 안으로 들어간 점은 팔 겉으로 밀어낸다
    if (this.arms.length) for (let i = 0; i < n; i++) { const u = this.d.uv[i * 2]; if (this.d.panel[i] >> 2 !== 1 || Math.abs(u) < 9000) continue; const s = u < 0 ? 2 : 3; for (const q of this.arms) { if (q.part !== s) continue; const h = hit(q, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), e = -0.010 - h[0]; if (e > 0) { P[i * 3] += h[1] * e; P[i * 3 + 1] += h[2] * e; P[i * 3 + 2] += h[3] * e; } } }
    // 두건이 몸을 기울이는 어깨에 파고들면 기본 자세에서 떠 있던 만큼은 띄운다
    const V = this.veil; for (const q of this.body) { const b = q.k === 1 ? q.a : q.b, cx = (q.a[0] + b[0]) / 2, cy = (q.a[1] + b[1]) / 2, cz = (q.a[2] + b[2]) / 2, R = Math.hypot(b[0] - cx, b[1] - cy, b[2] - cz) + (q.k === 1 ? Math.max(...q.r!) : Math.max(q.ra, q.rb)) + 0.005, R2 = R * R;
      for (let u = 0; u < V.length; u++) { const i = V[u] * 3, x = P[i] - cx, y = P[i + 1] - cy, z = P[i + 2] - cz; if (x * x + y * y + z * z > R2) continue; const h = hit(q, P[i], P[i + 1], P[i + 2]), e = this.gap[V[u]] - h[0]; if (e > 0) { P[i] += h[1] * e; P[i + 1] += h[2] * e; P[i + 2] += h[3] * e; } } }
    meshNormals(P, N, T); for (let i = 0; i < n; i++) { const a = w2[i * 2] * 3, b = w2[i * 2 + 1] * 3; W[i * 3] = P[b] - P[a]; W[i * 3 + 1] = P[b + 1] - P[a + 1]; W[i * 3 + 2] = P[b + 2] - P[a + 2]; }
  }
}
export function meshNormals(x: Float32Array, N: Float32Array, T: Uint16Array) {
  N.fill(0); for (let t = 0; t < T.length; t += 3) { const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz; }
  for (let i = 0; i < N.length; i += 3) { const l = hypot3(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
}
/** 기본 자세의 생기: 숨, 아주 느린 고개 */
export function idlePose(t: number): Pose { const b = Math.sin(t * 1.05) * 0.5 + 0.5; return { ...BASE, breath: b * b * (3 - 2 * b), headPitch: BASE.headPitch + 0.010 * Math.sin(t * 0.52), headYaw: 0.016 * Math.sin(t * 0.31 + 1), headRoll: 0.006 * Math.sin(t * 0.23), lean: 0.004 * Math.sin(t * 0.4) }; }
