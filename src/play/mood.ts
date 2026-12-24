import type { GestureName } from '../king/gesture';
/** 왕의 기분. 판의 형세와 방금 일어난 일을 보고 어떤 몸짓을 할지 정한다. 화면과 시계를 모른다. 점수는 왕에게 유리한 정도(폰=100). */
export interface View { score: number; /** 왕의 킹이 위협받는가 */ threat: boolean; /** 가장 좋은 수와 다음 수의 차이 */ gap: number; /** 실제로 생각하는 데 걸린 초 */ took: number }
export const LOSING = -200, GRAVE = -500, AHEAD = 150; /** 한 번 한 자세를 다시 하기까지 쉬는 차례 */ export const PRAY_REST = 6, LOOM_REST = 3;
export class Mood {
  /** 눈빛이 켜져 있어야 하는가 */ aura = 0; off = false; private prayed = PRAY_REST; private loomed = LOOM_REST; /** 크게 불리한 채로 있다 */ private sunk = false; private last: GestureName | null = null; private big = 0; private rest = 4; private left = 0; private idleT = 0; private on: GestureName | null = null;
  constructor(private rnd: () => number = Math.random) {}
  private pick(l: GestureName[]) { const f = l.filter((g) => g !== this.last), p = f.length ? f : l, g = p[Math.min(p.length - 1, (this.rnd() * p.length) | 0)]; this.last = g; return g; }
  private r(a: number, b: number) { return a + (b - a) * this.rnd(); }
  /** 왕의 차례: 고민할 만한 국면이면 자세와 머무는 시간을 준다. 아니면 바로 둔다. g 가 null 이면 기본 자세로 보드를 내려다본다.
   *  합장은 왕이 몰렸다는 신호다. 킹이 위협받거나 크게 불리해진 순간에만, 그것도 띄엄띄엄 한다 */
  ponder(v: View): { g: GestureName | null; sec: number } | null {
    this.on = null; this.aura = 0; const fell = v.score < GRAVE && !this.sunk; if (v.score < GRAVE) this.sunk = true; else if (v.score > LOSING) this.sunk = false; if (this.off) return null;
    const losing = v.score < LOSING, hard = v.gap < 12 && Math.abs(v.score) < AHEAD && this.rnd() < 0.35; if (!v.threat && v.score > AHEAD) return null; // 이기고 있으면 망설이지 않는다
    if (!v.threat && !losing && !hard && v.took < 0.8 && this.rnd() > 0.16) return null;
    this.aura = v.threat || losing || hard ? 1 : 0; let g: GestureName | null = null; if ((v.threat || fell) && this.prayed >= PRAY_REST) { g = 'pray'; this.prayed = 0; } else if (v.score < GRAVE && this.loomed >= LOOM_REST) { g = 'loom'; this.loomed = 0; }
    this.last = g; return { g, sec: v.threat ? this.r(1.6, 1.9) : g || this.aura ? this.r(1.25, 1.6) : this.r(0.9, 1.2) };
  }
  /** 수를 두기 시작했다 */
  act() { this.on = null; this.aura = 0; }
  /** 내 기물을 잡았다. 룩과 퀸이면 손을 들어 막거나 천천히 손뼉을 친다 */
  took(type: number): GestureName | null { if (this.off || type < 4) return null; return (this.last = this.big++ % 2 ? 'clap' : 'halt'); }
  /** 플레이어의 차례가 시작됐다 */
  wait(busy = 0) { this.prayed++; this.loomed++; this.rest = this.r(3.5, 6) + busy; this.idleT = 0; this.left = 0; this.on = null; this.aura = 0; }
  /** 플레이어를 기다리는 동안. 새 지시가 있으면 자세를(내려놓으라면 null), 없으면 undefined */
  idle(dt: number, score: number, holding: boolean): GestureName | null | undefined {
    if (this.off) return undefined; this.idleT += dt;
    if (this.on) { if ((this.left -= dt) > 0) return undefined; this.on = null; this.aura = 0; this.rest = this.r(5, 9); return null; }
    if (holding || (this.rest -= dt) > 0) return undefined;
    const g = score > AHEAD ? this.pick(['crystal', 'table', 'invite']) : score < LOSING ? this.pick(['loom', 'table']) : this.pick(this.idleT > 8 ? ['invite', 'table'] : ['table']);
    this.on = g; if (g === 'loom') this.loomed = 0; this.aura = score < LOSING ? 1 : 0; this.left = g === 'invite' ? 2.6 : g === 'crystal' ? 9.5 /* 결정은 7.8초에 스스로 부서진다. 기기가 느려도 그 전에 끊지 않는다 */ : this.r(6, 10); return g;
  }
}
