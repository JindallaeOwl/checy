import { BASE, type Pose } from './body';
import { LiveCloth, type KingData } from './runtime';
/** 자세는 게임이 보낸다. 받은 자세까지 다섯 번에 나눠 움직이며 천을 풀고, 같은 자세를 함께 돌려줘 몸과 옷이 어긋나지 않게 한다. */
let L: LiveCloth | null = null, last: Pose = BASE; const free: ArrayBuffer[] = [];
onmessage = (e: MessageEvent) => {
  const m = e.data as { init?: KingData; back?: ArrayBuffer; tick?: number; wind?: number; pose?: Pose; calm?: number };
  if (m.init) { L = new LiveCloth(m.init); postMessage({ ready: true }); return; }
  if (m.back) free.push(m.back); if (!m.pose || !L) return;
  const b = free.pop() ?? new ArrayBuffer(L.n * 36); L.tick(last, m.pose, m.tick!, m.wind ?? 0, m.calm ?? 0, b); last = m.pose;
  (postMessage as (m: unknown, t: Transferable[]) => void)({ b }, [b]);
};
