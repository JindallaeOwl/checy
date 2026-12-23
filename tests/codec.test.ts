import { expect, it } from 'vitest'; import { bake } from '../src/model/sdf'; import { decode, encode, model } from '../src/model/store'; import { hypot3 } from '../src/king/cloth'; import { terrain } from '../src/scene/terrain';
it('모델을 압축했다 풀면 삼각형, 노멀, 그늘이 그대로다', () => {
  // 한쪽은 격자 밖으로 잘려 나가고 안쪽에 구멍이 있는 모양
  const f = (x: number, y: number, z: number) => Math.max(Math.hypot(x * 0.8, y, z) - 0.05, 0.022 - Math.hypot(x, z)), o = { min: [-0.07, -0.06, -0.06], max: [0.055, 0.03, 0.06], cell: [0.004, 0.005, 0.03] } as any, a = bake(f, o);
  decode(encode(new Map([['t_codec', a], ['t_empty', bake(() => 1, o)]]))); const b = model('t_codec', () => { throw new Error('다시 구우면 안 된다'); }, o), I = b.index!.array, g = a.attributes;
  expect(I.length).toBe(g.position.count); expect(I.length).toBeGreaterThan(500); expect(model('t_empty', () => 1, o).attributes.position.count).toBe(0); let worst = 0;
  for (let i = 0; i < I.length; i++) { for (let k = 0; k < 3; k++) { worst = Math.max(worst, Math.abs(b.attributes.position.array[I[i] * 3 + k] - g.position.array[i * 3 + k]) / 2.6e-5); expect(b.attributes.normal.array[I[i] * 3 + k]).toBeCloseTo(Math.round(g.normal.array[i * 3 + k] * 24) / 24, 5); } expect(b.attributes.ao.array[I[i]]).toBeCloseTo(Math.round(g.ao.array[i] * 255) / 255, 5); }
  expect(worst).toBeLessThan(1); // 저장 눈금 0.05mm 의 절반
});
it('옷 계산의 길이 재기가 Math.hypot 과 같다', () => { let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 10 ** ((s % 7) - 4); for (let i = 0; i < 50000; i++) { const a = r(), b = r(), c = r(); if (hypot3(a, b, c) !== Math.hypot(a, b, c)) expect(hypot3(a, b, c)).toBeCloseTo(Math.hypot(a, b, c), 12); } expect(hypot3(0, 0, 0)).toBe(0); });
it('산봉우리와 능선의 높이가 그대로다', () => { const y = (r: number, a: number) => terrain(r * Math.sin(a * Math.PI / 180), -r * Math.cos(a * Math.PI / 180)).y; expect(y(1000, -8.2)).toBeGreaterThan(y(1000, 10) + 150); expect(y(2, 0)).toBeGreaterThan(-1); });
