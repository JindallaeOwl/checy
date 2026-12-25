import { expect, it } from 'vitest';
import { initial, pass, play } from '../src/game/chess';
import { deal, draw, KINDS, MATCH, peek, use } from '../src/game/items';
import { decide, think } from '../src/game/ai';
import { rng } from '../src/render/noise';
/** 물건을 쓰는 AI끼리 25판. 네 파일이 나란히 돌아 모두 100판이다 */
export const arena = (seed: number) => it(`물건을 쓰는 AI끼리 25판을 끝까지 둔다 (${seed})`, () => {
    const r = rng(2024 + seed * 97), L = { depth: 1, blunder: 0.1, noise: 40, ms: 160, wit: 0.9 }, used = new Array(9).fill(0); let plies = 0, w = 0, bells = 0;
    for (let g = 0; g < 25; g++) { let s = deal(initial(), r), n = 0; while (!s.winner) { const p = decide(s, L, r); if (p.slot >= 0) { const u = use(s, p.slot, p.at)!; expect(u).not.toBeNull(); used[u.kind]++; s = u.state; expect(s.used).toBeLessThanOrEqual(2); if (u.as === MATCH && s.turn > 0) { const t = think(peek(s), L, r).move; s.fate = { from: t.from, to: t.to, promo: t.promo ?? 0, king: false }; } } else { s = (p.move ? play(s, p.move, () => draw(r)) : (bells++, pass(s))).state; } for (const b of s.bag) expect(b.length).toBeLessThanOrEqual(4); expect(s.extra + s.moved).toBeLessThanOrEqual(2); for (const i of [0, 1]) expect(s.dead[i]).toBeGreaterThanOrEqual(0); if (++n > 1800) throw new Error('끝나지 않는 판'); } plies += n; if (s.winner > 0) w++; }
    console.log(`물건 25판(${seed}): 평균 ${(plies / 25).toFixed(0)}번 행동, 밝은 쪽 ${w}승, 쓴 횟수 모래시계~깃털 ${used.slice(1)}, 종 ${bells}`); expect(used[MATCH]).toBe(0); expect(Math.min(...KINDS.map((k) => used[k]))).toBeGreaterThan(1);
  }, 110000);
