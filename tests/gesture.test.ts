import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bodyDist, colliders, FORE, solveJoints, UP, type Pose, type V3 } from '../src/king/body';
import { GESTURES, type GestureName } from '../src/king/gesture';
import type { Act } from '../src/king/act';
import { KingActor } from '../src/play/actor';
import { squarePos } from '../src/scene/table';
import { chain, FINGERS, len, sub, type V } from '../src/hand/rig';
const T = 1 / 24, thumbFlip = (s: number, v: V): THREE.Vector3 => new THREE.Vector3(s ? -v[0] : v[0], v[1], v[2]);
/** 손의 관절 점들(월드): 손바닥 가운데와 손가락 마디 */
const points = (a: Act, s: 0 | 1) => { const w = new THREE.Vector3(...a.pose.hand[s]), out: { p: THREE.Vector3; r: number }[] = [{ p: thumbFlip(s, [0, 0, 0.045]).applyQuaternion(a.q[s]).add(w), r: 0.014 }]; for (let f = 0; f < 5; f++) chain(f, a.fingers[s][f]).p.forEach((p, k) => out.push({ p: thumbFlip(s, p).applyQuaternion(a.q[s]).add(w), r: FINGERS[f].r[k] })); return out; };
const S = { miss: 0, flex: 0, flexAt: '', speed: 0, speedAt: '', acc: 0, accAt: '', table: 0, tableAt: '', body: 0, bodyAt: '', hands: 0, handsAt: '' };
function watch(name: string) { let L: Pose | null = null, V0: number[] | null = null; return (a: Act) => { const P = a.pose, j = solveJoints(P), cs = colliders(j), pts = [points(a, 0), points(a, 1)];
  for (const s of [0, 1] as const) { expect(Math.abs(len(sub(j.el[s] as V, j.sh[s] as V)) - UP)).toBeLessThan(1e-6); expect(Math.abs(len(sub(j.wr[s] as V, j.el[s] as V)) - FORE)).toBeLessThan(1e-6); S.miss = Math.max(S.miss, len(sub(j.wr[s] as V, P.hand[s] as V)));
    const f = new THREE.Vector3(...j.wr[s]).sub(new THREE.Vector3(...j.el[s])).normalize(), h = new THREE.Vector3(0, 0, 1).applyQuaternion(a.q[s]), x = Math.acos(Math.min(1, f.dot(h))) * 57.3; if (x > S.flex && P.hand[s][1] > 0) { S.flex = x; S.flexAt = name; }
    for (const { p, r } of pts[s]) { if (p.z > -0.512 && p.z < 0.3 && p.y > -0.05 && p.y - r < -S.table) { S.table = r - p.y; S.tableAt = `${name}${s} ${p.toArray().map((x) => x.toFixed(3))}`; } const d = bodyDist(cs, p.x, p.y, p.z, (k) => k < 2) - r; if (p.y > 0 && -d > S.body) { S.body = -d; S.bodyAt = name + s; } } }
  for (const a1 of pts[0]) for (const b1 of pts[1]) { const d = a1.p.distanceTo(b1.p) - a1.r - b1.r; if (a1.p.y > 0 && -d > S.hands) { S.hands = -d; S.handsAt = name; } }
  if (L) { const v = [0, 1].flatMap((s) => P.hand[s].map((x, i) => (x - L!.hand[s][i]) / T)), m = Math.max(Math.hypot(...v.slice(0, 3)), Math.hypot(...v.slice(3))); if (m > S.speed) { S.speed = m; S.speedAt = name; } if (V0) { const q = Math.max(...v.map((x, i) => Math.abs(x - V0![i]))); if (q > S.acc) { S.acc = q; S.accAt = name; } } V0 = v; } L = P; }; }
const run = (A: KingActor, w: (a: Act) => void, sec: number, t0 = 0) => { for (let t = 0; t < sec; t += T) { const a = A.step(t0 + t, T); w(a); a.shown?.(); } };
const job = (from: number, to: number) => ({ type: 5, from: squarePos(from & 7, from >> 3), to: squarePos(to & 7, to >> 3), cap: null, place: () => {}, beat: () => {}, landed: () => {} });
const report = () => { const s = `손목 어긋남 ${(S.miss * 1000).toFixed(1)}mm, 손목 꺾임 ${S.flex.toFixed(0)}도(${S.flexAt}), 가장 빠른 손 ${S.speed.toFixed(2)}m/s(${S.speedAt}), 한 걸음 속도 변화 ${S.acc.toFixed(2)}m/s(${S.accAt}), 탁자 파고듦 ${(S.table * 1000).toFixed(0)}mm(${S.tableAt}), 몸 파고듦 ${(S.body * 1000).toFixed(0)}mm(${S.bodyAt}), 두 손 겹침 ${(S.hands * 1000).toFixed(0)}mm(${S.handsAt})`; for (const k of Object.keys(S)) (S as Record<string, unknown>)[k] = typeof (S as Record<string, unknown>)[k] === 'number' ? 0 : ''; return s; };
describe('왕의 몸짓', () => {
  it('일곱 자세에 들고 머물고 돌아오는 동안 팔이 늘어나지 않고 손이 탁자와 몸을 뚫지 않는다', () => {
    for (const n of GESTURES) { const A = new KingActor(), w = watch(n); run(A, w, 0.5); A.gesture(n); run(A, w, 4, 0.5); A.gesture(null); run(A, w, 1.2, 4.5); expect(A.body.resting).toBe(true); const e = A.step(9, T).pose.hand[0] as V3; expect(len(sub(e as V, [-0.045, -0.095, -0.7]))).toBeLessThan(1e-6); if (process.env.EACH) console.log(n, report()); }
    if (process.env.EACH) return; expect(S.miss).toBeLessThan(0.002); expect(S.flex, S.flexAt).toBeLessThan(82); expect(S.speed).toBeLessThan(2.2); expect(S.table, S.tableAt).toBeLessThan(0.004); expect(S.body, S.bodyAt).toBeLessThan(0.016); expect(S.hands, S.handsAt).toBeLessThan(0.020); console.log(report());
  });
  it('어느 순간에 다른 몸짓이나 수로 끊겨도 튀지 않는다', () => { report();
    for (const a of GESTURES) { for (const b of [...GESTURES, null] as (GestureName | null)[]) if (a !== b) for (const at of [0.35, 0.7, 1.6]) { const A = new KingActor(), w = watch(`${a}→${b}@${at}`); A.gesture(a); run(A, w, at); A.gesture(b); run(A, w, 1.5, at); }
      for (const at of [0.3, 1.5]) for (const [f, t] of [[59, 3], [56, 40], [63, 45], [52, 36]]) { const A = new KingActor(), w = watch(`${a}→수${f}@${at}`); A.gesture(a); run(A, w, at); A.play([job(f, t)]); run(A, w, 0.6, at); A.gesture('halt'); run(A, w, 3.5, at); expect([null, 'halt']).toContain(A.posing); } }
    if (process.env.EACH) { console.log('끊김', report()); return; } expect(S.miss).toBeLessThan(0.004); expect(S.acc, S.accAt).toBeLessThan(2.0); expect(S.table, S.tableAt).toBeLessThan(0.006); expect(S.body, S.bodyAt).toBeLessThan(0.020); expect(S.flex, S.flexAt).toBeLessThan(95); console.log(report()); });
});
