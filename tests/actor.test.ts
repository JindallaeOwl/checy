import type { GestureName } from '../src/king/gesture';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bodyDist, colliders, FORE, solveJoints, UP } from '../src/king/body';
import { LiveCloth, type KingData } from '../src/king/runtime';
import { KingActor, type Job } from '../src/play/actor';
import { squarePos } from '../src/scene/table';
import type { Pose1 } from '../src/play/motion';
import { len, sub, type V } from '../src/hand/rig';
import { KING } from '../src/generated/king';
import type { Pose } from '../src/king/body';
const sq = (n: number) => squarePos(n & 7, n >> 3);
/** 기물 type 이 from 에서 to 로 가는 전 과정을 1/24초마다 뽑는다 */
function film(type: number, from: number, to: number, cap: boolean) {
  const A = new KingActor(), poses: Pose[] = []; let landed = -1, place: Pose1 | null = null; const at: (THREE.Vector3 | null)[] = [], beats: string[] = [];
  const j: Job = { type, from: sq(from), to: sq(to), cap: cap ? sq(to) : null, place: (p) => (place = p), beat: (b) => beats.push(b), landed: () => (landed = poses.length) }; for (let i = 0; i < 6; i++) poses.push(A.step(i / 24, 1 / 24).pose); A.play([j]);
  for (let i = 0; i < 160; i++) { const a = A.step(1 + i / 24, 1 / 24); place = null; a.shown?.(); poses.push(a.pose); at.push(place && (place as Pose1).p.clone()); if (A.idle) break; } return { poses, landed, at, beats, idle: A.idle };
}
describe('왕이 수를 두는 전 과정', () => {
  it('어떤 기물로 어디를 가도 팔이 늘어나지 않고, 손이 기물을 놓치지 않고, 튀지 않는다', { timeout: 30000 }, () => {
    let miss = 0, jump = 0, nod = 0, longest = 0, n = 0; const seed = [3, 60, 59, 1, 52, 7, 63, 56, 0, 27, 36, 12, 48, 15, 33, 44];
    for (let t = 1; t <= 6; t++) for (const a of seed) for (const b of [0, 7, 28, 35, 56, 63]) { if (a === b) continue; const cap = (a + b + t) % 2 === 0, f = film(t, a, b, cap); n++; expect(f.idle).toBe(true); expect(f.landed).toBeGreaterThan(0); expect(f.beats.includes('land')).toBe(true); if (cap) expect(f.beats.some((x) => x === 'hit' || x === 'split' || x === 'collapse')).toBe(true); longest = Math.max(longest, (f.landed - 6) / 24);
      let last: number[] | null = null; for (const P of f.poses) { const j = solveJoints(P); for (const s of [0, 1] as const) { expect(Math.abs(len(sub(j.el[s] as V, j.sh[s] as V)) - UP)).toBeLessThan(1e-6); expect(Math.abs(len(sub(j.wr[s] as V, j.el[s] as V)) - FORE)).toBeLessThan(1e-6); miss = Math.max(miss, len(sub(j.wr[s] as V, P.hand[s] as V))); } const q = [...j.sh[0], ...j.sh[1], P.headYaw, P.headPitch]; if (last) { const e = q.map((x, i) => Math.abs(x - last![i])); jump = Math.max(jump, ...e.slice(0, 6)); nod = Math.max(nod, ...e.slice(6)); } last = q; } }
    console.log(`${n}수: 손과 기물 사이 최대 ${(miss * 1000).toFixed(1)}mm, 1/24초 최대 변화 어깨 ${(jump * 100).toFixed(1)}cm 고개 ${(nod * 57.3).toFixed(1)}도, 두는 데 최대 ${longest.toFixed(2)}초`); expect(miss).toBeLessThan(0.004); expect(jump).toBeLessThan(0.095); expect(nod).toBeLessThan(0.15); expect(longest).toBeLessThan(2.6);
  });
});
describe('움직이는 팔과 소매', () => {
  const m = new Map<string, Uint8Array>(); beforeAll(() => { const t = new Uint8Array(gunzipSync(Buffer.from(KING, 'base64'))), h = new DataView(t.buffer, t.byteOffset).getUint32(0, true); let p = 4 + h; for (const [n, l] of JSON.parse(new TextDecoder().decode(t.subarray(4, p)))) { m.set(n, t.slice(p, p + l)); p += l; } });
  /** 몸짓에 들었다가 다른 몸짓으로 건너가고 기본 자세로 돌아오는 필름 */
  const pose = (l: GestureName[]) => { const A = new KingActor(), poses: Pose[] = []; let t = 0; const go = (n: number) => { for (let k = 0; k < n; k++) poses.push(A.step((t += 1 / 24), 1 / 24).pose); }; go(2); for (const n of l) { A.gesture(n); go(38); } A.gesture(null); go(26); return { poses }; };
  it.each([['뻗기', []], ['여유', [['invite', 'crystal'], ['table']]], ['고민', [['pray', 'table'], ['table', 'pray']]], ['반응', [['halt'], ['clap'], ['table', 'halt']]]] as [string, GestureName[][]][])('%s: 팔이 소매를 뚫지 않고 천이 찢어지지 않는다', (name, gs) => {
    const films = gs.map(pose);
    const d: KingData = { pos: new Int16Array(m.get('pos')!.buffer as ArrayBuffer), uv: new Int16Array(m.get('uv')!.buffer as ArrayBuffer), panel: m.get('panel')!, tri: new Uint16Array(m.get('tri')!.buffer as ArrayBuffer), warp: new Uint16Array(m.get('warp')!.buffer as ArrayBuffer) }, L = new LiveCloth(d), out = new ArrayBuffer(L.n * 36), P = new Float32Array(out, 0, L.n * 3), c = L.c;
    const uv = c.garments.flatMap((g) => g.uv), stiff = Math.max(...c.ck) * 0.9; let rip = 0, worst = 0, deep = 0, str = 0, bad = 0, ms = 0, ticks = 0, t = 0; for (const f of films.length ? films : [film(5, 59, 0, true), film(4, 7, 0, true), film(2, 62, 45, false)]) { let last = f.poses[0]; for (const p of f.poses) { const t0 = performance.now(); L.tick(last, p, (t += 1 / 24), 0, 0, out); ms += performance.now() - t0; ticks++; last = p; const j = solveJoints(p), cs = colliders(j); let inn = 0; for (let i = 0; i < L.n; i += 3) { if (d.panel[i] >> 2 !== 1) continue; const u = d.uv[i * 2] / 30000, s = u < 0 ? 0 : 1; if (Math.abs(u) < 0.36) continue; const q = bodyDist(cs, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], (k) => k === 2 + s); if (q < -0.018) { inn++; deep = Math.min(deep, q); } } worst = Math.max(worst, inn / (L.n / 3)); let over = 0, edges = 0, arm = 0, torn = 0; for (let k = 0; k < c.cr.length; k++) { const A = c.ci[k * 2] * 3, B = c.ci[k * 2 + 1] * 3, r = Math.hypot(c.x[A] - c.x[B], c.x[A + 1] - c.x[B + 1], c.x[A + 2] - c.x[B + 2]) / Math.max(0.006, c.cr[k], Math.hypot(uv[c.ci[k * 2] * 2] - uv[c.ci[k * 2 + 1] * 2], uv[c.ci[k * 2] * 2 + 1] - uv[c.ci[k * 2 + 1] * 2 + 1]) < 0.06 ? Math.hypot(uv[c.ci[k * 2] * 2] - uv[c.ci[k * 2 + 1] * 2], uv[c.ci[k * 2] * 2 + 1] - uv[c.ci[k * 2 + 1] * 2 + 1]) : 0); if (c.ck[k] >= stiff) { edges++; const sl = Math.abs(uv[c.ci[k * 2] * 2]) > 0.45 && c.ci[k * 2] >= c.garments[1].start && c.ci[k * 2] < c.garments[1].start + c.garments[1].count; if (sl) arm++; if (r > 1.6) { over++; if (sl) torn++; } } } str = Math.max(str, over / edges); rip = Math.max(rip, torn / arm); for (let i = 0; i < P.length; i += 97) if (!Number.isFinite(P[i])) bad++; } }
    console.log(`소매(${name}): 맨팔이 드러날 만큼(18mm) 파고든 점 최대 ${(worst * 100).toFixed(2)}% (깊이 ${(deep * 1000).toFixed(0)}mm), 옷본보다 1.6배 넘게 늘어난 실 최대 ${(str * 100).toFixed(2)}% (팔을 덮은 소매만 ${(rip * 100).toFixed(2)}%), 한 걸음 ${(ms / ticks).toFixed(1)}ms`); expect(bad).toBe(0); expect(worst).toBeLessThan(0.01); expect(rip).toBeLessThan(0.02); expect(str).toBeLessThan(0.04);
  }, 60000);
});
