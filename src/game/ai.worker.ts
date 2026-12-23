import { decide, think, type Level } from './ai';
import type { State } from './chess';
import { peek } from './items';
/** plan 은 왕의 한 번의 결정, peek 는 성냥불에 비칠 왕의 다음 수 */
onmessage = (e: MessageEvent<{ id: number; state: State; level: Level; spent: number; peek?: boolean }>) => { const { id, state, level, spent, peek: look } = e.data; if (look) { const t = think(peek(state), level); postMessage({ id, look: true, move: t.move, king: Math.abs(state.board[t.move.cap ?? -1] ?? 0) === 6 }); } else postMessage({ id, ...decide(state, level, Math.random, spent) }); };
