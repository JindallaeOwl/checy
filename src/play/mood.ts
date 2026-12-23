import type { GestureName } from '../king/gesture';
/** 왕의 기분. 판의 형세와 방금 일어난 일을 보고 어떤 몸짓을 할지 정한다. 화면과 시계를 모른다. 점수는 왕에게 유리한 정도(폰=100). */
export interface View { score: number; /** 왕의 킹이 위협받는가 */ threat: boolean; /** 가장 좋은 수와 다음 수의 차이 */ gap: number; /** 실제로 생각하는 데 걸린 초 */ took: number }
export const LOSING = -200, GRAVE = -500, AHEAD = 150;
export class Mood {
  /** 눈빛이 켜져 있어야 하는가 */ aura = 0; off = false; private last: GestureName | null = null; private big = 0; private rest = 4; private left = 0; private idleT = 0; private on: GestureName | null = null;
  constructor(private rnd: () => number = Math.random) {}
  private pick(l: GestureName[]) { const f = l.filter((g) => g !== this.last), p = f.length ? f : l, g = p[Math.min(p.length - 1, (this.rnd() * p.length) | 0)]; this.last = g; return g; }
  private r(a: number, b: number) { return a + (b - a) * this.rnd(); }
  /** 왕의 차례: 고민할 만한 국면이면 자세와 머무는 시간을 준다. 아니면 바로 둔다. 합장을 거듭하지 않도록, 급하지 않으면 기본 자세로 눈만 빛내기도 한다(g 가 null) */
  ponder(v: View): { g: GestureName | null; sec: number } | null {
    this.on = null; this.aura = 0; if (this.off) return null; const hard = v.gap < 12 && Math.abs(v.score) < 400 && this.rnd() < 0.35;
    if (!v.threat && v.score > LOSING && v.took < 0.8 && !hard && this.rnd() > 0.16) return null;
    this.aura = 1; const g: GestureName | null = v.score < GRAVE && this.last !== 'loom' ? 'loom' : v.threat || this.last !== 'pray' ? 'pray' : null; this.last = g; return { g, sec: v.threat ? this.r(1.6, 1.9) : this.r(1.25, 1.6) };
  }
  /** 수를 두기 시작했다 */
  act() { this.on = null; this.aura = 0; }
  /** 내 기물을 잡았다. 룩과 퀸이면 손을 들어 막거나 천천히 손뼉을 친다 */
  took(type: number): GestureName | null { if (this.off || type < 4) return null; return (this.last = this.big++ % 2 ? 'clap' : 'halt'); }
  /** 플레이어의 차례가 시작됐다 */
  wait(busy = 0) { this.rest = this.r(3.5, 6) + busy; this.idleT = 0; this.left = 0; this.on = null; this.aura = 0; }
  /** 플레이어를 기다리는 동안. 새 지시가 있으면 자세를(내려놓으라면 null), 없으면 undefined */
  idle(dt: number, score: number, holding: boolean): GestureName | null | undefined {
    if (this.off) return undefined; this.idleT += dt;
    if (this.on) { if ((this.left -= dt) > 0) return undefined; this.on = null; this.aura = 0; this.rest = this.r(5, 9); return null; }
    if (holding || (this.rest -= dt) > 0) return undefined;
    const g = score > AHEAD ? this.pick(['crystal', 'table', 'invite']) : score < LOSING ? this.pick(['loom', 'pray']) : this.pick(this.idleT > 8 ? ['invite', 'table'] : ['table']);
    this.on = g; this.aura = score < LOSING ? 1 : 0; this.left = g === 'invite' ? 2.6 : g === 'crystal' ? 9.5 /* 결정은 7.8초에 스스로 부서진다. 기기가 느려도 그 전에 끊지 않는다 */ : this.r(6, 10); return g;
  }
}
