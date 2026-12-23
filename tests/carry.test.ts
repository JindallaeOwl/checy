import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Carry, CARRY } from '../src/play/motion';
const V = (x: number, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** 일정한 속도로 0.4m 끌고 멈춘다. x 로 옮길 때의 기울기(앞으로 +)를 시간순으로 */
const drag = (speed: number, hz = 120) => { const c = new Carry(); c.start(V(0)); const out: number[] = [], move = 0.4 / speed, q = new THREE.Quaternion(), p = V(0); let stop = 0; for (let t = 1 / hz; t < move + 1.2; t += 1 / hz) { c.step(V(Math.min(0.4, speed * t)), 1 / hz); c.pose(0.05, p, q); out.push(-2 * Math.asin(q.z)); if (t < move) stop = out.length; } return { out, stop, peak: Math.max(...out.slice(0, stop + 5)), back: Math.min(...out.slice(stop)), end: Math.abs(out.at(-1)!) }; };
const deg = (a: number) => a * 57.3;
describe('들고 흔들기', () => {
  it('따라가는 속도와 떠오르는 속도가 정한 식과 같다', () => { const c = new Carry(); c.start(V(0)); c.step(V(1, 1), 0.05); expect(c.p.x).toBeCloseTo(1 - Math.exp(-0.05 * 19), 6); expect(c.p.y).toBeCloseTo(1 - Math.exp(-0.05 * 16), 6); expect([CARRY.stiff, CARRY.damp]).toEqual([190, 12]); });
  it('빠를수록 크게, 천천히면 거의 안 기운다', () => { const a = [0.06, 0.3, 0.8, 1.6].map((v) => drag(v).peak); console.log('속도 0.06/0.3/0.8/1.6 m/s 의 최대 기울기', a.map((x) => deg(x).toFixed(1)).join(' ')); expect(deg(a[0])).toBeLessThan(2); for (let i = 1; i < 4; i++) expect(a[i]).toBeGreaterThan(a[i - 1] * 1.4); expect(deg(a[3])).toBeGreaterThan(25); });
  it('멈추면 반대쪽으로 넘어갔다가 흔들리며 멎는다', () => { const d = drag(1.2); let cross = 0; const tail = d.out.slice(d.stop); for (let i = 1; i < tail.length; i++) if (tail[i] * tail[i - 1] < 0 && Math.abs(tail[i] - tail[i - 1]) > 1e-5) cross++; console.log(`최대 ${deg(d.peak).toFixed(0)}도 → 반대쪽 ${deg(-d.back).toFixed(1)}도, ${cross}번 오감`); expect(deg(-d.back)).toBeGreaterThan(3); expect(cross).toBeGreaterThanOrEqual(2); expect(deg(d.end)).toBeLessThan(0.3); });
  it('아래쪽이 뒤로 끌린다', () => { const c = new Carry(), p = V(0), q = new THREE.Quaternion(); c.start(V(0)); for (let i = 0; i < 10; i++) c.step(V(0.02 * i), 1 / 60); c.pose(0.05, p, q); expect(p.x).toBeLessThan(c.p.x); });
  it('주사율이 달라도 같은 느낌이다', () => { const a = [30, 60, 90, 120].map((h) => drag(1.0, h)); for (const q of a) { expect(Math.abs(deg(q.peak - a[3].peak))).toBeLessThan(1.5); expect(Math.abs(deg(q.back - a[3].back))).toBeLessThan(1.5); } });
});
