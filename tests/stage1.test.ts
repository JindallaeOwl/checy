import { createHash } from 'node:crypto'; import { readFileSync } from 'node:fs';
import * as THREE from 'three'; import { describe, expect, it } from 'vitest';
import { BN_DATA, BN_SIZE } from '../src/generated/bluenoise'; import { MODELS, MODEL_HASH } from '../src/generated/models';
import { loadModels } from '../src/model/store'; import { pickResolution } from '../src/render/resolution'; import { quatOf, solvePoses } from '../src/camera/rig';
import { BOARD_TOP, FRAME } from '../src/scene/table';
const SCREENS: [string, number, number, number][] = [['iPhone 14', 390, 844, 3], ['iPhone SE', 375, 667, 2], ['작은 안드로이드', 360, 800, 3], ['폴드 접음', 344, 882, 2.625], ['아이패드', 820, 1180, 2], ['정사각', 700, 700, 2], ['폰 가로', 844, 390, 3], ['노트북', 1440, 900, 1], ['레티나', 1440, 900, 2], ['울트라와이드', 3440, 1440, 1]];
describe('화면', () => {
  it.each(SCREENS)('%s: 정수배 확대이고 화면을 빈틈없이 덮는다', (_n, w, h, d) => {
    const r = pickResolution(w, h, d); expect(Number.isInteger(r.scale)).toBe(true);
    expect(r.w * r.scale).toBeGreaterThanOrEqual(Math.round(w * d)); expect(r.h * r.scale).toBeGreaterThanOrEqual(Math.round(h * d));
    expect(Math.min(r.w, r.h)).toBeGreaterThan(420); expect(Math.min(r.w, r.h)).toBeLessThan(850);
  });
  it.each(SCREENS)('%s: 앉은 자세와 숙인 자세 모두 보드가 잘리지 않는다', (_n, w, h) => {
    const P = solvePoses(w / h, FRAME, BOARD_TOP);
    for (const k of ['seat', 'board'] as const) {
      const c = new THREE.PerspectiveCamera(P[k].fov, w / h, 0.05, 100); c.position.copy(P[k].pos); c.quaternion.copy(quatOf(P[k])); c.updateMatrixWorld();
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const v = new THREE.Vector3(x * FRAME, BOARD_TOP, z * FRAME).project(c); expect(Math.abs(v.x), k).toBeLessThan(0.985); expect(Math.abs(v.y), k).toBeLessThan(0.995); }
    }
  });
});
it('블루노이즈: 값이 고르고 저주파 덩어리가 없다', () => {
  const b = Buffer.from(BN_DATA, 'base64'), N = BN_SIZE; expect(b.length).toBe(N * N);
  const h = new Array(256).fill(0); b.forEach((v) => h[v]++); expect(new Set(h).size).toBe(1);
  let s = 0, n = 0; for (let y = 0; y < N; y += 8) for (let x = 0; x < N; x += 8) { let m = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) m += b[(y + j) * N + x + i]; s += (m / 64 - 127.5) ** 2; n++; }
  expect(Math.sqrt(s / n)).toBeLessThan(74 / 8 / 2); // 백색잡음이면 약 9.2
});
it('구운 모델이 소스와 일치하고 읽힌다', async () => {
  const src = [...readFileSync('tools/bake-models.mjs', 'utf8').match(/src = \[([^\]]+)\]/)![1].matchAll(/'([^']+)'/g)].map((m) => m[1]).map((f) => readFileSync(f, 'utf8')).join('');
  expect(createHash('sha1').update(src).digest('hex'), 'npm run gen 을 다시 실행').toBe(MODEL_HASH); expect(await loadModels(MODELS)).toBeGreaterThan(10);
});
