import { think, type Level } from './ai';
import type { State } from './chess';
onmessage = (e: MessageEvent<{ id: number; state: State; level: Level }>) => { const { id, state, level } = e.data; postMessage({ id, ...think(state, level) }); };
