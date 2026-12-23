import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { solveJoints, UP, FORE } from '../src/king/body';
import { kingReach } from '../src/hand/reach';
import { chain, FINGERS, GRASP, solveGrip, sub, len, add, dot, unit, type V } from '../src/hand/rig';
import { handFor, KING_WAYS, kingRest } from '../src/play/motion';
import { GRIP } from '../src/scene/pieces';
import { squarePos } from '../src/scene/table';
const v = (p: THREE.Vector3) => p.toArray() as V;
const flex = (E: V, W: V, q: THREE.Quaternion) => Math.acos(Math.max(-1, Math.min(1, dot(unit(sub(W, E)), v(new THREE.Vector3(0, 0, 1).applyQuaternion(q)))))) * 57.3;
describe('팔은 늘어나지 않는다', () => {
  it('왕: 64칸 전부, 모든 기물 높이에서 뼈 길이가 그대로이고 손이 정확히 닿는다', () => {
    let lean = 0, fx = 0, low = 9; for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) for (let t = 1; t <= 6; t++) for (const lift of [0, 0.09]) {
      const p = squarePos(f, r); p.y += lift; const s = p.x > 0.03 ? 1 : 0, h = handFor(s, p, new THREE.Quaternion(), t), P = kingReach(s, v(h.w)), j = solveJoints(P);
      expect(len(sub(j.el[s], j.sh[s]))).toBeCloseTo(UP, 5); expect(len(sub(j.wr[s], j.el[s]))).toBeCloseTo(FORE, 5); expect(len(sub(j.wr[s], v(h.w))), `${f},${r} 기물${t}`).toBeLessThan(0.002);
      lean = Math.max(lean, P.lean); fx = Math.max(fx, flex(j.el[s], j.wr[s], h.q)); if (j.el[s][2] > -0.5) low = Math.min(low, j.el[s][1]); }
    console.log(`왕: 최대 숙임 ${(lean * 57.3).toFixed(0)}도, 손목 꺾임 최대 ${fx.toFixed(0)}도, 탁자 위 팔꿈치 최저 ${(low * 100).toFixed(0)}cm`); expect(lean).toBeLessThan(0.71); expect(fx).toBeLessThan(75); expect(low).toBeGreaterThan(0.06);
  });
  it('집으러 가는 길에서도 한 프레임에 몸이 튀지 않는다', () => { let jump = 0; for (const [f, r] of [[0, 7], [3, 0], [7, 0], [4, 4]]) for (const s of [0, 1] as const) { const to = handFor(s, squarePos(f, r), new THREE.Quaternion(), 1).w; let last: number[] | null = null; for (let k = 0; k <= 60; k++) { const w = KING_WAYS(s, kingRest(s), to, k / 60), P = kingReach(s, v(w)), j = solveJoints(P), q = [...j.el[s], ...j.sh[s], P.lean]; if (last) jump = Math.max(jump, ...q.map((x, i) => Math.abs(x - last![i]))); last = q; } } console.log(`60단계 중 최대 변화 ${(jump * 100).toFixed(1)}cm`); expect(jump).toBeLessThan(0.075); });
});
it('쥐는 모양은 기물마다 다르고, 손끝이 실제로 표면에 닿는다', () => {
  const shapes = new Set<string>(); for (let t = 1; t <= 6; t++) { const g = solveGrip(GRIP[t].r); shapes.add(g.slice(0, 3).flat().map((x) => x.toFixed(2)).join()); const up = unit([0, Math.cos(0.95), -Math.sin(0.95)]);
    for (const f of [0, 1, 2]) { const d = sub(chain(f, g[f]).p[3], GRASP), h = dot(d, up), gap = len(add(d, up, -h)) - GRIP[t].r - FINGERS[f].r[3]; expect(Math.abs(gap), `기물${t} 손가락${f}`).toBeLessThan(0.004); expect(Math.abs(h)).toBeLessThan(0.008); } }
  expect(shapes.size).toBeGreaterThanOrEqual(5);
});
