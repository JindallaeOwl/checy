import { describe, expect, it } from 'vitest';
import { Mood, PRAY_REST } from '../src/play/mood';
const rng = (s: number) => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const RELAXED = ['invite', 'crystal', 'table'];
describe('왕의 기분', () => {
  const V = { score: 0, threat: false, gap: 200, took: 0 };
  it('합장은 킹이 위협받거나 크게 불리해진 순간에만 하고, 한 번 하면 여섯 차례를 쉰다', () => {
    const m = new Mood(rng(3)), at: number[] = []; for (let i = 0; i < 40; i++) { const p = m.ponder({ ...V, threat: true })!; expect(m.aura).toBe(1); expect(p.sec).toBeLessThan(2); if (p.g === 'pray') at.push(i); m.act(); expect(m.aura).toBe(0); m.wait(); } expect(at[0]).toBe(0); for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBe(PRAY_REST);
    const n = new Mood(rng(4)), seen: (string | null | undefined)[] = []; for (const score of [0, -300, -600, -650, -700, -800, -800, -800, -800, -800, -800, -100, -600]) { seen.push(n.ponder({ ...V, score })?.g); n.wait(); } expect(seen.map((g, i) => (g === 'pray' ? i : -1)).filter((i) => i >= 0)).toEqual([2, 12]); expect(seen.filter((g) => g)).toHaveLength(2);
  });
  it('평소와 이기고 있을 때, 오래 생각했을 뿐일 때는 합장하지 않는다', () => {
    const m = new Mood(rng(7)); let calm = 0; for (let i = 0; i < 600; i++) { const score = [60, -150, 100][i % 3], p = m.ponder({ ...V, score, gap: i % 2 ? 3 : 200, took: i % 5 ? 0 : 1 }); expect(p?.g ?? null).toBeNull(); if (p) calm++; m.wait(); } expect(calm / 600).toBeGreaterThan(0.2); expect(calm / 600).toBeLessThan(0.6);
    for (let i = 0; i < 200; i++) { expect(m.ponder({ ...V, score: 200 + i * 5, gap: 0, took: i % 2 })).toBeNull(); expect(m.aura).toBe(0); } expect(m.ponder({ ...V, took: 1 })).toMatchObject({ g: null }); expect(m.aura).toBe(0);
  });
  it('불리하면 반드시 고민하고 눈이 빛나며, 룩이나 퀸을 잡으면 멈춰 세우기와 손뼉을 번갈아 한다', () => { const m = new Mood(rng(5)); for (let i = 0; i < 20; i++) { expect(m.ponder({ ...V, score: -300 })).toBeTruthy(); expect(m.aura).toBe(1); m.wait(); } expect([1, 2, 3].map((t) => m.took(t))).toEqual([null, null, null]); expect([m.took(5), m.took(4), m.took(5)]).toEqual(['halt', 'clap', 'halt']); });
  it('기다리는 동안 형세에 맞는 몸짓을 하고, 사이사이 기본 자세로 돌아온다', () => {
    for (const [score, set] of [[300, RELAXED], [0, RELAXED], [-400, ['table']]] as const) { const m = new Mood(rng(9)), seen: string[] = []; let posed = 0, on = false, T = 0; m.wait(); for (let t = 0; t < 300; t += 0.05) { const g = m.idle(0.05, score, false); if (g) { expect(on).toBe(false); on = true; seen.push(g); expect(set).toContain(g); expect(m.aura).toBe(score < -200 ? 1 : 0); } else if (g === null) { expect(on).toBe(true); on = false; expect(m.aura).toBe(0); } posed += on ? 0.05 : 0; T += 0.05; }
      if (score > -200) expect(new Set(seen).size).toBeGreaterThan(1); if (score > 150) for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]); expect(posed / T).toBeLessThan(0.7); expect(posed / T).toBeGreaterThan(0.25); }
  });
  it('기물을 들고 있는 동안에는 새 몸짓을 시작하지 않는다', () => { const m = new Mood(rng(1)); m.wait(); for (let t = 0; t < 60; t += 0.1) expect(m.idle(0.1, 300, true)).toBeUndefined(); });
});
