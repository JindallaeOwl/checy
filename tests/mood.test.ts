import { describe, expect, it } from 'vitest';
import { Mood } from '../src/play/mood';
const rng = (s: number) => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const RELAXED = ['invite', 'crystal', 'table'];
describe('왕의 기분', () => {
  it('킹이 위협받거나 불리하면 반드시 고민하고, 그때만 눈빛이 켜진다', () => {
    const m = new Mood(rng(3)); for (let i = 0; i < 60; i++) { const p = m.ponder({ score: i % 2 ? 0 : -300, threat: i % 2 === 1, gap: 200, took: 0 }); expect(i % 2 ? ['pray'] : ['pray', null]).toContain(p!.g); expect(m.aura).toBe(1); expect(p!.sec).toBeLessThan(2); m.act(); expect(m.aura).toBe(0); }
    let calm = 0; for (let i = 0; i < 400; i++) { const p = m.ponder({ score: 60, threat: false, gap: 200, took: 0 }); if (p) calm++; expect(m.aura).toBe(p ? 1 : 0); } expect(calm / 400).toBeGreaterThan(0.08); expect(calm / 400).toBeLessThan(0.28);
  });
  it('크게 불리하면 탁자를 짚고, 룩이나 퀸을 잡으면 멈춰 세우기와 손뼉을 번갈아 한다', () => { const m = new Mood(rng(5)); expect(m.ponder({ score: -900, threat: false, gap: 0, took: 0 })!.g).toBe('loom'); expect([1, 2, 3].map((t) => m.took(t))).toEqual([null, null, null]); expect([m.took(5), m.took(4), m.took(5)]).toEqual(['halt', 'clap', 'halt']); });
  it('기다리는 동안 형세에 맞는 몸짓을 하고, 사이사이 기본 자세로 돌아온다', () => {
    for (const [score, set] of [[300, RELAXED], [0, RELAXED], [-400, ['loom', 'pray']]] as const) { const m = new Mood(rng(9)), seen: string[] = []; let posed = 0, on = false, T = 0; m.wait(); for (let t = 0; t < 300; t += 0.05) { const g = m.idle(0.05, score, false); if (g) { expect(on).toBe(false); on = true; seen.push(g); expect(set).toContain(g); expect(m.aura).toBe(score < -200 ? 1 : 0); } else if (g === null) { expect(on).toBe(true); on = false; expect(m.aura).toBe(0); } posed += on ? 0.05 : 0; T += 0.05; }
      expect(new Set(seen).size).toBeGreaterThan(1); for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]); expect(posed / T).toBeLessThan(0.7); expect(posed / T).toBeGreaterThan(0.25); }
  });
  it('기물을 들고 있는 동안에는 새 몸짓을 시작하지 않는다', () => { const m = new Mood(rng(1)); m.wait(); for (let t = 0; t < 60; t += 0.1) expect(m.idle(0.1, 300, true)).toBeUndefined(); });
});
