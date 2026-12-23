import { Candle, makeBoard, makeDrifts, makeTable } from './table';
/** 탁자 위 정물 전부. 굽기 도구와 게임이 같은 함수를 쓴다. */
export const makeProps = () => ({ table: makeTable(), board: makeBoard(), drifts: makeDrifts(), mine: new Candle(0, -0.128, 0.445, 0.058, 3), theirs: new Candle(1, 0.375, -0.33, 0.105, 8) });
