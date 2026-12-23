import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { solveJoints } from '../src/king/body';
import { dig } from '../src/king/gesture';
import { HAMMER, ICE, LIQUOR, MATCH, MIRROR, NEEDLE } from '../src/game/items';
import { KingActor } from '../src/play/actor';
import { lay, Thing, places } from '../src/play/shelf';
import { HOLDS, useTrack } from '../src/play/uses';
import { squarePos } from '../src/scene/table';
import { makeThings } from '../src/scene/things';
import { len, sub, type V } from '../src/hand/rig';
const M = makeThings(), NAME = ['', '모래시계', '망치', '성냥', '얼음', '실과 바늘', '술', '거울', '깃털'];
const aims = (k: number) => (k === HAMMER || k === ICE || k === LIQUOR ? [0, 7, 27, 36, 56, 63] : k === NEEDLE ? [48, 51, 55] : [-1]);
const track = (kind: number, side: 1 | -1, slot: number, wide: boolean, to: number) => { const t = new Thing(M, kind, 112, side), p = places(wide)[side > 0 ? 'mine' : 'his'][slot]; t.place(new THREE.Vector3(p[0], 0, p[1]), lay(t.model, side, wide), slot); const at = (q: number) => squarePos(q & 7, q >> 3); return { t, tr: useTrack(kind, { side, rest: t.spot(), to: to < 0 ? null : at(to), path: side > 0 && kind === MATCH ? [at(42), at(27)] : undefined, face: side > 0 ? new THREE.Vector3(0, 0.42, 0.76) : kind === MIRROR ? new THREE.Vector3(-0.115, 0.335, -0.40) : new THREE.Vector3(-0.045, 0.655, -0.640), home: t.home, yaw: t.yaw }) }; };
describe('물건을 쓰는 동작', () => {
  it('어디에 놓였든 어디를 노리든 끝까지 이어지고, 튀지 않고, 1.6초 안에 끝난다', () => {
    const long: string[] = []; for (let k = 1; k <= 8; k++) { let d = 0; for (const side of [1, -1] as const) for (const wide of [false, true]) for (let s = 0; s < 4; s++) for (const to of aims(k)) { const { tr } = track(k, side, s, wide, to); d = Math.max(d, tr.dur); expect(tr.beats.length).toBeGreaterThan(1); for (const b of tr.beats) expect(b.t).toBeLessThanOrEqual(tr.dur + 1e-6); let last = tr.at(0).p; for (let t = 0; t <= tr.dur; t += 1 / 240) { const p = tr.at(t).p; expect(p.toArray().every(Number.isFinite)).toBe(true); expect(p.distanceTo(last), `${NAME[k]} ${t}`).toBeLessThan(0.034); last = p; } } long.push(`${NAME[k]} ${d.toFixed(2)}`); expect(d).toBeLessThan(1.6); } console.log('걸리는 시간(초): ' + long.join(', '));
  });
  it('왕의 손이 물건을 놓치지 않고, 팔이 늘어나지 않고, 손가락이 탁자에 박히지 않는다', () => {
    const say: string[] = []; for (let k = 1; k <= 8; k++) { let miss = 0, sunk = 0, jump = 0, total = 0; for (const s of [0, 1, 2, 3]) for (const to of aims(k)) { const { tr } = track(k, -1, s, false, to), A = new KingActor(); let hold = false, end = false; for (let i = 0; i < 6; i++) A.step(i / 24, 1 / 24); A.play([{ type: 5, from: tr.at(0).p, to: tr.at(tr.dur).p, cap: null, place: () => {}, beat: () => {}, landed: () => (end = true), use: { hold: HOLDS[k], track: tr, place: () => (hold = true), beat: () => {} } }]); let last: number[] | null = null, n = 0;
      for (; n < 160 && !A.idle; n++) { const a = A.step(1 + n / 24, 1 / 24); hold = false; a.shown?.(); const j = solveJoints(a.pose), w = a.pose.hand[0] as V; miss = Math.max(miss, len(sub(j.wr[0] as V, w))); if (hold) sunk = Math.max(sunk, dig(0, w, a.q[0], a.fingers[0])); const q = [...j.sh[0], ...j.sh[1]]; if (last) jump = Math.max(jump, ...q.map((x, i) => Math.abs(x - last![i]))); last = q; } expect(end && A.idle).toBe(true); total = Math.max(total, n / 24); }
      say.push(`${NAME[k]}: 놓침 ${(miss * 1000).toFixed(1)}mm 탁자에 박힘 ${(sunk * 1000).toFixed(0)}mm 어깨 ${(jump * 100).toFixed(1)}cm ${total.toFixed(1)}초`); expect.soft(miss, NAME[k]).toBeLessThan(0.004); expect.soft(sunk, NAME[k]).toBeLessThan(0.012); expect.soft(jump, NAME[k]).toBeLessThan(0.095); } console.log(say.join('\n'));
  });
});
