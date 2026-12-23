import { expect, it } from 'vitest'; import * as THREE from 'three'; import { Grip, under } from '../src/play/grip'; import { SQ, squarePos } from '../src/scene/table';
const v = (x: number, z: number) => new THREE.Vector3(x, 0, z), out = new THREE.Vector3();
it('손가락이 움직인 만큼 기물도 똑같이 움직인다', () => {
  const g = new Grip(); g.start(v(0.1, 0.1), v(0.11, 0.08)); expect(g.foot(out).distanceTo(v(0.1, 0.1))).toBeLessThan(1e-9);
  g.move(v(0.11 + SQ, 0.08), SQ); expect(g.foot(out).distanceTo(v(0.1 + SQ, 0.1))).toBeLessThan(1e-9); g.move(v(0.11, 0.08 - 2 * SQ), SQ); expect(g.foot(out).distanceTo(v(0.1, 0.1 - 2 * SQ))).toBeLessThan(1e-9);
});
it('손가락이 가만히 있으면 카메라가 움직여도 기물은 그 자리에 있다', () => { const g = new Grip(); g.start(v(0, 0.1), v(0, 0.08)); for (let i = 1; i <= 20; i++) g.camera(v(0.002 * i, 0.08 - 0.004 * i)); expect(g.foot(out).distanceTo(v(0, 0.1))).toBeLessThan(1e-9); });
it('벌어진 간격은 끌면서 튀지 않고 좁혀진다', () => {
  const g = new Grip(); g.start(v(0, 0), v(0, 0)); g.camera(v(0, -4 * SQ)); let last = g.foot(new THREE.Vector3()).clone(), z = -4 * SQ;
  for (let i = 0; i < 60; i++) { z -= SQ / 20; g.move(v(0, z), SQ * 0.3); const f = g.foot(new THREE.Vector3()); expect(f.distanceTo(last)).toBeLessThan(SQ * 0.4); last = f; } expect(last.distanceTo(v(0, z))).toBeLessThan(SQ * 0.4);
});
it('놓일 칸은 기물 바로 밑이고, 떠나온 칸 위에서는 취소된다', () => {
  const p = (f: number, r: number) => squarePos(f, r), from = p(4, 1), to = [[4, 2, 20], [4, 3, 28]].map(([f, r, sq]) => ({ sq, p: p(f, r) }));
  expect(under(from.clone(), from, to)).toBe(-1); expect(under(from.clone().add(v(0, -SQ * 0.45)), from, to)).toBe(-1); expect(under(from.clone().add(v(0, -SQ * 0.55)), from, to)).toBe(20);
  for (const t of to) for (const dx of [-0.45, 0, 0.45]) expect(under(t.p.clone().add(v(dx * SQ, 0.4 * SQ)), from, to)).toBe(t.sq);
  expect(under(p(4, 3).add(v(SQ * 0.7, 0)), from, to)).toBe(28); expect(under(p(6, 5), from, to)).toBe(-1);
});
