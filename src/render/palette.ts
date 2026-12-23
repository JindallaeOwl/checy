/** 게임 전체에서 쓰는 유일한 여섯 색. 셰이더의 "톤" 0..5가 이 순서에 대응한다. */
export const PALETTE = ['#0f1220', '#333645', '#616676', '#848899', '#bdc2d0', '#e5e9f4'] as const;
export const paletteRGB = (): number[] =>
  PALETTE.flatMap((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
