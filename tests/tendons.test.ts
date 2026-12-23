import { expect, it } from 'vitest'; import { mixPose, RELAX, solveFist, solveGrip, tendons, type HandPose } from '../src/hand/rig'; import { GRIPS } from '../src/play/actor';
const flat = (a: number): HandPose => RELAX.map((c, i) => (i ? [c[0], a, 0.05, 0.04] : c)) as HandPose;
it('힘줄은 손가락을 펴거나 집을 때만 서고, 힘을 빼거나 주먹을 쥐면 잦아든다', () => {
  const rest = tendons(RELAX), open = tendons(flat(-0.03)), fist = tendons(solveFist(0.012)); for (let i = 0; i < 4; i++) { expect(rest[i]).toBeLessThan(0.15); expect(fist[i]).toBeLessThan(0.15); expect(open[i]).toBeGreaterThan(rest[i] * 5); }
  for (const g of GRIPS.slice(1)) { const t = tendons(g); expect(Math.min(t[0], t[1])).toBeGreaterThan(0.6); expect(Math.max(t[2], t[3])).toBeLessThan(0.35); } // 집는 두 손가락만
  expect(open[1]).toBeGreaterThan(open[2]); expect(open[2]).toBeGreaterThan(open[3]);
});
it('자세가 바뀌는 동안 힘줄이 튀지 않는다', () => { const g = solveGrip(0.007); let last = tendons(RELAX); for (let k = 1; k <= 60; k++) { const t = tendons(mixPose(RELAX, g, k / 60)); t.forEach((v, i) => expect(Math.abs(v - last[i])).toBeLessThan(0.08)); last = t; } });
