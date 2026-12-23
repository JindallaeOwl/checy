import type { Col, V3 } from './body';
/** 위치 기반 동역학 천. 굽기 도구와 게임 중 워커가 같은 코드를 쓴다. 고정 간격 1/240초. */
export const H = 1 / 240;
export interface Pin { i: number; bind: 0 | 1 /* 0 상체 1 머리 */; p: V3; k: number }
export interface Garment { name: string; start: number; count: number; tri: number[]; uv: number[]; /** 결(세로실) 방향 이웃 */ warp: [number, number][] }
export class ClothBuilder {
  x: number[] = []; off: number[] = []; mass: number[] = []; mask: number[] = []; side: number[] = []; fric: number[] = []; st: number[] = []; /** 겉옷의 앞판 1, 뒤판 -1, 솔기 0 */ panel: number[] = [];
  cons: { i: number; j: number; r: number; k: number }[] = []; pins: Pin[] = []; guides: Pin[] = []; garments: Garment[] = [];
  point(p: V3, off: number, o: { mask?: number; side?: number; fric?: number; m?: number; st?: number } = {}) { this.st.push(o.st ?? -1); this.x.push(...p); this.off.push(off); this.mass.push(o.m ?? 1); this.mask.push(o.mask ?? 15); this.side.push(o.side ?? 0); this.fric.push(o.fric ?? 0.35); return this.off.length - 1; }
  link(i: number, j: number, r: number, k: number) { if (i !== j) this.cons.push({ i, j, r, k }); }
}
/** V8 의 Math.hypot 과 마지막 자리까지 같은 값을 부르는 값 없이 낸다(가장 큰 값으로 나눠 오차를 보정하며 더한다). 구워 둔 주름이 그대로 유지된다 */
export function hypot3(x: number, y: number, z: number) {
  if (x < 0) x = -x; if (y < 0) y = -y; if (z < 0) z = -z; const m = x > y ? (x > z ? x : z) : y > z ? y : z; if (m === 0) return 0; x /= m; y /= m; z /= m;
  const a = x * x, b = y * y, p = a + b, c = p - a - b, d = z * z - c; return Math.sqrt(p + d) * m;
}
const HIT = new Float64Array(4);
/** 점에서 충돌체 겉까지의 거리와 바깥 방향을 HIT 에 적는다 */
function touch(F: Float64Array, o: number, x: number, y: number, z: number) {
  const px = x - F[o + 1], py = y - F[o + 2], pz = z - F[o + 3];
  if (F[o]) { const r0 = F[o + 4], r1 = F[o + 5], r2 = F[o + 6], ax = px / r0, ay = py / r1, az = pz / r2, k0 = hypot3(ax, ay, az) || 1e-6, gx = ax / r0, gy = ay / r1, gz = az / r2, k1 = hypot3(gx, gy, gz) || 1e-6; HIT[0] = (k0 * (k0 - 1)) / k1; HIT[1] = gx / k1; HIT[2] = gy / k1; HIT[3] = gz / k1; return; }
  const bx = F[o + 4], by = F[o + 5], bz = F[o + 6], q = (px * bx + py * by + pz * bz) / F[o + 7], t = q > 0 ? (q < 1 ? q : 1) : 0, dx = px - bx * t, dy = py - by * t, dz = pz - bz * t, l = hypot3(dx, dy, dz) || 1e-6;
  HIT[0] = l - (F[o + 8] + F[o + 9] * t); HIT[1] = dx / l; HIT[2] = dy / l; HIT[3] = dz / l;
}
export class Cloth {
  n: number; x: Float32Array; q: Float32Array; v: Float32Array; w: Float32Array; off: Float32Array; mask: Uint8Array; side: Int8Array; fric: Float32Array; /** 소매 입자가 팔을 따라 몇 m 지점에 있어야 하는가 */ st: Float32Array;
  ci: Int32Array; cr: Float32Array; ck: Float32Array; pins: Pin[]; guides: Pin[]; guideK = 0; garments: Garment[]; pinT: Float32Array; pinK = 1;
  /** 게임 중: 소매가 탁자 위로 나올 수 있다 */ over = false;
  wind: V3 = [0, 0, 0]; time = 0; h = H; private near: number[][] = []; private tick = 0; gravity = -9.8; damp = 0.992; private flip = false;
  /** 바깥 옷 → 안쪽 옷 표면 접촉 */ layer: { i: number; j: number }[] = []; nrm: Float32Array;
  /** 패턴 좌표 [u, v, 판] */ constructor(b: ClothBuilder) {
    const n = (this.n = b.off.length); this.x = new Float32Array(b.x); this.q = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3);
    this.w = new Float32Array(b.mass.map((m) => (m > 0 ? 1 / m : 0))); this.off = new Float32Array(b.off); this.mask = new Uint8Array(b.mask); this.side = new Int8Array(b.side); this.fric = new Float32Array(b.fric); this.st = new Float32Array(b.st);
    this.ci = new Int32Array(b.cons.length * 2); this.cr = new Float32Array(b.cons.length); this.ck = new Float32Array(b.cons.length);
    b.cons.forEach((c, k) => { this.ci[k * 2] = c.i; this.ci[k * 2 + 1] = c.j; this.cr[k] = c.r; this.ck[k] = c.k; });
    this.pins = b.pins; this.guides = b.guides; this.pinT = new Float32Array(b.pins.length * 3); this.garments = b.garments;
  }
  /** cs: 충돌체, arms: 팔 축 [어깨,팔꿈치,손목] 좌우 — 소매 앞뒤판이 제 쪽에 머물게 한다 */
  step(cs: Col[], arms: [V3[], V3[]]) {
    const { n, x, q, v, w, ci, cr, ck } = this, H = this.h, g = this.gravity * H * H, t = (this.time += H), W = this.wind; this.parts ??= this.sleeves(); const [SI, ST] = this.parts;
    for (let i = 0; i < n; i++) {
      const a = i * 3; q[a] = x[a]; q[a + 1] = x[a + 1]; q[a + 2] = x[a + 2]; if (!w[i]) continue;
      const gust = 0.6 + 0.4 * Math.sin(t * 2.3 + x[a] * 5 + x[a + 1] * 7), s = H * H;
      x[a] += v[a] * H * this.damp + W[0] * gust * s; x[a + 1] += v[a + 1] * H * this.damp + g + W[1] * gust * s; x[a + 2] += v[a + 2] * H * this.damp + W[2] * gust * s;
    }
    const m = cr.length; this.flip = !this.flip;
    for (let kk = 0; kk < m; kk++) {
      const k = this.flip ? kk : m - 1 - kk, i = ci[k * 2], j = ci[k * 2 + 1], wi = w[i], wj = w[j], ws = wi + wj; if (!ws) continue;
      const a = i * 3, b = j * 3, dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, s = (ck[k] * (l - cr[k])) / (l * ws);
      x[a] -= dx * s * wi; x[a + 1] -= dy * s * wi; x[a + 2] -= dz * s * wi; x[b] += dx * s * wj; x[b + 1] += dy * s * wj; x[b + 2] += dz * s * wj;
    }
    const P = this.pinT; this.pins.forEach((p, k) => { const a = p.i * 3, s = Math.min(1, p.k * this.pinK); for (let c = 0; c < 3; c++) x[a + c] += (P[k * 3 + c] - x[a + c]) * s; });
    if (this.guideK > 0) for (const p of this.guides) { const a = p.i * 3; for (let c = 0; c < 3; c++) x[a + c] += (p.p[c] - x[a + c]) * p.k * this.guideK; }
    // 소매: 앞판은 팔 앞, 뒤판은 팔 뒤
    for (let u = 0; u < SI.length; u++) {
      const i = SI[u], s = this.side[i], arm = arms[Math.abs(s) === 1 ? 0 : 1], a = i * 3; let bd = 9, bt = 0, bs = 0;
      for (let e = 0; e < 2; e++) { const A = arm[e], B = arm[e + 1], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], tt = Math.max(0, Math.min(1, ((x[a] - A[0]) * ux + (x[a + 1] - A[1]) * uy + (x[a + 2] - A[2]) * uz) / (ux * ux + uy * uy + uz * uz))), ex = x[a] - A[0] - ux * tt, ey = x[a + 1] - A[1] - uy * tt, ez = x[a + 2] - A[2] - uz * tt, d = hypot3(ex, ey, ez); if (d < bd) { bd = d; bt = tt; bs = e; } }
      const f = arm[3 + bs], A = arm[bs], B = arm[bs + 1], sg = s > 0 ? 1 : -1, r = 0.02, d = ((x[a] - A[0] - (B[0] - A[0]) * bt) * f[0] + (x[a + 1] - A[1] - (B[1] - A[1]) * bt) * f[1] + (x[a + 2] - A[2] - (B[2] - A[2]) * bt) * f[2]) * sg;
      if (d < r && bd < 0.09) { const u = (r - d) * 0.5 * sg; x[a] += f[0] * u; x[a + 1] += f[1] * u; x[a + 2] += f[2] * u; }
    }
    const LU = Math.hypot(arms[0][1][0] - arms[0][0][0], arms[0][1][1] - arms[0][0][1], arms[0][1][2] - arms[0][0][2]);
    const len = [0, 1].map((k) => [0, 1].map((e) => Math.hypot(arms[k][e + 1][0] - arms[k][e][0], arms[k][e + 1][1] - arms[k][e][1], arms[k][e + 1][2] - arms[k][e][2])));
    for (let u = 0; u < ST.length; u++) { // 팔을 굽혀도 소매가 말려 올라가지 않게 결 방향 자리만 느슨하게 지킨다
      const i = ST[u], s = this.st[i], a = i * 3, h = x[a] < 0 ? 0 : 1, arm = arms[h], e = s < LU ? 0 : 1, A = arm[e], B = arm[e + 1], L = len[h][e], dx = (B[0] - A[0]) / L, dy = (B[1] - A[1]) / L, dz = (B[2] - A[2]) / L;
      const c = (x[a] - A[0]) * dx + (x[a + 1] - A[1]) * dy + (x[a + 2] - A[2]) * dz - (s - e * LU), d = c > 0.035 ? c - 0.035 : c < -0.035 ? c + 0.035 : 0, f = d * 0.12; x[a] -= dx * f; x[a + 1] -= dy * f; x[a + 2] -= dz * f;
    }
    for (const { i, j } of this.layer) { const a = i * 3, b = j * 3, N = this.nrm, d = (x[a] - x[b]) * N[b] + (x[a + 1] - x[b + 1]) * N[b + 1] + (x[a + 2] - x[b + 2]) * N[b + 2]; if (d < 0.006 && d > -0.05) { const u = 0.006 - d, wi = 0.85; for (let c = 0; c < 3; c++) { x[a + c] += N[b + c] * u * wi; x[b + c] -= N[b + c] * u * (1 - wi); } } }
    const F = this.flat(cs), G = HIT; if (this.tick++ % 8 === 0) for (let i = 0; i < n; i++) { const a = i * 3, l: number[] = this.near[i] ?? (this.near[i] = []); l.length = 0; for (let c = 0; c < cs.length; c++) if (this.mask[i] & (1 << cs[c].part)) { touch(F, c * 12, x[a], x[a + 1], x[a + 2]); if (G[0] < this.off[i] + 0.05) l.push(c); } }
    for (let i = 0; i < n; i++) {
      if (!w[i]) continue; const a = i * 3, o = this.off[i], fr = this.fric[i];
      const L = this.near[i]; for (let k = 0; k < L.length; k++) {
        touch(F, L[k] * 12, x[a], x[a + 1], x[a + 2]); const d = G[0] - o; if (d >= 0) continue;
        const nx = G[1], ny = G[2], nz = G[3]; x[a] -= nx * d; x[a + 1] -= ny * d; x[a + 2] -= nz * d;
        const mx = x[a] - q[a], my = x[a + 1] - q[a + 1], mz = x[a + 2] - q[a + 2], mn = mx * nx + my * ny + mz * nz; // 쿨롱 마찰
        const tx = mx - nx * mn, ty = my - ny * mn, tz = mz - nz * mn, tl = hypot3(tx, ty, tz), f = tl > 1e-9 ? Math.min(1, (-d * fr * 3 + 1e-6) / tl) : 0; x[a] -= tx * f; x[a + 1] -= ty * f; x[a + 2] -= tz * f;
      }
      if (x[a + 2] < -1.035 + o) x[a + 2] = -1.035 + o; // 등받이
      if (x[a + 2] > -0.512 && x[a + 1] > -0.07) { if (!this.over) x[a + 2] = -0.512; else { const e = Math.max(Math.abs(x[a]), Math.abs(x[a + 2])) - 0.27, fl = e < 0.03 ? 0.150 : e < 0.15 ? 0.150 - 1.1 * (e - 0.03) : 0.008; if (x[a + 1] < -0.02) x[a + 2] = -0.512; else if (x[a + 1] < fl) x[a + 1] += (fl - x[a + 1]) * 0.5; } } // 탁자 모서리와, 기물 위로 걷히는 소매
      if (x[a + 1] < -0.30) x[a + 1] = -0.30;
    }
    const inv = 1 / H, vm = 3; for (let i = 0; i < n * 3; i++) { const d = (x[i] - q[i]) * inv; v[i] = d > vm ? vm : d < -vm ? -vm : d; }
  }
  private parts: [Uint32Array, Uint32Array] | null = null; private F = new Float64Array(0);
  /** 소매에 속한 점만 추려 둔다 */
  private sleeves(): [Uint32Array, Uint32Array] { const a: number[] = [], b: number[] = []; for (let i = 0; i < this.n; i++) { if (this.side[i]) a.push(i); if (this.st[i] >= 0.05) b.push(i); } return [Uint32Array.from(a), Uint32Array.from(b)]; }
  /** 충돌체를 한 줄의 숫자로 펴 둔다. body.ts 의 hit 와 같은 식 */
  private flat(cs: Col[]) { if (this.F.length < cs.length * 12) this.F = new Float64Array(cs.length * 12); const F = this.F; cs.forEach((c, k) => { const o = k * 12; F[o] = c.k === 1 ? 1 : 0; F[o + 1] = c.a[0]; F[o + 2] = c.a[1]; F[o + 3] = c.a[2]; if (c.k === 1) { F[o + 4] = c.r![0]; F[o + 5] = c.r![1]; F[o + 6] = c.r![2]; } else { const x = c.b[0] - c.a[0], y = c.b[1] - c.a[1], z = c.b[2] - c.a[2]; F[o + 4] = x; F[o + 5] = y; F[o + 6] = z; F[o + 7] = x * x + y * y + z * z; F[o + 8] = c.ra; F[o + 9] = c.rb - c.ra; } }); return F; }
  normals() {
    const { x, nrm } = this; nrm.fill(0);
    for (const g of this.garments) { const T = g.tri; for (let t = 0; t < T.length; t += 3) {
      const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const k of [a, b, c]) { nrm[k] += nx; nrm[k + 1] += ny; nrm[k + 2] += nz; } } }
    for (let i = 0; i < this.n; i++) { const a = i * 3, l = Math.hypot(nrm[a], nrm[a + 1], nrm[a + 2]) || 1; nrm[a] /= l; nrm[a + 1] /= l; nrm[a + 2] /= l; }
  }
  /** 바깥 옷 입자마다 가장 가까운 안쪽 옷 입자를 짝지어 둔다(가끔 갱신) */
  relayer(pairs: [string, string][], R = 0.03) {
    this.layer = []; const x = this.x, key = (a: number, b: number, c: number) => ((a + 512) << 20) | ((b + 512) << 10) | (c + 512);
    for (const [outer, inner] of pairs) {
      const O = this.garments.find((g) => g.name === outer)!, I = this.garments.find((g) => g.name === inner)!, map = new Map<number, number[]>();
      for (let j = I.start; j < I.start + I.count; j++) { const k = key(Math.floor(x[j * 3] / R), Math.floor(x[j * 3 + 1] / R), Math.floor(x[j * 3 + 2] / R)); (map.get(k) ?? map.set(k, []).get(k)!).push(j); }
      for (let i = O.start; i < O.start + O.count; i++) {
        const a = i * 3, cx = Math.floor(x[a] / R), cy = Math.floor(x[a + 1] / R), cz = Math.floor(x[a + 2] / R); let b = -1, bd = R * R;
        for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (let w = -1; w < 2; w++) for (const j of map.get(key(cx + u, cy + v, cz + w)) ?? []) { const d = (x[a] - x[j * 3]) ** 2 + (x[a + 1] - x[j * 3 + 1]) ** 2 + (x[a + 2] - x[j * 3 + 2]) ** 2; if (d < bd) { bd = d; b = j; } }
        if (b >= 0) this.layer.push({ i, j: b });
      }
    }
  }
}
