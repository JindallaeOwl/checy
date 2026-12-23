import { createHash } from 'node:crypto'; import { readFileSync } from 'node:fs'; import * as THREE from 'three'; import { beforeAll, expect, it } from 'vitest';
import { MODEL_HASH, MODELS } from '../src/generated/models'; import { SHADE_HASH, SHADES } from '../src/generated/shade'; import { baked, loadModels, loadShades } from '../src/model/store'; import { calm } from '../src/play/fx';
beforeAll(async () => { await loadModels(MODELS); await loadShades(SHADES); });
it('그림자용 모델이 지금 모델과 맞는다', () => { expect(createHash('sha1').update(MODEL_HASH + readFileSync('src/model/lite.ts', 'utf8')).digest('hex'), 'node tools/bake-shade.mjs 를 다시 실행').toBe(SHADE_HASH); });
it('움직이는 것은 모두 그림자용 모델이 있고 훨씬 가볍다', () => {
  let a = 0, b = 0; for (const n of ['piece1', 'piece2', 'piece3', 'piece4', 'piece5', 'piece6', 'arm_k', 'k_mask', 'k_cap', 'k_wimple', 'k_belts', 'frame', 'tile0']) { const g = baked.get(n)!, x = g.userData.shade as Uint16Array; expect(x, n).toBeTruthy(); expect(Math.max(...x.subarray(0, 60000)), n).toBeLessThan(g.attributes.position.count); expect(x.length % 3).toBe(0); a += g.index!.count; b += x.length; } expect(b / a).toBeLessThan(0.22);
});
it('원래 면에서 그림자 한 점(2mm)보다 멀리 벗어나지 않는다', () => {
  const t = new THREE.Triangle(), p = new THREE.Vector3(), q = new THREE.Vector3(), far: Record<string, number> = {};
  for (const n of ['piece1', 'piece2', 'piece5', 'piece6', 'arm_k', 'k_mask', 'k_belts', 'th_flask']) { const g = baked.get(n)!, P = g.attributes.position as THREE.BufferAttribute, x = g.userData.shade as Uint16Array; let w = 0;
    for (let i = 0; i < P.count; i += Math.ceil(P.count / 160)) { p.fromBufferAttribute(P, i); let d = 1; for (let k = 0; k < x.length; k += 3) { t.a.fromBufferAttribute(P, x[k]); t.b.fromBufferAttribute(P, x[k + 1]); t.c.fromBufferAttribute(P, x[k + 2]); d = Math.min(d, t.closestPointToPoint(p, q).distanceTo(p)); } w = Math.max(w, d); } far[n] = +(w * 1000).toFixed(2); }
  expect(Math.max(...Object.values(far)), JSON.stringify(far)).toBeLessThan(2);
});
it('안 보이는 떨림은 0으로 끝나고 보이는 떨림은 남는다', () => { const o = { x: 1e-5, v: 1e-4 }; calm(o, 'x', 'v', 2e-5); expect(o).toEqual({ x: 0, v: 0 }); const m = { x: 1e-5, v: 0.1 }; calm(m, 'x', 'v', 2e-5); expect(m.v).toBe(0.1); });
